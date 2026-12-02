# TrackKeep 1.14.0

TrackKeep 1.14.0 can export a playlist's audio files as one zip, ready to
copy to a flash drive or burn to a CD, with a progress bar while it
downloads.

## Added

- **Export a playlist as a zip.** An Export zip button next to Organize
  downloads the playlist's audio files from your music library. Tracks are
  numbered in playlist order (`01 - Artist - Title.mp3`) inside a folder
  named after the playlist, with an `.m3u8` playlist file alongside them.
  Tracks that aren't in the library are left out and listed in
  `Missing tracks.txt` inside the zip.
- **Nothing is left on the server.** The zip is built while it downloads, so
  no archive is ever written to disk, even if the download is cancelled.
  Library files are only read, never moved or deleted.
- **Export progress bar.** While a playlist exports, the page shows how many
  tracks and how much data have been sent, which track is being added, and
  whether the export finished, was cancelled or failed. The browser's own
  download list shows progress too, since the zip size is known up front.
- Archives over 4 GB or with more than 65,535 files use ZIP64, which Windows,
  macOS and Linux all open.

## Fixed

- Organize no longer fails with "No such file or directory" when a playlist
  lists the same track more than once. The file is organized once.
- The Sort button is no longer offered for Liked Songs, which Spotify doesn't
  let apps reorder.

## Changed

- The README features playlist sorting and was refreshed against the current
  app.

## Verified

- TypeScript check and tests pass in CI on Node 22, including new tests for
  the zip writer, export planning and progress tracking.
- Exported zips, including a 4.4 GB ZIP64 archive, open cleanly with `unzip`
  and Python's `zipfile`.
- The zip export and progress bar were tested on the `dev` image before this
  release.
