// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops: a project file read (app/project.c), for what the app shows and to tell projects apart.
import { crc32 } from "./midi.js";
const NTRK = 5, FT = 8, TPS = 96, DRUM = 3, HOME = 80;
export const isProject = d => d.length > 16 && d[0] === 0x47 && d[1] === 0x42 && d[2] === 0x50 && d[3] === 0x4A && d[4] >= 1 && d[4] <= 17;   /* "GBPJ" */

/* { bpm, notes, bars (of its song), pats: [track][pattern] -> its notes or null, sounds: [track] -> number, digest }; it throws on a file cut short */
export function readProject(d) {
  if (!isProject(d)) throw new Error("This is not a SLOOP 3 project");
  const v = new DataView(d.buffer, d.byteOffset, d.length), ver = d[4]; let o = 5;
  const r8 = () => v.getUint8(o++), r16 = () => { const x = v.getUint16(o, true); o += 2; return x; }, rf = () => { const x = v.getFloat32(o, true); o += 4; return x; };
  const rv = () => { let x = 0; for (let k = 0; k < 21; k += 7) { const b = r8(); x |= (b & 127) << k; if (!(b & 128)) return x; } throw new Error("A bad number in the project"); };
  const grid = () => { const c = rv(), x = c >> 2; return (c & 3) === 0 ? x * TPS : (c & 3) === 1 ? x * TPS - 2 : x; };
  const p = { ver, bpm: Math.round(rf() * 10) / 10, notes: 0, bars: 0, pats: Array.from({ length: NTRK }, () => Array(8).fill(null)), sounds: Array(NTRK).fill(0xFFFF), digest: 0 };
  o += FT * (4 + 4 * (ver >= 12 ? 48 : ver >= 5 ? 24 : 16) + 16 + 3);
  for (let c = r16(); c > 0; c--) {
    const t = r8(), i = r8(), steps = r16(), n = r16(), locks = ver >= 2 ? r8() : 0, ev = [];
    if (ver >= 15) {
      const packed = r8(), bytes = r16(), end = o + bytes;
      let tick = 0, vel = 100, len = TPS - 2, note = 60;
      for (let e = 0; e < n; e++) {
        if (!packed) { ev.push({ tick: r16(), len: r16(), note: r8(), vel: r8(), cond: r8(), rat: r8() }); continue; }
        const b = r8(); note = (b & 15) === 15 ? r8() : note + (b & 15) - 7; if (!(b & 128 && e)) tick += grid();
        if (b & 64) vel = r8(); if (b & 32) len = grid(); let cond = 0, rat = 1; if (b & 16) { cond = r8(); rat = r8(); }
        ev.push({ tick, len, note, vel, cond, rat });
      }
      if (o !== end) throw new Error("A pattern of the project is damaged");
    } else for (let e = 0; e < n; e++) ev.push({ tick: r16(), len: r16(), note: r8(), vel: r8(), cond: ver >= 2 ? r8() : 0, rat: ver >= 2 ? r8() : 1 });
    o += 3 * locks;
    if (t < NTRK && i < 8 && n) { p.pats[t][i] = { steps, ev }; p.notes += n; }
  }
  if (ver >= 2) { const n = r16(); p.bars = n ? r16() : (r16(), 0); o += n * (3 + FT); }
  let home = 0;
  if (ver >= 13) {
    o += 1 + 8 + FT + 1 + FT + 5 * FT + 4 + FT + 11 * FT + 1 + 34 * FT + 2 * FT + 8;
    for (let t = 0; t < NTRK; t++) for (let m = r16(); m; m &= m - 1) o += 8 + 48 + (t === DRUM ? 34 : 0);
    home = o; o += HOME; for (let t = 0; t < NTRK; t++) p.sounds[t] = r16();
  }
  if (o > d.length) throw new Error("The project is cut short");
  /* the FM-1's own settings (its lights, its menu) are kept in the file too, and are not the music: left out */
  const m = home ? d.slice() : d; if (home) m.fill(0, home, home + HOME);
  p.digest = crc32(m); return p;
}
/* how much of the smaller one's notes the other has too, on the same track, pattern, time and key: 0 to 1 */
export function alike(a, b) {
  let same = 0;
  for (let t = 0; t < NTRK; t++) for (let i = 0; i < 8; i++) {
    const x = a.pats[t][i], y = b.pats[t][i]; if (!x || !y) continue;
    const s = new Set(x.ev.map(e => e.tick << 7 | e.note)); for (const e of y.ev) if (s.delete(e.tick << 7 | e.note)) same++;
  }
  return same / Math.max(1, Math.min(a.notes, b.notes));
}
