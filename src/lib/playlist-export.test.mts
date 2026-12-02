import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import {
  buildPlaylistExportPlan,
  contentDispositionAttachment,
  resolveInsideLibrary,
  safeArchiveSegment
} from "./playlist-export.ts";
import type { MusicLibraryTrackMatch } from "./music-library.ts";
import type { BackupTrack, PlaylistSummary } from "./spotify.ts";

const libraryPath = path.resolve("/music");

function track(position: number, name: string, artists = ["Artist"]): BackupTrack {
  return {
    album: "Album",
    albumArtist: artists[0] ?? "",
    albumArtistIds: [],
    artistIds: [],
    artists,
    durationMs: 185_400,
    explicit: false,
    name,
    position
  };
}

function match(position: number, relativePath?: string): MusicLibraryTrackMatch {
  return {
    exists: Boolean(relativePath),
    expectedFolder: "",
    matchedTrack: relativePath
      ? {
          artists: [],
          fileName: path.posix.basename(relativePath),
          mtimeMs: 0,
          relativeDirectory: path.posix.dirname(relativePath),
          relativePath,
          sizeBytes: 0,
          source: "tags",
          title: ""
        }
      : undefined,
    needsMove: false,
    trackPosition: position
  };
}

const playlist = { name: "Road Trip: 2024?" } as PlaylistSummary;

test("orders files by playlist position and lists missing tracks", async () => {
  const existing = new Set(["A/one.MP3", "B/three.flac"].map((file) => path.join(libraryPath, file)));
  const plan = await buildPlaylistExportPlan({
    libraryPath,
    matches: [
      match(3, "B/three.flac"),
      match(1, "A/one.MP3"),
      match(2),
      match(4, "C/deleted.mp3"),
      match(5, "../outside.mp3")
    ],
    playlist,
    resolveFile: async (absolutePath) =>
      existing.has(absolutePath)
        ? { absolutePath, modifiedAt: new Date(0), size: 100 }
        : null,
    tracks: [
      track(3, "Three"),
      track(1, "One", ["A", "B"]),
      track(2, "Two"),
      track(4, "Four"),
      track(5, "Five")
    ]
  });

  assert.equal(plan.archiveName, "Road Trip_ 2024_.zip");
  assert.deepEqual(
    plan.files.map((file) => file.archivePath),
    [
      "Road Trip_ 2024_/01 - A, B - One.mp3",
      "Road Trip_ 2024_/02 - Artist - Three.flac"
    ]
  );
  assert.deepEqual(
    plan.missing.map(({ reason, track }) => [track.position, reason]),
    [
      [2, "not-in-library"],
      [4, "file-missing"],
      [5, "not-in-library"]
    ]
  );
  assert.deepEqual(
    plan.entries.map((entry) => entry.name),
    [
      "Road Trip_ 2024_/01 - A, B - One.mp3",
      "Road Trip_ 2024_/02 - Artist - Three.flac",
      "Road Trip_ 2024_/Road Trip_ 2024_.m3u8",
      "Road Trip_ 2024_/Missing tracks.txt"
    ]
  );

  const m3u = plan.entries[2].source;
  assert.equal(m3u.kind, "buffer");
  assert.match(
    Buffer.from(m3u.kind === "buffer" ? m3u.data : []).toString(),
    /#EXTINF:185,A, B - One\r\n01 - A, B - One\.mp3\r\n/
  );
  assert.ok(plan.archiveSize > 200);
});

test("an empty export has no entries but still a valid size", async () => {
  const plan = await buildPlaylistExportPlan({
    libraryPath,
    matches: [],
    playlist,
    resolveFile: async () => null,
    tracks: []
  });

  assert.equal(plan.files.length, 0);
  assert.equal(plan.entries.length, 0);
  assert.equal(plan.archiveSize, 22);
});

test("keeps resolved paths inside the library", () => {
  assert.equal(resolveInsideLibrary(libraryPath, "a/b.mp3"), path.join(libraryPath, "a/b.mp3"));
  assert.equal(resolveInsideLibrary(libraryPath, "../etc/passwd"), null);
  assert.equal(resolveInsideLibrary(libraryPath, "a/../../x"), null);
  assert.equal(resolveInsideLibrary(libraryPath, ""), null);
});

test("makes names safe for Windows and FAT32 drives", () => {
  assert.equal(safeArchiveSegment('AC/DC: "Live"?', "x"), "AC_DC_ _Live__");
  assert.equal(safeArchiveSegment("trailing dots...", "x"), "trailing dots");
  assert.equal(safeArchiveSegment("CON", "x"), "_CON");
  assert.equal(safeArchiveSegment("  ", "fallback"), "fallback");
  assert.equal(safeArchiveSegment("a".repeat(300), "x").length, 120);
});

test("builds a download header for non-ASCII names", () => {
  assert.equal(
    contentDispositionAttachment("Café.zip"),
    "attachment; filename=\"Caf_.zip\"; filename*=UTF-8''Caf%C3%A9.zip"
  );
});
