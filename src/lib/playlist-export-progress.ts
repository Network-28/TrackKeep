// In-memory progress for playlist zip exports. The browser downloads the zip
// natively (so large playlists stream straight to disk), and the page polls
// this store by an id it chose to draw its own progress bar.

export type PlaylistExportStatus =
  | "preparing"
  | "streaming"
  | "completed"
  | "cancelled"
  | "failed";

export type PlaylistExportProgress = {
  bytesSent: number;
  currentTrack?: string;
  error?: string;
  fileCount: number;
  filesSent: number;
  id: string;
  playlistId: string;
  status: PlaylistExportStatus;
  totalBytes: number;
  updatedAt: number;
};

const storeKey = Symbol.for("trackkeep.playlistExportProgress");
const globalStore = globalThis as typeof globalThis & {
  [storeKey]?: Map<string, PlaylistExportProgress>;
};
const exports = (globalStore[storeKey] ??= new Map<string, PlaylistExportProgress>());
const progressLifetimeMs = 15 * 60 * 1000;
const exportIdPattern = /^[A-Za-z0-9_-]{8,64}$/;

export function isValidPlaylistExportId(value: unknown): value is string {
  return typeof value === "string" && exportIdPattern.test(value);
}

export function startPlaylistExportProgress(id: string, playlistId: string) {
  pruneFinishedExports();
  exports.set(id, {
    bytesSent: 0,
    fileCount: 0,
    filesSent: 0,
    id,
    playlistId,
    status: "preparing",
    totalBytes: 0,
    updatedAt: Date.now()
  });
}

export function updatePlaylistExportProgress(
  id: string,
  update: Partial<Omit<PlaylistExportProgress, "id" | "playlistId" | "updatedAt">>
) {
  const current = exports.get(id);

  if (!current) {
    return;
  }

  // A finished export keeps its final state.
  if (
    current.status !== "preparing" &&
    current.status !== "streaming" &&
    update.status === undefined
  ) {
    return;
  }

  exports.set(id, { ...current, ...update, updatedAt: Date.now() });
}

export function getPlaylistExportProgress(id: string) {
  pruneFinishedExports();

  return exports.get(id) ?? null;
}

function pruneFinishedExports(now = Date.now()) {
  for (const [id, progress] of exports) {
    if (now - progress.updatedAt > progressLifetimeMs) {
      exports.delete(id);
    }
  }
}
