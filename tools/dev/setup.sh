#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-only
# Fruity Sloops (2026-12-29): everything needed to build the firmware and run it with no FM-1, into .dev/ (not in git).
#   sh tools/dev/setup.sh          the pi32v2 toolchain (README.md's, checked), fm1-emu (native and for the browser), the firmware
# Needs: git, curl, python3, node, a C compiler, Rust (rustup, for the wasm32 target); on Linux libasound2-dev, libudev-dev.
set -eu
cd "$(dirname "$0")/../.."
D=$PWD/.dev; mkdir -p "$D"
TC_URL=https://github.com/jvitkauskas/pi32v2-llvm/releases/download/pi32v2-23.1.5-2/pi32v2-llvm-23.1.5-2-linux-x64.tar.xz
TC_SHA=cb896562418a2be93edb9bac26af4bc81a106a32974002a78e6b9fc203c93990
EMU=https://github.com/joakimeriksson/fm1-emu
EMU_AT=80943d68cb508865701e057a755be468e51d8837   # v0.6.1, MIT; the patch: the flash read by DMA, the timers on the LSB clock, the browser version's USB, the start from the flash chip (the ROM's part, both boot loaders)

if [ ! -x "$D/toolchain/bin/clang" ]; then
  [ "$(uname -s)-$(uname -m)" = Linux-x86_64 ] || { echo "the pinned toolchain is for Linux x86-64: see README.md, put yours in .dev/toolchain"; exit 1; }
  curl -fsSLo "$D/toolchain.tar.xz" "$TC_URL"
  echo "$TC_SHA  $D/toolchain.tar.xz" | sha256sum -c
  mkdir -p "$D/toolchain"; tar -xJf "$D/toolchain.tar.xz" -C "$D/toolchain" --strip-components=1; rm "$D/toolchain.tar.xz"
fi

if [ ! -d "$D/fm1-emu/.git" ]; then git init -q "$D/fm1-emu"; git -C "$D/fm1-emu" remote add origin "$EMU"; fi
P=$PWD/tools/dev/fm1-emu.patch; WANT="$EMU_AT $(cksum < "$P")"
if [ "$(cat "$D/fm1-emu.built" 2>/dev/null || true)" != "$WANT" ]; then
  git -C "$D/fm1-emu" cat-file -e "$EMU_AT" 2>/dev/null || git -C "$D/fm1-emu" fetch -q --depth 1 origin "$EMU_AT"
  git -C "$D/fm1-emu" checkout -q -f "$EMU_AT"
  git -C "$D/fm1-emu" apply "$P"
  rustup target add wasm32-unknown-unknown
  (cd "$D/fm1-emu" && web/build.sh "$D/emu-web") > "$D/emu-web.log" 2>&1 & W=$!       # (both at once: each its own target)
  (cd "$D/fm1-emu" && cargo build --release -p fm1-live) || { wait $W || true; exit 1; }
  wait $W || { tail -20 "$D/emu-web.log"; exit 1; }
  echo "$WANT" > "$D/fm1-emu.built"
fi

PI32V2_LLVM="$D/toolchain/bin" INSTALLER_E2E=0 EDITOR_E2E=0 sh fw/build.sh > "$D/fw-build.log" 2>&1 || { tail -30 "$D/fw-build.log"; exit 1; }
sh tools/dev/size.sh
echo "ready: make emu (the FM-1 in a browser), make emu-test"
