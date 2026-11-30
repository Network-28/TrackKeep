# TrackKeep 1.13.0

TrackKeep 1.13.0 can sort your Spotify playlists in place and lists your
Spotify Liked Songs as a playlist, so they can be backed up and mirrored to
Navidrome and Plex like any other playlist.

**Reconnect Spotify after upgrading.** Sorting needs permission to change
your playlists, which earlier versions did not ask for. Until you disconnect
and reconnect Spotify, TrackKeep shows a "Reconnect Spotify" prompt instead
of sorting.

## Added

- **Sort playlists on Spotify.** A Sort button above the track table sorts a
  playlist you own or collaborate on by date added, title, artist (albums kept
  together, in track order), album, release date or duration, in either
  direction, or shuffles or reverses it. A preview shows the first tracks in
  the new order before you apply it.
- Sorting moves tracks in place, so every track keeps its date added. Only
  out-of-place tracks are moved, and progress is shown while the sort runs.
- A backup snapshot is saved before every sort, and the last sort can be
  undone.
- **Liked Songs** is listed first in the playlist rail. It can be opened,
  checked against the music library, downloaded, backed up, and synced to
  Navidrome and Plex like a playlist, and is marked as changed when you like
  or unlike songs. Thanks to @sarumaj for this contribution (#12).

## Changed

- TrackKeep now asks Spotify for the `playlist-modify-public` and
  `playlist-modify-private` scopes, used only to sort playlists when you ask
  it to. It never changes a playlist on its own.
- If Spotify refuses to share Liked Songs, TrackKeep asks you to reconnect
  Spotify instead of showing an error about playlist ownership.
- GitHub releases are titled "TrackKeep X.Y.Z", without a "v", like earlier
  releases.

## Verified

- TypeScript check and tests pass in CI on Node 22.
- Sorting was checked against a fake Spotify API: planned moves give the
  target order for many random permutations, dates added are kept, the
  pre-sort backup is saved, and undo restores the earlier order.
- Liked Songs listing, paging and the reconnect message are covered by tests.
- Neither feature has yet been tried against a live Spotify account.
