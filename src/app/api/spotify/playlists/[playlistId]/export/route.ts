import { NextResponse } from "next/server";
import { appendDiagnosticLog, diagnosticError } from "@/lib/diagnostics";
import {
  contentDispositionAttachment,
  planPlaylistExport,
  summarizePlaylistExport
} from "@/lib/playlist-export";
import {
  isValidPlaylistExportId,
  startPlaylistExportProgress,
  updatePlaylistExportProgress
} from "@/lib/playlist-export-progress";
import { getSpotifySession, withSessionCookie } from "@/lib/server-session";
import { getPlaylist, getPlaylistTracks } from "@/lib/spotify";
import { createZipStream } from "@/lib/zip-stream";

type RouteContext = {
  params: Promise<{ playlistId: string }> | { playlistId: string };
};

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 900;

// GET ?summary=1 returns what the archive will contain as JSON.
// GET without it streams the archive. The zip is assembled on the fly from
// the library files, so no archive is ever written to the server's disk and
// there is nothing to clean up after the download finishes or is cancelled.
// Library files are only opened for reading.
// An optional ?exportId= lets the page poll /api/playlist-exports/[exportId]
// for progress while the browser downloads the zip.
export async function GET(request: Request, context: RouteContext) {
  const session = await getSpotifySession();

  if (!session.ok) {
    return withSessionCookie(
      NextResponse.json({ error: session.message }, { status: session.status }),
      session,
      request
    );
  }

  const { playlistId } = await context.params;
  const searchParams = new URL(request.url).searchParams;
  const summaryOnly = searchParams.get("summary") === "1";
  const requestedExportId = searchParams.get("exportId");
  const exportId =
    !summaryOnly && isValidPlaylistExportId(requestedExportId)
      ? requestedExportId
      : null;

  if (exportId) {
    startPlaylistExportProgress(exportId, playlistId);
  }

  try {
    const [playlist, tracks] = await Promise.all([
      getPlaylist(session.token, playlistId),
      getPlaylistTracks(session.token, playlistId)
    ]);
    const plan = await planPlaylistExport(playlist, tracks);

    if (summaryOnly) {
      return withSessionCookie(
        NextResponse.json(
          { export: summarizePlaylistExport(plan, tracks.length) },
          { headers: { "Cache-Control": "no-store" } }
        ),
        session,
        request
      );
    }

    if (!plan.files.length) {
      throw new Error(
        "None of this playlist's tracks are in the music library yet."
      );
    }

    const trackLabels = plan.files.map(
      (file) =>
        `${file.track.artists.filter(Boolean).join(", ") || "Unknown artist"} - ${
          file.track.name
        }`
    );
    const { size, stream } = createZipStream(
      plan.entries,
      exportId
        ? {
            onCancel: () =>
              updatePlaylistExportProgress(exportId, { status: "cancelled" }),
            onComplete: () =>
              updatePlaylistExportProgress(exportId, {
                bytesSent: plan.archiveSize,
                currentTrack: undefined,
                filesSent: plan.files.length,
                status: "completed"
              }),
            onError: (error) =>
              updatePlaylistExportProgress(exportId, {
                error:
                  error instanceof Error
                    ? error.message
                    : "The export stopped unexpectedly.",
                status: "failed"
              }),
            onProgress: ({ bytesWritten, currentEntryIndex, entriesWritten }) =>
              updatePlaylistExportProgress(exportId, {
                bytesSent: bytesWritten,
                currentTrack:
                  currentEntryIndex === null
                    ? undefined
                    : trackLabels[currentEntryIndex],
                filesSent: Math.min(entriesWritten, plan.files.length)
              })
          }
        : {}
    );

    if (exportId) {
      updatePlaylistExportProgress(exportId, {
        fileCount: plan.files.length,
        status: "streaming",
        totalBytes: size
      });
    }

    await appendDiagnosticLog("spotify.playlist_export.started", {
      archiveSize: size,
      fileCount: plan.files.length,
      missingCount: plan.missing.length,
      playlistId
    });

    return withSessionCookie(
      new NextResponse(stream, {
        headers: {
          "Cache-Control": "no-store",
          "Content-Disposition": contentDispositionAttachment(plan.archiveName),
          "Content-Length": String(size),
          "Content-Type": "application/zip",
          "X-Accel-Buffering": "no"
        }
      }),
      session,
      request
    );
  } catch (error) {
    if (exportId) {
      updatePlaylistExportProgress(exportId, {
        error:
          error instanceof Error
            ? error.message
            : "TrackKeep could not export the playlist.",
        status: "failed"
      });
    }

    await appendDiagnosticLog("spotify.playlist_export.route_failed", {
      error: diagnosticError(error),
      playlistId,
      route: "/api/spotify/playlists/[playlistId]/export"
    });

    return withSessionCookie(
      NextResponse.json(
        {
          error:
            error instanceof Error
              ? error.message
              : "TrackKeep could not export the playlist."
        },
        { status: 400 }
      ),
      session,
      request
    );
  }
}
