import { stat } from "node:fs/promises";
import path from "node:path";
import {
  getMusicLibraryPath,
  matchMusicLibraryTracks,
  type MusicLibraryTrackMatch
} from "./music-library";
import type { BackupTrack, PlaylistSummary } from "./spotify";
import { zipArchiveSize, type ZipEntry } from "./zip-stream";

export type PlaylistExportFile = {
  archivePath: string;
  absolutePath: string;
  modifiedAt: Date;
  size: number;
  track: BackupTrack;
};

export type PlaylistExportMissingTrack = {
  reason: "not-in-library" | "file-missing";
  track: BackupTrack;
};

export type PlaylistExportPlan = {
  archiveName: string;
  archiveSize: number;
  entries: ZipEntry[];
  files: PlaylistExportFile[];
  missing: PlaylistExportMissingTrack[];
};

export type PlaylistExportSummary = {
  archiveName: string;
  archiveSize: number;
  fileCount: number;
  missingCount: number;
  trackCount: number;
};

type ResolvedTrackFile = {
  absolutePath: string;
  modifiedAt: Date;
  size: number;
};

const MAX_SEGMENT_LENGTH = 120;
const WINDOWS_RESERVED_NAMES =
  /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?$/i;

export async function planPlaylistExport(
  playlist: PlaylistSummary,
  tracks: BackupTrack[]
): Promise<PlaylistExportPlan> {
  const libraryPath = getMusicLibraryPath();

  if (!libraryPath) {
    throw new Error(
      "Set MUSIC_LIBRARY_PATH before exporting playlist files."
    );
  }

  const matches = await matchMusicLibraryTracks(tracks);

  return buildPlaylistExportPlan({
    libraryPath,
    matches,
    playlist,
    resolveFile: statLibraryFile,
    tracks
  });
}

export function summarizePlaylistExport(
  plan: PlaylistExportPlan,
  trackCount: number
): PlaylistExportSummary {
  return {
    archiveName: plan.archiveName,
    archiveSize: plan.archiveSize,
    fileCount: plan.files.length,
    missingCount: plan.missing.length,
    trackCount
  };
}

export async function buildPlaylistExportPlan({
  libraryPath,
  matches,
  playlist,
  resolveFile,
  tracks
}: {
  libraryPath: string;
  matches: MusicLibraryTrackMatch[];
  playlist: PlaylistSummary;
  resolveFile: (absolutePath: string) => Promise<ResolvedTrackFile | null>;
  tracks: BackupTrack[];
}): Promise<PlaylistExportPlan> {
  const matchesByPosition = new Map(
    matches.map((match) => [match.trackPosition, match])
  );
  const orderedTracks = [...tracks].sort(
    (left, right) => left.position - right.position
  );
  const folderName = safeArchiveSegment(playlist.name, "Playlist");
  const found: Array<{ file: ResolvedTrackFile; track: BackupTrack }> = [];
  const missing: PlaylistExportMissingTrack[] = [];

  for (const track of orderedTracks) {
    const match = matchesByPosition.get(track.position);
    const relativePath = match?.exists
      ? match.matchedTrack?.relativePath
      : undefined;
    const absolutePath = relativePath
      ? resolveInsideLibrary(libraryPath, relativePath)
      : null;

    if (!absolutePath) {
      missing.push({ reason: "not-in-library", track });
      continue;
    }

    const file = await resolveFile(absolutePath);

    if (!file) {
      missing.push({ reason: "file-missing", track });
      continue;
    }

    found.push({ file, track });
  }

  const numberWidth = Math.max(2, String(found.length).length);
  const usedNames = new Set<string>();
  const files = found.map(({ file, track }, index) => {
    const number = String(index + 1).padStart(numberWidth, "0");
    const extension = path.extname(file.absolutePath).toLowerCase();
    const baseName = safeArchiveSegment(
      `${number} - ${trackArtist(track)} - ${track.name}`,
      `${number} - Track`
    );
    const fileName = uniqueName(`${baseName}${extension}`, usedNames);

    return {
      ...file,
      archivePath: `${folderName}/${fileName}`,
      track
    } satisfies PlaylistExportFile;
  });

  const entries: ZipEntry[] = files.map((file) => ({
    modifiedAt: file.modifiedAt,
    name: file.archivePath,
    size: file.size,
    source: { kind: "file", path: file.absolutePath }
  }));

  if (files.length) {
    const playlistFile = Buffer.from(buildM3u(files, folderName), "utf8");

    entries.push({
      name: `${folderName}/${folderName}.m3u8`,
      size: playlistFile.length,
      source: { data: playlistFile, kind: "buffer" }
    });
  }

  if (missing.length) {
    const missingFile = Buffer.from(buildMissingTracksText(missing), "utf8");

    entries.push({
      name: `${folderName}/Missing tracks.txt`,
      size: missingFile.length,
      source: { data: missingFile, kind: "buffer" }
    });
  }

  return {
    archiveName: `${folderName}.zip`,
    archiveSize: zipArchiveSize(entries),
    entries,
    files,
    missing
  };
}

/**
 * Returns the absolute path of a library-relative path, or null when it would
 * escape the library folder.
 */
export function resolveInsideLibrary(libraryPath: string, relativePath: string) {
  const root = path.resolve(libraryPath);
  const absolutePath = path.resolve(root, relativePath);
  const relative = path.relative(root, absolutePath);

  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
    return null;
  }

  return absolutePath;
}

export function safeArchiveSegment(value: string, fallback: string) {
  let segment = value
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[<>:"/\\|?*]/g, "_")
    .replace(/\s+/g, " ")
    .trim();

  if (segment.length > MAX_SEGMENT_LENGTH) {
    segment = segment.slice(0, MAX_SEGMENT_LENGTH).trim();
  }

  // Windows and FAT32 flash drives reject trailing dots and spaces.
  segment = segment.replace(/[. ]+$/, "");

  if (!segment || /^\.+$/.test(segment)) {
    return fallback;
  }

  if (WINDOWS_RESERVED_NAMES.test(segment)) {
    return `_${segment}`;
  }

  return segment;
}

export function contentDispositionAttachment(fileName: string) {
  const asciiName =
    fileName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_") ||
    "playlist.zip";

  return `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(
    fileName
  )}`;
}

function buildM3u(files: PlaylistExportFile[], folderName: string) {
  const lines = ["#EXTM3U", `#PLAYLIST:${folderName}`];

  for (const file of files) {
    const seconds = Math.max(-1, Math.round(file.track.durationMs / 1000));

    lines.push(
      `#EXTINF:${seconds},${trackArtist(file.track)} - ${file.track.name}`,
      path.posix.basename(file.archivePath)
    );
  }

  return `${lines.join("\r\n")}\r\n`;
}

function buildMissingTracksText(missing: PlaylistExportMissingTrack[]) {
  const lines = [
    "These playlist tracks were not included because TrackKeep could not find",
    "their audio files in the music library:",
    ""
  ];

  for (const { reason, track } of missing) {
    lines.push(
      `${track.position}. ${trackArtist(track)} - ${track.name}${
        reason === "file-missing" ? " (indexed, but the file is gone)" : ""
      }`
    );
  }

  return `${lines.join("\r\n")}\r\n`;
}

function trackArtist(track: BackupTrack) {
  return track.artists.filter(Boolean).join(", ") || "Unknown artist";
}

function uniqueName(fileName: string, usedNames: Set<string>) {
  const extension = path.extname(fileName);
  const base = fileName.slice(0, fileName.length - extension.length);
  let candidate = fileName;
  let counter = 2;

  while (usedNames.has(candidate.toLowerCase())) {
    candidate = `${base} (${counter})${extension}`;
    counter += 1;
  }

  usedNames.add(candidate.toLowerCase());

  return candidate;
}

async function statLibraryFile(
  absolutePath: string
): Promise<ResolvedTrackFile | null> {
  try {
    const fileStat = await stat(absolutePath);

    return fileStat.isFile()
      ? {
          absolutePath,
          modifiedAt: fileStat.mtime,
          size: fileStat.size
        }
      : null;
  } catch {
    return null;
  }
}
