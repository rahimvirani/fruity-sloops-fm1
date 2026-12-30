// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops (2026-12-30): the firmware as built, on the emulated FM-1, once for each flash chip: chords as fingers play
// them (SEL's CHORDS page, a triad, a button held, BASS) while the song plays: they sound, none late, the buttons lit.
//   node tools/dev/chord-test.mjs [fw.area] [pictures' folder]     (after tools/dev/setup.sh)
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
const root = fileURLToPath(new URL("../../", import.meta.url)), WEB = path.join(root, ".dev/emu-web");
if (isMainThread) {
  let fails = 0; const check = (c, w) => { console.log((c ? "ok   " : "FAIL ") + w); if (!c) fails++; };
  const fw = path.resolve(process.argv[2] || path.join(root, "build/fw/fw.area")), pics = process.argv[3];
  await Promise.all([[0, "older chip (P25Q80)"], [1, "newer chip (UC25HQ80)"]].map(([chip, name]) => new Promise(done => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { chip, fw, pics } });
    w.on("message", r => {
      check(!r.halted && r.quiet < 0.001, name + ": silent before (peak " + r.quiet.toFixed(4) + ")");
      check(r.triad > 0.01, name + ": a white key plays its chord (peak " + r.triad.toFixed(2) + ")");
      check(r.off < 0.2 && r.on > 0.6, name + ": the M7 button lights on the screen, pressed under it (" + r.off.toFixed(2) + " -> " + r.on.toFixed(2) + ")");
      check(r.after < 0.01, name + ": all let go: silent (peak " + r.after.toFixed(4) + ")");
      check(r.late === 0, name + ": the song and 8 chords with their bass: no late sound (" + r.late + ")");
    });
    w.on("error", e => check(false, name + ": " + e)); w.on("exit", done);
  })));
  console.log("chord test: " + fails + " failed"); process.exit(fails ? 1 : 0);
}
const { jitImports } = await import(path.join(WEB, "jit.js"));
let x; x = (await WebAssembly.instantiate(readFileSync(path.join(WEB, "fm1_web.wasm")), { env: jitImports(() => x) })).instance.exports;
const b = readFileSync(workerData.fw), p = x.fm1_alloc(b.length); new Uint8Array(x.memory.buffer, p, b.length).set(b);
x.fm1_jit(1, 16); x.fm1_flash_part(workerData.chip); x.fm1_boot(p, b.length, 0x02000120, 360);
let peak = 0, now = 0;
const run = ms => { const end = (now = Math.max(now, x.fm1_ms()) + ms); peak = 0; while (x.fm1_ms() < end && !x.fm1_halted()) { x.fm1_render(256, 30_000_000); for (const v of new Float32Array(x.memory.buffer, x.fm1_out_l(), 256)) peak = Math.max(peak, Math.abs(v)); } return peak; };
const key = (id, on) => { x.fm1_key(id, on); run(30); }, tap = id => { key(id, 1); run(40); key(id, 0); run(80); };
const turn = (e, n) => { for (let i = 0; i < Math.abs(n); i++) { x.fm1_enc(e, Math.sign(n)); run(40); } run(120); };
const lcd = () => new Uint16Array(x.memory.buffer, x.fm1_lcd(), 240 * 240).slice();
const pic = name => { if (!workerData.pics) return; const l = lcd(), o = Buffer.alloc(240 * 240 * 3); l.forEach((v, i) => { o[i * 3] = (v >> 11) * 255 / 31; o[i * 3 + 1] = (v >> 5 & 63) * 255 / 63; o[i * 3 + 2] = (v & 31) * 255 / 31; });
  writeFileSync(path.join(workerData.pics, name + "-" + workerData.chip + ".ppm"), Buffer.concat([Buffer.from("P6 240 240 255\n"), o])); };
const SEL = 3, PLAY = 12, KEY = 14, C4 = 7, Gs3 = 3, WHITE = [7, 9, 11, 12, 14, 16, 18, 19];
run(6100); const quiet = run(200);
tap(SEL); tap(SEL); tap(SEL); turn(ENC("KNOB2"), 1); run(300);
key(KEY + C4, 1); const triad = run(400); const a = lcd(); pic("triad");
key(KEY + Gs3, 1); run(300); const m = lcd(); pic("m7"); key(KEY + Gs3, 0); key(KEY + C4, 0);
const lit = l => { let n = 0, o = 0; for (let y = 96; y < 126; y++) for (let X = 23; X < 39; X++) { const v = l[y * 240 + X]; n++; if (v >> 11 > 27 && (v >> 5 & 63) > 34 && (v >> 5 & 63) < 44 && (v & 31) < 12) o++; } return o / n; }, off = lit(a), on = lit(m);   /* (its cap: orange) */
tap(KEY + Gs3); run(2500); const after = run(300);
turn(ENC("KNOB3"), 1); tap(PLAY); const l0 = x.fm1_starved();
for (const w of WHITE) { key(KEY + w, 1); run(250); key(KEY + w, 0); } pic("song"); const late = x.fm1_starved() - l0;
parentPort.postMessage({ halted: x.fm1_halted(), quiet, triad, off, on, after, late });
function ENC(n) { return { SELECT: 0, ALGORITHM: 1, KNOB1: 2, KNOB2: 3, KNOB3: 4, KNOB4: 5, PRESETS: 6 }[n]; }
