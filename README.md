# Fruity Sloops

**A fork of [SLOOP 3](https://github.com/isod89/sloop3-fm1) for the M-VAVE FM-1, with
[CoralFlower](https://github.com/FicusFicusov/CoralFlower)'s chord buttons, a playlist you can edit, an FL Studio-inspired
look, and a phone app that turns your songs into WAV files, stems and MIDI.**

> **In development: there is nothing to install yet.** So far everything has run on an emulated FM-1 only, never on a real
> one. This is an unofficial project. It is not made, endorsed or supported by SLOOP, CoralFlower, M-VAVE or Image-Line.

![Eight FM-1 screens: the start picture, the tracks, the Playlist, the chords, the piano roll, the drum grid, the mixer and an envelope](docs/img/fm1.png)

<sub>The firmware running on the emulated FM-1.</sub>

## The idea

SLOOP 3 is already a complete groovebox: five tracks, 13 sound engines, a step sequencer, effects and visualisers. We kept
all of that, and its buttons, pages and knobs, so a SLOOP user can start playing right away. Fruity Sloops works on what
comes around it:

1. **Chords** that are quick to find and play.
2. **Arranging** a song by looking at it.
3. **Getting music out**, as a finished song, or as stems and MIDI for a DAW.
4. **Getting sounds in**, and keeping everything backed up.

All four work today, on the emulator. The real FM-1 comes next.

## What is different from SLOOP 3

Compared with SLOOP 3.4.7, the version we are built on. Its new features and fixes are all in here.

### On the FM-1

| | SLOOP 3.4.7 | Fruity Sloops |
|---|---|---|
| **Chords** | Five chord types; five black keys alter them (major/minor, 7th, sus4, 9th, inversion) | The same five types, with CoralFlower's chord buttons in place of those black keys: 6th, 7th and 9th, major and minor, sus2, sus4 |
| **Playing chords** | A black key counts while it is held | Also LOCK (a button stays on), HOLD (the chord rings on) and a second key layout |
| **Inversions and bass** | Voice leading on or off, and one inversion | Automatic, 1st, 2nd or 3rd inversion, set and kept, and an optional bass note one or two octaves down |
| **Song** | A list, line by line | A **Playlist**: a lane for each track, a clip for each section, with zoom |
| **Arranging** | Change, add or drop lines | Also insert, split, duplicate and delete sections, and switch single clips off |
| **Undo** | Notes and steps | Also the Playlist |
| **Fills** | Played by hand | Also automatic, every 2, 4 or 8 bars |
| **Drum grid** | Hits | Also quiet ghost hits, added with one gesture and drawn smaller |
| **Mixer** | Levels, pan, sends, mute, solo | Also a meter for each track and the output, and a CLIP warning |
| **Look** | SLOOP's | Every screen redrawn; SLOOP's six colour themes are still there |
| **USB unplugged** | Drop-outs on the emulated FM-1 | Fixed there; still to be confirmed on a real one |
| **Samples** | Can be sent to the FM-1 | Can also be read back from it |

**What we took out:** the built-in BREAK drum loop and the three sounds made from it. The FM-1's memory was full, and this
made the room for everything above. You can still slice your own samples.

**Your projects:** SLOOP 3 projects open here, and projects saved here open in SLOOP 3, without the new chord buttons. A
SLOOP 3 track that used the BREAK loop stays silent until you choose a sample for it.

### On your phone

SLOOP 3 has a web editor for Chrome on a computer, and it still works with this firmware. The app is something else: it
only does what the FM-1 cannot do by itself.

![The phone app: a song exported as a WAV file, its tracks chosen as stems, and the stems made](docs/img/app.png)

- **Backs up by itself.** Plug in the FM-1, and its project, your sounds, your FM patches and your drum kits are copied.
  Every version is kept. Opening an older one on the FM-1 backs up what is there first.
- **Exports the song or its stems as WAV**, 44.1 kHz and 24-bit, with the last echoes left to ring out. The tempo is
  exact, so the files stay on your DAW's grid.
- **Sounds like the FM-1**, because the app runs the same firmware to make the file. Against the emulated FM-1, the
  difference is about 45 dB below the music.
- **Makes stems that add up to the song**, each with its own echo and reverb. The master limiter and DUST are left out,
  since they work on the whole mix. All are the same length, so they line up in a DAW from start to end.
- **Writes the song as MIDI**, every note on its exact tick, with the fills, chance hits, repeats and swing the FM-1 plays.
  We compared it with what the emulated FM-1 sends from its own MIDI output: the same notes, on both chip versions.
- **Packs it all for FL Studio** in one zip: the stems, their notes as MIDI, and the tempo with the steps to follow.
- **Makes an FL Studio Mobile project**: the tempo set and each stem on its own track, ready for vocals and mixing. Not yet
  tried in FL Studio Mobile itself.
- **Brings sounds in.** Record with the phone or choose a sound file, trim it, slice it on its hits, and put it in one of the
  FM-1's four sample slots. The library stays on the phone, and a project gets its own samples back when you open it.
- **Tells you when to update.** If the app is newer than your FM-1's firmware, or older, it says so. It never uses the
  internet.

It runs on iPhone and on Android 10 or later, with the same features. [More about the app](phone/README.md)

## What comes from CoralFlower

[CoralFlower](https://github.com/FicusFicusov/CoralFlower), by ficusficusov, turns the FM-1 into a chord instrument. It is
a fork of [ChoralRoot](https://github.com/Quixotic7/ChoralRootFM1) by Quixotic7, which is a fork of
[Felucca](https://github.com/hugelton/Felucca) by Leo Kuroshita. We studied both CoralFlower and ChoralRoot, and built on
CoralFlower's version of the chords.

| From CoralFlower | How it works here |
|---|---|
| **The chord buttons**: hold a root, press a button, and the chord changes under your finger | The same, on any of SLOOP's four synth tracks |
| **Combining buttons** into one chord | The same rules. We compared 186,480 chords with CoralFlower's own code: all the same |
| **The TOP and SIDE key layouts**, each with or without LOCK | The same |
| **HOLD, inversions and the bass note** | Fitted into SLOOP: the bass is one of the track's 8 voices, not a part of its own |
| **Rounding notes to the scale** | On SLOOP's 16 scales |

It is a rewrite of CoralFlower's chord model rather than a copy, about 5 KB instead of 8 KB, to fit the space SLOOP leaves
([`app/harmony.c`](app/harmony.c)). SLOOP's own chord types still give the notes they always did.

We did not take CoralFlower's synths, sequencer, arpeggiator or its growing plants. SLOOP has its own version of the first
three. For the plants, and for a firmware made entirely around chords, go and try CoralFlower itself.

## Where we are

The [full backlog](docs/BACKLOG.md) has every item, what was checked, and what it still needs.

| | Status |
|---|---|
| **Firmware**: chords, Playlist, new look, meters, automatic fills, ghost hits | Done, on the emulator |
| SLOOP 3.4.6 and 3.4.7 taken in | Done, on the emulator |
| **App**: connect, back up, restore | Done, on the emulator |
| **App**: song and stems to WAV | Done, on the emulator |
| **App**: the whole song as MIDI; stems, MIDI and tempo in one zip for FL Studio | Done, on the emulator; not yet tried in FL Studio |
| **App**: a project for FL Studio Mobile, the tempo set and the stems in place | Done, checked in [Honeydew](https://github.com/daijro/honeydew); not yet tried in FL Studio Mobile |
| **App**: record, import, trim and slice samples; a sample library; swapping the FM-1's 4 sample slots | Done, on the emulator |
| **iPhone app** | Done, in the iPhone simulator; to test on a real iPhone with a real FM-1 |
| **Android app**, with the same features | Done, on the Android emulator (12 and 16); to test on a real phone with a real FM-1 |
| **Tests on real FM-1s**, older and newer | Waiting for the hardware |
| **An installer** page with a full backup first | Ready; opens after those tests |

Later, perhaps: SD card storage, Bluetooth, and live stems over USB.

## How it is tested without an FM-1

- **The real firmware file runs on an emulated FM-1**, with its screen, keys, flash memory and USB. The tests play it, save,
  restart it, and listen for drop-outs. ([How that works](docs/EMULATOR.md))
- **These tests run for both flash chips** the FM-1 has been sold with, the older Puya P25Q80 and the newer UCUN UC25HQ80.
  In the emulator they differ only in the ID they report, so this does not prove that a newer FM-1 will start.
- **The app is tested against that same emulated FM-1**: backups, restores, a cable pulled halfway, and WAV files compared
  with what the FM-1 plays.

What the emulator cannot tell us is how it really sounds and feels, its exact speed, or whether installing it is safe. No
firmware will be released before it has run on real FM-1s.

## Try it on a computer

You need Linux x86-64; [docs/EMULATOR.md](docs/EMULATOR.md) lists the packages.

```sh
make dev-setup    # once: fetches the compiler and the emulator, builds the firmware
make emu          # then open http://localhost:8642/ to play it, and /app/ for the phone app
```

```sh
make test         # SLOOP's own tests, and the chords'
make emu-test     # the firmware on the emulated FM-1, both chips
make app-test     # the phone app, both chips
```

**Please don't install a build of this on your FM-1.** It has not been tried on a real one. SLOOP 3's own
[installer](https://isod89.github.io/sloop3-fm1/) installs SLOOP 3, not this.

## Find your way around

| Path | What |
|---|---|
| [`docs/GUIDE.md`](docs/GUIDE.md) | the guide: SLOOP 3's, with the chords and the Playlist added |
| [`CHANGELOG.md`](CHANGELOG.md) | the release notes: what each version adds and fixes |
| [`docs/BACKLOG.md`](docs/BACKLOG.md) | everything done and planned |
| [`docs/UPDATING.md`](docs/UPDATING.md) | how new SLOOP versions come in, our version numbers, how users update |
| [`docs/RELEASE.md`](docs/RELEASE.md) | what must be tested before a release, and how it is made |
| `app/` | the screens, chords, projects and saving |
| `engine/`, `seq/` | SLOOP's sound engines, effects and sequencer |
| `fw/`, `hal/`, `core/` | the firmware's build and the FM-1's hardware |
| [`phone/`](phone/README.md) | the phone app: the web app, the iPhone and Android apps around it, and the WAV export |
| `tools/dev/` | the emulator set-up and this fork's tests |
| `web/`, `host/`, `tests/` | SLOOP's web editor, PC simulator and tests |

Files changed from SLOOP 3 say so.

## Credits

- **[SLOOP 3](https://github.com/isod89/sloop3-fm1)** by isod89 and its contributors. Nearly everything you hear and most of
  what you press is their work. The values of its factory sounds come from
  [SLOOP 2.8.5](https://github.com/isod89/sloop-fm1), whose earlier versions were based on Felucca.
- **[CoralFlower](https://github.com/FicusFicusov/CoralFlower)** by ficusficusov, for the chords, and
  **[ChoralRoot](https://github.com/Quixotic7/ChoralRootFM1)** by Quixotic7 and
  **[Felucca](https://github.com/hugelton/Felucca)** by Leo Kuroshita (Hügelton Instruments), which it grew from.
- **[fm1-emu](https://github.com/joakimeriksson/fm1-emu)** by Joakim Eriksson (MIT): the emulator that made this possible
  without the hardware.
- **[m-bootloader](https://github.com/jvitkauskas/m-bootloader)**, **[M-Flasher](https://github.com/jvitkauskas/m-flasher)**
  and the **[pi32v2 compiler](https://github.com/jvitkauskas/pi32v2-llvm)** by Julius Vitkauskas (MIT).
- **[Honeydew](https://github.com/daijro/honeydew)** by daijro and its contributors (GPL-3.0-or-later): how a project for
  FL Studio Mobile is written (`phone/www/flm.js`).
- The factory samples are CC0 recordings from VCSL and VSCO-2 Community Edition (Versilian Studios / Sam Gossner) and the
  Sonic Pi sample set ([details](assets/CREDITS-SAMPLES.txt)).
- The screen's font is made from [Inter](https://github.com/rsms/inter), under the
  [SIL Open Font License 1.1](assets/fonts/OFL-Inter.txt).

Please don't report this fork's problems to SLOOP or CoralFlower.

## Licence

[GPL-3.0-only](LICENSE), as SLOOP 3 and CoralFlower are. Forked in December 2026 from SLOOP 3.4.5, now built on 3.4.7.

FL Studio is a trademark of Image-Line. The look here is inspired by it, but every drawing is our own, and no FL Studio
logo, icon or artwork is used. M-VAVE and FM-1 are trademarks of their owners.
