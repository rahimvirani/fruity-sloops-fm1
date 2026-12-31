#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-only
# The installer page: web/installer.tmpl.html with web/fwpkg.js, the orange under sail (web/mark.png), the
# pictures (web/inst-hero.webp: four screens, tools/dev/cards.cjs; web/inst-play.webp: its PLAY button in 3D) and the application
# area inlined (one file, opens from the disk too). It installs through m-bootloader's MIDI MODE only.
#   mkpage.py AREA VERSION OUT.html
# (Fruity Sloops) Its name, version and addresses: web/brand.json. Until "released" there is true, the page says on top
# that it is a test build.
import base64, json, sys
area, version, out = sys.argv[1], sys.argv[2], sys.argv[3]
t = open("web/installer.tmpl.html").read()
js = open("web/fwpkg.js").read()
b = json.load(open("web/brand.json")); assert version == b["base"].split()[-1], "web/brand.json: the firmware is " + version
assert '#define FRUITY "%s"' % b["version"] in open("fw/main.c").read(), "fw/main.c: FRUITY is not web/brand.json's version"
assert '"%s"' % b["version"] in open("phone/www/version.js").read(), "phone/www/version.js: not web/brand.json's version"
TEST = '<div role="alert" style="background:#ffc940;color:#1a1400;padding:12px 20px;text-align:center;font-weight:700">Test build, not a release. It has never run on a real FM-1. / Version de test, jamais essayée sur un vrai FM-1.</div>'
t = t.replace("__TEST__", "" if b["released"] else TEST)
for k in ("name", "site", "repo"): t = t.replace("__" + k.upper() + "__", b[k])
version = b["version"] + " (" + b["base"] + ")"
t = t.replace("__FWPKG__", js).replace("__VERSION__", version)
t = t.replace("__MARK__", base64.b64encode(open("web/mark.png", "rb").read()).decode())   # (the app icon, small)
t = t.replace("__HERO__", base64.b64encode(open("web/inst-hero.webp", "rb").read()).decode())
t = t.replace("__PLAY__", base64.b64encode(open("web/inst-play.webp", "rb").read()).decode())
t = t.replace("__AREA__", base64.b64encode(open(area, "rb").read()).decode())
open(out, "w").write(t)
print(out, len(t), "bytes")
