# Working without an FM-1

The firmware exactly as built (`build/fw/fw.area`) runs on [fm1-emu](https://github.com/joakimeriksson/fm1-emu), an
emulator of the FM-1's chip, screen, keys, flash and USB (MIT, pinned at v0.6.1 with one small patch:
`tools/dev/fm1-emu.patch` gives its browser version a USB socket, and the flash reads SLOOP checks and loads its saves
with).

## Set up, once

Linux x86-64 with git, curl, python3, node, a C compiler, Rust (rustup), `libasound2-dev`, `libudev-dev`, `pkg-config`:

    make dev-setup

It fetches the pinned compiler (checksum checked) and the emulator into `.dev/`, builds the firmware, and prints the
flash and RAM left.

## Play it

    make emu

Open <http://localhost:8642/>, press **Sound on**, then PLAY. Keep that tab open and visible, and open `/app/` (the phone app) or `/editor` in a
second window: SLOOP's web editor, press Connect. It finds the emulated FM-1 as it would a real one. Saves are kept in
the browser, one set for each flash chip. **Flash chip** restarts it as an older or a newer FM-1.

The browser FM-1 runs at 120 MHz to be light enough (`?mhz=360` for the real clock): the same firmware with less time to
spare. The page shows its speed. Under 100 %, the sound breaks up: that is the computer, not the firmware.

## Test it

| | |
|---|---|
| `make emu-test` | The firmware at the real 360 MHz, on both flash chips: starts, USB, saves, restarts with the save, plays with no late sound; chords, the Playlist, then every page and layer opened as it plays; the menu's settings kept |
| `make emu-web-test` | The browser FM-1 with the web editor, on both chips (needs Playwright with Chromium) |
| `make app-test` | The phone app (`phone/www`): its code against the emulated FM-1, then the app itself in a phone-sized browser, then its WAV files against what the emulated FM-1 plays, on both chips |
| `node tools/dev/install-test.mjs FM-1_015.fwsc fm1-uboot-3.1.fwsc` | From an FM-1 as delivered to Fruity Sloops and back, on both chips: started from its flash chip as the real one is, m-bootloader put in by M-VAVE's own updater, our installer page in Chromium, the cable and the power lost on the way, keys and knobs at random. The two files are M-VAVE's and m-bootloader's: get them from their own releases (about 6 minutes) |
| `make test`, `make twin` | SLOOP's own PC tests |

After a change to the firmware: `PI32V2_LLVM=$PWD/.dev/toolchain/bin sh fw/build.sh`, then `make emu-test`. The phone app's
WAVs come from a copy of the firmware (`phone/www/sloop.wasm`): `make render` makes it again (clang and wasm-ld needed), and
`make app-test` fails while it is old.

### On a slow computer

The tests run as many emulated FM-1s at once as the computer has cores. If it is still too slow, put any of these before the command:

| | |
|---|---|
| `FM1_JOBS=1` | One FM-1 at a time |
| `FM1_CHIP=older` or `newer` | One flash chip only; run the other after it |
| `FM1_PART="samples"` | One part of `app-test.mjs` or `export-test.mjs`; the names are in their results |
| `FM1_SLOW=3` | Wait three times longer before giving up |
| `TWIN_JOBS=1` | The same as the first, for `make twin` |

For example: `FM1_JOBS=1 FM1_CHIP=older FM1_PART="a song" node tools/dev/export-test.mjs`. Both chips must pass before a release.

## What it cannot tell

Whether a real newer FM-1 starts or saves (the emulator's two chips differ only in the ID they answer), M-Flasher and the real chip's own ROM (the emulator does what m-bootloader's notes say it does), how the sound and screen really are, and exact speed.
Those wait for real FM-1s (docs/BACKLOG.md, 35 and 36).
