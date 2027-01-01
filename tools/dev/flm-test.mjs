// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops: the export for FL Studio Mobile (phone/www/flm.js), read back: every piece as long as in a project that app saved
// itself (4.10.19, the one in Honeydew's tests), the tempo, a track for each stem, each WAV where the project says and whole bars long.
// It is not FL Studio Mobile: only that app shows that it opens them.   node tools/dev/flm-test.mjs
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { flm, plain } from "../../phone/www/flm.js";
let fails = 0; const check = (c, w) => { console.log((c ? "ok   " : "FAIL ") + w); if (!c) fails++; };
globalThis.fetch = async u => { const b = readFileSync(fileURLToPath(u)); return { ok: true, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };   /* (sloop.wasm, as the page gets it) */
const { about, makeFLM, make } = await import("../../phone/www/export.js");
/* a project as a tree: [{ id, size, d: its bytes, in: [..] }], FULL: those with pieces in them, after so many bytes of their own */
const FULL = { RACK: 8, CHNL: 8, CLIP: 8, RSMP: 8, CLSm: 4, TRKH: 0 }, str = (b, o = 0, n = b.length) => { const e = b.subarray(o, o + n), z = e.indexOf(0); return Buffer.from(z < 0 ? e : e.subarray(0, z)).toString(); };
function tree(b) { const v = new DataView(b.buffer, b.byteOffset, b.length), l = []; let o = 0; while (o < b.length) { const id = str(b, o, 4), n = v.getUint32(o + 4, true), d = b.subarray(o + 8, o + 8 + n); if (d.length !== n) throw new Error(id + " is cut short"); l.push({ id, size: n, d, v: new DataView(d.buffer, d.byteOffset, n), in: id in FULL ? tree(d.subarray(FULL[id])) : [] }); o += 8 + n; } return l; }
const get = (p, id) => p.in.find(c => c.id === id), ids = l => l.map(c => c.id).join(" ");
function read(b) {
  if (str(b, 0, 4) !== "10LF") throw new Error("not a project"); const l = tree(b.subarray(4)), by = id => l.filter(c => c.id === id), H = by("HEAD")[0], SIZE = { RHED: 16, RPRM: 24, SEND: 24, DESc: 1056, CLHd: 37, ZOOM: 32, MAIN: 1051, LINk: 14, STRC: 25, STR1: 17, PRMS: 44, PADS: 22, TDIV: 2, META: 3081, HEAD: 369 };
  const odd = []; (function walk(l) { for (const c of l) { if (c.id in SIZE && SIZE[c.id] !== c.size) odd.push(c.id + " " + c.size); walk(c.in); } })(l);
  return { odd, order: ids(l), title: str(H.d, 8, 256), bpm: H.v.getFloat64(264, true), racks: by("RACK").length, chans: by("CHNL").map(c => { const clip = get(get(c, "TRKH"), "CLIP"), h = clip && get(clip, "CLHd"), s = clip && get(clip, "CLSm"), p = s && get(s, "PTH1");
    return { name: str(get(c, "CHHD").d, 0, 1024), id: get(c, "CHHD").v.getInt32(1080, true), pieces: ids(c.in) + (clip ? " / " + ids(clip.in) + " / " + ids(s.in) : ""), kind: get(get(c, "TRKH"), "DESc").d[0], at: clip?.v.getUint32(0, true), beats: h?.v.getFloat64(0, true), turn: h?.v.getFloat64(8, true), from: h?.v.getFloat64(16, true), root: p && str(p.d, 2, 4), path: p && str(p.d, 6) }; }) };
}
function unzip(b) { const v = new DataView(b.buffer, b.byteOffset, b.length), m = new Map(); let o = 0; while (v.getUint32(o, true) === 0x04034b50) { const n = v.getUint32(o + 18, true), k = v.getUint16(o + 26, true), s = o + 30 + k + v.getUint16(o + 28, true); m.set(str(b, o + 30, k), b.subarray(s, s + n)); o = s + n; } return m; }

const song = new Uint8Array(readFileSync(new URL("./song.s3p", import.meta.url))), lib = { store: { read: async () => song }, sets: [] }, v = { path: "x" }, a = await about(lib, v), names = ["LEAD", "ARP é/2", "BELL", null, "PAD"], said = [];
const o = { name: "Nüit: 2/3", stems: a.stems, names }, r = await makeFLM(lib, v, a, { ...o, part: x => said.push(x) }), same = await make(lib, v, a, o), bytes = async f => new Uint8Array(await f.blob.arrayBuffer()), Z = unzip(await bytes(r.files[0])), P = read([...Z].find(([n]) => n.endsWith(".flm"))[1]), C = P.chans.slice(1);
check(r.files.map(f => f.name).join() === "Nuit- 2-3.zip,Nuit- 2-3 " + a.bpm + " BPM.mid", "a zip, and its notes as MIDI: " + r.files.map(f => f.name).join(", "));
check([...Z.keys()][0] === "Nuit- 2-3.flm" && [...Z.keys()].filter(n => n.endsWith(".flm")).length === 1 && Z.size === 1 + a.stems.length, "in the zip, one project and " + (Z.size - 1) + " stems");
check(!P.odd.length, "every piece as long as in FL Studio Mobile's own " + P.odd.join(", ")); check(/^HEAD KEYB META TDIV( RACK)+( CHNL)+$/.test(P.order) && P.racks === P.chans.length, "and in the same order");
check(P.title === "Nuit- 2-3" && P.bpm === a.bpm, "its name and tempo: " + P.title + ", " + P.bpm); check(P.chans[0].name === "MASTER" && P.chans[0].id === 0 && new Set(P.chans.map(c => c.id)).size === P.chans.length, "the master first, every track its own number");
check(C.map(c => c.name).join() === "1 LEAD,2 ARP e-2,3 BELL,4 PAD,5 DRUMS", "a track for each stem, as on the FM-1: " + C.map(c => c.name).join(", "));
check(C.every(c => c.kind === 2 && c.at === 0 && c.from === 0 && c.pieces === "CHHD SEND TRKH / CLHd ZOOM CLSm EVN2 / MAIN LINk STRC STR1 PTH1 PRST PRMS"), "its WAV on it, from bar 1");
check(C.every(c => c.root === "@L@" && Z.has(c.path)), "where the project says: " + C[0].path);
const bar = 240 / a.bpm * 44100, W = C.map(c => Buffer.from(Z.get(c.path))), frames = w => (w.length - 44) / 6;
check(W.every((w, i) => w.readUInt32LE(40) === w.length - 44 && Math.abs(frames(w) - C[i].beats / 4 * bar) <= .5), "each WAV " + C[0].beats / 4 + " bars, to the sample"); check(C.every(c => c.turn >= c.beats && Number.isInteger(Math.log2(c.turn / 4))), "and none starts again before its end");
let sameAs = true; for (let i = 0; i < W.length; i++) { const s = Buffer.from(await bytes(same.files[i])), n = s.length; if (Buffer.compare(W[i].subarray(44, n), s.subarray(44)) || W[i].subarray(n).some(b => b)) sameAs = false; } check(sameAs, "the same sound as the stems, then silence"); check(C[0].beats / 4 >= a.bars && said.at(-1) > .99 && said.every((x, i) => !i || x >= said[i - 1]), "the whole song");
const one = unzip(await bytes((await makeFLM(lib, v, a, { ...o, name: "夜", stems: [3] })).files[0])), Q = read(one.get("Song.flm")); check(one.size === 2 && Q.chans.length === 2 && one.has("My Samples/Song/5 DRUMS.wav") && Q.chans[1].path === "My Samples/Song/5 DRUMS.wav", "one stem alone, a name with no plain letter: " + [...one.keys()].join(", "));
check([1, 2, 5, 33].every(n => { const c = read(flm({ title: "x", bpm: 128.5, stems: [{ name: "1 A", path: "My Samples/x/1 A.wav", hue: 0, bars: n }] })).chans[1]; return c.beats === 4 * n && c.turn >= 4 * n && c.turn < 8 * n + 1; }), "any length"); check(plain("../a\\b .") === "-a-b" && plain("...") === "Song" && plain("x".repeat(99)).length === 60, "no name leaves its folder");
console.log("flm: " + fails + " failed"); process.exit(fails ? 1 : 0);
