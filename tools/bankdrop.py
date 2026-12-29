#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-only
# Fruity Sloops (2026-12-29): takes the sample bank's last set out (assets/samples.bin, its format: engine/sample.h),
# every other set's zones and data as they were; with SLOT, keeps the set's zones as a user slot's image (USR1..USR4:
# app/store.h). Made for BREAK, SLICE's built-in loop:
#   tools/bankdrop.py assets/samples.bin BREAK OUT.bin [SLOT.bin]
import struct, sys, zlib

src, name, out = open(sys.argv[1], 'rb').read(), sys.argv[2].encode(), sys.argv[3]
magic, ver, ns, nz, _, doff, dlen, crc, nseek, _ = struct.unpack_from('<IHHHHIIIII', src, 0)
assert magic == 0x42533353 and ver == 4
data = src[doff: doff + dlen]
assert zlib.crc32(data) & 0xFFFFFFFF == crc
sets = [src[32 + 16 * i: 48 + 16 * i] for i in range(ns)]
zat = 32 + 16 * ns
zones = [src[zat + 28 * i: zat + 28 * i + 28] for i in range(nz)]
first = struct.unpack_from('<%dI' % nz, src, zat + 28 * nz)
seek = struct.unpack_from('<%dI' % nseek, src, zat + 32 * nz)
nm, z0, zc, kind = struct.unpack_from('<8sHHB', sets[-1])
assert nm.rstrip(b'\0') == name and z0 + zc == nz, 'not the last set'
cut = min(struct.unpack_from('<I', z)[0] for z in zones[z0:])
assert all(struct.unpack_from('<I', z)[0] + (struct.unpack_from('<I', z, 4)[0] + 1) // 2 <= cut for z in zones[:z0]), 'its data is shared'
if len(sys.argv) > 4:
    mine = b''.join(struct.pack('<I', struct.unpack_from('<I', z)[0] - cut) + z[4:] for z in zones[z0:])
    slot = b'FSMP' + bytes((1, 0, zc, 0)) + nm + struct.pack('<I', len(data) - cut)
    slot += struct.pack('<I', zlib.crc32(data[cut:]) & 0xFFFFFFFF)
    slot = slot.ljust(32, b'\xFF') + mine
    open(sys.argv[4], 'wb').write(slot.ljust(512, b'\xFF') + data[cut:])
data, sets, zones, seek, first = data[:cut], sets[:-1], zones[:z0], seek[:first[z0]], first[:z0]
body = b''.join(sets) + b''.join(zones) + struct.pack('<%dI' % z0, *first) + struct.pack('<%dI' % len(seek), *seek)
head = (32 + len(body) + 255) & ~255
bank = struct.pack('<IHHHHIIIII', magic, ver, len(sets), z0, 0, head, len(data), zlib.crc32(data) & 0xFFFFFFFF, len(seek), 0) + body
open(out, 'wb').write(bank.ljust(head, b'\xFF') + data)
print('%s: %d sets, %d zones, %d bytes (%d before)' % (out, len(sets), z0, head + len(data), len(src)))
