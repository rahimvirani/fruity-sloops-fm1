#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-only
# Fruity Sloops: our version, one whole number, one up with every merge to main (docs/UPDATING.md). web/brand.json has it; this
# puts the next one there and in the firmware, the phone app, and the Android and iPhone projects.
#   python3 tools/bump.py                    the next number
#   python3 tools/bump.py --check COMMIT     is this one up from COMMIT's? (GitHub, on each push to main)
import json, os, re, subprocess, sys
os.chdir(os.path.dirname(os.path.abspath(__file__)) + "/..")
PLACES = [("web/brand.json", r'("version": ")[^"]*(")'), ("fw/main.c", r'(#define FRUITY ")[^"]*(")'), ("phone/www/version.js", r'(VERSION = ")[^"]*(")'),
          ("phone/android/build.gradle.kts", r'(versionCode = )\d+(;)'), ("phone/android/build.gradle.kts", r'(versionName = ")[^"]*(")'),
          ("phone/ios/FruitySloops.xcodeproj/project.pbxproj", r'(MARKETING_VERSION = )[^;]*(;)'), ("phone/ios/FruitySloops.xcodeproj/project.pbxproj", r'(CURRENT_PROJECT_VERSION = )[^;]*(;)')]
number = lambda brand: int(v) if (v := json.loads(brand)["version"]).isdigit() else 0      # (before 2026-12-31 it was 1.0-beta.1: 0)
now = number(open("web/brand.json").read())
if sys.argv[1:2] == ["--check"]:
    was = number(subprocess.check_output(["git", "show", sys.argv[2] + ":web/brand.json"], text=True))
    sys.exit(None if now == was + 1 else f"version {now}, and it was {was}: python3 tools/bump.py before a merge to main")
for path, what in PLACES:
    s, n = re.subn(what, rf"\g<1>{now + 1}\g<2>", open(path).read()); assert n, path + ": no version there"
    open(path, "w").write(s)
print("version", now + 1)
