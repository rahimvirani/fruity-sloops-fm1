// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops: a setting changed in the menu (HOME held > SCREEN, KNOB 1: the colours) is kept as the menu closes, on the
// emulated FM-1, once for each flash chip: the FM-1 switched off soon after, on again, and its main screen looked at.
//   stopped       the menu closed, off 1.5 s later; before, nothing was written
//   playing       closed as it plays: nothing written, no late sound; kept once stopped
// (The power lost in the middle of a save: the twin's cut-1.. scenarios, host/twin.sh.)
//   node tools/dev/menu-test.mjs [fw.area] [pictures' folder]     (after tools/dev/setup.sh)
import { isMainThread, parentPort, workerData } from "node:worker_threads";
import { B, E, onBoth, start } from "./fm1-run.mjs";
if (isMainThread) await onBoth(import.meta.url, "menu test", (check, name, r) => {
  check(!r.halted && r.late === 0, name + ": it runs, no late sound (" + r.late + ")");
  for (const [ok, what] of r.l) check(ok, name + ": " + what);
}, ["stopped", "playing"]);
let m, halted = 0, late = 0; const l = [], check = (ok, what) => l.push([!!ok, what]), part = workerData.part;
const on = async flash => { if (m) { halted |= m.halted(); late += m.late(); } m = await start({ ...workerData, flash }); m.run(6500); };
const screen = () => { m.tap(5); m.tap(B.HOME); m.run(1700); return m.lcd().slice(28 * 240, 190 * 240).join(); };   /* (LFO first: HOME on the main screen starts the visualiser) */
const kept = f => { const a = m.flash(); for (let i = 0x7A000; i < 0xA0000; i++) if (a[i] !== f[i]) return false; return true; };
/* the save's first and last write, ms from now (at most n) */
const writes = n => { let f = m.flash(), a = -1, z = -1; for (let t = 0; t < n; t += 20) { m.run(20); if (!kept(f)) { f = m.flash(); if (a < 0) a = t; z = t + 20; } } return [a, z]; };
const colours = () => { m.key(B.HOME, 1); m.run(900); m.key(B.HOME, 0); m.run(100); for (let i = 0; i < 5; i++) m.turn(E.SELECT, -1); m.turn(E.KNOB1, 1); m.run(300); m.pic("menu-" + part); };
await on(); m.key(11, 1); for (const k of [0, 5, 9]) m.tap(B.KEY + k); m.key(11, 0); m.run(200); const before = screen();   /* (SEQ held + keys: notes) */
if (part === "stopped") {
  colours(); const f = m.flash(); m.run(1200); check(kept(f), "the menu open: nothing written yet");
  m.tap(B.HOME); const [a, z] = writes(1500); check(a >= 0, "closed: kept, from " + a + " to " + z + " ms later"); const g = m.flash(), now = screen();
  await on(g); check(now !== before && screen() === now, "off 1.5 s later, and on: the colours and the notes are there"); m.pic("menu-after");
} else {
  m.tap(B.PLAY); m.run(600); colours(); m.tap(B.HOME); const f = m.flash(); m.run(3000); check(kept(f), "closed as it plays: nothing written");
  m.tap(B.PLAY); const [a, z] = writes(1500); check(a >= 0, "stopped: kept, from " + a + " to " + z + " ms later"); const g = m.flash(), now = screen();
  await on(g); check(now !== before && screen() === now, "off 1.5 s later, and on: the colours and the notes are there");
}
parentPort.postMessage({ l, halted: halted | m.halted(), late: late + m.late() });
