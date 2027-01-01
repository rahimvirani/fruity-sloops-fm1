# Release notes

What each version of Fruity Sloops adds and fixes, the newest first. The number goes up by one with every merge to `main`
([how we number](docs/UPDATING.md)). **None of these has been released yet:** they ran on an emulated FM-1, not on a real one.

## Next

## Version 3 (2027-01-01), based on SLOOP 3.4.7

### New

- Release notes for every version, on this page. A new version can't be made without them.

## Version 2 (2027-01-01), based on SLOOP 3.4.7

### New

- **App: a project for FL Studio Mobile.** In Export, FL Studio > FL Studio Mobile: a zip with the tempo set and each stem on
  its own track from bar 1, and the notes as a MIDI file beside it. Checked in Honeydew, not yet tried in FL Studio Mobile.

### Fixed

- App: of two backups made within the same second, the older one could be shown as the latest. Both were always kept.

## Version 1 (2026-12-31), based on SLOOP 3.4.7

Everything since the fork from SLOOP 3.

### New on the FM-1

- **Chord buttons after CoralFlower:** 6th, 7th and 9th, major and minor, sus2 and sus4, in two key layouts (TOP and SIDE),
  with LOCK, HOLD, automatic or fixed inversions, and a bass note. The settings are saved with the project.
- **Projects open both ways:** SLOOP 3's open here, and ours open in SLOOP 3, without the new chord buttons.
- **A Playlist in place of the song list:** a lane for each track, a clip for each section. Insert, split, duplicate and
  delete sections, switch single clips off, undo and redo.
- **Every screen redrawn:** main screen, drum grid, piano roll, mixer and all the others. SLOOP's six colour themes are still
  there, and its pages, buttons and knobs are where they were.
- **Mixer meters** for each track and the output, and a CLIP warning.
- **Automatic fills** every 2, 4 or 8 bars.
- **Ghost hits** on the drum grid, added with one gesture and drawn smaller.
- **Samples can be read back** over USB, so they can be backed up.
- **SLOOP 3.4.6 and 3.4.7, all of it:** a mute ends with its pattern (MUTE HOLD keeps it), REC goes on when the track
  changes, a MIDI channel for each track, louder KEYS, a quieter output when the battery is under 10 %, and SONG shown while
  stopped.
- Our own start picture, and our version number in the menu beside SLOOP's.

### New: the phone app, for iPhone and Android

- **Backs up by itself:** projects, your sounds, FM patches, drum kits and samples. Every version is kept, and can be put back.
- **Exports** the song or its stems as 24-bit WAV, the whole song as MIDI, or a zip of stems, MIDI and tempo for FL Studio.
  The last echoes ring out, and the stems add up to the song.
- **Samples:** record or import, trim, slice, keep a library, and swap the FM-1's four slots. A project gets its own samples
  back when you open it, and takes them along when you share it.
- Says when the app or the FM-1 needs an update. It never uses the internet.

### New around it

- An installer page with a full backup first, the FM-1 and the app to try in a browser, and a one-page cheat sheet. They go
  online with the first release.
- SLOOP's guide, with the chords and the Playlist added.

### Fixed

- FM-1: late sound with no USB cable in. Found on the emulated FM-1, in SLOOP 3.4.5 too; to be confirmed on a real one.
- FM-1: a setting changed in the menu was lost if the power went off soon after. It is now saved as the menu closes.
- App: a damaged sample could freeze or stop it. It is now refused.
- App: samples that came with a project file were not put with a project it already knew.
- App: the names of a project's sounds were kept with its first backup only.
- App: stems were not all the same length.
- iPhone: the app stood still while it wrote a large WAV.
- Android: an FM-1 plugged in before the app was opened, or plugged in again, was not always found.
- Android: a loose cable, or an FM-1 that could not be opened yet, could close the app.
- Installer: when the FM-1 stopped answering, the page stayed at the same percentage. It now says so, finds the FM-1 again and
  lets you install again.

### Taken out

- The built-in BREAK loop and its three sounds (BREAK 16, CHOP 8, REVERSE), to make room for the rest. A SLOOP 3 track that
  used them stays silent until you choose a sample.
