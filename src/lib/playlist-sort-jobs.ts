import { randomBytes } from "crypto";
import {
  getPlaylistBackupSnapshotDetail,
  persistPlaylistBackup
} from "./backup-store";
import { appendDiagnosticLog, diagnosticError } from "./diagnostics";
import {
  planPlaylistMoves,
  restoreOrderFromBackup,
  sortPlaylistOrder,
  type PlaylistSortDirection,
  type PlaylistSortKey
} from "./playlist-sort";
import {
  getPlaylist,
  getPlaylistItemsForReorder,
  isSpotifyApiStatus,
  movePlaylistItems,
  type BackupTrack,
  type SpotifyTokenSet
} from "./spotify";

export type PlaylistSortRequest =
  | {
      direction: PlaylistSortDirection;
      key: PlaylistSortKey;
      mode: "sort";
      seed?: number;
    }
  | {
      backupId: string;
      mode: "restore";
    };

export type PlaylistSortJobStatus = "completed" | "failed" | "running";

export type PlaylistSortJob = {
  backupId?: string;
  error?: string;
  finishedAt?: string;
  id: string;
  message: string;
  movesDone: number;
  movesTotal: number;
  playlistId: string;
  playlistName?: string;
  request: PlaylistSortRequest;
  snapshotId?: string;
  startedAt: string;
  status: PlaylistSortJobStatus;
};

// Jobs are short-lived and only drive the progress bar, so they live in
// memory. The pre-sort backup is what makes a sort recoverable.
const jobStoreKey = Symbol.for("trackkeep.playlistSortJobs");
const globalStore = globalThis as typeof globalThis & {
  [jobStoreKey]?: Map<string, PlaylistSortJob>;
};
const jobs = (globalStore[jobStoreKey] ??= new Map<string, PlaylistSortJob>());
const finishedJobLifetimeMs = 6 * 60 * 60 * 1000;
// A playlist edited elsewhere while a sort runs can end up out of order, so
// the result is checked and the remaining moves are planned again.
const maxSortPasses = 3;

export function getPlaylistSortJob(jobId: string) {
  pruneFinishedJobs();

  return jobs.get(jobId) ?? null;
}

export function getRunningPlaylistSortJob(playlistId: string) {
  for (const job of jobs.values()) {
    if (job.playlistId === playlistId && job.status === "running") {
      return job;
    }
  }

  return null;
}

export function startPlaylistSortJob(
  tokenSet: SpotifyTokenSet,
  playlistId: string,
  request: PlaylistSortRequest
) {
  const running = getRunningPlaylistSortJob(playlistId);

  if (running) {
    return running;
  }

  const job: PlaylistSortJob = {
    id: randomBytes(12).toString("hex"),
    message: "Reading the playlist from Spotify",
    movesDone: 0,
    movesTotal: 0,
    playlistId,
    request,
    startedAt: new Date().toISOString(),
    status: "running"
  };

  jobs.set(job.id, job);
  void runPlaylistSortJob(tokenSet, job);

  return job;
}

async function runPlaylistSortJob(tokenSet: SpotifyTokenSet, job: PlaylistSortJob) {
  try {
    const request = job.request;
    const restoreUris =
      request.mode === "restore" ? backupUris(request.backupId) : null;
    let playlist = await getPlaylist(tokenSet, job.playlistId);
    let tracks = await getPlaylistItemsForReorder(tokenSet, job.playlistId);

    job.playlistName = playlist.name;

    const backup = persistPlaylistBackup({
      playlist: { ...playlist, tracksTotal: tracks.length },
      source: "pre-sort",
      tracks
    });

    job.backupId = backup?.id;

    for (let pass = 1; pass <= maxSortPasses; pass += 1) {
      const targetOrder =
        request.mode === "restore"
          ? restoreOrderFromBackup(
              tracks.map((track) => track.spotifyUri),
              restoreUris ?? []
            )
          : sortPlaylistOrder(tracks, {
              direction: request.direction,
              key: request.key,
              seed: request.seed
            });
      const moves = planPlaylistMoves(targetOrder);
      const expectedUris = targetOrder.map((index) => tracks[index].spotifyUri);
      let snapshotId = playlist.snapshotId;

      job.movesTotal = job.movesDone + moves.length;
      job.message = moves.length
        ? "Moving tracks on Spotify"
        : "The playlist is already in this order";

      for (const move of moves) {
        snapshotId = await movePlaylistItems(
          tokenSet,
          job.playlistId,
          move,
          snapshotId
        );
        job.movesDone += 1;
        job.snapshotId = snapshotId;
      }

      if (!moves.length) {
        break;
      }

      job.message = "Checking the new order";
      playlist = await getPlaylist(tokenSet, job.playlistId);
      tracks = await getPlaylistItemsForReorder(tokenSet, job.playlistId);
      job.snapshotId = playlist.snapshotId;

      if (sameUris(tracks, expectedUris)) {
        break;
      }

      // Shuffle and reverse describe a change, not an end state, so a second
      // pass would shuffle or reverse again.
      if (
        pass === maxSortPasses ||
        (job.request.mode === "sort" &&
          (job.request.key === "shuffle" || job.request.key === "reverse"))
      ) {
        throw new Error(
          "The playlist changed on Spotify while it was being sorted. Check it, then sort it again."
        );
      }

      await appendDiagnosticLog("playlist_sort.replan", {
        jobId: job.id,
        pass,
        playlistId: job.playlistId
      });
    }

    job.status = "completed";
    job.message = job.movesTotal
      ? `Done in ${job.movesTotal} ${job.movesTotal === 1 ? "move" : "moves"}`
      : "The playlist was already in this order";
  } catch (error) {
    job.status = "failed";
    job.error = sortErrorMessage(error);
    job.message = job.error;

    await appendDiagnosticLog("playlist_sort.failed", {
      error: diagnosticError(error),
      jobId: job.id,
      movesDone: job.movesDone,
      movesTotal: job.movesTotal,
      playlistId: job.playlistId,
      request: job.request
    });
  } finally {
    job.finishedAt = new Date().toISOString();
  }
}

function backupUris(backupId: string) {
  const detail = getPlaylistBackupSnapshotDetail(backupId);

  if (!detail) {
    throw new Error("That playlist backup no longer exists.");
  }

  return detail.snapshot.tracks.map((track) => track.spotifyUri);
}

function sameUris(tracks: BackupTrack[], expectedUris: Array<string | undefined>) {
  return (
    tracks.length === expectedUris.length &&
    tracks.every((track, index) => track.spotifyUri === expectedUris[index])
  );
}

function sortErrorMessage(error: unknown) {
  if (isSpotifyApiStatus(error, 401)) {
    return "Spotify signed TrackKeep out while sorting. Reconnect Spotify and try again.";
  }

  if (isSpotifyApiStatus(error, 403)) {
    return "Spotify refused the change. You can only sort playlists you own or collaborate on, and TrackKeep needs permission to edit playlists (reconnect Spotify).";
  }

  return error instanceof Error
    ? error.message
    : "TrackKeep could not sort the playlist.";
}

function pruneFinishedJobs() {
  const cutoff = Date.now() - finishedJobLifetimeMs;

  for (const [id, job] of jobs) {
    if (job.finishedAt && Date.parse(job.finishedAt) < cutoff) {
      jobs.delete(id);
    }
  }
}
