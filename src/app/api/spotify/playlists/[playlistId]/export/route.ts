import { NextResponse } from "next/server";
import { appendDiagnosticLog, diagnosticError } from "@/lib/diagnostics";
import {
  contentDispositionAttachment,
  planPlaylistExport,
  summarizePlaylistExport
} from "@/lib/playlist-export";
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
  const summaryOnly = new URL(request.url).searchParams.get("summary") === "1";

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

    const { size, stream } = createZipStream(plan.entries);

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
