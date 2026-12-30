// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops: a project made into sound: the firmware itself (sloop.wasm, phone/render/render.c), run as fast as the phone
// can. No page needed here: a worker's (render-worker.js), and the tests'.
//   files: { project, fm, kits, samples: [a slot's bytes or null, 4 times] }, all but the project may be missing
//   stem: -1 the whole song, else 0 to 4 a track (by its number in a project: DRUMS is 3), 5 the TEXTURE
import { readProject } from "./project.js";
export const RATE = 44100, SUM = -2, ALL = -1, TEXTURE = 5;   /* SUM: the song before its limiter, what the stems add up to */
const SLOT = [0xA0000, 0xB4000, 0xC8000, 0xE7000], FM6 = 0x78000, SYN = 0x79000, ROOM = 8;   /* ROOM: a stem kept 18 dB down until the loudest is known */
export async function open(mod, files, { fm1 = false } = {}) {
  const x = (await WebAssembly.instantiate(mod, {})).exports, put = (at, d) => { new Uint8Array(x.memory.buffer).set(d, at); return d.length; };
  const flash = x.flash(); new Uint8Array(x.memory.buffer, flash, 0x100000).fill(255);
  files.samples?.forEach((d, k) => d && put(flash + SLOT[k], d)); if (files.fm) put(flash + FM6, files.fm); if (files.kits) put(flash + SYN, files.kits);
  readProject(files.project);                             /* (the firmware opens an empty one instead of one cut short: this throws) */
  if (files.project.length > x.room()) throw new Error("This project is too big");
  put(x.project(), files.project); const r = x.boot(files.project.length, fm1 ? 1 : 0); if (r) throw new Error("This project cannot be played here (" + r + ")");
  return x;
}
/* what a project is, for the choice of what to export: slots, fm: your samples and FM patches it plays */
export async function facts(mod, files) {
  const x = await open(mod, files), bars = x.bars(), song = bars > 0 ? 1 : 0, need = x.needs(song), bits = (m, n) => [...Array(n).keys()].filter(k => m >> k & 1);
  const ticks = song ? bars * 1536 : x.loop_ticks();
  return { bpm: Math.round(x.bpm() * 10) / 10, bars, ticks, seconds: ticks / 384 * 60 / (Math.round(x.bpm() * 10) / 10), stems: bits(x.stems(song), 6), slots: bits(need, 4), fm: !!(need & 16), dust: !!x.dust() };
}
/* the sound: { data: 24-bit stereo frames, frames, peak }, a stem ROOM times down. loops: a project with no song, so many times */
export async function render(mod, files, { stem = ALL, loops = 4, part = () => {}, breathe = null, fm1 = false } = {}) {   /* breathe: waited for now and then (no worker: the page goes on) */
  const x = await open(mod, files, { fm1 }), song = x.bars() > 0 ? 1 : 0, k = 8388608 / (stem === ALL ? 1 : ROOM), pcm = x.pcm();
  const secs = x.play(song, loops, stem) / 384 * 60 / x.bpm(); let d = new Uint8Array(6 * Math.ceil(RATE * (secs + 5))), o = 0, peak = 0, n, at = 0, t = performance.now();
  while ((n = x.half())) {
    if (o + 6 * n > d.length) { const e = new Uint8Array(d.length + 6 * RATE * 10); e.set(d); d = e; }
    const f = new Float32Array(x.memory.buffer, pcm, 2 * n);
    for (let i = 0; i < 2 * n; i++) { const a = Math.abs(f[i]); if (a > peak) peak = a; let v = Math.round(f[i] * k); v = v > 8388607 ? 8388607 : v < -8388608 ? -8388608 : v; d[o++] = v; d[o++] = v >> 8; d[o++] = v >> 16; }
    if (++at % 64 === 0 && performance.now() - t > 40) { part(x.part()); if (breathe) await breathe(); t = performance.now(); }
  }
  if (x.trouble()) console.warn("render", x.trouble());
  return { data: d.subarray(0, o), frames: o / 6, peak, trouble: x.trouble() };
}
const PER = 384;                                          /* ticks a beat, the sequencer's own */
export function readLog(x, n, l) { const v = new DataView(x.memory.buffer, x.note_log(), 8 * n); for (let i = 0; i < 8 * n; i += 8) l.push({ tick: v.getUint32(i, true), t: v.getUint8(i + 4), note: v.getUint8(i + 5), vel: v.getUint8(i + 6) }); }
/* every note as the FM-1 plays it: { bpm, end, per, on: [{ tick, len, t (the track, as in a project), note, vel }] }, the times in ticks, per a beat.
 * Its fills, chances, repeats, swing and mutes are in it, the same as in the WAV. The drums by their General MIDI notes */
export async function notes(mod, files, { loops = 4 } = {}) {
  const x = await open(mod, files), log = [], on = [], held = new Map(), end = x.play(x.bars() > 0 ? 1 : 0, loops, ALL);
  do readLog(x, x.notes(), log); while (!x.done());
  for (const e of log) { const k = e.t << 7 | e.note, h = held.get(k); if (h) { h.len = Math.max(1, e.tick - h.tick); held.delete(k); } if (e.vel) { const n = { ...e, len: Math.max(1, end - e.tick) }; on.push(n); held.set(k, n); } }
  return { bpm: Math.round(x.bpm() * 10) / 10, end, per: PER, on };
}
/* stems, all by the same amount: as loud as in the song, or lower if one would clip. The dB they went down (0: none) */
export async function level(l, breathe = null) {
  const top = Math.max(...l.map(s => s.peak)), g = top > 1 ? 0.98 / top : 1;
  for (const { data: d } of l) { await breathe?.(); for (let i = 0; i < d.length; i += 3) { let v = Math.round(((d[i] | d[i + 1] << 8 | d[i + 2] << 16) << 8 >> 8) * ROOM * g); v = v > 8388607 ? 8388607 : v < -8388608 ? -8388608 : v; d[i] = v; d[i + 1] = v >> 8; d[i + 2] = v >> 16; } }
  return -20 * Math.log10(g);
}
/* stems, all as long as the longest: each ends when its own echo has died away, and silence is put after the others */
export async function even(l, breathe = null) {
  const n = Math.max(...l.map(s => s.data.length)); for (const s of l) if (s.data.length < n) { const d = s.data; s.data = d.byteOffset + n <= d.buffer.byteLength ? new Uint8Array(d.buffer, d.byteOffset, n).fill(0, d.length) : new Uint8Array(n); if (s.data.buffer !== d.buffer) s.data.set(d); s.frames = n / 6; await breathe?.(); }
}
export function wavHead(bytes) {
  const h = new Uint8Array(44), v = new DataView(h.buffer), s = (o, t) => { for (let i = 0; i < 4; i++) h[o + i] = t.charCodeAt(i); };
  s(0, "RIFF"); v.setUint32(4, 36 + bytes, true); s(8, "WAVE"); s(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
  v.setUint32(24, RATE, true); v.setUint32(28, RATE * 6, true); v.setUint16(32, 6, true); v.setUint16(34, 24, true); s(36, "data"); v.setUint32(40, bytes, true); return h;
}
