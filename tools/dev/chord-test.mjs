// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops (2026-12-30): the firmware as built, on the emulated FM-1, once for each flash chip: chords as fingers play
// them (SEL's CHORDS page, a triad, a button held, BASS) while the song plays: they sound, none late, the buttons lit.
//   node tools/dev/chord-test.mjs [fw.area] [pictures' folder]     (after tools/dev/setup.sh)
import { isMainThread, parentPort, workerData } from "node:worker_threads";
import { B, E, onBoth, start } from "./fm1-run.mjs";
if (isMainThread) await onBoth(import.meta.url, "chord test", (check, name, r) => {
    check(!r.halted && r.quiet < 0.001, name + ": silent before (peak " + r.quiet.toFixed(4) + ")");
    check(r.triad > 0.01, name + ": a white key plays its chord (peak " + r.triad.toFixed(2) + ")");
    check(r.off < 0.2 && r.on > 0.6, name + ": the M7 button lights on the screen, pressed under it (" + r.off.toFixed(2) + " -> " + r.on.toFixed(2) + ")");
    check(r.after < 0.01, name + ": all let go: silent (peak " + r.after.toFixed(4) + ")");
    check(r.late === 0, name + ": the song and 8 chords with their bass: no late sound (" + r.late + ")");
});
const { run, key, tap, turn, lcd, pic, late, halted } = await start(workerData);
const { SEL, PLAY, KEY } = B, C4 = 7, Gs3 = 3, WHITE = [7, 9, 11, 12, 14, 16, 18, 19];
run(6100); const quiet = run(200);
tap(SEL); tap(SEL); tap(SEL); turn(E.KNOB2, 1); run(300);
key(KEY + C4, 1); const triad = run(400); const a = lcd(); pic("triad");
key(KEY + Gs3, 1); run(300); const m = lcd(); pic("m7"); key(KEY + Gs3, 0); key(KEY + C4, 0);
const lit = l => { let n = 0, o = 0; for (let y = 96; y < 126; y++) for (let X = 23; X < 39; X++) { const v = l[y * 240 + X]; n++; if (v >> 11 > 27 && (v >> 5 & 63) > 34 && (v >> 5 & 63) < 44 && (v & 31) < 12) o++; } return o / n; }, off = lit(a), on = lit(m);   /* (its cap: orange) */
tap(KEY + Gs3); run(2500); const after = run(300);
turn(E.KNOB3, 1); tap(PLAY); const l0 = late();
for (const w of WHITE) { key(KEY + w, 1); run(250); key(KEY + w, 0); } pic("song"); const slow = late() - l0;
parentPort.postMessage({ halted: halted(), quiet, triad, off, on, after, late: slow });
