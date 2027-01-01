// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops: a project of the library as files: the whole song or each track as WAV, its notes as MIDI, or all for FL Studio,
// on a computer or on a phone (FL Studio Mobile).
import { TRACKS } from "./fm1.js";
import { unpack, FMS, KITS } from "./library.js";
import { midiFile, flSteps } from "./midifile.js";
import { flm, plain } from "./flm.js";
import { facts, notes, render, level, even, wavHead, ALL, TEXTURE, RATE } from "./render.js";
import { crc32, w16, w32 } from "./midi.js";
const MOST = 700e6;                                       /* bytes at once: more, and a phone stops the app */
const breathe = () => new Promise(r => setTimeout(r, 0));
let compiled = null;
const engine = () => compiled ||= fetch(new URL("./sloop.wasm", import.meta.url)).then(r => { if (!r.ok) throw new Error("The app's sound could not be loaded"); return r.arrayBuffer(); }).then(b => WebAssembly.compile(b)).catch(e => { compiled = null; throw e; });

/* what plays a project beside itself: your FM patches and drum kits (the latest backup), your samples (the ones it had, or has now) */
async function files(lib, v) {
  const f = { project: await lib.store.read(v.path), samples: [] };
  if (lib.sets[0]) for (const p of unpack(await lib.store.read(lib.sets[0].path))) { if (p.kind === FMS) f.fm = p.data; if (p.kind === KITS) f.kits = p.data; }
  return f;
}
export async function about(lib, v) { const f = await files(lib, v), a = await facts(await engine(), f); return { ...a, lost: a.fm && !f.fm }; }
export const size = (a, n, loops) => n * 6 * RATE * (a.seconds * (a.bars ? 1 : loops) + 3);
/* a name for each stem: its number and its sound, as the FM-1 shows them */
export const stemName = (t, names) => t === TEXTURE ? "6 TEXTURE" : TRACKS.indexOf(t) + 1 + " " + (names?.[t] || (t === 3 ? "DRUMS" : "SYNTH"));
export const inOrder = l => [...l].sort((a, b) => (stemName(a) < stemName(b) ? -1 : 1));

function worker() {                                       /* one that has started, or null: this browser has none for us */
  return new Promise(ok => { let w; try { w = new Worker(new URL("./render-worker.js", import.meta.url), { type: "module" }); } catch { ok(null); return; }
    const no = setTimeout(() => { w.terminate(); ok(null); }, 4000); w.onerror = e => { e.preventDefault?.(); clearTimeout(no); w.terminate(); ok(null); }; w.onmessage = () => { clearTimeout(no); w.onerror = null; ok(w); }; });
}
const inWorker = (w, job, part) => new Promise((ok, no) => { w.onmessage = ({ data: d }) => d.r ? ok(d.r) : d.bad ? no(new Error(d.bad)) : part(d.part); w.onerror = w.onmessageerror = () => no(new Error("The export stopped: the phone may be out of memory")); w.postMessage(job); });

/* stems: null the song, else the tracks. plays: your samples it plays (library.js plays). -> { files: [{ name, blob }], down: dB the stems went down, seconds } */
export async function make(lib, v, a, { name, stems = null, loops = 4, plays = [], names = null, part = () => {} }) {
  const jobs = stems ? inOrder(stems) : [ALL]; if (!jobs.length) throw new Error("Choose a track");
  if (size(a, jobs.length, loops) > MOST) throw new Error(stems && jobs.length > 1 ? "Too long to make so many at once. Choose fewer tracks" : "This is too long to export");
  const mod = await engine(), f = await files(lib, v);
  for (const p of plays) { if (p.lost) throw new Error(p.lost); if (p.v) { const L = await lib.lookSample(p.v); if (!L.d) throw new Error(L.bad); f.samples[p.k] = L.d; } }
  const done = jobs.map(() => 0), told = (i, x) => { done[i] = x; part(.97 * done.reduce((p, q) => p + q, 0) / jobs.length); }, out = []; let next = 0;
  const lanes = await Promise.all(Array.from({ length: Math.min(jobs.length, 3, Math.max(1, (navigator.hardwareConcurrency || 4) - 1)) }, worker));
  const all = lanes.filter(Boolean); if (!all.length) all.push(null);
  try { await Promise.all(all.map(async w => { while (next < jobs.length) { const i = next++, job = { stem: jobs[i], loops }; out[i] = w ? await inWorker(w, { mod, files: f, ...job }, x => told(i, x)) : await render(mod, f, { ...job, part: x => told(i, x), breathe }); told(i, 1); } })); }
  finally { for (const w of all) w?.terminate(); }
  const down = stems ? await level(out, breathe) : 0; if (stems) await even(out, breathe); part(1);
  return { down, seconds: out[0].frames / RATE, files: out.map((r, i) => ({ name: name + (stems ? " - " + stemName(jobs[i], names) : "") + ".wav", blob: new Blob([wavHead(r.data.length), r.data], { type: "audio/wav" }) })) };
}
/* the song's notes: a MIDI file, or null: none. tracks: those wanted (null: all) */
async function midi(lib, v, { name, tracks, loops, names }) {
  const n = await notes(await engine(), await files(lib, v), { loops }), t = tracks || TRACKS; if (!n.on.some(e => t.includes(e.t))) return null;
  return { name: name + " " + n.bpm + " BPM.mid", blob: new Blob([midiFile(n, { title: name, tracks: t, names: [0, 1, 2, 3, 4].map(k => stemName(k, names)) })], { type: "audio/midi" }) };
}
export async function makeMidi(lib, v, a, { name, loops = 4, names = null }) {
  const m = await midi(lib, v, { name, loops, names }); if (!m) throw new Error("There are no notes in this project"); return { down: 0, seconds: a.seconds * (a.bars ? 1 : loops), files: [m] };
}
/* one zip: the stems, their notes, and what to do with them */
export async function makeFL(lib, v, a, { part = () => {}, loops = 4, ...o }) {
  const r = await make(lib, v, a, { ...o, loops, part: x => part(x * .9) }), m = await midi(lib, v, { ...o, loops, tracks: o.stems }), bars = a.bars || a.ticks * loops / 1536;
  const read = { name: "READ ME.txt", blob: new Blob([flSteps({ name: o.name, bpm: a.bpm, bars: bars % 1 ? 0 : bars, midi: m?.name, down: r.down })], { type: "text/plain" }) };
  return { ...r, files: [{ name: o.name + " " + a.bpm + " BPM.zip", blob: await zip([...r.files, ...(m ? [m] : []), read], x => part(.9 + x * .1)) }] };
}
/* a project FL Studio Mobile opens: a zip with it and the stems, and the notes beside it. A WAV there starts again when its clip goes on
 * longer, in lengths of whole beats: silence makes each a whole number of bars */
const HUE = [1, .785, .411, .077, .342, .6];                /* (the tracks' colours here, as near as its own come) */
export async function makeFLM(lib, v, a, { part = () => {}, loops = 4, ...o }) {
  const r = await make(lib, v, a, { ...o, loops, part: x => part(x * .9) }), title = plain(o.name), m = await midi(lib, v, { ...o, name: title, loops, tracks: o.stems }), bar = 240 / a.bpm * RATE, order = inOrder(o.stems);
  const stems = order.map((t, i) => { const name = plain(stemName(t, o.names), "Track " + (i + 1)), blob = r.files[i].blob, n = blob.size - 44, bars = Math.max(1, Math.ceil(n / 6 / bar - 1e-6)), all = Math.max(n, 6 * Math.round(bars * bar));
    return { name, bars, hue: HUE[t === TEXTURE ? 5 : TRACKS.indexOf(t)], path: "My Samples/" + title + "/" + name + ".wav", blob: new Blob([wavHead(all), blob.slice(44), new Uint8Array(all - n)], { type: "audio/wav" }) }; });
  const song = { name: title + ".flm", blob: new Blob([flm({ title, bpm: a.bpm, stems })]) };
  return { ...r, files: [{ name: title + ".zip", blob: await zip([song, ...stems.map(s => ({ name: s.path, blob: s.blob }))], x => part(.9 + x * .1)) }, ...(m ? [m] : [])] };
}
/* a file's CRC, a piece at a time: the page goes on meanwhile */
async function crcOf(b, part) { let c = 0; for (let o = 0; o < b.size; o += 1 << 20) { c = crc32(new Uint8Array(await b.slice(o, o + (1 << 20)).arrayBuffer()), c); part(Math.min(1, (o + (1 << 20)) / b.size)); } return c; }
/* several files in one: a zip, nothing in it squeezed */
export async function zip(l, part = () => {}) {
  const out = [], dir = [], enc = new TextEncoder(), all = l.reduce((s, f) => s + f.blob.size, 0) || 1; let at = 0, len = 0, did = 0;
  for (const f of l) {
    const n = enc.encode(f.name), z = f.blob.size, h = [20, 0, 0, 8, 0, 0, 0, 0, 33, 90, ...w32(await crcOf(f.blob, x => part((did + x * z) / all))), ...w32(z), ...w32(z), ...w16(n.length), 0, 0];
    out.push(Uint8Array.from([80, 75, 3, 4, ...h]), n, f.blob); const c = Uint8Array.from([80, 75, 1, 2, 20, 0, ...h, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ...w32(at)]); dir.push(c, n); at += 30 + n.length + z; did += z; len += c.length + n.length;
  }
  return new Blob([...out, ...dir, Uint8Array.from([80, 75, 5, 6, 0, 0, 0, 0, ...w16(l.length), ...w16(l.length), ...w32(len), ...w32(at), 0, 0])], { type: "application/zip" });
}
