"use client";

import { XCircle } from "lucide-react";

export type PlaylistExportSummary = {
  archiveName: string;
  archiveSize: number;
  fileCount: number;
  missingCount: number;
  trackCount: number;
};

export type PlaylistExportProgress = {
  bytesSent: number;
  currentTrack?: string;
  error?: string;
  fileCount: number;
  filesSent: number;
  status: "preparing" | "streaming" | "completed" | "cancelled" | "failed";
  totalBytes: number;
};

export type PlaylistExportProgressResponse = {
  progress: PlaylistExportProgress;
};

export type PlaylistExportState = PlaylistExportSummary & {
  id: string;
  notStarted?: boolean;
  progress: PlaylistExportProgress | null;
  startedAt: number;
};

const numberFormatter = new Intl.NumberFormat("en-US");

export const playlistExportStartTimeoutMs = 60_000;

export function createPlaylistExportId() {
  const bytes = new Uint8Array(16);

  crypto.getRandomValues(bytes);

  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function isPlaylistExportFinished(exportState: PlaylistExportState) {
  return (
    exportState.notStarted === true ||
    exportState.progress?.status === "completed" ||
    exportState.progress?.status === "cancelled" ||
    exportState.progress?.status === "failed"
  );
}

export function PlaylistExportProgressCard({
  exportState,
  onDismiss
}: {
  exportState: PlaylistExportState;
  onDismiss: () => void;
}) {
  const progress = exportState.progress;
  const status = exportState.notStarted
    ? "not-started"
    : (progress?.status ?? "waiting");
  const totalBytes = progress?.totalBytes || exportState.archiveSize;
  const bytesSent = progress?.bytesSent ?? 0;
  const fileCount = progress?.fileCount || exportState.fileCount;
  const filesSent = progress?.filesSent ?? 0;
  const percent =
    status === "completed"
      ? 100
      : totalBytes
        ? Math.min(100, Math.floor((bytesSent / totalBytes) * 100))
        : 0;
  const isIndeterminate = status === "waiting" || status === "preparing";
  const isFinished =
    status === "completed" ||
    status === "cancelled" ||
    status === "failed" ||
    status === "not-started";
  const heading =
    status === "waiting"
      ? "Starting download"
      : status === "preparing"
        ? "Gathering tracks"
        : status === "streaming"
          ? "Exporting zip"
          : status === "completed"
            ? "Export finished"
            : status === "cancelled"
              ? "Download cancelled"
              : status === "failed"
                ? "Export failed"
                : "Download didn't start";
  const note =
    status === "waiting" || status === "preparing"
      ? "Looking up the playlist's files. Your browser's download starts in a moment."
      : status === "streaming"
        ? progress?.currentTrack
          ? `Adding ${progress.currentTrack}`
          : "Finishing the zip"
        : status === "completed"
          ? `All ${numberFormatter.format(
              fileCount
            )} tracks were sent. Check your browser's downloads for "${exportState.archiveName}".`
          : status === "cancelled"
            ? "The download was stopped before it finished. Nothing was left on the server."
            : status === "failed"
              ? (progress?.error ?? "The export stopped unexpectedly.")
              : "The browser never requested the zip. Check whether it blocked the download, then try again.";
  const missing = exportState.missingCount
    ? `${numberFormatter.format(
        exportState.missingCount
      )} tracks aren't in the library and are listed in "Missing tracks.txt" inside the zip.`
    : null;

  return (
    <div
      aria-live="polite"
      className={`download-progress playlist-export-progress ${
        status === "failed" || status === "not-started" ? "failed" : ""
      }`}
      role="status"
    >
      <div className="download-progress-meta">
        <span>
          {heading}: {exportState.archiveName}
        </span>
        <span className="playlist-export-progress-counts">
          {`${numberFormatter.format(filesSent)}/${numberFormatter.format(
            fileCount
          )} tracks · ${formatByteSize(bytesSent)} of ${formatByteSize(
            totalBytes
          )} (${percent}%)`}
          {isFinished ? (
            <button
              aria-label="Dismiss export progress"
              className="playlist-export-dismiss"
              onClick={onDismiss}
              type="button"
            >
              <XCircle size={16} />
            </button>
          ) : null}
        </span>
      </div>
      <div
        aria-label="Playlist export progress"
        aria-valuemax={100}
        aria-valuemin={0}
        aria-valuenow={isIndeterminate ? undefined : percent}
        className="download-progress-bar"
        role="progressbar"
      >
        <span
          className={`download-progress-fill ${
            isIndeterminate ? "indeterminate" : ""
          }`}
          style={isIndeterminate ? undefined : { width: `${percent}%` }}
        />
      </div>
      <p className="download-progress-note">{note}</p>
      {missing ? <p className="download-progress-note">{missing}</p> : null}
    </div>
  );
}

function formatByteSize(bytes: number) {
  const units = ["bytes", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let unit = 0;

  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }

  return `${value.toFixed(unit === 0 || value >= 100 ? 0 : 1)} ${units[unit]}`;
}
