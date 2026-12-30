# The phone app

It does what the FM-1 cannot: keeps its projects and sounds safe, and moves them. Music is made on the FM-1.

- `www/` is the app: a web page, plain JavaScript modules, no build step, no library. Chrome on Android and on a computer
  gives it USB by itself (Web MIDI).
- `render/` makes the WAV files' sound: the firmware itself, compiled to WebAssembly (`www/sloop.wasm`, `make render`).
- `ios/` is the iPhone app around it. Safari has no Web MIDI, so three Swift files give the page the FM-1 over USB, real
  files and the share sheet.

## Try it without an FM-1

`make emu`, then open `/app/` in a second tab beside the emulated FM-1's. `make app-test` runs its tests.

## Put it on your iPhone

You need a Mac with Xcode 16 or later (26 or later for an iPhone 17) and a free Apple account.

1. Open `phone/ios/FruitySloops.xcodeproj` in Xcode.
2. Click **FruitySloops** at the top of the left column, then **Signing & Capabilities**. Choose your name under **Team**.
   If Xcode says the bundle identifier is taken, change its last word.
3. Connect the iPhone to the Mac and choose it in the bar at the top of the window.
4. Press **Run** (the triangle). The first time, the iPhone asks you to turn on Developer Mode (Settings > Privacy &
   Security), and to trust the app (Settings > General > VPN & Device Management).

With a free account the app stops opening after 7 days: press Run again. Your backups stay. They are in the Files app,
under **On My iPhone > Fruity Sloops**.

## What it keeps

    Projects/NAME/2026-12-30 14.05.12 1a2b3c4d.s3p    a project, as SLOOP's web editor saves one
    Sounds/2026-12-30 14.05.12 1a2b3c4d.s3b           your sounds, FM patches and drum kits
    Samples/NAME 1a2b3c4d.fsmp                        a sample, as the FM-1 keeps it in a slot
    Export/NAME/NAME.wav, Export/NAME stems/...       the WAV files you made
    Export/NAME MIDI/..., Export/NAME for FL Studio/  the MIDI file, and the zip of stems, MIDI and tempo

The files are all there is: one renamed or added in the Files app shows up in the app. Samples are
read back from Fruity Sloops only: SLOOP 3's own firmware cannot send them.
