// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops: SIMPLE MODE (HOME held > SCREEN, KNOB 3) on the emulated FM-1, once for each flash chip: each button's pages
// counted with it off, on, on after a power-off, and off again; the main screen and what plays are as they were.
//   node tools/dev/simple-test.mjs [fw.area] [pictures' folder]     (after tools/dev/setup.sh)
import { isMainThread, parentPort, workerData } from "node:worker_threads";
import { B, E, onBoth, start } from "./fm1-run.mjs";
const ALL = "EDIT 6, FX 7, LFO 3, ENV 2, SEL 3, ARP 2, GLO 10, SAVE 4", FEW = "EDIT 2, FX 2, LFO 1, ENV 1, SEL 2, ARP 1, GLO 1, SAVE 2";
if (isMainThread) await onBoth(import.meta.url, "simple mode test", (check, name, r) => {
  check(!r.halted && r.late === 0, name + ": it runs, no late sound (" + r.late + ")");
  if (name.endsWith("on")) {
    check(r.off === ALL, name + ": off at first, every page there (" + r.off + ")"); check(r.on === FEW, name + ": the main pages (" + r.on + ")");
    check(r.drums === 2, name + ": the drums: GRID and KIT (" + r.drums + ")"); check(r.main && r.peak > 0.02, name + ": the main screen the same, and it plays");
  } else { check(r.kept === "LFO 1, GLO 1, SAVE 2", name + ": still on after a power-off (" + r.kept + ")"); check(r.back === "LFO 3, GLO 10, SAVE 4", name + ": every page back (" + r.back + ")"); }
}, ["turned on", "kept, then off"]);
let m = await start(workerData); const BTN = { EDIT: 6, FX: 2, LFO: 5, ENV: 4, SEL: 3, ARP: 10, GLO: 7, SAVE: 9 };
/* a page known by what stands still: its name and its dials' names, where there are any */
const page = () => { const l = m.lcd(), t = []; for (const [y0, y1, x1] of [[3, 26, 140], [196, 226, 238]]) for (let y = y0; y < y1; y++) for (let x = 2; x < x1; x++) { const v = l[y * 240 + x]; t.push((v >> 5 & 63) > 34 ? 1 : 0); } return t.join(""); };
const quiet = () => { m.run(1700); };                      /* (a message on the title's line gone) */
/* the main screen, from wherever (HOME on it starts the visualiser) */
const home = () => { m.tap(BTN.LFO); m.tap(B.HOME); };
function pages(b) { home(); if (b === "SAVE") { m.tap(BTN.ENV); m.run(60); } const s = []; for (let i = 0; i < 12; i++) { m.tap(BTN[b]); m.run(60); const p = page(); if (s.includes(p)) break; s.push(p); } return s.length; }
const count = (l = Object.keys(BTN)) => { quiet(); return l.map(b => b + " " + pages(b)).join(", "); };
function simple(on) { home(); m.key(B.HOME, 1); m.run(900); m.key(B.HOME, 0); m.run(100); for (let i = 0; i < 5; i++) m.turn(E.SELECT, -1); m.turn(E.KNOB3, on ? 1 : -1); quiet(); m.pic(on ? "menu-simple" : "menu-all"); m.tap(B.HOME); }
const main = () => { home(); quiet(); return m.lcd().slice(40 * 240, 180 * 240).join(); };
const again = async flash => { m = await start({ ...workerData, flash }); m.run(6100); };
m.run(6100);
if (workerData.part === "turned on") {
  for (const k of [0, 7, 12]) m.key(B.KEY + k, 1); for (const k of [0, 7, 12]) m.key(B.KEY + k, 0);
  const m0 = main(), off = count(); simple(true); const m1 = main(), on = count(); home(); m.turn(E.ALGORITHM, 4); const drums = pages("EDIT"); home(); m.turn(E.ALGORITHM, -4);
  m.tap(B.PLAY); let peak = m.run(1200); m.tap(BTN.LFO); peak = Math.max(peak, m.run(500)); m.pic("lfo-simple");
  parentPort.postMessage({ halted: m.halted(), off, on, drums, main: m0 === m1, late: m.late(), peak });
} else {
  simple(true); m.run(16000); const h1 = m.halted(), late = m.late(); await again(m.flash()); const L = ["LFO", "GLO", "SAVE"], kept = count(L); simple(false); const back = count(L);   /* (a setting is saved by itself 20 s after the start at the soonest) */
  parentPort.postMessage({ halted: h1 || m.halted(), kept, back, late: late + m.late() });
}
