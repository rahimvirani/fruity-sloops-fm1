// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops: a project of the library as WAV files: the whole song, or a file for each track.
import { TRACKS, SAMPLE } from "./fm1.js";
import { unpack, FMS, KITS } from "./library.js";
import { facts, render, level, wavHead, ALL, TEXTURE, RATE } from "./render.js";
import { crc32, w16, w32 } from "./midi.js";
const MOST = 700e6;                                       /* bytes at once: more, and a phone stops the app */
const breathe = () => new Promise(r => setTimeout(r, 0));
let compiled = null;
const engine = () => compiled ||= fetch(new URL("./sloop.wasm", import.meta.url)).then(r => { if (!r.ok) throw new Error("The app's sound could not be loaded"); return r.arrayBuffer(); }).then(b => WebAssembly.compile(b)).catch(e => { compiled = null; throw e; });

/* what plays a project beside itself: your FM patches and drum kits (the latest backup), your samples (the FM-1's) */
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

const kept = [];                                          /* your samples read from the FM-1, as long as they are the same */
async function samples(keeper, slots, part) {
  const l = []; let k = 0;
  for (const s of slots) await keeper.only(async () => {
    const m = await keeper.fm.mark(SAMPLE, s); if (m && !(kept[s]?.crc === m.crc && kept[s].d.length === m.len)) kept[s] = { crc: m.crc, d: await keeper.fm.read(SAMPLE, x => part((k + x) / slots.length), s) };
    if (m) l[s] = kept[s].d; k++; });
  return l;
}
function worker() {                                       /* one that has started, or null: this browser has none for us */
  return new Promise(ok => { let w; try { w = new Worker(new URL("./render-worker.js", import.meta.url), { type: "module" }); } catch { ok(null); return; }
    const no = setTimeout(() => { w.terminate(); ok(null); }, 4000); w.onerror = e => { e.preventDefault?.(); clearTimeout(no); w.terminate(); ok(null); }; w.onmessage = () => { clearTimeout(no); w.onerror = null; ok(w); }; });
}
const inWorker = (w, job, part) => new Promise((ok, no) => { w.onmessage = ({ data: d }) => d.r ? ok(d.r) : d.bad ? no(new Error(d.bad)) : part(d.part); w.onerror = w.onmessageerror = () => no(new Error("The export stopped: the phone may be out of memory")); w.postMessage(job); });

/* stems: null the song, else the tracks. -> { files: [{ name, blob }], down: dB the stems went down, seconds } */
export async function make(lib, v, a, { name, stems = null, loops = 4, keeper = null, names = null, part = () => {} }) {
  const jobs = stems ? inOrder(stems) : [ALL]; if (!jobs.length) throw new Error("Choose a track");
  if (size(a, jobs.length, loops) > MOST) throw new Error(stems && jobs.length > 1 ? "Too long to make so many at once. Choose fewer tracks" : "This is too long to export");
  const mod = await engine(), f = await files(lib, v), ask = a.slots.length ? .3 : 0;
  if (a.slots.length) { if (!keeper) throw new Error("Connect the FM-1: this project plays your samples, which are on it"); f.samples = await samples(keeper, a.slots, x => part(x * ask)); }
  const done = jobs.map(() => 0), told = (i, x) => { done[i] = x; part(ask + (.97 - ask) * done.reduce((p, q) => p + q, 0) / jobs.length); }, out = []; let next = 0;
  const lanes = await Promise.all(Array.from({ length: Math.min(jobs.length, 3, Math.max(1, (navigator.hardwareConcurrency || 4) - 1)) }, worker));
  const all = lanes.filter(Boolean); if (!all.length) all.push(null);
  try { await Promise.all(all.map(async w => { while (next < jobs.length) { const i = next++, job = { stem: jobs[i], loops }; out[i] = w ? await inWorker(w, { mod, files: f, ...job }, x => told(i, x)) : await render(mod, f, { ...job, part: x => told(i, x), breathe }); told(i, 1); } })); }
  finally { for (const w of all) w?.terminate(); }
  const down = stems ? await level(out, breathe) : 0; part(1);
  return { down, seconds: out[0].frames / RATE, files: out.map((r, i) => ({ name: name + (stems ? " - " + stemName(jobs[i], names) : "") + ".wav", blob: new Blob([wavHead(r.data.length), r.data], { type: "audio/wav" }) })) };
}
/* several files in one, for a browser that saves one at a time: a zip, nothing in it squeezed */
export async function zip(l) {
  const out = [], dir = [], enc = new TextEncoder(); let at = 0, len = 0;
  for (const f of l) {
    const n = enc.encode(f.name), d = new Uint8Array(await f.blob.arrayBuffer()), h = [20, 0, 0, 8, 0, 0, 0, 0, 33, 90, ...w32(crc32(d)), ...w32(d.length), ...w32(d.length), ...w16(n.length), 0, 0];
    out.push(Uint8Array.from([80, 75, 3, 4, ...h]), n, f.blob); const c = Uint8Array.from([80, 75, 1, 2, 20, 0, ...h, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ...w32(at)]); dir.push(c, n); at += 30 + n.length + d.length; len += c.length + n.length;
  }
  return new Blob([...out, ...dir, Uint8Array.from([80, 75, 5, 6, 0, 0, 0, 0, ...w16(l.length), ...w16(l.length), ...w32(len), ...w32(at), 0, 0])], { type: "application/zip" });
}
