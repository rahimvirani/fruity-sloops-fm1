// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops (2026-12-30): a project made into WAV files (phone/www/render.js: the firmware as WebAssembly). Is it what the
// FM-1 plays? The same song played by the emulated FM-1, on both chips, against the WAV. And by itself: the tempo's grid, the
// ending, the stems; its MIDI file against the notes the FM-1 sends by its own MIDI OUT.   node tools/dev/export-test.mjs [firmware.area]
import { isMainThread, parentPort, workerData } from "node:worker_threads";
import { readFileSync } from "node:fs";
import pace from "./pace.cjs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { onBoth, start, B } from "./fm1-run.mjs";
import { Link, crc32, w16, w32 } from "../../phone/www/midi.js";
import { FM1, NOW, SAMPLE } from "../../phone/www/fm1.js";
import { build } from "../../phone/www/samples.js";
import { readProject } from "../../phone/www/project.js";
import { facts, notes as played, open, readLog, render, level, even, SUM, RATE, TEXTURE } from "../../phone/www/render.js";
import { midiFile, channel } from "../../phone/www/midifile.js";
const at = u => fileURLToPath(new URL(u, import.meta.url)), db = x => 10 * Math.log10(x), engine = () => WebAssembly.compile(readFileSync(at("../../phone/www/sloop.wasm")));
const left = d => Float32Array.from({ length: d.length / 6 }, (_, i) => ((d[i * 6] | d[i * 6 + 1] << 8 | d[i * 6 + 2] << 16) << 8 >> 8) / 8388608);

/* a sample for a slot, made as the app makes one: a buzz that dies away */
const sample = () => build({ name: "Buzz", parts: [Float32Array.from({ length: 9000 }, (_, i) => .6 * Math.exp(-i / 3000) * ((i * 220 / 22050 % 1) * 2 - 1))], loud: false });

async function song(check) {
  const F = await start(workerData), { x, run } = F; x.fm1_usb_plug(); run(4000);
  let rec = null, alive = true; const give = b => { const p = x.fm1_alloc(b.length); new Uint8Array(x.memory.buffer, p, b.length).set(b); x.fm1_usb_send(p, b.length); }, link = new Link(give, pace.patience(8000)), fm = new FM1(link);
  (async () => { while (alive) { for (let k = 0; k < 2; k++) { x.fm1_render(256, 30_000_000); if (rec) rec.push(new Float32Array(x.memory.buffer, x.fm1_out_l(), 256).slice()); } const k = x.fm1_usb_take(); if (k) { const d = new Uint8Array(x.memory.buffer, x.fm1_usb_out(), k).slice(), v = new DataView(d.buffer); for (let i = 0; i < k; ) { const n = v.getUint32(i, true); link.heard(d.subarray(i + 4, i + 4 + n)); i += 4 + n; } } await new Promise(setImmediate); } })();
  const wait = async ms => { const t = x.fm1_ms() + ms; while (x.fm1_ms() < t) await new Promise(setImmediate); }, tap = async k => { x.fm1_key(k, 1); await wait(70); x.fm1_key(k, 0); await wait(200); };
  const live = (...a) => link.ask(15, a), notes = (t, p, l) => link.ask(12, [t, p, 0, 0, ...w16(16), l.length, ...l.flatMap(([s, n, len = 94, v = 100]) => [...w16(s * 96), ...w16(len), n, v])]);
  /* your own: a sample in slot 2, an FM patch */
  const smp = sample(); await fm.sendSample(1, smp); const slot = await fm.read(SAMPLE, null, 1); check(Buffer.compare(slot, smp) === 0, "your sample read back from the FM-1, byte for byte");
  const fmb = new Uint8Array(16 + 27 * 128); fmb.set([0x53, 0x33, 0x46, 0x36, 1, 0, 27, 0, 1]); { const v = fmb.subarray(16); for (let o = 0; o < 6; o++) v.set([95, 60, 40, 70, 99, 80, 60, 0, 0, 0, 0, 0, 0, 0, o & 1 ? 99 : 70, o & 1 ? 2 : 4 + o * 2, 0], o * 17); v.set([99, 99, 99, 99, 50, 50, 50, 50, 4, 14, 35, 0, 0, 0, 0, 24], 102); [..."WOBBLE    "].forEach((c, i) => { v[118 + i] = c.charCodeAt(0); }); }
  new DataView(fmb.buffer).setUint32(12, crc32(fmb.subarray(16)), true); await fm.writeBank(0, fmb);
  /* the song: 5 tracks, the effects, a mute, patterns that change */
  await live(13, ...w16(1370), 0); const nm = await fm.readNames(), find = w => nm.sounds.findIndex(n => n.includes(w));
  await live(10, 0, ...w16(find("BASS"))); await live(10, 4, ...w16(find("PAD"))); await live(10, 2, ...w16(2000)); await wait(200);
  for (let k = find("PAD") + 1, e = 0; e !== 11 && k < nm.sounds.length; k++) { await live(10, 1, ...w16(k)); e = (await link.ask(2, [1]))[1]; }      /* (a sound of the SAMPLE engine) */
  const d1 = await link.ask(4, [11]), max = d1[15] | d1[16] << 8; await link.ask(3, [1, 0, ...w16(max - 2)]);    /* (its last four sets: your slots; the second) */
  for (const t of [0, 1, 2, 4]) { await live(4, t, 0, 50); await live(4, t, 4, 30 + t * 10); await live(4, t, 3, 20 + t * 8); await live(4, t, 2, t * 12); } await live(4, 3, 0, 40);
  await notes(0, 0, [[0, 36, 180], [3, 36, 180], [6, 39, 180], [11, 41, 180]]); await notes(0, 1, [[0, 41, 180], [8, 34, 300]]); await notes(1, 0, [[0, 60], [5, 67], [10, 63]]); await notes(1, 1, [[2, 72], [7, 60]]);
  await notes(2, 0, [[4, 72, 200], [12, 75, 200]]); await notes(4, 0, [[0, 60, 1500, 80], [0, 63, 1500, 80], [0, 67, 1500, 80]]); await notes(3, 0, [[0, 0, 90, 120], [4, 2], [8, 0, 90, 120], [12, 2], ...[...Array(16)].map((_, s) => [s, 6, 40, s % 2 ? 60 : 95])]);
  const ev = (bar, mute, ...p) => [...w16(bar), mute, ...p]; await link.ask(18, [0, 2, ...w16(4), ...ev(0, 0b01000, 0, 0, 0, 0, 0), ...ev(2, 0, 1, 1, 0, 0, 0)]);
  await wait(400); const project = await fm.read(NOW), files = { project, fm: await fm.bank(0), samples: [null, slot] }, mod = await engine(), f = await facts(mod, files);
  check(f.bars === 4 && f.bpm === 137 && f.stems.length === 5, "it knows the song: " + f.bars + " bars at " + f.bpm + ", " + f.stems.length + " stems"); check(f.slots.join() === "1" && f.fm, "and that it plays your sample in slot 2 and your FM patch");

  await live(8, 126); await wait(300); await tap(B.HOME); await tap(B.SAVE); await tap(B.KEY + 21); await live(8, 126); await wait(200);   /* (played before: its slow movements are elsewhere, as from one PLAY to the next) */
  rec = []; await wait(100); await tap(B.PLAY); await wait(500); const st = await live(0); check((st[1] & 9) === 9, "the FM-1 plays its song"); await wait(f.seconds * 1000 - 1200); alive = false; check(F.late() === 0, "no late sound on it (" + F.late() + ")");
  const L = new Float32Array(rec.length * 256); rec.forEach((r, i) => L.set(r, i * 256)); const r = await render(mod, files, { fm1: true }), M = left(r.data);
  /* where it starts in the recording, to the sample; then the gain, and what is left of the difference */
  const loud = v => v.findIndex(a => Math.abs(a) > .02), i0 = loud(L) - loud(M); let best = [-1, 0]; for (let k = -1500; k < 1500; k++) { let a = 0, b = 0, c = 0; for (let i = 0; i < 24000; i += 3) { const p = L[i0 + k + i] || 0, q = M[i]; a += p * q; b += p * p; c += q * q; } const s = a / Math.sqrt(b * c); if (s > best[0]) best = [s, k]; }
  const o = i0 + best[1], n = Math.min(L.length - o, Math.floor((f.seconds - .1) * 44117)); let a = 0, c = 0; for (let i = 0; i < n; i++) { a += L[o + i] * M[i]; c += M[i] * M[i]; } const g = a / c; let e = 0; for (let i = 0; i < n; i++) e += (L[o + i] / g - M[i]) ** 2;
  check(n > 5 * 44117 && Math.abs(g - .5) < .005 && db(e / c) < -40, "the WAV is what the FM-1 plays, " + (n / 44117).toFixed(1) + " s: the difference " + db(e / c).toFixed(1) + " dB, level " + (g * 2).toFixed(3));
  const no = await render(mod, { project, fm: files.fm }, { fm1: true }), Z = left(no.data); let z = 0; for (let i = 0; i < n; i++) z += (Z[i] - M[i]) ** 2; check(db(z / c) > -25, "without your sample it would not be (" + db(z / c).toFixed(1) + " dB)");
  await alone(check, mod, files, f);
}

/* the WAV by itself: 44.1 kHz, the tempo exact */
async function alone(check, mod, files, f) {
  const t = performance.now(), a = await render(mod, files), ms = performance.now() - t, b = await render(mod, files), secs = a.frames / RATE;
  check(Buffer.compare(a.data, b.data) === 0, "made twice, the same to the last bit"); check(secs * 1000 / ms > 8, "made " + Math.round(secs * 1000 / ms) + " times faster than it plays");
  const M = left(a.data), rms = (v, i, n) => { let s = 0; for (let k = i; k < i + n; k++) s += v[k] * v[k]; return Math.sqrt(s / n); }; check(secs > f.seconds + .3 && rms(M, M.length - 4410, 4410) < 1e-4, "the last echoes die away: " + (secs - f.seconds).toFixed(1) + " s after the last bar"); check(a.trouble === 0, "nothing went wrong in it");
  const st = []; for (const s of f.stems) st.push(await render(mod, files, { stem: s })); check(st.every(s => s.trouble === 0 && s.peak > .01), "every stem has sound, and none touches the limiter");
  const sum = await render(mod, files, { stem: SUM }); await level([...st, sum]); const S = left(sum.data), l = st.map(s => left(s.data)); let e = 0, m = 0; for (let i = 0; i < S.length; i++) { let v = 0; for (const s of l) v += s[i] || 0; e += (v - S[i]) ** 2; m += S[i] ** 2; }
  check(db(e / m) < -45, "the stems add up to the song: the difference " + db(e / m).toFixed(1) + " dB"); { const was = st.map(s => s.data.slice()), long = Math.max(...st.map(s => s.frames)); await even(st); check(st.every((s, i) => s.frames === long && s.data.length === 6 * long && Buffer.compare(s.data.subarray(0, was[i].length), was[i]) === 0 && s.data.subarray(was[i].length).every(b => !b)), "every stem is as long as the longest, " + (long / RATE).toFixed(2) + " s; silence after the others (" + was.map(d => (d.length / 6 / RATE).toFixed(2)).join(" ") + ")"); }
  check([...st, sum].every(s => { for (let i = 2; i < s.data.length; i += 3) if ((s.data[i] === 127 && s.data[i - 1] === 255 && s.data[i - 2] === 255) || (s.data[i] === 128 && !s.data[i - 1] && !s.data[i - 2])) return false; return true; }), "none clips");
  /* the drums alone: the kick of the first beat of bars 1 and 3, as far apart as the tempo says */
  const D = l[f.stems.indexOf(3)], bar = 240 / f.bpm * RATE, near = (i, w) => { let c = [-1, 0]; for (let k = -w; k <= w; k++) { let p = 0; for (let j = 0; j < 3000; j++) p += (D[i + k + j] || 0) * D[Math.round(first) + j]; if (p > c[0]) c = [p, k]; } return c[1]; }, first = 2 * bar, off = near(Math.round(3 * bar), 300);
  check(Math.abs(off) <= 64, "a bar later, to the sample: " + off + " off (a block is 64)");
}

/* a MIDI file read, as another program would: { per, us, tracks: [{ name, end, ev: [{ tick, ch, note, vel (0: it ends) }] }] } */
function readMidi(d) {
  const v = new DataView(d.buffer, d.byteOffset, d.length), id = o => String.fromCharCode(...d.subarray(o, o + 4)); if (id(0) !== "MThd" || v.getUint32(4) !== 6 || v.getUint16(8) !== 1) throw new Error("not a MIDI file"); const r = { per: v.getUint16(12), us: 0, tracks: [] }; let o = 14;
  for (let k = v.getUint16(10); k > 0; k--) {
    if (id(o) !== "MTrk") throw new Error("a track is missing"); const end = o + 8 + v.getUint32(o + 4), T = { name: "", end: -1, ev: [] }; o += 8; let tick = 0; const num = () => { let x = 0, b; do { b = d[o++]; x = x << 7 | b & 127; } while (b & 128); return x; };
    while (o < end) { tick += num(); const s = d[o++]; if (s === 255) { const t = d[o++], n = num(), b = d.subarray(o, o + n); o += n; if (t === 3) T.name = new TextDecoder().decode(b); if (t === 81) r.us = b[0] << 16 | b[1] << 8 | b[2]; if (t === 47) { T.end = tick; if (o !== end) throw new Error("something after a track's end"); } } else if (s >> 4 === 9 || s >> 4 === 8) { T.ev.push({ tick, ch: s & 15, note: d[o], vel: s >> 4 === 9 ? d[o + 1] : 0 }); o += 2; } else throw new Error("an event of another kind: " + s); }
    if (T.end < 0) throw new Error("a track has no end"); r.tracks.push(T);
  }
  if (o !== d.length) throw new Error("something after the last track"); return r;
}
async function midi(check) {
  const F = await start(workerData), { x, run } = F; x.fm1_usb_plug(); run(4000); let alive = true, got = null; const link = new Link(b => { const p = x.fm1_alloc(b.length); new Uint8Array(x.memory.buffer, p, b.length).set(b); x.fm1_usb_send(p, b.length); }, pace.patience(8000)), fm = new FM1(link);
  (async () => { while (alive) { x.fm1_render(256, 30_000_000); const k = x.fm1_usb_take(); if (k) { const d = new Uint8Array(x.memory.buffer, x.fm1_usb_out(), k).slice(), v = new DataView(d.buffer); for (let i = 0; i < k; ) { const n = v.getUint32(i, true), m = d.subarray(i + 4, i + 4 + n); i += 4 + n; if (m[0] >> 4 === 8 || m[0] >> 4 === 9) got?.push({ ms: x.fm1_ms(), ch: m[0] & 15, note: m[1], vel: m[0] >> 4 === 9 ? m[2] : 0 }); else link.heard(m); } } await new Promise(setImmediate); } })();
  const wait = async ms => { const t = x.fm1_ms() + ms; while (x.fm1_ms() < t) await new Promise(setImmediate); }, live = (...a) => link.ask(15, a);
  const put = (t, p, steps, l) => link.ask(16, [t, p, 0, 0, ...w16(steps), l.length, ...l.flatMap(([s, n, len = 94, v = 100, cond = 0, rat = 1]) => [...w16(Math.round(s * 96)), ...w16(len), n, v, cond, rat])]);
  for (let t = 0; t < 5; t++) for (let k = 0; k < 8; k++) await put(t, k, 16, []);
  await live(13, ...w16(1285), 40);                                                         /* 128.5 BPM, swing */
  await live(16, 1, 0, 3); await live(16, 1, 2, 0); await live(16, 2, 1, 50); await live(16, 4, 0, 4); await live(16, 0, 2, 20);   /* track 2 in triplets of 1/8, 3's gate half, 4 in steps of 1/8, 1 swung more */
  await put(0, 0, 16, [[0, 36], [3, 36, 40, 90], [6, 39, 94, 70, 0, 3], [11, 41, 94, 100, 0, 0x21], [12, 41, 300]]); await put(0, 1, 12, [[0, 48], [5, 50, 94, 100, 0x80 + 16 + 1], [8, 51, 94, 100, 0x80 + 16]]);   /* (repeats, an accent; 12 steps; 1 loop in 2) */
  await put(1, 0, 12, [[0, 60], [1, 63], [2, 67], [7, 70, 200]]); await put(2, 0, 16, [[4, 72, 200], [12.3, 75, 200]]); await put(4, 0, 16, [[0, 60, 1500, 80], [0, 63, 1500, 80], [0, 67, 1500, 80]]);
  await put(3, 0, 16, [[0, 0, 90, 120], [4, 2], [8, 0, 90, 120], [12, 2], [14, 5, 90, 90, 1], [15, 9, 90, 100, 0, 4], ...[...Array(16)].map((_, s) => [s, 6, 40, s % 2 ? 60 : 95])]);
  const ev = (bar, mute, ...p) => [...w16(bar), mute, ...p]; await link.ask(18, [0, 3, ...w16(6), ...ev(0, 0b01000, 0, 0, 0, 0, 0), ...ev(2, 0, 1, 0, 0, 0, 0), ...ev(5, 0b10010, 0, 0, 0, 0, 0)]);
  await wait(400); const project = await fm.read(NOW), files = { project }, mod = await engine(), t0 = performance.now(), n = await played(mod, files), took = performance.now() - t0;
  const names = ["1 LEAD", "2 ARP", "3 BELL", "5 DRUMS", "4 PAD"], M = readMidi(midiFile(n, { title: "Test song", names })), all = M.tracks.flatMap(t => t.ev); check(M.per === 384 && Math.abs(6e7 / M.us - 128.5) < .001 && M.tracks.length === 6 && M.tracks[0].name === "Test song" && M.tracks.slice(1).map(t => t.name).join() === "1 LEAD,2 ARP,3 BELL,4 PAD,5 DRUMS", "a MIDI file at " + (6e7 / M.us).toFixed(2) + " BPM: " + M.tracks.slice(1).map(t => t.name).join(", ") + ", made in " + took.toFixed(0) + " ms");
  check(M.tracks.every(t => t.end === 6 * 1536) && M.tracks.slice(1).every((t, i) => t.ev.every(e => e.ch === [0, 1, 2, 3, 9][i])), "6 bars, every track to the last tick, each on its channel");
  const held = new Set(); let bad = 0; for (const t of M.tracks) { for (const e of t.ev) { const k = e.ch << 7 | e.note; if (e.vel ? held.has(k) : !held.has(k)) bad++; e.vel ? held.add(k) : held.delete(k); } } check(!bad && !held.size, "every note that starts ends, none twice at once");
  const d = M.tracks[5].ev.filter(e => e.note === 36 && e.vel).map(e => e.tick); check(d.join() === [2, 3, 4].flatMap(b => [b * 1536, b * 1536 + 768]).concat(5 * 1536, 5 * 1536 + 768).join(), "the kick on the very beats: " + d.slice(0, 4).join(" "));
  /* the FM-1 sends its notes as it plays them */
  await link.ask(19, [34, 2]); await live(8, 90); for (const k of [B.HOME, B.SAVE, B.KEY + 21]) { x.fm1_key(k, 1); await wait(70); x.fm1_key(k, 0); await wait(200); } got = []; x.fm1_key(B.PLAY, 1); await wait(70); x.fm1_key(B.PLAY, 0); await wait(400); const st = await live(0); check((st[1] & 9) === 9, "the FM-1 plays the song"); await wait(6 * 240000 / 128.5 - 700); alive = false;
  const ms = t => t / 384 * 60000 / 128.5, key = e => e.ch + ":" + e.note + ":" + (e.vel || "off"), by = l => { const m = {}; for (const e of l) (m[e.ch] ||= []).push(e); return m; }, A = by(all.filter(e => ms(e.tick) < 6 * 240000 / 128.5 - 300)), G = by(got), z = Math.min(...got.map(e => e.ms)); let far = 0, count = 0, wrong = [];
  for (const c of Object.keys(A)) { const g = G[c] || [], used = new Set(); for (const e of A[c]) { const w = ms(e.tick), i = g.findIndex((q, k) => !used.has(k) && key(q) === key(e) && Math.abs(q.ms - z - w) < 20); if (i < 0) { wrong.push("missing " + key(e) + " at " + (e.tick / 96).toFixed(2)); continue; } used.add(i); count++; far = Math.max(far, Math.abs(g[i].ms - z - w)); } g.forEach((q, k) => { if (!used.has(k) && q.ms - z < 6 * 240000 / 128.5 - 330) wrong.push("more " + key(q) + " at " + ((q.ms - z) / ms(96)).toFixed(2)); }); }
  check(!wrong.length && count > 200, "the MIDI file has what the FM-1 sends: " + count + " starts and ends, at most " + far.toFixed(0) + " ms apart " + wrong.slice(0, 6).join("; "));
  /* chances, fills: random, but the same in the WAV and in the MIDI file */
  alive = true; (async () => { while (alive) { run(6); const k = x.fm1_usb_take(); if (k) { const d = new Uint8Array(x.memory.buffer, x.fm1_usb_out(), k).slice(), v = new DataView(d.buffer); for (let i = 0; i < k; ) { const n = v.getUint32(i, true); link.heard(d.subarray(i + 4, i + 4 + n)); i += 4 + n; } } await new Promise(setImmediate); } })();
  await live(5, 0); await put(0, 0, 16, [...Array(16)].map((_, s) => [s, 40 + s, 60, 100, 0x45])); await put(3, 0, 16, [...Array(16)].map((_, s) => [s + (s % 3) * .1, 6, 40, 90, 0x43 + s % 4])); await wait(300); const p2 = { project: await fm.read(NOW) }; alive = false;
  const a = await played(mod, p2), X = await open(mod, p2), log = []; X.play(1, 1, -1); while (X.half()) readLog(X, X.logged(), log); const starts = log.filter(e => e.vel).map(e => [e.tick, e.t, e.note, e.vel].join()).join(" "), h = a.on.filter(e => e.t === 0 && e.tick < 3072).length;
  check(starts === a.on.map(e => [e.tick, e.t, e.note, e.vel].join()).join(" ") && h > 6 && h < 26, "notes left to chance: the same ones in the WAV and in the MIDI file (" + h + " of 32)");
}

/* what the app may be given */
async function other(check) {
  const mod = await engine(); try { execFileSync("sh", [at("render.sh"), "--check"], { stdio: "pipe" }); check(true, "sloop.wasm was made from this firmware"); } catch { check(false, "sloop.wasm was made from this firmware: run sh tools/dev/render.sh"); }
  const F = await start(workerData), { x, run } = F; x.fm1_usb_plug(); run(4000); let alive = true; const link = new Link(b => { const p = x.fm1_alloc(b.length); new Uint8Array(x.memory.buffer, p, b.length).set(b); x.fm1_usb_send(p, b.length); }, pace.patience(8000)), fm = new FM1(link);
  (async () => { while (alive) { run(6); const k = x.fm1_usb_take(); if (k) { const d = new Uint8Array(x.memory.buffer, x.fm1_usb_out(), k).slice(), v = new DataView(d.buffer); for (let i = 0; i < k; ) { const n = v.getUint32(i, true); link.heard(d.subarray(i + 4, i + 4 + n)); i += 4 + n; } } await new Promise(setImmediate); } })();
  for (let t = 0; t < 5; t++) for (let k = 0; k < 8; k++) await link.ask(12, [t, k, 0, 0, ...w16(16), 0]);
  const none = await facts(mod, { project: await fm.read(NOW) }); check(none.stems.length === 0 && none.bars === 0, "an empty project: nothing to export");
  await link.ask(12, [0, 0, 0, 0, ...w16(16), 1, ...w16(0), ...w16(94), 40, 100]); await link.ask(15, [13, ...w16(1200), 0]); const project = await fm.read(NOW); alive = false;
  const f = await facts(mod, { project }), one = await render(mod, { project }, { loops: 1 }), four = await render(mod, { project }, { loops: 4 });
  check(f.bars === 0 && f.seconds === 2 && f.stems.join() === "0", "no song: its patterns, a loop of " + f.seconds + " s"); check(Math.abs(four.frames - one.frames - 6 * RATE) < 2 * RATE * .3, "looped as often as asked: " + (one.frames / RATE).toFixed(1) + " s, " + (four.frames / RATE).toFixed(1) + " s");
  const cut = project.slice(0, 200); check(await render(mod, { project: cut }).then(() => 0, () => 1) && await facts(mod, { project: new Uint8Array(500) }).then(() => 0, () => 1), "a file that is no project is refused");
}

if (isMainThread) await onBoth(import.meta.url, "export test", (check, name, r) => { for (const [c, w] of r) check(c, name + ": " + w); }, ["a song", "its notes", "the rest"]);
else {
  const out = [], check = (c, w) => out.push([!!c, w]);
  try { if (workerData.part === "a song") await song(check); else if (workerData.part === "its notes") await midi(check); else if (!workerData.chip) await other(check); } catch (e) { check(false, "it went on to the end: " + (e.stack || e)); }
  parentPort.postMessage(out); process.exit(0);
}
