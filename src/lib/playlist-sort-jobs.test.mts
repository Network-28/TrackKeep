import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { getPlaylistBackupSnapshotDetail } from "./backup-store.ts";
import { closeSpotifyBuDatabase } from "./database.ts";
import { applyPlaylistMove } from "./playlist-sort.ts";
import {
  getPlaylistSortJob,
  startPlaylistSortJob,
  type PlaylistSortJob
} from "./playlist-sort-jobs.ts";
import type { SpotifyTokenSet } from "./spotify.ts";

type FakeItem = { addedAt: string; name: string; uri: string };

const token: SpotifyTokenSet = {
  access_token: "token",
  expires_at: Date.now() + 3_600_000,
  scope: "playlist-modify-public playlist-modify-private",
  token_type: "Bearer"
};

test("sorts a playlist in place on Spotify and keeps a backup of the old order", async (t) => {
  await useTemporaryEnvironment(t);
  const spotify = useFakeSpotify(t, [
    item("Charlie", "2024-01-03"),
    item("alpha", "2024-01-01"),
    item("Bravo", "2024-01-02"),
    item("Delta", "2023-12-31")
  ]);

  const job = await finished(
    startPlaylistSortJob(token, "playlist-1", {
      direction: "asc",
      key: "title",
      mode: "sort"
    })
  );

  assert.equal(job.status, "completed", job.error);
  assert.deepEqual(
    spotify.items.map((entry) => entry.name),
    ["alpha", "Bravo", "Charlie", "Delta"]
  );
  // Moves keep each track's date added, which a full replace would reset.
  assert.equal(spotify.items[0].addedAt, "2024-01-01");
  assert.ok(spotify.moveCount > 0 && spotify.moveCount <= 3);
  assert.equal(job.movesDone, spotify.moveCount);

  const backup = getPlaylistBackupSnapshotDetail(job.backupId ?? "");
  assert.equal(backup?.snapshot.source, "pre-sort");
  assert.deepEqual(
    backup?.snapshot.tracks.map((track) => track.name),
    ["Charlie", "alpha", "Bravo", "Delta"]
  );

  const undo = await finished(
    startPlaylistSortJob(token, "playlist-1", {
      backupId: job.backupId ?? "",
      mode: "restore"
    })
  );

  assert.equal(undo.status, "completed", undo.error);
  assert.deepEqual(
    spotify.items.map((entry) => entry.name),
    ["Charlie", "alpha", "Bravo", "Delta"]
  );
});

test("reports a clear error when Spotify refuses the change", async (t) => {
  await useTemporaryEnvironment(t);
  const spotify = useFakeSpotify(t, [item("b", "2024-01-02"), item("a", "2024-01-01")]);
  spotify.refuseMoves = true;

  const job = await finished(
    startPlaylistSortJob(token, "playlist-1", {
      direction: "asc",
      key: "title",
      mode: "sort"
    })
  );

  assert.equal(job.status, "failed");
  assert.match(job.error ?? "", /own or collaborate/);
});

function item(name: string, addedAt: string): FakeItem {
  return { addedAt, name, uri: `spotify:track:${name.toLowerCase()}` };
}

async function finished(job: PlaylistSortJob) {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const current = getPlaylistSortJob(job.id);

    if (current && current.status !== "running") {
      return current;
    }

    await new Promise((resolve) => setTimeout(resolve, 5));
  }

  throw new Error("Sort job did not finish.");
}

function useFakeSpotify(t: TestContext, initialItems: FakeItem[]) {
  const state = {
    items: [...initialItems],
    moveCount: 0,
    refuseMoves: false,
    snapshot: 1
  };
  const originalFetch = globalThis.fetch;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const json = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), {
        headers: { "Content-Type": "application/json" },
        status
      });

    if (init?.method === "PUT" && url.pathname.endsWith("/items")) {
      if (state.refuseMoves) {
        return json({ error: { message: "Forbidden" } }, 403);
      }

      const body = JSON.parse(String(init.body)) as {
        insert_before: number;
        range_length: number;
        range_start: number;
        snapshot_id?: string;
      };

      assert.equal(body.snapshot_id, `snap-${state.snapshot}`);
      applyPlaylistMove(state.items, {
        insertBefore: body.insert_before,
        rangeLength: body.range_length,
        rangeStart: body.range_start
      });
      state.moveCount += 1;
      state.snapshot += 1;

      return json({ snapshot_id: `snap-${state.snapshot}` });
    }

    if (url.pathname.endsWith("/items")) {
      return json({
        items: state.items.map((entry) => ({
          added_at: entry.addedAt,
          item: { name: entry.name, type: "track", uri: entry.uri }
        })),
        next: null
      });
    }

    if (url.pathname.startsWith("/v1/playlists/")) {
      return json({
        collaborative: false,
        id: "playlist-1",
        items: { total: state.items.length },
        name: "Test playlist",
        owner: { display_name: "Steve", id: "steve" },
        snapshot_id: `snap-${state.snapshot}`
      });
    }

    return json({ error: { message: `Unexpected ${url.pathname}` } }, 404);
  }) as typeof fetch;

  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  return state;
}

async function useTemporaryEnvironment(t: TestContext) {
  const tempRoot = await mkdtemp(path.join(tmpdir(), "trackkeep-sort-"));
  const previousDatabasePath = process.env.TRACKKEEP_DATABASE_PATH;
  const previousConfigDir = process.env.TRACKKEEP_CONFIG_DIR;

  closeSpotifyBuDatabase();
  process.env.TRACKKEEP_DATABASE_PATH = path.join(tempRoot, "backups.sqlite");
  process.env.TRACKKEEP_CONFIG_DIR = tempRoot;

  t.after(async () => {
    closeSpotifyBuDatabase();
    restoreEnv("TRACKKEEP_DATABASE_PATH", previousDatabasePath);
    restoreEnv("TRACKKEEP_CONFIG_DIR", previousConfigDir);
    await rm(tempRoot, { force: true, recursive: true });
  });
}

function restoreEnv(name: string, value: string | undefined) {
  if (typeof value === "string") {
    process.env[name] = value;
  } else {
    delete process.env[name];
  }
}
