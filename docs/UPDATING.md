# How Fruity Sloops is updated

## New versions of SLOOP 3

SLOOP 3 is alive, and its fixes should reach our users too. The version we are built on is `base` in
[`web/brand.json`](../web/brand.json), now **SLOOP 3.4.7**.

1. **Look** for a new SLOOP version before each release of ours, and whenever someone points one out.
2. **Fixes come in by default.** When a change would undo or cross something of ours, it is decided case by case, and
   written down here.
3. **Merge it, don't copy it**, so that git keeps who wrote what:

   ```sh
   git fetch https://github.com/isod89/sloop3-fm1 main && git merge --no-commit FETCH_HEAD
   ```

   Ours stay: `README.md`, the screens in `app/ui.c`, the Playlist. `index.html` and `editor.html` stay out (they are
   built). `web/editor.html` is made again by `fw/build.sh`. New pages go in our lists in `fw/main.c` too.
4. **See if it fits**: `sh tools/dev/size.sh`. RAM runs out first; code that runs rarely can move to flash (`COLD`).
5. `web/brand.json`'s `base`, then `make render`, `make test`, `make twin`, `make emu-test` and `make app-test`, on both
   flash chips. After that a short check on a real FM-1, before a release.
6. **Projects keep opening both ways.** What we add to a project goes where SLOOP 3 passes over it. If SLOOP changes its
   format, ours follows before we release.

| SLOOP 3 | Taken in | What was decided |
|---|---|---|
| 3.4.6, 3.4.7 | 2026-12-31 | All of it. SLOOP's own drawings of the screens were left out, where ours are already different |

## Our versions

**One whole number: 1, 2, 3...** It goes up by one with every merge to `main`, whatever is in it. What was there before
2026-12-31 counts as 0. A release is whichever number is ready, so released numbers have gaps.

- We always name the SLOOP version it is built on with it: "Fruity Sloops 12, based on SLOOP 3.4.7". SLOOP's number alone on
  ours would look like SLOOP's own release, and leave our fixes without one.
- The number does not say how big a change is: [its notes](../CHANGELOG.md) do. They begin with a warning if old projects no longer
  open, or if what a SLOOP user knows by hand has moved.
- **Every version has its release notes**, in [CHANGELOG.md](../CHANGELOG.md). Each change writes its own line under "Next",
  as it is made: New, Fixed or Taken out, in words for the people who use it.
- **Before a merge to `main`:** `python3 tools/bump.py`, then build. It makes "Next" that version's notes, and stops if
  nothing is there. A change made after it goes under the new version. It writes the number in `web/brand.json`, `fw/main.c`,
  `phone/www/version.js`, and the Android and Xcode projects. The build and `make app-test` stop if they differ, and
  GitHub's check on `main` fails if a merge came without it or without its notes.
- **A serious fix does not wait.** When SLOOP (or we) fix lost projects, a crash or an FM-1 that does not start, it is
  released as soon as it has passed every test, without waiting for other work.
- The FM-1 shows it in the menu: HOME held, SYSTEM, KNOB 4, with SLOOP's beside it. It also gives it over USB, after
  SLOOP's own, so SLOOP's web editor still works.
- The firmware and the phone apps are released together, with one number.

## How users update

- **The FM-1:** the same installer page as the first time. It backs up the whole FM-1, then installs. Projects and sounds
  stay where they are.
- **The phone app:** when it is newer than the FM-1's firmware it says so, and where to update. When the FM-1 is the newer
  one, it asks for the app to be updated. **It never uses the internet**, so it cannot know of a version newer than itself.
- **Going back**, to SLOOP 3 or an older version of ours: install that one, or put the installer's backup back.
