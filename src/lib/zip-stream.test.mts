import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { crc32 } from "node:zlib";
import {
  createZipStream,
  zipArchiveSize,
  ZipSourceChangedError,
  type ZipEntry
} from "./zip-stream.ts";

async function collect(stream: ReadableStream<Uint8Array>) {
  const chunks: Uint8Array[] = [];
  const reader = stream.getReader();

  while (true) {
    const { done, value } = await reader.read();

    if (done) {
      return Buffer.concat(chunks);
    }

    chunks.push(value);
  }
}

// Minimal reader for archives produced by createZipStream: walks the central
// directory (including ZIP64 records) and returns each entry's bytes.
function readZip(archive: Buffer) {
  const eocd = archive.length - 22;
  assert.equal(archive.readUInt32LE(eocd), 0x06054b50);
  let count = archive.readUInt16LE(eocd + 10);
  let cdOffset = archive.readUInt32LE(eocd + 16);

  if (count === 0xffff || cdOffset === 0xffffffff) {
    const locator = eocd - 20;
    assert.equal(archive.readUInt32LE(locator), 0x07064b50);
    const record = Number(archive.readBigUInt64LE(locator + 8));
    assert.equal(archive.readUInt32LE(record), 0x06064b50);
    count = Number(archive.readBigUInt64LE(record + 32));
    cdOffset = Number(archive.readBigUInt64LE(record + 48));
  }

  const entries: Array<{ data: Buffer; name: string }> = [];
  let cursor = cdOffset;

  for (let index = 0; index < count; index += 1) {
    assert.equal(archive.readUInt32LE(cursor), 0x02014b50);
    const crc = archive.readUInt32LE(cursor + 16);
    const size = archive.readUInt32LE(cursor + 24);
    const nameLength = archive.readUInt16LE(cursor + 28);
    const extraLength = archive.readUInt16LE(cursor + 30);
    const localOffset = archive.readUInt32LE(cursor + 42);
    const name = archive.toString("utf8", cursor + 46, cursor + 46 + nameLength);

    assert.equal(archive.readUInt32LE(localOffset), 0x04034b50);
    const localNameLength = archive.readUInt16LE(localOffset + 26);
    const localExtraLength = archive.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    const data = archive.subarray(dataStart, dataStart + size);

    assert.equal(crc32(data), crc, `CRC for ${name}`);
    assert.equal(archive.readUInt32LE(dataStart + size), 0x08074b50);
    entries.push({ data, name });
    cursor += 46 + nameLength + extraLength;
  }

  return entries;
}

test("streams a valid stored zip of files and buffers with the planned size", async (t) => {
  const directory = await mkdtemp(path.join(tmpdir(), "trackkeep-zip-"));
  t.after(() => rm(directory, { force: true, recursive: true }));

  const audio = Buffer.alloc(3 * 1024 * 1024 + 17, 7);
  const audioPath = path.join(directory, "song.mp3");
  await writeFile(audioPath, audio);

  const entries: ZipEntry[] = [
    {
      modifiedAt: new Date(2024, 4, 6, 12, 30, 10),
      name: "Mix/01 - Artíst - Song.mp3",
      size: audio.length,
      source: { kind: "file", path: audioPath }
    },
    {
      name: "Mix/Mix.m3u8",
      size: 5,
      source: { data: Buffer.from("hello"), kind: "buffer" }
    },
    {
      name: "Mix/empty.txt",
      size: 0,
      source: { data: Buffer.alloc(0), kind: "buffer" }
    }
  ];

  const { size, stream } = createZipStream(entries);
  const archive = await collect(stream);

  assert.equal(archive.length, size);
  assert.equal(zipArchiveSize(entries), size);

  const read = readZip(archive);
  assert.deepEqual(
    read.map((entry) => entry.name),
    ["Mix/01 - Artíst - Song.mp3", "Mix/Mix.m3u8", "Mix/empty.txt"]
  );
  assert.ok(read[0].data.equals(audio));
  assert.equal(read[1].data.toString(), "hello");
  assert.equal(read[2].data.length, 0);
});

test("uses ZIP64 end records when there are more than 65534 entries", async () => {
  const entries: ZipEntry[] = Array.from({ length: 65_536 }, (_, index) => ({
    name: `f/${index}`,
    size: 1,
    source: { data: Buffer.from([index % 256]), kind: "buffer" as const }
  }));
  const { size, stream } = createZipStream(entries);
  const archive = await collect(stream);

  assert.equal(archive.length, size);
  const read = readZip(archive);
  assert.equal(read.length, 65_536);
  assert.equal(read[65_535].data[0], 65_535 % 256);
});

test("errors instead of writing a corrupt archive when a file changed size", async (t) => {
  const directory = await mkdtemp(path.join(tmpdir(), "trackkeep-zip-"));
  t.after(() => rm(directory, { force: true, recursive: true }));

  const filePath = path.join(directory, "song.flac");
  await writeFile(filePath, Buffer.alloc(10));

  const { stream } = createZipStream([
    { name: "song.flac", size: 20, source: { kind: "file", path: filePath } }
  ]);

  await assert.rejects(collect(stream), ZipSourceChangedError);
});

test("errors when a file disappeared before it was read", async () => {
  const { stream } = createZipStream([
    {
      name: "gone.mp3",
      size: 4,
      source: { kind: "file", path: path.join(tmpdir(), "trackkeep-missing-file.mp3") }
    }
  ]);

  await assert.rejects(collect(stream), { code: "ENOENT" });
});

test("cancelling the stream stops reading the source file", async (t) => {
  const directory = await mkdtemp(path.join(tmpdir(), "trackkeep-zip-"));
  t.after(() => rm(directory, { force: true, recursive: true }));

  const filePath = path.join(directory, "big.wav");
  await writeFile(filePath, Buffer.alloc(5 * 1024 * 1024));

  const { stream } = createZipStream([
    { name: "big.wav", size: 5 * 1024 * 1024, source: { kind: "file", path: filePath } }
  ]);
  const reader = stream.getReader();

  await reader.read(); // local header
  await reader.read(); // first chunk, opens the file
  await reader.cancel();

  // The file is untouched and can be removed (no lingering handle on Windows).
  await rm(filePath);
});

test("reports progress, completion and cancellation", async () => {
  const entries: ZipEntry[] = [
    { name: "a", size: 3, source: { data: Buffer.from("abc"), kind: "buffer" } },
    { name: "b", size: 2, source: { data: Buffer.from("de"), kind: "buffer" } }
  ];
  const events: string[] = [];
  let last: { bytesWritten: number; entriesWritten: number } | null = null;
  const { size, stream } = createZipStream(entries, {
    onCancel: () => events.push("cancel"),
    onComplete: () => events.push("complete"),
    onProgress: (progress) => {
      assert.equal(progress.totalBytes, size);
      last = progress;
    }
  });

  await collect(stream);
  assert.deepEqual(events, ["complete"]);
  assert.deepEqual(
    { bytesWritten: last!.bytesWritten, entriesWritten: last!.entriesWritten },
    { bytesWritten: size, entriesWritten: 2 }
  );

  const cancelEvents: string[] = [];
  const second = createZipStream(entries, {
    onCancel: () => cancelEvents.push("cancel"),
    onComplete: () => cancelEvents.push("complete")
  });
  const reader = second.stream.getReader();
  await reader.read();
  await reader.cancel();
  assert.deepEqual(cancelEvents, ["cancel"]);
});

test("reports a source error", async () => {
  const errors: unknown[] = [];
  const { stream } = createZipStream(
    [{ name: "x", size: 9, source: { data: Buffer.from("short"), kind: "buffer" } }],
    { onError: (error) => errors.push(error) }
  );

  await assert.rejects(collect(stream), ZipSourceChangedError);
  assert.equal(errors.length, 1);
});
