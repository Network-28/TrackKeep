"use client";

import { ArrowUpDown, Loader2, RotateCcw, Shuffle, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  playlistSortDirectionLabels,
  playlistSortHasDirection,
  playlistSortKeys,
  playlistSortLabels,
  sortPlaylistOrder,
  type PlaylistSortDirection,
  type PlaylistSortKey,
  type SortableTrack
} from "@/lib/playlist-sort";

type SortPanelTrack = SortableTrack & {
  artists: string[];
  name: string;
  position: number;
};

type SortJob = {
  backupId?: string;
  error?: string;
  id: string;
  message: string;
  movesDone: number;
  movesTotal: number;
  request: { mode: "restore" | "sort" };
  snapshotId?: string;
  status: "completed" | "failed" | "running";
};

type PlaylistSortPanelProps = {
  canSort: boolean;
  disabledReason?: string;
  onSorted: (snapshotId?: string) => void;
  playlistId: string;
  tracks: SortPanelTrack[];
};

const previewLength = 8;
const pollIntervalMs = 1000;

export function PlaylistSortPanel({
  canSort,
  disabledReason,
  onSorted,
  playlistId,
  tracks
}: PlaylistSortPanelProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [sortKey, setSortKey] = useState<PlaylistSortKey>("added");
  const [direction, setDirection] = useState<PlaylistSortDirection>("desc");
  const [seed, setSeed] = useState(() => newSeed());
  const [job, setJob] = useState<SortJob | null>(null);
  const [undoBackupId, setUndoBackupId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [needsReconnect, setNeedsReconnect] = useState(false);
  const isRunning = job?.status === "running";

  const preview = useMemo(() => {
    if (!isOpen) {
      return [];
    }

    return sortPlaylistOrder(tracks, { direction, key: sortKey, seed })
      .slice(0, previewLength)
      .map((index) => tracks[index]);
  }, [direction, isOpen, seed, sortKey, tracks]);

  useEffect(() => {
    if (!job || job.status !== "running") {
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/spotify/playlist-sort-jobs/${job.id}`, {
          cache: "no-store"
        });
        const body = (await response.json()) as { error?: string; job?: SortJob };

        if (cancelled) {
          return;
        }

        if (!response.ok || !body.job) {
          throw new Error(body.error || "TrackKeep lost track of the sort.");
        }

        setJob(body.job);

        if (body.job.status === "completed") {
          setUndoBackupId(
            body.job.request.mode === "sort" ? body.job.backupId ?? null : null
          );
          setIsOpen(false);
          onSorted(body.job.snapshotId);
        } else if (body.job.status === "failed") {
          setError(body.job.error ?? body.job.message);

          if (body.job.movesDone) {
            setUndoBackupId(body.job.backupId ?? null);
            onSorted(body.job.snapshotId);
          }
        }
      } catch (pollError) {
        if (!cancelled) {
          setError(errorText(pollError));
          setJob(null);
        }
      }
    }, pollIntervalMs);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [job, onSorted]);

  async function startSort(body: Record<string, unknown>) {
    setError(null);
    setNeedsReconnect(false);

    try {
      const response = await fetch(`/api/spotify/playlists/${playlistId}/sort`, {
        body: JSON.stringify(body),
        headers: { "Content-Type": "application/json" },
        method: "POST"
      });
      const result = (await response.json()) as {
        error?: string;
        job?: SortJob;
        reconnectRequired?: boolean;
      };

      if (!response.ok || !result.job) {
        setNeedsReconnect(Boolean(result.reconnectRequired));
        throw new Error(result.error || "TrackKeep could not start the sort.");
      }

      setJob(result.job);
    } catch (startError) {
      setError(errorText(startError));
    }
  }

  const directionLabels = playlistSortDirectionLabels(sortKey);
  const progress =
    job && job.movesTotal ? Math.round((job.movesDone / job.movesTotal) * 100) : 0;

  return (
    <div className="playlist-sort">
      <div className="playlist-sort-actions">
        {undoBackupId && !isRunning ? (
          <button
            className="command secondary compact"
            onClick={() => {
              setUndoBackupId(null);
              void startSort({ restoreBackupId: undoBackupId });
            }}
            title="Put the playlist back in the order it had before the last sort"
            type="button"
          >
            <RotateCcw size={16} />
            Undo sort
          </button>
        ) : null}
        <button
          className="command secondary compact"
          disabled={!canSort || isRunning}
          onClick={() => setIsOpen((open) => !open)}
          title={canSort ? "Reorder this playlist on Spotify" : disabledReason}
          type="button"
        >
          {isRunning ? (
            <Loader2 className="spin" size={16} />
          ) : (
            <ArrowUpDown size={16} />
          )}
          Sort
        </button>
      </div>

      {isRunning && job ? (
        <div className="download-progress playlist-sort-progress" role="status">
          <div className="download-progress-meta">
            <span>{job.request.mode === "restore" ? "Undoing sort" : "Sorting"}</span>
            <span>
              {job.movesTotal ? `${job.movesDone} / ${job.movesTotal}` : "Planning"}
            </span>
          </div>
          <div className="download-progress-bar">
            {job.movesTotal ? (
              <span
                className="download-progress-fill"
                style={{ width: `${progress}%` }}
              />
            ) : (
              <span className="download-progress-fill indeterminate" />
            )}
          </div>
          <p className="download-progress-note">{job.message}</p>
        </div>
      ) : null}

      {!isRunning && job?.status === "completed" && !error ? (
        <p className="playlist-sort-note">
          {job.request.mode === "restore" ? "Sort undone. " : "Sorted on Spotify. "}
          {job.message}. A backup of the previous order is in Backups.
        </p>
      ) : null}

      {error ? (
        <p className="playlist-sort-error">
          {error}{" "}
          {needsReconnect ? <a href="/api/auth/login">Reconnect Spotify</a> : null}
        </p>
      ) : null}

      {isOpen && !isRunning ? (
        <div className="playlist-sort-dialog">
          <div className="playlist-sort-dialog-header">
            <span className="stat-label">Sort this playlist on Spotify</span>
            <button
              aria-label="Close sort options"
              className="playlist-sort-close"
              onClick={() => setIsOpen(false)}
              type="button"
            >
              <X size={16} />
            </button>
          </div>
          <div className="playlist-sort-controls">
            <label className="sync-mode-control">
              <span className="stat-label">Sort by</span>
              <select
                onChange={(event) => {
                  const key = event.target.value as PlaylistSortKey;
                  setSortKey(key);
                  setDirection(key === "added" || key === "release" ? "desc" : "asc");
                }}
                value={sortKey}
              >
                {playlistSortKeys.map((key) => (
                  <option key={key} value={key}>
                    {playlistSortLabels[key]}
                  </option>
                ))}
              </select>
            </label>
            {playlistSortHasDirection(sortKey) ? (
              <label className="sync-mode-control">
                <span className="stat-label">Order</span>
                <select
                  onChange={(event) =>
                    setDirection(event.target.value === "desc" ? "desc" : "asc")
                  }
                  value={direction}
                >
                  <option value="asc">{directionLabels.asc}</option>
                  <option value="desc">{directionLabels.desc}</option>
                </select>
              </label>
            ) : null}
            {sortKey === "shuffle" ? (
              <button
                className="command secondary compact"
                onClick={() => setSeed(newSeed())}
                type="button"
              >
                <Shuffle size={16} />
                Reshuffle
              </button>
            ) : null}
          </div>
          <div className="playlist-sort-preview">
            <span className="stat-label">New order preview</span>
            <ol>
              {preview.map((track) => (
                <li key={track.position}>
                  <span className="track-title">{track.name}</span>
                  <span className="track-subtitle">
                    {track.artists.join(", ") || "Unknown artist"}
                  </span>
                </li>
              ))}
            </ol>
            {tracks.length > previewLength ? (
              <p className="muted">and {tracks.length - previewLength} more</p>
            ) : null}
          </div>
          <p className="muted playlist-sort-hint">
            TrackKeep saves a backup of the current order first, and tracks keep
            their date added. Large playlists can take a few minutes.
          </p>
          <button
            className="command compact"
            disabled={!tracks.length}
            onClick={() =>
              void startSort({
                direction,
                key: sortKey,
                seed: sortKey === "shuffle" ? seed : undefined
              })
            }
            type="button"
          >
            <ArrowUpDown size={16} />
            Apply to Spotify
          </button>
        </div>
      ) : null}
    </div>
  );
}

function newSeed() {
  return Math.floor(Math.random() * 2 ** 31);
}

function errorText(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong.";
}
