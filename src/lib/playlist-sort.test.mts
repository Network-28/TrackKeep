import assert from "node:assert/strict";
import test from "node:test";
import {
  applyPlaylistMove,
  planPlaylistMoves,
  restoreOrderFromBackup,
  seededShuffle,
  sortPlaylistOrder,
  type SortableTrack
} from "./playlist-sort.ts";

function applyPlan(count: number, targetOrder: number[]) {
  const items = Array.from({ length: count }, (_, index) => index);
  const moves = planPlaylistMoves(targetOrder);

  for (const move of moves) {
    applyPlaylistMove(items, move);
  }

  return { items, moves };
}

test("planned moves turn any order into the target order", () => {
  for (let count = 0; count <= 40; count += 1) {
    for (let seed = 1; seed <= 25; seed += 1) {
      const target = seededShuffle(
        Array.from({ length: count }, (_, index) => index),
        seed * 7919 + count
      );
      const { items } = applyPlan(count, target);

      assert.deepEqual(items, target);
    }
  }
});

test("an unchanged order needs no moves", () => {
  assert.deepEqual(planPlaylistMoves([0, 1, 2, 3, 4]), []);
});

test("moving one track to the end takes a single call", () => {
  const { moves, items } = applyPlan(6, [1, 2, 3, 4, 5, 0]);

  assert.equal(moves.length, 1);
  assert.deepEqual(items, [1, 2, 3, 4, 5, 0]);
});

test("neighbouring tracks that move together share one call", () => {
  const { moves, items } = applyPlan(8, [5, 6, 7, 0, 1, 2, 3, 4]);

  assert.equal(moves.length, 1);
  assert.deepEqual(moves[0], { insertBefore: 0, rangeLength: 3, rangeStart: 5 });
  assert.deepEqual(items, [5, 6, 7, 0, 1, 2, 3, 4]);
});

test("rejects an order that drops or repeats tracks", () => {
  assert.throws(() => planPlaylistMoves([0, 0, 1]));
  assert.throws(() => planPlaylistMoves([0, 3, 1]));
});

test("follows Spotify insert_before semantics for forward moves", () => {
  assert.deepEqual(
    applyPlaylistMove(["A", "B", "C", "D"], {
      insertBefore: 3,
      rangeLength: 1,
      rangeStart: 0
    }),
    ["B", "C", "A", "D"]
  );
  assert.deepEqual(
    applyPlaylistMove(["A", "B", "C", "D"], {
      insertBefore: 0,
      rangeLength: 2,
      rangeStart: 2
    }),
    ["C", "D", "A", "B"]
  );
});

const tracks: SortableTrack[] = [
  {
    addedAt: "2024-03-01T00:00:00Z",
    album: "Blue",
    albumReleaseDate: "2019",
    artists: ["Zed"],
    discNumber: 1,
    durationMs: 200_000,
    name: "track 10",
    trackNumber: 2
  },
  {
    addedAt: "2023-01-01T00:00:00Z",
    album: "Blue",
    albumReleaseDate: "2019",
    artists: ["Zed"],
    discNumber: 1,
    durationMs: 100_000,
    name: "Track 2",
    trackNumber: 1
  },
  {
    album: "Unknown Album",
    artists: [],
    durationMs: 0,
    name: "Unknown track"
  },
  {
    addedAt: "2025-06-01T00:00:00Z",
    album: "apple",
    albumReleaseDate: "2019-05-01",
    artists: ["alpha"],
    discNumber: 1,
    durationMs: 300_000,
    name: "Échelon",
    trackNumber: 1
  }
];

test("sorts by date added both ways with missing dates last", () => {
  assert.deepEqual(sortPlaylistOrder(tracks, { direction: "asc", key: "added" }), [
    1, 0, 3, 2
  ]);
  assert.deepEqual(
    sortPlaylistOrder(tracks, { direction: "desc", key: "added" }),
    [3, 0, 1, 2]
  );
});

test("sorts titles case-insensitively with natural numbers", () => {
  assert.deepEqual(sortPlaylistOrder(tracks, { direction: "asc", key: "title" }), [
    3, 1, 0, 2
  ]);
});

test("artist sort keeps each album in track order", () => {
  assert.deepEqual(
    sortPlaylistOrder(tracks, { direction: "asc", key: "artist" }),
    [3, 1, 0, 2]
  );
  assert.deepEqual(
    sortPlaylistOrder(tracks, { direction: "desc", key: "artist" }),
    [1, 0, 3, 2]
  );
});

test("release date puts a bare year before a full date in that year", () => {
  assert.deepEqual(
    sortPlaylistOrder(tracks, { direction: "asc", key: "release" }),
    [1, 0, 3, 2]
  );
});

test("sorts by duration and reverses the current order", () => {
  assert.deepEqual(
    sortPlaylistOrder(tracks, { direction: "desc", key: "duration" }),
    [3, 0, 1, 2]
  );
  assert.deepEqual(
    sortPlaylistOrder(tracks, { direction: "asc", key: "reverse" }),
    [3, 2, 1, 0]
  );
});

test("shuffle with the same seed gives the same order", () => {
  const first = sortPlaylistOrder(tracks, {
    direction: "asc",
    key: "shuffle",
    seed: 42
  });

  assert.deepEqual(
    sortPlaylistOrder(tracks, { direction: "asc", key: "shuffle", seed: 42 }),
    first
  );
  assert.deepEqual([...first].sort(), [0, 1, 2, 3]);
});

test("restores a backup order, matching duplicates and keeping new tracks last", () => {
  const backup = ["a", "b", "a", "c"];
  const current = ["c", "new", "a", "b", "a"];

  assert.deepEqual(
    restoreOrderFromBackup(current, backup).map((index) => current[index]),
    ["a", "b", "a", "c", "new"]
  );
});
