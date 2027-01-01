#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-only
# Fruity Sloops: our version, one whole number, one up with every merge to main (docs/UPDATING.md). web/brand.json has it; this
# puts the next one there and in the firmware, the phone app, and the Android and iPhone projects. What CHANGELOG.md has under
# "Next" becomes that version's release notes: with nothing there, there is no new version.
#   python3 tools/bump.py                    the next number
#   python3 tools/bump.py --check            has every version its notes? (GitHub, on each push)
#   python3 tools/bump.py --check COMMIT     that, and is this one up from COMMIT's, with its notes? (on each push to main)
#   python3 tools/bump.py --notes 12 [7]     version 12's notes, for its release; with 7: all since version 7
import datetime, json, os, re, subprocess, sys
os.chdir(os.path.dirname(os.path.abspath(__file__)) + "/..")
PLACES = [("web/brand.json", r'("version": ")[^"]*(")'), ("fw/main.c", r'(#define FRUITY ")[^"]*(")'), ("phone/www/version.js", r'(VERSION = ")[^"]*(")'),
          ("phone/android/build.gradle.kts", r'(versionCode = )\d+(;)'), ("phone/android/build.gradle.kts", r'(versionName = ")[^"]*(")'),
          ("phone/ios/FruitySloops.xcodeproj/project.pbxproj", r'(MARKETING_VERSION = )[^;]*(;)'), ("phone/ios/FruitySloops.xcodeproj/project.pbxproj", r'(CURRENT_PROJECT_VERSION = )[^;]*(;)')]
number = lambda brand: int(v) if (v := json.loads(brand)["version"]).isdigit() else 0      # (before 2026-12-31 it was 1.0-beta.1: 0)
brand = open("web/brand.json").read(); now = number(brand); log = open("CHANGELOG.md").read()
def notes(log):      # [(0 for Next or the version, its title, its text)]
    p = re.split(r"^## (.*)\n", log, flags=re.M)[1:]; return [(0 if t == "Next" else int(m[1]) if (m := re.match(r"Version (\d+) \(\d{4}-\d\d-\d\d\), based on SLOOP [\d.]+$", t)) else None, t, s.strip()) for t, s in zip(p[::2], p[1::2])]
said = lambda s: re.search(r"^- \S", s, re.M)
def wrong(log, v):
    l = notes(log); have = [n for n, _, _ in l]
    if have != [0, *range(v, 0, -1)]: return f"CHANGELOG.md: needs Next, then the versions {v} to 1, and has {[t for _, t, _ in l]}"
    return next((f"CHANGELOG.md: nothing under {t}" for n, t, s in l if n and not said(s)), None)
if sys.argv[1:2] == ["--notes"]:
    to, since = int(sys.argv[2]), int(sys.argv[3]) if len(sys.argv) > 3 else int(sys.argv[2]) - 1; l = [(t, s) for n, t, s in notes(log) if n and since < n <= to]
    print("\n\n".join(f"## {t}\n\n{s}" for t, s in l) if l else sys.exit(f"no version {to} in CHANGELOG.md")); sys.exit()
if bad := wrong(log, now): sys.exit(bad)
if sys.argv[1:] == ["--check"]: sys.exit()
if sys.argv[1:2] == ["--check"]:
    if notes(log)[0][2]: sys.exit(f"CHANGELOG.md: notes left under Next: they belong under Version {now}")
    was = number(subprocess.check_output(["git", "show", sys.argv[2] + ":web/brand.json"], text=True))
    sys.exit(None if now == was + 1 else f"version {now}, and it was {was}: python3 tools/bump.py before a merge to main")
if sys.argv[1:]: sys.exit("what? see the top of tools/bump.py")
if not said(notes(log)[0][2]): sys.exit("CHANGELOG.md: nothing under Next. Write what is new and what is fixed there first")
for path, what in PLACES:
    s, n = re.subn(what, rf"\g<1>{now + 1}\g<2>", open(path).read()); assert n, path + ": no version there"
    open(path, "w").write(s)
title = f"Version {now + 1} ({datetime.date.today()}), based on {json.loads(brand)['base']}"
open("CHANGELOG.md", "w").write(log.replace("## Next\n", f"## Next\n\n## {title}\n", 1))
print(title)
