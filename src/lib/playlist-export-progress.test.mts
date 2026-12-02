import assert from "node:assert/strict";
import test from "node:test";
import {
  getPlaylistExportProgress,
  isValidPlaylistExportId,
  startPlaylistExportProgress,
  updatePlaylistExportProgress
} from "./playlist-export-progress.ts";

test("tracks an export from start to finish and keeps the final state", () => {
  const id = "0123456789abcdef";

  startPlaylistExportProgress(id, "playlist");
  assert.equal(getPlaylistExportProgress(id)?.status, "preparing");

  updatePlaylistExportProgress(id, { fileCount: 3, status: "streaming", totalBytes: 100 });
  updatePlaylistExportProgress(id, { bytesSent: 40, filesSent: 1 });
  assert.deepEqual(
    (({ bytesSent, filesSent, status }) => ({ bytesSent, filesSent, status }))(
      getPlaylistExportProgress(id)!
    ),
    { bytesSent: 40, filesSent: 1, status: "streaming" }
  );

  updatePlaylistExportProgress(id, { status: "cancelled" });
  updatePlaylistExportProgress(id, { bytesSent: 90 });
  assert.equal(getPlaylistExportProgress(id)?.status, "cancelled");
  assert.equal(getPlaylistExportProgress(id)?.bytesSent, 40);
});

test("accepts only simple export ids", () => {
  assert.equal(isValidPlaylistExportId("0123456789abcdef"), true);
  assert.equal(isValidPlaylistExportId("short"), false);
  assert.equal(isValidPlaylistExportId("../../etc/passwd"), false);
  assert.equal(isValidPlaylistExportId(null), false);
  assert.equal(getPlaylistExportProgress("missing-export-id"), null);
});
