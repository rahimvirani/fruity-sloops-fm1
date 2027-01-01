# Fruity Sloops: the backlog

Everything between SLOOP 3.4.5 (where this fork starts) and Fruity Sloops v1, in priority order. Each item was checked
for feasibility on 2026-12-29, with no FM-1 at hand.

**Verdicts**

- **Proven**: the hard part was run, and worked (what was run is said).
- **Feasible**: nothing in the way was found in the code or the measurements; not built yet.
- **Tight**: feasible only if something else gives way (said).
- **Needs hardware**: can be built now, but only a real FM-1 or phone can prove it.

## Rules for every item

1. **Both flash chips.** Every firmware build must work on the older FM-1s (Puya P25Q80, `0x856014`) and the newer ones
   (UCUN UC25HQ80, `0xB36014`, sold since about autumn 2026). `make emu-test` runs on both. **That is not proof for the
   real newer chip**: in the emulator the two differ only in the ID they answer. SLOOP 3 has code for the newer chip, but
   no report of SLOOP 3 running on one was found.
2. **A SLOOP user is at home at once.** Same pages, buttons and knobs. The exceptions agreed: chords, and the Playlist in
   place of the song list.
3. **The look of FL Studio, our own drawings.** No FL Studio logo, icon or artwork is copied.
4. **SLOOP 3 projects still open.**
5. **No public firmware before it has run on real FM-1s.**
6. **App: iPhone first, Android at parity before the public announcement.**

## Looked into

- **Late sound with USB unplugged (fixed 2026-12-30).** In the emulator, SLOOP 3.4.5 lost its sound in places with no
  cable (94 late blocks in 2.5 s; 0 with a cable). With no cable the USB port's hardware answers nothing there, and the
  firmware waited for each answer: 83 % of the CPU. It now asks no more after 3 waits in vain, and tries again four
  times a second (`hal/fm1/usb.c`). `tools/dev/cable-test.mjs` checks it, on both chips. To confirm on a real FM-1:
  whether its port goes silent too. If it answers, nothing changes there.
- **Buttons held took 2.5 times too long in the emulator (fixed 2026-12-30).** It counted SLOOP's clock at 24 MHz; the
  FM-1's runs at 60 (`hal/fm1/board.h`). Only the emulator was wrong. `tools/dev/screens-test.mjs`, which opens every
  page and every held layer on both chips, found it.

## The room on the FM-1

Measured with `sh tools/dev/size.sh`, on the unmodified 3.4.5 build and now, with BREAK out (16: 16,376 bytes
free then), the new screens (22, 25), the start picture (4)
the chords (17-21), the Playlist (23, 24) with its undo, the automatic fills (26), the ghost hits (27),
the other screens (28), the samples read back (15), SLOOP 3.4.7 (39) and the menu's saving (40) in:

| | Free in 3.4.5 | Free now |
|---|---|---|
| Flash for firmware, before the sample bank | 32 bytes | 2,028 bytes |
| Flash after the sample bank | 118 bytes | 246 bytes |
| Flash window (address room for code run from flash) | 72,796 bytes | 58,756 bytes |
| RAM, in three areas | 812 bytes (476 + 184 + 152) | 636 bytes (116 + 184 + 336) |

**RAM is the tightest limit**: every firmware item must reuse memory SLOOP already has, or free some first (moving
rarely used code from RAM to flash).

## The backlog

### A. Foundation

| # | Item | Where | Verdict | What was checked, what it needs |
|---|---|---|---|---|
| 1 | Playable browser emulator that talks to the app | Tools | Proven, built | The unchanged firmware runs in a browser and SLOOP's web editor connects to it, plays it and saves, on both chips ([EMULATOR.md](EMULATOR.md)). Needed a patch: fm1-emu's browser version had no USB, and the emulator could not read saves back. Left: its speed on a phone or laptop |
| 2 | Mockups of every FL-style screen and of the phone app | Design | **Approved** (2026-12-29) | Six FM-1 screens and five of the app; the other FM-1 pages follow the same look. SLOOP's screens are drawn by code that also runs on a PC (`make test` writes them out) |
| 3 | Build the firmware, measure the free space | FM-1 | Proven | Builds with the pinned toolchain; figures above |
| 4 | Name, credits, unofficial notice | Both | **Done** (2026-12-30) | The start shows FRUITY SLOOPS 3 and "BUILT ON SLOOP", an original drawing (2.1 KB): an orange under sail, not FL Studio's fruit. The rest is text only. GPL-3.0 stays; SLOOP 3 and CoralFlower credited, in the README, which says what is different from the one and what comes from the other. Its pictures: `tools/dev/pictures.mjs` |

### B. Music out

| # | Item | Where | Verdict | What was checked, what it needs |
|---|---|---|---|---|
| 5 | Phone app: Projects, Export, Sounds | App | **Done** (2026-12-30), on the emulated FM-1 | `phone/www`: a web page, no build step, no library, the same files on every phone, in the FM-1's look. Projects, Sounds (with samples) and Export are in. It has a native shell on iPhone (34) and on Android (37) |
| 6 | Song to WAV, echo and reverb endings kept | App | **Done** (2026-12-30), to try on a phone | The firmware itself runs in the app as WebAssembly (`phone/render`), so the WAV is what the FM-1 plays: against the emulated one, on both chips, the difference is 45 dB under the music and the level the same. 44.1 kHz, 24-bit, the tempo exact so that it stays on a DAW's grid, made about 70 times faster than it plays on a PC. A project with no song: its patterns, looped. FM patches and drum kits of yours come from the latest backup, samples from the FM-1 |
| 7 | Stems to WAV | App | **Done** (2026-12-30), to try on a phone | A file for each track chosen (and the TEXTURE), its echo and reverb in it. All tracks play in each, the others' levels at 0, so they add up to the song (the difference 58 dB under it). Without the master limiter and DUST, which work on the whole mix; if one would clip, all go down by the same amount, and the app says by how much |
| 8 | Project library with automatic backup; your sounds, FM patches and drum kits too | App | **Done** (2026-12-30), on the emulated FM-1 | Plugged in, the FM-1 is backed up by itself, and again as it changes (at most once a minute, not while it plays). Each backup is kept; nothing is deleted by itself. A project is told from another by its notes. Opening one on the FM-1 backs up what is there first, and sends nothing if that fails; a cable pulled halfway leaves the FM-1 its own project. On an iPhone the library is real files, shown by the Files app. `tools/dev/app-test.mjs` checks all of it on both chips. Your samples: with 15. In a browser (37): a copy of everything to a file, since a browser may clear a site's storage |
| 9 | Whole-song MIDI file | App | **Done** (2026-12-30), to try on a phone | The firmware's own sequencer runs in the app and every note it starts and ends is written down on its exact tick: fills, chances, repeats, swing, DIV and mutes are in it, the same as in the WAV. Against what the emulated FM-1 sends by its MIDI OUT, on both chips: every note. A track each, synths on channels 1 to 4, drums on 10 by General MIDI |
| 10 | "Send to FL Studio" zip: stems, MIDI, tempo | App | **Done** (2026-12-30), to try in FL Studio | 7 and 9 in one zip, with a text file: the tempo to set and where to drop what. FL Studio does not take a tempo from WAV files without stretching them, so none is written in them. A real FL Studio project file is not planned |
| 42 | FL Studio Mobile project | App | **Written** (2027-01-01), to try in FL Studio Mobile | For the way FM-1 > app > FL Studio Mobile (vocals, pitch, mix) > FL Studio on a computer. In Export, FL Studio > FL Studio Mobile: a zip with a project of its own (`.flm`) and the stems, the tempo set, a track for each stem from bar 1, each WAV a whole number of bars; and the notes as a MIDI file beside it. Not an `.flp`: Mobile does not open those; it saves one itself, for the computer. The format is not published: written after [Honeydew](https://github.com/daijro/honeydew) (GPL-3.0-or-later). Checked: Honeydew opens it, finds every stem, plays it as our stems add up (no offset, the difference below -140 dB, at 61.7 to 199.9 BPM) and writes it again the same to the last byte; every piece is as long as in a project saved by FL Studio Mobile 4.10.19 (`tools/dev/flm-test.mjs`). **Not checked: FL Studio Mobile itself.** Later, if that works: the notes as tracks in the project. An update of Mobile could break it, so 10 stays |

### C. Sounds in

| # | Item | Where | Verdict | What was checked, what it needs |
|---|---|---|---|---|
| 11 | Simpler record, import, trim, slice | App | **Done** (2026-12-30), to try on a phone | Records from the microphone or takes a sound file, then trims it, cuts it on its hits or evenly (up to 16 slices, on the drum pads' keys), loops, reverses. 7.4 s fit at 22 kHz, 14.8 s at 11 kHz. Tried in a browser with a made-up microphone. The FM-1 is also a USB sound card, so an iPhone may be able to record from it: to try on the real one |
| 12 | Sample library on the phone | App | **Done** (2026-12-30), on the emulated FM-1 | Each sample is a file in `Samples`, as the FM-1 stores it. Play, edit, rename, share as WAV |
| 13 | Swap samples in and out of the 4 slots | App | **Done** (2026-12-30), on the emulated FM-1 | What is in a slot is kept on the phone before another takes its place |
| 14 | Remember which samples a project uses | App | **Done** (2026-12-30), on the emulated FM-1 | Opening a project puts its samples back in their slots. When a slot holds another sample than the project's, the app says so and asks; it never changes what a project remembers by itself. A shared project takes its samples along |
| 15 | Read samples back from the FM-1 | Both | **Done** (2026-12-30), on the emulated FM-1 | READ (command 5) has a kind 3, a sample slot (`app/edproto.h`). The app backs the four slots up with it. SLOOP 3's own firmware refuses it: the app then says that those samples cannot be backed up |

### D. Chords

| # | Item | Where | Verdict | What was checked, what it needs |
|---|---|---|---|---|
| 16 | Free space by trimming factory sounds | FM-1 | **Done** (2026-12-29) | The built-in BREAK loop and its three sounds (BREAK 16, CHOP 8, REVERSE) are out; USR SLICE stays, for one's own samples. 16,376 bytes free for the firmware (32 before). SLOOP 3 projects open, those tracks on USR SLICE, silent until a slot is chosen (checked with a project saved by 3.4.5). A SLOOP 3 track that started from one of the three but played one's own sample is about 9 dB quieter. If more room is needed: 22 techno and chip sounds and 8 kits, about 3 KB |
| 17 | CoralFlower chords in place of SLOOP's chord mode | FM-1 | **Done** (2026-12-30) | `app/harmony.c`: CoralFlower's chord model rewritten on SLOOP's scales, 5.4 KB of flash and 336 bytes of RAM for 17-21 (its own code: 8.4 KB). Compared with CoralFlower's: 186,480 chords the same. With no button on, every chord is SLOOP 3.4.5's (`tests/harmony_test.c`) |
| 18 | Lock, Hold, second key layout | FM-1 | **Done** (2026-12-30) | TOP and SIDE, each with LOCK or held; HOLD is the last black key |
| 19 | Automatic inversions | FM-1 | **Done** (2026-12-30) | INV: OFF, AUTO (SLOOP's VLEAD), 1ST, 2ND, 3RD |
| 20 | Save chord settings, SLOOP 3 projects still open | FM-1 | **Done** (2026-12-30) | They follow SLOOP's data in the project. Tried both ways with SLOOP 3.4.5's own code: it opens ours (CHORD NOTES reads as OFF, the inversions as VLEAD ON), ours opens its |
| 21 | Optional bass note under chords | FM-1 | **Done** (2026-12-30) | BASS: one or two octaves below; it takes one of the track's 8 voices |

### E. The FL-style FM-1

| # | Item | Where | Verdict | What was checked, what it needs |
|---|---|---|---|---|
| 22 | Repaint the main screen, drum grid, piano roll, mixer | FM-1 | **Done** | The drum grid, the piano roll and the mixer share the main screen's keys and dials, and took 280 bytes less than SLOOP's. COLOR has FRUITY first (the default), SLOOP's six palettes kept. The main screen, the colours and the knobs everywhere: 4.1 KB of flash (1.9 of it a smaller size of the font), 40 bytes of RAM. Drawing code runs from flash, so it costs flash more than RAM. The screen takes about 77 ms to redraw whole, so animation must stay small |
| 23 | Editable Playlist in place of the song list | FM-1 | **Done** (2026-12-30) | A lane a track, a clip a section, on the same song data: saving, SLOOP 3 and the web editor are unaffected. Undo and redo with EDIT + OCT-/OCT+, among the same 3 levels as notes. SLOOP's four knobs stay (LINE PAT BARS LINES). 2.3 KB of flash, 96 bytes of RAM |
| 24 | Insert, split, duplicate song sections | FM-1 | **Done** (2026-12-30) | Keys 9 to 12: INSERT, SPLIT, DUPLICATE, DELETE. Black keys switch each track's clip off and on. An edit to what plays is heard from the next bar |
| 25 | Level meter and clip warning | FM-1 | **Done** (2026-12-29) | MIX has a meter a track, the output left and right, and CLIP (the mix past full scale: SLOOP's limiter then holds it down by more than 6 dB). No RAM |
| 26 | A fill every 2, 4 or 8 bars | FM-1 | **Done** (2026-12-30) | AUTO on MIX (GLO held, key 13). Counts the song's bars when a song plays. Uses the steps marked FILL / NO FILL; a drum track without any plays its last beat twice as fast. One byte in our part of the project, passed over by SLOOP 3 |
| 27 | Ghost notes | FM-1 | **Done** (2026-12-30) | DRUMS grid: OCT- held + a step. Ghost hits of every sound are drawn small. Stored as SLOOP's soft hits, so SLOOP 3 plays them |
| 28 | Repaint the remaining screens | FM-1 | **Done** (2026-12-30) | Every page now has the main screen's keys, dials and track row: the sound's pages, ENV, LFO, FX, ARP, SLICER, KIT, SOUND, STEPS, SOUNDS, KEY, FX held, REC, the menu. SLOOP's pages, buttons and knobs are where they were. Shared parts took less room than SLOOP's: no factory sound had to go |

| 39 | SLOOP 3.4.6 and 3.4.7 taken in | FM-1 | **Done** (2026-12-31) | All of it: a mute ends with its pattern (MUTE HOLD keeps it), REC goes on when the track changes, a MIDI channel for each track, KEYS sounds 5 dB louder, the output 6 dB down under 10 % of battery, SONG said while stopped. 580 bytes of flash. How the next ones come in: [UPDATING.md](UPDATING.md) |
| 40 | The menu's settings kept as it closes | FM-1 | **Done** (2026-12-31) | Half a second after the menu closes, or after the stop if it plays; they waited for the autosave (at most every 20 s), and a quick power-off lost them. `tools/dev/menu-test.mjs`. A Simple mode (fewer pages, off at first) had this number for a day and was taken out: too little use for what it cost. It is in the history, at 0a9d707 |
| 43 | Release notes for every version | Both | **Done** (2027-01-01) | [CHANGELOG.md](../CHANGELOG.md): each change writes its line under "Next", and `tools/bump.py` makes that the new version's notes. No version without them: it stops, and so does GitHub's check. Versions 1 and 2 compared with this list, item by item |
| 41 | Our own version number, and a word when it is time to update | Both | **Done** (2026-12-31) | In the FM-1's menu (SYSTEM, KNOB 4) and over USB, where only SLOOP's was. The app compares it with its own and says which of the two to update, without the internet One whole number, one up with every merge to `main` (`tools/bump.py`, [UPDATING.md](UPDATING.md)) |

Every firmware item is in; what is left on the FM-1 is the test on the real one (35).

### F. Editing in the app: dropped (2026-12-30)

The FM-1 does this well by itself, so the app does not repeat it. The app does what the FM-1 cannot: move files, make
WAVs, keep things safe. Out: 29 (touch piano roll and drum grid), 30 (drag-and-drop Playlist), 31 (chord stamp), 32
(deeper undo), 33 (mixer and sound editing), and the app's side of 25 (meters), 26 (fills) and 27 (ghost notes). From 33,
one thing stays, in 8: your sounds, FM patches and drum kits backed up and put back. SLOOP's web editor still works with
this firmware, in Chrome on a computer.

### G. Devices and launch

| # | Item | Where | Verdict | What was checked, what it needs |
|---|---|---|---|---|
| 34 | iPhone app with USB | App | **Written** (2026-12-30), needs hardware | Safari has no Web MIDI, so: the web app in a thin native shell with CoreMIDI (`phone/ios`, 3 Swift files). The page's half is tested with USB messages in pieces, as CoreMIDI gives them. It builds with Xcode, and in the iPhone simulator it exports a song in all five ways, the WAV the same to the last byte as here (`.github/workflows/ios.yml`). Needs a Mac with Xcode, an iPhone and the FM-1. The App Store with GPL-3.0 code needs the SLOOP author's agreement |
| 35 | Full test on the real FM-1 | FM-1 | Needs hardware | Speed, sound, saving, recovery, on both chips |
| 36 | Installer with backup and restore | Both | **Written** (2026-12-30), needs hardware | SLOOP's page under our name: full backup, then install. Tested with the real m-bootloader and M-VAVE's own updater on the emulated FM-1, from the factory firmware on, both chips (`tools/dev/install-test.mjs`). Marked a test build until release ([RELEASE.md](RELEASE.md)). The way in on newer chips: see below |
| 37 | Android parity | App | **Done** (2026-12-30) on the Android emulator, needs hardware | The same page in a shell of its own (`phone/android`, 5 Kotlin files): USB through Android's MIDI, the library in the Files app, the share sheet with Downloads in it, the microphone, the back gesture. On Android 12 and 16, with each flash chip, a test uses all of it by touch, and the WAV is the same to the last byte (`.github/workflows/android.yml`). Not tried: a real phone, its microphone, a real FM-1 on its USB. A release needs a signing key that is kept for good |
| 38 | Guide, the SLOOP author's agreement | Launch | Not technical | The name is final: Fruity Sloops. It and FL's look may still draw a trademark complaint |

When the FM-1 arrives, 34 and 35 move to the front.

**Installing on a newer FM-1 is the largest open risk.** SLOOP 3 installs through m-bootloader, whose notes say it is
little tested on the UC25HQ80 and that one such unit did not start after an earlier version (cause unknown). Another
firmware, DUB-1, documents a way for newer units that backs up the whole flash and keeps the FM-1's own bootloader
(M-Flasher, a `.fwsc` package). That way is to be tried first. Before anything is installed: read the chip's ID, save a
full backup, and have a recovery tool ready.

### Later, not in v1

| Item | Verdict |
|---|---|
| SD card storage | Not checked in depth; needs parts added to the FM-1 |
| Bluetooth | CoralFlower has code for it; SLOOP has no RAM left for it as it stands |
| Live stems over USB | Not checked in depth |
