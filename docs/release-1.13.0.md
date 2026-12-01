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
- **A cleaner main screen.** The colors and features are the same, with less
  on screen at once. Backup Sources is one status line, with the scan, index
  and folder cards a click away under Details. Missing backup actions fold
  into one row until opened, and open on their own when a track's Find Source
  is used or a download is running. Target, Mode and Auto sync sit in one
  menu next to Sync library. Playlists are single rows with one status each,
  and organized tracks show their file path and delete button on hover.
  Backups, Settings and Help are icons in the header, and Disconnect Spotify
  and Sign out are in the account menu. The separate "Album organization
  targets" list is gone, since the track table already flags each track that
  needs organizing and the Organize button handles them all.
- GitHub releases are titled "TrackKeep X.Y.Z", without a "v", like earlier
  releases.

## Verified

- TypeScript check and tests pass in CI on Node 22.
- Sorting was checked against a fake Spotify API: planned moves give the
  target order for many random permutations, dates added are kept, the
  pre-sort backup is saved, and undo restores the earlier order.
- Liked Songs listing, paging and the reconnect message are covered by tests.
- Neither feature has yet been tried against a live Spotify account.
