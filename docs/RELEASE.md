# Releasing Fruity Sloops

Nothing has been released. This is what has to be true first, and how it is then done.

The version is one number, one up with each merge to `main` ([how we number](UPDATING.md)). A few testers get one first,
as a pre-release; the first public release is whichever number is ready then.

## 1. Try it on a real FM-1

Everything so far ran on an emulated FM-1. Do these in order, and stop at the first one that fails.

On the emulated FM-1, both chips, the whole way in and out has been done with the real programs
(`tools/dev/install-test.mjs`, see [EMULATOR.md](EMULATOR.md)): factory firmware, m-bootloader, our installer page, the
power or the cable lost on the way, back to the factory firmware. What that can't show: M-Flasher itself, the real chip's
ROM, and how a real UC25HQ80 behaves.

**Before writing anything**

- [ ] Read the flash chip's ID (M-Flasher shows it): older `0x856014` (P25Q80) or newer `0xB36014` (UC25HQ80)
- [ ] Save a full 1 MB backup with M-Flasher, copy it to a second place, and check that a second backup is the same file
- [ ] Put that backup back once, and see the FM-1 start as before. This proves the way out before you need it

**Install**

- [ ] Older chip: m-bootloader, then our installer page
- [ ] Newer chip: **not** with m-bootloader until its author says it is safe there. One such unit did not start after an
      earlier version. First find a way that keeps the FM-1's own bootloader (see [the backlog](BACKLOG.md))
- [ ] The installer page: backup, install, restart, the start picture
- [ ] Leave again: install SLOOP 3 over it, then put M-VAVE's firmware back from the backup

**Play it for an hour**

- [ ] Sound on all five tracks, no crackles; HOME's CPU, PEAK and LATE with a full song and effects
- [ ] USB unplugged while playing: no drop-outs
- [ ] Every button, knob, key and light; the screen's colours and speed
- [ ] A colour changed in the menu, the menu closed, PROJECT SAVED (AUTO) read, power off, on: still there
- [ ] Chords, with LOCK and HOLD; the Playlist, with undo; drum grid; piano roll; mixer
- [ ] Save, power off, power on: all there. Pull the power while it saves: the last save is there
- [ ] OCT- at power-on: RESCUE
- [ ] A SLOOP 3 project opens here, and one of ours opens in SLOOP 3
- [ ] Two hours on battery, playing

**The phone apps, with the real FM-1**

- [ ] iPhone: connects, backs up, opens an older backup, all five exports, record and send a sample
- [ ] Android: the same
- [ ] A WAV export beside a recording of the FM-1's USB audio
- [ ] The FL Studio zip opened in FL Studio
- [ ] The FL Studio Mobile zip imported in FL Studio Mobile: it opens, the tempo is right, every stem on its track from bar 1, all
      in time to the end; then take "not yet tried" off the app (`phone/www/app.js`) and the README

**Both chips** need the whole list. One person rarely has both: ask for a tester with the other one, who has a backup.

## 2. Decide

- [x] The final name: **Fruity Sloops** (2026-12-30)
- [ ] SLOOP's author knows about the fork and is happy with how it is credited. The App Store also needs their written
      permission, since Apple's terms and GPL-3.0 do not fit together
- [ ] Where every sound comes from ([credits](../assets/CREDITS-SAMPLES.txt)), confirmed by the maker for the hub's card

## 3. Make the release

1. Is there a newer SLOOP 3? If so, take it in first ([UPDATING.md](UPDATING.md)).
2. `"released": true` in `web/brand.json`, then `python3 tools/bump.py`: the release has its own number. The yellow
   "test build" bar goes away. For the first public one, take "Public beta" and "is a beta" off the installer page too
   (`web/installer.tmpl.html`, English and French).
3. The README and `docs/GUIDE.md`: the "In development" and "Not released yet" boxes out, the install and editor links in.
4. Build everything: `sh fw/build.sh`. It runs the installer's and the editor's tests too.
5. All of GitHub's checks green on `main`: tests, iPhone app, Android app.
6. A release on GitHub, its tag the number (`v12`), marked **pre-release** when it is for the testers, with `installer-fm1.html`, `fw.area`, `editor.html`, the signed Android
   APK and their SHA-256 sums. Notes: `python3 tools/bump.py --notes 12 7` prints them all since version 7, the last one
   released (0 for the first release). The first one starts with the summary below.
7. Settings > Pages > Source: **GitHub Actions**, not "Deploy from a branch": the pages are built, not kept in the repository.
8. Actions > **Web site** > Run workflow. It refuses while `released` is false.
9. Open the three pages on another computer, and install from the public page once.

The Android APK needs a signing key that is kept for good: an update signed with another key does not install. Make it
once, keep it in two places, and never put it in this repository:

```sh
keytool -genkeypair -keystore ~/fruity.jks -alias fruity -keyalg RSA -keysize 4096 -validity 20000    # once
cd phone/android && FS_KEYSTORE=~/fruity.jks FS_KEYSTORE_PASSWORD=... ./gradlew assembleRelease
```

`fmhub.json` is the card for [The Firmware Hub](https://thefirmwarehub.com). It does nothing until the firmware is
submitted there. It still lacks `sounds` and `verify`.

## 4. The first release's summary (draft)

It goes above the notes from [CHANGELOG.md](../CHANGELOG.md).

> **Fruity Sloops** *(number)*
>
> A fork of SLOOP 3, built on its version 3.4.7, for the M-VAVE FM-1. Back up your FM-1 first: the installer does it with you.
>
> **On the FM-1**
> - Chord buttons, after CoralFlower: 6th, 7th, 9th, sus2 and sus4, with LOCK, HOLD, inversions and a bass note
> - A Playlist in place of the song list: insert, split, duplicate, delete and switch off clips, with undo
> - Redrawn screens: drum grid, piano roll, mixer with meters. SLOOP's colour themes are still there
> - The menu's settings are kept as you close it
> - Automatic fills, ghost hits, and your samples can be read back
>
> **With a phone** (iPhone and Android)
> - Backs up your projects and sounds by itself
> - Exports the song or its stems as WAV, the notes as MIDI, or a zip for FL Studio
> - Makes a project for FL Studio Mobile, the tempo set and each stem on its track *(only if it opened there: see the test list)*
> - Records, trims and slices samples, and puts them on the FM-1
>
> **Taken out:** the built-in BREAK loop and its three sounds. A track that used them stays silent until you choose a sample.
>
> **Tested on:** *(older chip / newer chip: fill in what was really tested)*
>
> Built on SLOOP 3 by isod89, with chords after CoralFlower by ficusficusov. Please report problems here, not to them.
