// Pure helpers for sorting a Spotify playlist and planning the moves that
// rearrange it in place. Shared by the server job and the browser preview, so
// this module must not import anything server-only.

export const playlistSortKeys = [
  "added",
  "title",
  "artist",
  "album",
  "release",
  "duration",
  "shuffle",
  "reverse"
] as const;

export type PlaylistSortKey = (typeof playlistSortKeys)[number];

export type PlaylistSortDirection = "asc" | "desc";

export type PlaylistSortOptions = {
  direction: PlaylistSortDirection;
  key: PlaylistSortKey;
  // Shuffle uses a seeded generator so the preview and the applied order
  // match for the same track list.
  seed?: number;
};

// The fields sorting reads. BackupTrack satisfies this shape.
export type SortableTrack = {
  addedAt?: string;
  album?: string;
  artists?: string[];
  discNumber?: number;
  durationMs?: number;
  albumReleaseDate?: string;
  name?: string;
  trackNumber?: number;
};

export type PlaylistMove = {
  insertBefore: number;
  rangeLength: number;
  rangeStart: number;
};

export const playlistSortLabels: Record<PlaylistSortKey, string> = {
  added: "Date added",
  album: "Album",
  artist: "Artist",
  duration: "Duration",
  release: "Release date",
  reverse: "Reverse current order",
  shuffle: "Shuffle",
  title: "Title"
};

export function isPlaylistSortKey(value: unknown): value is PlaylistSortKey {
  return (
    typeof value === "string" &&
    (playlistSortKeys as readonly string[]).includes(value)
  );
}

export function playlistSortHasDirection(key: PlaylistSortKey) {
  return key !== "shuffle" && key !== "reverse";
}

export function playlistSortDirectionLabels(key: PlaylistSortKey) {
  switch (key) {
    case "added":
    case "release":
      return { asc: "Oldest first", desc: "Newest first" };
    case "duration":
      return { asc: "Shortest first", desc: "Longest first" };
    default:
      return { asc: "A to Z", desc: "Z to A" };
  }
}

const collator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base"
});

type SortValue = number | string | undefined;

// Returns the new order as indexes into `tracks`.
export function sortPlaylistOrder(
  tracks: SortableTrack[],
  options: PlaylistSortOptions
): number[] {
  const indexes = tracks.map((_, index) => index);

  if (options.key === "reverse") {
    return indexes.reverse();
  }

  if (options.key === "shuffle") {
    return seededShuffle(indexes, options.seed ?? Date.now());
  }

  const sign = options.direction === "desc" ? -1 : 1;
  const keysFor = sortValueReader(options.key);
  const keys = tracks.map(keysFor);

  return indexes.sort((left, right) => {
    const leftKeys = keys[left];
    const rightKeys = keys[right];

    for (let level = 0; level < leftKeys.length; level += 1) {
      const result = compareSortValues(
        leftKeys[level],
        rightKeys[level],
        // Only the main key follows the chosen direction. Tie-breakers such
        // as track number always run in natural album order.
        level === 0 ? sign : 1
      );

      if (result) {
        return result;
      }
    }

    return left - right;
  });
}

function sortValueReader(key: PlaylistSortKey) {
  const albumOrder = (track: SortableTrack): SortValue[] => [
    text(track.album),
    track.discNumber ?? 1,
    track.trackNumber
  ];

  switch (key) {
    case "added":
      return (track: SortableTrack): SortValue[] => [timestamp(track.addedAt)];
    case "title":
      return (track: SortableTrack): SortValue[] => [
        text(track.name),
        text(track.artists?.[0])
      ];
    case "artist":
      return (track: SortableTrack): SortValue[] => [
        text(track.artists?.[0]),
        releaseDate(track.albumReleaseDate),
        ...albumOrder(track)
      ];
    case "album":
      return (track: SortableTrack): SortValue[] => [
        text(track.album),
        text(track.artists?.[0]),
        track.discNumber ?? 1,
        track.trackNumber
      ];
    case "release":
      return (track: SortableTrack): SortValue[] => [
        releaseDate(track.albumReleaseDate),
        ...albumOrder(track)
      ];
    case "duration":
      return (track: SortableTrack): SortValue[] => [
        track.durationMs || undefined
      ];
    default:
      return (): SortValue[] => [];
  }
}

// Missing values always sort last, whichever direction is chosen.
function compareSortValues(left: SortValue, right: SortValue, sign: number) {
  if (left === undefined || right === undefined) {
    if (left === right) {
      return 0;
    }

    return left === undefined ? 1 : -1;
  }

  if (typeof left === "number" && typeof right === "number") {
    return (left - right) * sign;
  }

  return collator.compare(String(left), String(right)) * sign;
}

function text(value: string | undefined) {
  const trimmed = value?.trim();

  return trimmed && !/^unknown (track|artist|album)$/i.test(trimmed)
    ? trimmed
    : undefined;
}

function timestamp(value: string | undefined) {
  if (!value) {
    return undefined;
  }

  const time = Date.parse(value);

  return Number.isFinite(time) && time > 0 ? time : undefined;
}

// Spotify release dates come as YYYY, YYYY-MM or YYYY-MM-DD. Padding them to
// a full date keeps "2019" before "2019-05-01".
function releaseDate(value: string | undefined) {
  if (!value || !/^\d{4}(-\d{2}){0,2}$/.test(value)) {
    return undefined;
  }

  const [year, month = "01", day = "01"] = value.split("-");

  return `${year}-${month}-${day}`;
}

export function seededShuffle<T>(values: T[], seed: number) {
  const result = [...values];
  const random = mulberry32(seed);

  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));

    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }

  return result;
}

function mulberry32(seed: number) {
  let state = seed >>> 0;

  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);

    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

// Plans Spotify reorder calls that turn the current order (0..n-1) into
// `targetOrder`, a permutation of the current indexes. Tracks on the longest
// run that is already in the right relative order stay put, and neighbouring
// tracks that move to the same place go in one call. Each move uses Spotify's
// semantics: positions refer to the playlist as it is before that move.
export function planPlaylistMoves(targetOrder: number[]): PlaylistMove[] {
  const count = targetOrder.length;
  assertPermutation(targetOrder);

  // rankOf[item] = where the item belongs in the final order.
  const rankOf = new Array<number>(count);
  targetOrder.forEach((item, rank) => {
    rankOf[item] = rank;
  });

  const kept = longestIncreasingSubsequence(
    Array.from({ length: count }, (_, item) => rankOf[item])
  );
  const keptItems = new Set(kept);
  const current = Array.from({ length: count }, (_, item) => item);
  const moves: PlaylistMove[] = [];
  let rank = 0;

  while (rank < count) {
    const item = targetOrder[rank];

    if (keptItems.has(item)) {
      rank += 1;
      continue;
    }

    const rangeStart = current.indexOf(item);
    let rangeLength = 1;

    while (
      rank + rangeLength < count &&
      !keptItems.has(targetOrder[rank + rangeLength]) &&
      current[rangeStart + rangeLength] === targetOrder[rank + rangeLength]
    ) {
      rangeLength += 1;
    }

    const insertBefore =
      rank === 0 ? 0 : current.indexOf(targetOrder[rank - 1]) + 1;

    if (insertBefore !== rangeStart && insertBefore !== rangeStart + rangeLength) {
      moves.push({ insertBefore, rangeLength, rangeStart });
      applyPlaylistMove(current, { insertBefore, rangeLength, rangeStart });
    }

    for (let offset = 0; offset < rangeLength; offset += 1) {
      keptItems.add(targetOrder[rank + offset]);
    }

    rank += rangeLength;
  }

  return moves;
}

export function applyPlaylistMove<T>(items: T[], move: PlaylistMove) {
  const moved = items.splice(move.rangeStart, move.rangeLength);
  const insertAt =
    move.insertBefore > move.rangeStart
      ? move.insertBefore - move.rangeLength
      : move.insertBefore;

  items.splice(insertAt, 0, ...moved);

  return items;
}

function assertPermutation(order: number[]) {
  const seen = new Set<number>();

  for (const value of order) {
    if (
      !Number.isInteger(value) ||
      value < 0 ||
      value >= order.length ||
      seen.has(value)
    ) {
      throw new Error("The new playlist order must contain every track once.");
    }

    seen.add(value);
  }
}

// Returns the items (indexes into `values`) on one longest strictly
// increasing subsequence.
function longestIncreasingSubsequence(values: number[]) {
  const tails: number[] = [];
  const previous = new Array<number>(values.length).fill(-1);

  values.forEach((value, index) => {
    let low = 0;
    let high = tails.length;

    while (low < high) {
      const middle = (low + high) >> 1;

      if (values[tails[middle]] < value) {
        low = middle + 1;
      } else {
        high = middle;
      }
    }

    previous[index] = low > 0 ? tails[low - 1] : -1;
    tails[low] = index;
  });

  const result: number[] = [];
  let index = tails.length ? tails[tails.length - 1] : -1;

  while (index !== -1) {
    result.push(index);
    index = previous[index];
  }

  return result.reverse();
}

// Builds the order that puts the playlist back the way a backup had it.
// Tracks are matched by Spotify URI, so duplicates pair up in order. Tracks
// added since the backup keep their relative order at the end.
export function restoreOrderFromBackup(
  currentUris: Array<string | undefined>,
  backupUris: Array<string | undefined>
) {
  const backupPositions = new Map<string, number[]>();

  backupUris.forEach((uri, position) => {
    if (!uri) {
      return;
    }

    const positions = backupPositions.get(uri) ?? [];
    positions.push(position);
    backupPositions.set(uri, positions);
  });

  const ranks = currentUris.map((uri) => {
    const position = uri ? backupPositions.get(uri)?.shift() : undefined;

    return position ?? Number.POSITIVE_INFINITY;
  });

  return currentUris
    .map((_, index) => index)
    .sort((left, right) => {
      const result = ranks[left] - ranks[right];

      return Number.isNaN(result) || result === 0 ? left - right : result;
    });
}
