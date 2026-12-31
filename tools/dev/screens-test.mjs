// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops (2026-12-30): the firmware as built, on the emulated FM-1, once for each flash chip: every button's pages
// opened one after the other, then each layer held, as a pattern plays: each draws a page of its own, no sound comes late.
//   node tools/dev/screens-test.mjs [fw.area] [pictures' folder]     (after tools/dev/setup.sh)
import { isMainThread, parentPort, workerData } from "node:worker_threads";
import { B, E, onBoth, start } from "./fm1-run.mjs";
if (isMainThread) await onBoth(import.meta.url, "screens test", (check, name, r) => {
  check(!r.halted && r.pages >= (name.endsWith("synth") ? 34 : 14), name + ": the pages open (" + r.pages + " different ones)");
  check(!r.blank.length, name + ": none is empty" + (r.blank.length ? ": " + r.blank.join(" ") : ""));
  check(!r.shut.length, name + ": each layer held opens" + (r.shut.length ? ", not " + r.shut.join(" ") : ""));
  check(r.peak > 0.02, name + ": it plays all along (peak " + r.peak.toFixed(2) + ")");
  check(r.late === 0, name + ": no late sound (" + r.late + ")" + (r.where.length ? ": " + r.where.join(" ") : ""));
}, ["synth", "drums"]);
const { run, key, tap, turn, lcd, pic, late, halted } = await start(workerData);
const BTN = { FX: 2, SEL: 3, ENV: 4, LFO: 5, EDIT: 6, GLO: 7, HOME: 8, SAVE: 9, ARP: 10, SEQ: 11, REC: 13 };
const seen = new Set(), blank = [], where = []; let peak = 0, l0;
/* the page's title and body, its moving parts left out (the playhead, the meters: the track's row) */
const see = name => {
  const l = lcd(), t = []; let ink = 0;
  for (let y = 0; y < 150; y += 2) for (let x = 0; x < 200; x += 2) { const v = l[y * 240 + x]; if (y < 26 || y > 30) t.push(v); if (v !== l[29 * 240 + 1] && (v >> 5 & 63) > 24) ink++; }
  if (ink < 60) blank.push(name); seen.add(t.slice(0, 1300).join()); pic(name);
  const n = late() - l0; if (n) { where.push(name + " +" + n); l0 += n; } total += n;
};
let total = 0; const shut = [];
/* a page's name in orange at the top left: the main screen has the tempo there, in green */
const named = () => { const l = lcd(); let n = 0; for (let y = 4; y < 24; y++) for (let x = 4; x < 60; x++) { const v = l[y * 240 + x]; if (v >> 11 > 26 && (v & 31) < 14 && (v >> 5 & 63) < 48) n++; } return n > 40; };
run(6100); for (const k of [0, 7, 12]) key(B.KEY + k, 1); for (const k of [0, 7, 12]) key(B.KEY + k, 0);
tap(B.HOME); tap(B.PLAY); run(300); l0 = late();
const trk = workerData.part; {
  if (trk === "drums") { tap(B.HOME); turn(E.ALGORITHM, 4); }
  for (const [b, n] of trk === "synth" ? [["EDIT", 6], ["ENV", 2], ["LFO", 3], ["FX", 7], ["ARP", 2], ["SEQ", 3], ["SEL", 3], ["GLO", 10]] : [["EDIT", 3], ["FX", 2], ["ARP", 1], ["SEQ", 4], ["SEL", 1]]) {
    tap(B.HOME); for (let i = 0; i < n; i++) { tap(BTN[b]); peak = Math.max(peak, run(130)); see(trk + "-" + b + i); }
  }
  tap(B.HOME); for (const b of ["FX", "SEL", "EDIT", "GLO", "SAVE", "ARP", "SEQ"]) {
    tap(B.HOME); run(100); if (named()) shut.push(b + "(home)");
    key(BTN[b], 1); peak = Math.max(peak, run(550)); if (!named()) shut.push(b); see(trk + "-hold-" + b); key(BTN[b], 0); run(100);
  }
}
if (trk === "drums") {
key(B.HOME, 1); run(900); key(B.HOME, 0); for (let i = 0; i < 5; i++) { run(150); see("menu" + i); if (i < 4) turn(E.SELECT, 1); }
run(1500); if (!named()) shut.push("the menu");   /* (its opening message gone) */
 tap(B.HOME);
tap(B.PLAY); tap(BTN.REC); run(300); see("rec");
}
parentPort.postMessage({ halted: halted(), pages: seen.size, blank, shut, peak, late: total, where });
