// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops (2026-12-30): the firmware as built, on the emulated FM-1 on its battery (no USB cable), once for each
// flash chip: it plays with no late sound; the cable then goes in as it plays: the computer finds it, still none late.
//   node tools/dev/cable-test.mjs [fw.area]     (after tools/dev/setup.sh)
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import pace from "./pace.cjs";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
const root = fileURLToPath(new URL("../../", import.meta.url)), WEB = path.join(root, ".dev/emu-web");
if (isMainThread) {
  let fails = 0; const check = (c, w) => { console.log((c ? "ok   " : "FAIL ") + w); if (!c) fails++; };
  const fw = path.resolve(process.argv[2] || path.join(root, "build/fw/fw.area"));
  await pace.each([[0, "older chip (P25Q80)"], [1, "newer chip (UC25HQ80)"]].filter(([, n]) => pace.wanted(n)), ([chip, name]) => new Promise(done => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { chip, fw } });
    w.on("message", r => {
      check(r.peak > 0.02 && !r.halted, name + ": it plays with no cable (peak " + r.peak.toFixed(2) + ")");
      check(r.alone === 0, name + ": no late sound with no cable (" + r.alone + ")");
      check(r.found > 0, name + ": the cable in as it plays: found by the computer (" + r.found + " ms)");
      check(r.after === 0, name + ": no late sound from then on (" + r.after + ")");
    });
    w.on("error", e => check(false, name + ": " + e)); w.on("exit", done);
  }));
  console.log("cable test: " + fails + " failed"); process.exit(fails ? 1 : 0);
}
const { jitImports } = await import(path.join(WEB, "jit.js"));
let x; x = (await WebAssembly.instantiate(readFileSync(path.join(WEB, "fm1_web.wasm")), { env: jitImports(() => x) })).instance.exports;
const b = readFileSync(workerData.fw), p = x.fm1_alloc(b.length); new Uint8Array(x.memory.buffer, p, b.length).set(b);
x.fm1_jit(1, 16); x.fm1_flash_part(workerData.chip); x.fm1_boot(p, b.length, 0x02000120, 360);
let peak = 0;
const to = (ms, until) => { while (x.fm1_ms() < ms && !x.fm1_halted() && !(until && until())) { x.fm1_render(256, 30_000_000); for (const v of new Float32Array(x.memory.buffer, x.fm1_out_l(), 256)) peak = Math.max(peak, Math.abs(v)); } };
to(6500); peak = 0; const l0 = x.fm1_starved(); x.fm1_key(12, 1); to(6600); x.fm1_key(12, 0); to(8500);
const l1 = x.fm1_starved(), t = x.fm1_ms(); x.fm1_usb_plug(); to(t + 3000, () => x.fm1_usb_ready());
const found = x.fm1_usb_ready() ? x.fm1_ms() - t : 0; to(x.fm1_ms() + 1000);
parentPort.postMessage({ peak, halted: x.fm1_halted(), alone: l1 - l0, found, after: x.fm1_starved() - l1 });
