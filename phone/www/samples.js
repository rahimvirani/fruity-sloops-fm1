// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops: a sample as a slot of the FM-1 holds it (USR1 to USR4, engine/sample.h), made and read here. The same bytes
// as SLOOP's web editor writes (web/src/files.js), so what either sends, the other reads.
//   "FSMP", 1, its zones (1 to 16), its name (8 letters), its length and CRC; a zone: a sound, or a slice, on its keys;
//   at 512 the sound: 4 bits a sample (IMA ADPCM), one channel, 22.05 kHz, or 16 or 11 when it is long
import { crc32, u16, u32 } from "./midi.js";
export const RATE = 22050, RATES = [22050, 16000, 11025], SLOTS = 4, SLICES = 16, HEAD = 512, SPACE = 0x14000 - HEAD;
export const MOST = SPACE * 2 - 64, SHORT = 256;          /* samples in a slot; the shortest slice */
const KEYS = [36, 35, 38, 39, 42, 46, 44, 37, 40, 43, 48, 49, 51, 70, 63, 56];   /* the keys of slices 1 to 16: the drum track's pads in order */
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const slotName = k => "USR" + (k + 1);
export const shortName = s => s.normalize("NFKD").toUpperCase().replace(/[^A-Z0-9 ]/g, "").replace(/\s+/g, " ").trim().slice(0, 8).trim() || "SAMPLE";   /* (the FM-1's letters) */

const STEP = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767];
const NEXT = [-1, -1, -1, -1, 2, 4, 6, 8];
function pack4(x, ls) {                                    /* with where it stood at the loop's start, kept in the zone */
  let pred = 0, idx = 0, pred0 = 0, idx0 = 0; const o = new Uint8Array(x.length + 1 >> 1);
  for (let n = 0; n < x.length; n++) {
    if (n === ls) { pred0 = pred; idx0 = idx; }
    const step = STEP[idx]; let d = clamp(Math.round(x[n] * 32767), -32768, 32767) - pred, c = 0, v = step >> 3; if (d < 0) { c = 8; d = -d; }
    if (d >= step) { c |= 4; d -= step; v += step; } if (d >= step >> 1) { c |= 2; d -= step >> 1; v += step >> 1; } if (d >= step >> 2) { c |= 1; v += step >> 2; }
    pred = clamp(c & 8 ? pred - v : pred + v, -32768, 32767); idx = clamp(idx + NEXT[c & 7], 0, 88); o[n >> 1] |= c << (n & 1 ? 4 : 0);
  }
  return { o, pred: pred0, idx: idx0 };
}
function unpack4(d, n) {
  let pred = 0, idx = 0; const x = new Float32Array(n);
  for (let i = 0; i < n; i++) { const c = d[i >> 1] >> (i & 1 ? 4 : 0) & 15, step = STEP[idx]; let v = step >> 3; if (c & 4) v += step; if (c & 2) v += step >> 1; if (c & 1) v += step >> 2; pred = clamp(c & 8 ? pred - v : pred + v, -32768, 32767); idx = clamp(idx + NEXT[c & 7], 0, 88); x[i] = pred / 32768; }
  return x;
}
/* to another rate, what is above the new one's reach taken out first (a windowed sinc) */
export function resample(x, from, to) {
  if (from === to || !x.length) return x;
  const n = Math.max(1, Math.round(x.length * to / from)), k = from / to, cut = Math.min(1, to / from) * 0.94, W = Math.ceil(24 / cut), o = new Float32Array(n);
  /* the filter depends only on where a new sample falls between two old ones: made once for each such place, there are few */
  const span = Math.floor(W) + 1, made = new Map();
  for (let i = 0; i < n; i++) {
    const c = i * k, m = Math.floor(c), at = (i * from) % to; let f = made.get(at);
    if (!f) { f = new Float64Array(2 * span + 1); for (let j = -span; j <= span; j++) { const t = j - (c - m), p = Math.PI * t * cut; if (Math.abs(t) <= W) f[j + span] = (t ? Math.sin(p) / p : 1) * (0.5 + 0.5 * Math.cos(Math.PI * t / (W + 1))); } made.set(at, f); }
    const a = Math.max(0, m - span), b = Math.min(x.length - 1, m + span); let s = 0, g = 0;
    for (let j = a, q = a - m + span; j <= b; j++, q++) { s += x[j] * f[q]; g += f[q]; }
    o[i] = s / g;
  }
  return o;
}
export const peakOf = x => { let p = 0; for (const v of x) { const a = Math.abs(v); if (a > p) p = a; } return p; };
export const rateFor = (n, want = 0) => want || RATES.find(r => n * r / RATE <= MOST) || RATES[2];      /* the best that fits n samples of 22.05 kHz */

/* parts: the sounds (22.05 kHz, -1 to 1), one or a slice each. loop: where it loops from, in samples of the only part, or null.
 * root: the key it plays at its own pitch. keys: the slices' own, else the pads in order. loud: brought up to the top together */
export function build({ name, parts, rate = 0, loop = null, root = 60, keys = null, loud = true }) {
  if (!parts.length || parts.length > SLICES || parts.some(p => !p.length)) throw new Error("There is no sound in it");
  const total = parts.reduce((n, p) => n + p.length, 0), R = rateFor(total, rate), many = parts.length > 1, pk = parts.reduce((m, p) => Math.max(m, peakOf(p)), 0), g = pk > 1 || (loud && pk > 0.001) ? 0.98 / pk : 1;
  if (total * R / RATE > MOST) throw new Error("It is too long for a slot");
  const d = new Uint8Array(HEAD + SPACE), v = new DataView(d.buffer); d.fill(0, 0, 480); d.fill(255, 480, HEAD); d.set([0x46, 0x53, 0x4D, 0x50, 1, 0, parts.length]);
  [...shortName(name)].forEach((c, i) => { d[8 + i] = c.charCodeAt(0); }); let used = 0;
  parts.forEach((p, i) => {
    let x = resample(p, RATE, R); if (g !== 1) x = x.map(s => s * g); if (x.length < 2) x = Float32Array.of(x[0], 0);
    const n = x.length, looped = !many && loop !== null, ls = looped ? clamp(Math.round(loop * R / RATE), 0, n - 2) : n - 1, z = pack4(x, ls), key = many ? keys?.[i] ?? KEYS[i] : root, o = 32 + 28 * i;
    if (used + z.o.length > SPACE) throw new Error("It is too long for a slot"); d.set(z.o, HEAD + used);
    [used, n, ls, n - 1, Math.round(R / 44100 * 65536)].forEach((w, k) => v.setUint32(o + 4 * k, w, true)); v.setInt16(o + 20, key * 16, true); v.setInt16(o + 22, z.pred, true); d.set([z.idx, many ? key : 0, many ? key : 127, looped ? 1 : 0], o + 24);
    used += z.o.length + (z.o.length & 1);
  });
  v.setUint32(16, used, true); v.setUint32(20, crc32(d.subarray(HEAD, HEAD + used)), true); return d.slice(0, HEAD + used);
}
/* a slot's own number: its header, which has its sound's CRC in it. 0: an empty slot */
export const idOf = d => crc32(d.subarray(0, 480));
export const isSample = d => d.length > HEAD && d[0] === 0x46 && d[1] === 0x53 && d[2] === 0x4D && d[3] === 0x50;
/* { id, name, seconds, rate, slices (0: one sound), zones: [{ off, n, ls, looped, rate, key, lo, hi }] }; it throws on one the FM-1 would refuse */
export function readSample(d) {
  const bad = why => { throw new Error(why); }, v = new DataView(d.buffer, d.byteOffset, d.length); if (!isSample(d)) bad("This is not a sample of the FM-1");
  const nz = d[6], len = u32(d, 16); if (u16(d, 4) !== 1 || !nz || nz > SLICES || len > SPACE) bad("This sample is damaged");
  if (d.length < HEAD + len) bad("The sample is cut short"); if (crc32(d.subarray(HEAD, HEAD + len)) !== u32(d, 20)) bad("This sample is damaged");
  const zones = Array.from({ length: nz }, (_, i) => { const o = 32 + 28 * i; return { off: u32(d, o), n: u32(d, o + 4), ls: u32(d, o + 8), le: u32(d, o + 12), idx: d[o + 24], rate: Math.round(u32(d, o + 16) / 65536 * 44100), key: v.getInt16(o + 20, true) / 16, lo: d[o + 25], hi: d[o + 26], looped: d[o + 27] }; });
  /* (as the FM-1 checks it, smp_user_head_ok; no >> on a length from a file: past 2^31 it turns negative. And no rate so low that
   * a small file would be hours of sound) */
  for (const z of zones) if (!z.n || z.off + Math.ceil(z.n / 2) > len || z.ls > z.le || z.le >= z.n || z.idx > 88 || z.lo > z.hi || z.rate < 1000 || z.rate > 176400) bad("This sample is damaged");
  let name = ""; for (let i = 8; i < 16 && d[i]; i++) name += String.fromCharCode(d[i]);
  return { id: idOf(d), name: name.trim() || "SAMPLE", seconds: zones.reduce((s, z) => s + z.n / z.rate, 0), rate: zones[0].rate, slices: nz > 1 ? nz : 0, zones };
}
/* its sound again: a part for each zone, at the zone's rate */
export const sounds = (d, s = readSample(d)) => s.zones.map(z => unpack4(d.subarray(HEAD + z.off), z.n));
export function join(l) { const o = new Float32Array(l.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of l) { o.set(p, at); at += p.length; } return o; }
/* a WAV of it, 16 bits, one channel */
export function wav(x, rate) {
  const f = new Uint8Array(44 + 2 * x.length), v = new DataView(f.buffer), s = (o, t) => { for (let i = 0; i < 4; i++) f[o + i] = t.charCodeAt(i); };
  s(0, "RIFF"); v.setUint32(4, 36 + 2 * x.length, true); s(8, "WAVE"); s(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, "data"); v.setUint32(40, 2 * x.length, true);
  for (let i = 0; i < x.length; i++) v.setInt16(44 + 2 * i, clamp(Math.round(x[i] * 32767), -32768, 32767), true); return f;
}

/* ---- where to cut: x from a to b; the cuts between */
export function tidyCuts(l, a, b) { const o = []; for (const c of l.map(Math.round).filter(c => c >= a + SHORT && c <= b - SHORT).sort((p, q) => p - q)) if (!o.length || c - o.at(-1) >= SHORT) o.push(c); return o.slice(0, SLICES - 1); }
export const evenCuts = (a, b, n) => tidyCuts(Array.from({ length: n - 1 }, (_, i) => a + (b - a) * (i + 1) / n), a, b);
/* on its hits, as SLOOP's editor finds them: where the bright part, or all of it, rises; the strongest, 70 ms apart at least */
export function hitCuts(x, a, b, most) {
  const H = 128, W = 512, n = Math.floor((b - a - W) / H); if (n < 8) return []; const hi = new Float32Array(n), all = new Float32Array(n), up = new Float32Array(n); let top = 0;
  for (let f = 0; f < n; f++) { let e = 0, g = 0; const s = a + f * H; for (let i = s + 1; i < s + W; i++) { const d = x[i] - x[i - 1]; e += d * d; g += x[i] * x[i]; } hi[f] = Math.log(e + 1e-7); all[f] = Math.log(g + 1e-7); }
  const rise = (l, f) => Math.max(0, l[f] - (l[f - 1] + l[f - 2] + l[f - 3]) / 3); for (let f = 3; f < n; f++) { up[f] = rise(hi, f) + 0.5 * rise(all, f); top = Math.max(top, up[f]); }
  const gap = Math.round(0.07 * RATE / H), peaks = [], keep = [];
  for (let f = 3; f < n; f++) { let is = up[f] >= top * 0.15 && up[f] > 0; for (let k = -3; is && k <= 3; k++) if (k && up[f + k] > up[f]) is = false; if (is) peaks.push(f); }
  for (const f of peaks.sort((p, q) => up[q] - up[p])) { if (keep.length >= most - 1) break; if (!keep.some(g => Math.abs(g - f) < gap)) keep.push(f); }
  const start = s => { let m = 0; for (let i = s + 1; i < s + W; i++) m = Math.max(m, Math.abs(x[i] - x[i - 1])); let i = s + 1; while (i < s + W && Math.abs(x[i] - x[i - 1]) < m * 0.5) i++; i = Math.max(a + 1, i - 44); for (let k = 0; k < 66 && i > a + 1; k++, i--) if (x[i] * x[i - 1] <= 0) break; return i; };   /* (a little before its first sharp step, where it crosses nothing) */
  return tidyCuts(keep.map(f => start(a + f * H)), a, b);
}
