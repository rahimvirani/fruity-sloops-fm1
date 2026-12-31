// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops (2026-12-30): the emulated FM-1 for the tests that play it (chord-test, playlist-test), one worker a flash
// chip: started with a firmware, its keys, knobs and screen. ms: the FM-1's own time.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { Worker } from "node:worker_threads";
import pace from "./pace.cjs";
const root = fileURLToPath(new URL("../../", import.meta.url)), WEB = path.join(root, ".dev/emu-web");
export const B = { SEL: 3, HOME: 8, SAVE: 9, PLAY: 12, KEY: 14 };   /* KEY: the keys from there on, F3 = 0 */
export const E = { SELECT: 0, ALGORITHM: 1, KNOB1: 2, KNOB2: 3, KNOB3: 4, KNOB4: 5, PRESETS: 6 };
/* the test's file run once a chip, each part of it by itself; report(check, chip's name, what it sent) */
export async function onBoth(url, title, report, parts = [""]) {
  let fails = 0; const check = (c, w) => { console.log((c ? "ok   " : "FAIL ") + w); if (!c) fails++; };
  const fw = path.resolve(process.argv[2] || path.join(root, "build/fw/fw.area")), pics = process.argv[3];
  const l = [[0, "older chip (P25Q80)"], [1, "newer chip (UC25HQ80)"]].flatMap(([chip, name]) => parts.map(part => [chip, part ? name + ", " + part : name, part])).filter(([, name, part]) => pace.wanted(name, part));
  await pace.each(l, ([chip, name, part]) => new Promise(done => {
    let got = 0; const w = new Worker(fileURLToPath(url), { workerData: { chip, fw, pics, part } });
    w.on("message", r => { got = 1; report(check, name, r); });
    w.on("error", e => check(false, name + ": " + e)); w.on("exit", () => { if (!got) check(false, name + ": no result"); done(); });
  }));
  console.log(title + ": " + fails + " failed"); process.exit(fails ? 1 : 0);
}
export async function start({ chip, fw, pics, flash }) {   /* (flash: what another start left there, as after a power-off) */
  const { jitImports } = await import(path.join(WEB, "jit.js"));
  let x; x = (await WebAssembly.instantiate(readFileSync(path.join(WEB, "fm1_web.wasm")), { env: jitImports(() => x) })).instance.exports;
  const b = readFileSync(fw), p = x.fm1_alloc(b.length); new Uint8Array(x.memory.buffer, p, b.length).set(b);
  x.fm1_jit(1, 16); x.fm1_flash_part(chip); x.fm1_boot(p, b.length, 0x02000120, 360);
  const mem = () => new Uint8Array(x.memory.buffer, x.fm1_flash(), 1 << 20); if (flash) mem().set(flash);
  let peak = 0, now = 0;
  const run = ms => { const end = (now = Math.max(now, x.fm1_ms()) + ms); peak = 0; while (x.fm1_ms() < end && !x.fm1_halted()) { x.fm1_render(256, 30_000_000); for (const v of new Float32Array(x.memory.buffer, x.fm1_out_l(), 256)) peak = Math.max(peak, Math.abs(v)); } return peak; };
  const key = (id, on) => { x.fm1_key(id, on); run(30); }, tap = id => { key(id, 1); run(40); key(id, 0); run(80); };
  const turn = (e, n) => { for (let i = 0; i < Math.abs(n); i++) { x.fm1_enc(e, Math.sign(n)); run(40); } run(120); };
  const lcd = () => new Uint16Array(x.memory.buffer, x.fm1_lcd(), 240 * 240).slice();
  const pic = name => { if (!pics) return; const l = lcd(), o = Buffer.alloc(240 * 240 * 3); l.forEach((v, i) => { o[i * 3] = (v >> 11) * 255 / 31; o[i * 3 + 1] = (v >> 5 & 63) * 255 / 63; o[i * 3 + 2] = (v & 31) * 255 / 31; });
    writeFileSync(path.join(pics, name + "-" + chip + ".ppm"), Buffer.concat([Buffer.from("P6 240 240 255\n"), o])); };
  return { x, flash: () => mem().slice(), run, key, tap, turn, lcd, pic, late: () => x.fm1_starved(), halted: () => x.fm1_halted() };
}
