// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops (2026-12-30): the firmware as built, on the emulated FM-1, once for each flash chip: a song made on the
// Playlist with its keys and knobs, played, zoomed and edited as it plays: it sounds, none late, the playhead moves.
//   node tools/dev/playlist-test.mjs [fw.area] [pictures' folder]     (after tools/dev/setup.sh)
import { isMainThread, parentPort, workerData } from "node:worker_threads";
import { B, E, onBoth, start } from "./fm1-run.mjs";
if (isMainThread) await onBoth(import.meta.url, "playlist test", (check, name, r) => {
  check(!r.halted && r.clips > 0.15, name + ": the song made shows its clips (" + r.clips.toFixed(2) + " of the lanes)");
  check(r.cut < r.clips, name + ": a clip off leaves the screen (" + r.cut.toFixed(2) + ")");
  check(r.peak > 0.02, name + ": the song plays (peak " + r.peak.toFixed(2) + ")");
  check(r.at[0] >= 0 && r.at[1] > r.at[0], name + ": the playhead moves (" + r.at.join(" -> ") + ")");
  check(r.late === 0, name + ": played, zoomed, 8 edits: no late sound (" + r.late + ")");
});
const { run, tap, turn, lcd, pic, late, halted } = await start(workerData), W = [0, 2, 4, 6, 7, 9, 11, 12, 14, 16, 18, 19, 21, 23, 24, 26].map(k => B.KEY + k);
/* how much of the five lanes is a colour, not a grey; the playhead's column (green, over the ruler's foot) */
const lanes = l => { let n = 0, c = 0; for (let y = 50; y < 180; y += 3) for (let X = 18; X < 238; X += 2) { const v = l[y * 240 + X], q = [v >> 11, v >> 6 & 31, v & 31]; n++; if (Math.max(...q) - Math.min(...q) > 9) c++; } return c / n; };
const head = l => { for (let X = 16; X < 240; X++) { let n = 0; for (let y = 46; y < 180; y += 4) { const v = l[y * 240 + X]; if (v >> 11 > 17 && v >> 11 < 23 && (v >> 5 & 63) > 54 && (v & 31) < 14) n++; } if (n > 25) return X; } return -1; };
run(6100); tap(B.HOME); tap(B.SAVE); run(200); pic("empty");
turn(E.KNOB4, 3); tap(W[10]); run(300); const clips = lanes(lcd()); pic("made");
tap(B.KEY + 13); run(300); const cut = lanes(lcd()); tap(B.KEY + 13);
turn(E.KNOB1, -4); tap(W[12]); const l0 = late(); tap(B.PLAY); const p1 = run(1500), a1 = head(lcd()); pic("plays"); const p2 = run(1500), a2 = head(lcd());
turn(E.PRESETS, 1); turn(E.PRESETS, 1); turn(E.PRESETS, -1); turn(E.PRESETS, -1);
for (const k of [B.KEY + 13, W[10], W[9], B.KEY + 15, W[8], W[10], B.KEY + 13, B.KEY + 15]) { tap(k); run(150); }
turn(E.KNOB2, 1); turn(E.KNOB3, -2); run(1500); pic("edited");
parentPort.postMessage({ halted: halted(), clips, cut, peak: Math.max(p1, p2), at: [a1, a2], late: late() - l0 });
