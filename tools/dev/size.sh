#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-only
# Fruity Sloops (2026-12-29): what is left of the FM-1's flash and RAM after fw/build.sh.
set -eu
cd "$(dirname "$0")/../.."
"${PI32V2_LLVM:-.dev/toolchain/bin}/llvm-size" -A build/fw/ram.elf | python3 -c '
import os, re, sys
S = {l.split()[0]: (int(l.split()[2]), int(l.split()[1])) for l in sys.stdin if l.startswith(".") and not l.startswith(".comment")}
mem = {m[0]: (int(m[1], 16), int(m[2], 16)) for m in re.findall(r"^\s+(\w+)\s+\(\w+\)\s*: ORIGIN = (0x\w+), LENGTH = (0x\w+)", open("fw/ram.ld").read(), re.M)}
bank = int(re.search(r"^BANK_AT = (0x\w+)", open("tools/mkfw.py").read(), re.M)[1], 16)
used = 0x120 + os.path.getsize("build/fw/app.bin")
print("flash  firmware %6d bytes, %6d free before the sample bank" % (used, bank - used))
print("flash  samples  %6d bytes, %6d free after them" % (os.path.getsize("assets/samples.bin"), 0x74000 - os.path.getsize("build/fw/fw.area")))
for k, (a, n) in mem.items():
    e = max(s + z for s, z in S.values() if a <= s < a + n)
    print("%-6s %-8s %6d bytes, %6d free" % ("flash" if k == "xip" else "RAM", "window" if k == "xip" else k, e - a, a + n - e))
'
