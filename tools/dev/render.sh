#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-only
# Fruity Sloops: the firmware as WebAssembly for the phone app's WAVs: phone/www/sloop.wasm (kept in git: the iPhone build needs
# no compiler but Xcode's). Again after any change to the sound, the sequencer or a project's format; app-test says when.
#   sh tools/dev/render.sh [OUT | --check]      needs clang and wasm-ld (18 or later)
set -eu
cd "$(dirname "$0")/../.."
OUT=${1:-phone/www/sloop.wasm}
# what it is made from, in one number, kept beside it: is it this firmware's? (our version's number is not in it)
NOW=$(cat engine/*.[ch] seq/*.[ch] app/*.[ch] core/*.[ch] hal/fm1/*.h fw/main.c phone/render/*.[ch] assets/samples.bin tools/dev/render.sh | grep -av '^#define FRUITY ' | sha256sum | cut -c1-16)
if [ "$OUT" = --check ]; then [ "$NOW" = "$(cat phone/render/made-from.txt)" ]; exit; fi
mkdir -p build/render
python3 -c "
d = open('assets/samples.bin', 'rb').read()
open('build/render/bank.h', 'w').write('static const uint8_t BANK[%d] __attribute__((aligned(4))) = {%s};\n' % (len(d), ','.join(map(str, d))))"
# (section(x): the FM-1's own places in its memory, no use here)
SRC="$(sed -n 's/^ENGINE = //p' Makefile) seq/seq.c $(echo app/*.c) phone/render/render.c core/libc.c"
OBJ=$(for f in $SRC; do echo "build/render/$(echo "$f" | tr / _).o"; done)
printf '%s\n' $SRC | xargs -P 4 -I{} sh -c 'clang --target=wasm32 -O3 -std=gnu11 -ffp-contract=off -ffreestanding -fno-builtin -mbulk-memory \
  "-Dsection(x)=unused" -DSEQ_TICKS -w -Iphone/render -ffunction-sections -fdata-sections -c {} -o build/render/$(echo {} | tr / _).o'
wasm-ld --no-entry --gc-sections --strip-all --stack-first -z stack-size=262144 -o "$OUT" $OBJ
[ "$OUT" != phone/www/sloop.wasm ] || echo "$NOW" > phone/render/made-from.txt
echo "$OUT: $(wc -c < "$OUT") bytes"
