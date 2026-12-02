import { open } from "node:fs/promises";
import { crc32 } from "node:zlib";

// A streaming ZIP writer for already-compressed media. Entries are stored
// (method 0) rather than deflated: audio files barely shrink, and storing
// keeps CPU low and makes the final archive size known before the first byte
// is sent, so browsers can show real download progress.
//
// Nothing is written to disk. Each source file is read in chunks and passed
// straight through to the response, so there is never a temporary archive to
// clean up, and an aborted download simply stops reading.

export type ZipEntrySource =
  | { kind: "file"; path: string }
  | { kind: "buffer"; data: Uint8Array };

export type ZipEntry = {
  /** Path inside the archive, using forward slashes. */
  name: string;
  /** Exact byte length of the source. */
  size: number;
  modifiedAt?: Date;
  source: ZipEntrySource;
};

const UINT32_MAX = 0xffffffff;
const UINT16_MAX = 0xffff;
const READ_CHUNK_BYTES = 1024 * 1024;
const LOCAL_HEADER_BYTES = 30;
const CENTRAL_HEADER_BYTES = 46;
const END_OF_CENTRAL_DIRECTORY_BYTES = 22;
const ZIP64_END_OF_CENTRAL_DIRECTORY_BYTES = 56;
const ZIP64_LOCATOR_BYTES = 20;
// Bit 3: sizes and CRC follow the data in a data descriptor.
// Bit 11: file names are UTF-8.
const GENERAL_PURPOSE_FLAGS = 0x0808;

type PlannedEntry = ZipEntry & {
  centralExtraLength: number;
  dosDate: number;
  dosTime: number;
  localExtraLength: number;
  nameBytes: Buffer;
  offset: number;
  zip64Offset: boolean;
  zip64Size: boolean;
};

type ZipPlan = {
  centralDirectoryOffset: number;
  centralDirectorySize: number;
  entries: PlannedEntry[];
  totalSize: number;
  zip64End: boolean;
};

export type ZipStreamProgress = {
  bytesWritten: number;
  /** Entries whose data has been fully written. */
  entriesWritten: number;
  /** Index of the entry being written, or null once all entry data is out. */
  currentEntryIndex: number | null;
  totalBytes: number;
};

export type ZipStreamEvents = {
  onProgress?: (progress: ZipStreamProgress) => void;
  onComplete?: () => void;
  onCancel?: () => void;
  onError?: (error: unknown) => void;
};

export class ZipSourceChangedError extends Error {
  constructor(entryName: string) {
    super(`"${entryName}" changed size while it was being added to the archive.`);
    this.name = "ZipSourceChangedError";
  }
}

export function zipArchiveSize(entries: ZipEntry[]) {
  return planZip(entries).totalSize;
}

/**
 * Streams a ZIP archive of the given entries. The stream's byte length always
 * equals `zipArchiveSize(entries)`; if a source file no longer matches the
 * size it was planned with, the stream errors instead of producing a corrupt
 * archive.
 */
export function createZipStream(entries: ZipEntry[], events: ZipStreamEvents = {}) {
  const plan = planZip(entries);
  const position = { currentEntryIndex: null as number | null, entriesWritten: 0 };
  const chunks = zipChunks(plan, position);
  let bytesWritten = 0;

  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const next = await chunks.next();

        if (next.done) {
          controller.close();
          events.onComplete?.();
        } else {
          controller.enqueue(next.value);
          bytesWritten += next.value.length;
          events.onProgress?.({
            bytesWritten,
            currentEntryIndex: position.currentEntryIndex,
            entriesWritten: position.entriesWritten,
            totalBytes: plan.totalSize
          });
        }
      } catch (error) {
        controller.error(error);
        events.onError?.(error);
      }
    },
    async cancel() {
      // Closes any open file handle via the generator's finally block.
      await chunks.return(undefined);
      events.onCancel?.();
    }
  });

  return { size: plan.totalSize, stream };
}

function planZip(entries: ZipEntry[]): ZipPlan {
  let offset = 0;
  const planned: PlannedEntry[] = [];

  for (const entry of entries) {
    if (!Number.isSafeInteger(entry.size) || entry.size < 0) {
      throw new Error(`Invalid size for "${entry.name}".`);
    }

    const nameBytes = Buffer.from(entry.name, "utf8");

    if (nameBytes.length > UINT16_MAX) {
      throw new Error(`Archive path is too long: "${entry.name}".`);
    }

    const zip64Size = entry.size >= UINT32_MAX;
    const zip64Offset = offset >= UINT32_MAX;
    const localExtraLength = zip64Size ? 20 : 0;
    const centralZip64Fields = (zip64Size ? 16 : 0) + (zip64Offset ? 8 : 0);
    const centralExtraLength = centralZip64Fields ? 4 + centralZip64Fields : 0;
    const { dosDate, dosTime } = toDosDateTime(entry.modifiedAt ?? new Date());

    planned.push({
      ...entry,
      centralExtraLength,
      dosDate,
      dosTime,
      localExtraLength,
      nameBytes,
      offset,
      zip64Offset,
      zip64Size
    });

    offset +=
      LOCAL_HEADER_BYTES +
      nameBytes.length +
      localExtraLength +
      entry.size +
      dataDescriptorLength(zip64Size);
  }

  const centralDirectoryOffset = offset;
  const centralDirectorySize = planned.reduce(
    (total, entry) =>
      total +
      CENTRAL_HEADER_BYTES +
      entry.nameBytes.length +
      entry.centralExtraLength,
    0
  );
  const zip64End =
    planned.length >= UINT16_MAX ||
    centralDirectoryOffset >= UINT32_MAX ||
    centralDirectorySize >= UINT32_MAX;
  const totalSize =
    centralDirectoryOffset +
    centralDirectorySize +
    (zip64End ? ZIP64_END_OF_CENTRAL_DIRECTORY_BYTES + ZIP64_LOCATOR_BYTES : 0) +
    END_OF_CENTRAL_DIRECTORY_BYTES;

  if (!Number.isSafeInteger(totalSize)) {
    throw new Error("The archive is too large.");
  }

  return {
    centralDirectoryOffset,
    centralDirectorySize,
    entries: planned,
    totalSize,
    zip64End
  };
}

async function* zipChunks(
  plan: ZipPlan,
  position: { currentEntryIndex: number | null; entriesWritten: number }
): AsyncGenerator<Uint8Array> {
  const crcs: number[] = [];

  for (const [index, entry] of plan.entries.entries()) {
    position.currentEntryIndex = index;
    yield localHeader(entry);

    let crc = 0;
    let written = 0;

    for await (const chunk of entrySourceChunks(entry)) {
      written += chunk.length;

      if (written > entry.size) {
        throw new ZipSourceChangedError(entry.name);
      }

      crc = crc32(chunk, crc);
      yield chunk;
    }

    if (written !== entry.size) {
      throw new ZipSourceChangedError(entry.name);
    }

    crcs.push(crc);
    position.entriesWritten = index + 1;
    yield dataDescriptor(entry, crc);
  }

  position.currentEntryIndex = null;

  for (const [index, entry] of plan.entries.entries()) {
    yield centralHeader(entry, crcs[index]);
  }

  if (plan.zip64End) {
    yield zip64EndOfCentralDirectory(plan);
  }

  yield endOfCentralDirectory(plan);
}

async function* entrySourceChunks(entry: PlannedEntry): AsyncGenerator<Uint8Array> {
  if (entry.source.kind === "buffer") {
    yield entry.source.data;
    return;
  }

  // Opened read-only: the original file is never modified or removed.
  const handle = await open(entry.source.path, "r");

  try {
    while (true) {
      const buffer = Buffer.allocUnsafe(READ_CHUNK_BYTES);
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, null);

      if (bytesRead === 0) {
        return;
      }

      yield buffer.subarray(0, bytesRead);
    }
  } finally {
    await handle.close();
  }
}

function localHeader(entry: PlannedEntry) {
  const header = Buffer.alloc(
    LOCAL_HEADER_BYTES + entry.nameBytes.length + entry.localExtraLength
  );

  header.writeUInt32LE(0x04034b50, 0);
  header.writeUInt16LE(versionNeeded(entry.zip64Size || entry.zip64Offset), 4);
  header.writeUInt16LE(GENERAL_PURPOSE_FLAGS, 6);
  header.writeUInt16LE(0, 8); // stored
  header.writeUInt16LE(entry.dosTime, 10);
  header.writeUInt16LE(entry.dosDate, 12);
  header.writeUInt32LE(0, 14); // CRC is in the data descriptor
  header.writeUInt32LE(entry.zip64Size ? UINT32_MAX : 0, 18);
  header.writeUInt32LE(entry.zip64Size ? UINT32_MAX : 0, 22);
  header.writeUInt16LE(entry.nameBytes.length, 26);
  header.writeUInt16LE(entry.localExtraLength, 28);
  entry.nameBytes.copy(header, LOCAL_HEADER_BYTES);

  if (entry.zip64Size) {
    const extraOffset = LOCAL_HEADER_BYTES + entry.nameBytes.length;

    header.writeUInt16LE(0x0001, extraOffset);
    header.writeUInt16LE(16, extraOffset + 2);
    // Sizes are zero here and given in the data descriptor.
    header.writeBigUInt64LE(0n, extraOffset + 4);
    header.writeBigUInt64LE(0n, extraOffset + 12);
  }

  return header;
}

function dataDescriptorLength(zip64Size: boolean) {
  return zip64Size ? 24 : 16;
}

function dataDescriptor(entry: PlannedEntry, crc: number) {
  const descriptor = Buffer.alloc(dataDescriptorLength(entry.zip64Size));

  descriptor.writeUInt32LE(0x08074b50, 0);
  descriptor.writeUInt32LE(crc, 4);

  if (entry.zip64Size) {
    descriptor.writeBigUInt64LE(BigInt(entry.size), 8);
    descriptor.writeBigUInt64LE(BigInt(entry.size), 16);
  } else {
    descriptor.writeUInt32LE(entry.size, 8);
    descriptor.writeUInt32LE(entry.size, 12);
  }

  return descriptor;
}

function centralHeader(entry: PlannedEntry, crc: number) {
  const header = Buffer.alloc(
    CENTRAL_HEADER_BYTES + entry.nameBytes.length + entry.centralExtraLength
  );
  const needsZip64 = entry.zip64Size || entry.zip64Offset;

  header.writeUInt32LE(0x02014b50, 0);
  header.writeUInt16LE(versionNeeded(needsZip64), 4); // made by
  header.writeUInt16LE(versionNeeded(needsZip64), 6); // needed
  header.writeUInt16LE(GENERAL_PURPOSE_FLAGS, 8);
  header.writeUInt16LE(0, 10); // stored
  header.writeUInt16LE(entry.dosTime, 12);
  header.writeUInt16LE(entry.dosDate, 14);
  header.writeUInt32LE(crc, 16);
  header.writeUInt32LE(entry.zip64Size ? UINT32_MAX : entry.size, 20);
  header.writeUInt32LE(entry.zip64Size ? UINT32_MAX : entry.size, 24);
  header.writeUInt16LE(entry.nameBytes.length, 28);
  header.writeUInt16LE(entry.centralExtraLength, 30);
  header.writeUInt16LE(0, 32); // comment length
  header.writeUInt16LE(0, 34); // disk number
  header.writeUInt16LE(0, 36); // internal attributes
  header.writeUInt32LE(0, 38); // external attributes
  header.writeUInt32LE(entry.zip64Offset ? UINT32_MAX : entry.offset, 42);
  entry.nameBytes.copy(header, CENTRAL_HEADER_BYTES);

  if (entry.centralExtraLength) {
    let cursor = CENTRAL_HEADER_BYTES + entry.nameBytes.length;

    header.writeUInt16LE(0x0001, cursor);
    header.writeUInt16LE(entry.centralExtraLength - 4, cursor + 2);
    cursor += 4;

    if (entry.zip64Size) {
      header.writeBigUInt64LE(BigInt(entry.size), cursor);
      header.writeBigUInt64LE(BigInt(entry.size), cursor + 8);
      cursor += 16;
    }

    if (entry.zip64Offset) {
      header.writeBigUInt64LE(BigInt(entry.offset), cursor);
    }
  }

  return header;
}

function zip64EndOfCentralDirectory(plan: ZipPlan) {
  const record = Buffer.alloc(
    ZIP64_END_OF_CENTRAL_DIRECTORY_BYTES + ZIP64_LOCATOR_BYTES
  );
  const recordOffset = plan.centralDirectoryOffset + plan.centralDirectorySize;

  record.writeUInt32LE(0x06064b50, 0);
  record.writeBigUInt64LE(BigInt(ZIP64_END_OF_CENTRAL_DIRECTORY_BYTES - 12), 4);
  record.writeUInt16LE(45, 12); // made by
  record.writeUInt16LE(45, 14); // needed
  record.writeUInt32LE(0, 16); // this disk
  record.writeUInt32LE(0, 20); // central directory disk
  record.writeBigUInt64LE(BigInt(plan.entries.length), 24);
  record.writeBigUInt64LE(BigInt(plan.entries.length), 32);
  record.writeBigUInt64LE(BigInt(plan.centralDirectorySize), 40);
  record.writeBigUInt64LE(BigInt(plan.centralDirectoryOffset), 48);

  const locator = ZIP64_END_OF_CENTRAL_DIRECTORY_BYTES;

  record.writeUInt32LE(0x07064b50, locator);
  record.writeUInt32LE(0, locator + 4);
  record.writeBigUInt64LE(BigInt(recordOffset), locator + 8);
  record.writeUInt32LE(1, locator + 16); // total disks

  return record;
}

function endOfCentralDirectory(plan: ZipPlan) {
  const record = Buffer.alloc(END_OF_CENTRAL_DIRECTORY_BYTES);
  const entryCount = plan.zip64End
    ? UINT16_MAX
    : plan.entries.length;

  record.writeUInt32LE(0x06054b50, 0);
  record.writeUInt16LE(0, 4);
  record.writeUInt16LE(0, 6);
  record.writeUInt16LE(entryCount, 8);
  record.writeUInt16LE(entryCount, 10);
  record.writeUInt32LE(
    plan.zip64End ? UINT32_MAX : plan.centralDirectorySize,
    12
  );
  record.writeUInt32LE(
    plan.zip64End ? UINT32_MAX : plan.centralDirectoryOffset,
    16
  );
  record.writeUInt16LE(0, 20);

  return record;
}

function versionNeeded(zip64: boolean) {
  return zip64 ? 45 : 20;
}

function toDosDateTime(date: Date) {
  const year = date.getFullYear();

  if (Number.isNaN(year) || year < 1980) {
    return { dosDate: (0 << 9) | (1 << 5) | 1, dosTime: 0 };
  }

  return {
    dosDate:
      ((Math.min(year, 2107) - 1980) << 9) |
      ((date.getMonth() + 1) << 5) |
      date.getDate(),
    dosTime:
      (date.getHours() << 11) |
      (date.getMinutes() << 5) |
      Math.floor(date.getSeconds() / 2)
  };
}
