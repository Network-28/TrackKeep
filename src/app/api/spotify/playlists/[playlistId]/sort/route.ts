import { NextResponse } from "next/server";
import { isPlaylistSortKey } from "@/lib/playlist-sort";
import {
  startPlaylistSortJob,
  type PlaylistSortRequest
} from "@/lib/playlist-sort-jobs";
import { getSpotifySession, withSessionCookie } from "@/lib/server-session";
import {
  getCurrentUser,
  getPlaylist,
  isLikedSongsPlaylistId,
  refreshAccessToken,
  spotifyTokenCanModifyPlaylists
} from "@/lib/spotify";

type RouteContext = {
  params: Promise<{ playlistId: string }> | { playlistId: string };
};

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// A sort keeps using the token it started with, so start it with at least
// this much time left on the token.
const minimumTokenLifetimeMs = 30 * 60 * 1000;

export async function POST(request: Request, context: RouteContext) {
  let session = await getSpotifySession();

  if (!session.ok) {
    return withSessionCookie(
      NextResponse.json({ error: session.message }, { status: session.status }),
      session,
      request
    );
  }

  const respond = (body: unknown, status = 200) =>
    withSessionCookie(
      NextResponse.json(body, {
        headers: { "Cache-Control": "no-store" },
        status
      }),
      session,
      request
    );

  const sortRequest = parseSortRequest(await request.json().catch(() => null));

  if (!sortRequest) {
    return respond({ error: "Choose how to sort the playlist." }, 400);
  }

  if (!spotifyTokenCanModifyPlaylists(session.token)) {
    return respond(
      {
        error:
          "TrackKeep needs permission to edit your Spotify playlists. Disconnect and reconnect Spotify, then try again.",
        reconnectRequired: true
      },
      403
    );
  }

  try {
    if (session.token.expires_at - Date.now() < minimumTokenLifetimeMs) {
      session = {
        ok: true,
        refreshed: true,
        token: await refreshAccessToken(session.token)
      };
    }

    const { playlistId } = await context.params;

    if (isLikedSongsPlaylistId(playlistId)) {
      return respond(
        { error: "Spotify doesn't let apps reorder Liked Songs." },
        400
      );
    }

    const [playlist, user] = await Promise.all([
      getPlaylist(session.token, playlistId),
      getCurrentUser(session.token)
    ]);

    if (playlist.ownerId !== user.id && !playlist.collaborative) {
      return respond(
        {
          error:
            "Spotify only lets you reorder playlists you own or collaborate on."
        },
        403
      );
    }

    const job = startPlaylistSortJob(session.token, playlistId, sortRequest);

    return respond({ job }, 202);
  } catch (error) {
    return respond(
      {
        error:
          error instanceof Error
            ? error.message
            : "TrackKeep could not start sorting the playlist."
      },
      400
    );
  }
}

function parseSortRequest(body: unknown): PlaylistSortRequest | null {
  if (!body || typeof body !== "object") {
    return null;
  }

  const value = body as Record<string, unknown>;

  if (typeof value.restoreBackupId === "string" && value.restoreBackupId) {
    return { backupId: value.restoreBackupId, mode: "restore" };
  }

  if (!isPlaylistSortKey(value.key)) {
    return null;
  }

  return {
    direction: value.direction === "desc" ? "desc" : "asc",
    key: value.key,
    mode: "sort",
    seed:
      typeof value.seed === "number" && Number.isFinite(value.seed)
        ? Math.trunc(value.seed)
        : undefined
  };
}
