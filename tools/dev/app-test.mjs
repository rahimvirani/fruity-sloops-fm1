// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops (2026-12-30): the phone app's own code (phone/www) against the emulated FM-1, over its USB, on both chips:
// backing up, opening a project from the library, your sounds, and what must never happen: a project lost.
//   node tools/dev/app-test.mjs [firmware.area]     (one part of it, a slow computer: pace.cjs)
import { isMainThread, parentPort, workerData } from "node:worker_threads";
import { onBoth, start, B, E } from "./fm1-run.mjs";
import { Link, crc32, w16, w32 } from "../../phone/www/midi.js";
import { FM1, SAVED, SOUNDS, NOW } from "../../phone/www/fm1.js";
import { readProject } from "../../phone/www/project.js";
import { memoryStore } from "../../phone/www/store.js";
import { Library, Keeper, unpack, pack, soundNames, SMP } from "../../phone/www/library.js";
import { RATE, MOST, build, readSample, sounds, join, resample, idOf, hitCuts, evenCuts, shortName } from "../../phone/www/samples.js";
import { facts, render } from "../../phone/www/render.js";
import { readFileSync } from "node:fs";
import pace from "./pace.cjs";

async function plugged() {
  const F = await start(workerData), { x, run } = F; x.fm1_usb_plug(); run(5000);
  let link = null, alive = true, cut = Infinity;
  const give = b => { const p = x.fm1_alloc(b.length); new Uint8Array(x.memory.buffer, p, b.length).set(b); x.fm1_usb_send(p, b.length); };
  const connect = () => { link?.close(); cut = Infinity; link = new Link(b => { if (--cut < 0) return; give(b); }, pace.patience(4000)); return new FM1(link); };
  /* the FM-1 goes on by itself, faster than time */
  (async () => { while (alive) { run(6); const k = x.fm1_usb_take(); if (k) { const d = new Uint8Array(x.memory.buffer, x.fm1_usb_out(), k).slice(), v = new DataView(d.buffer); for (let i = 0; i < k; ) { const n = v.getUint32(i, true); link?.heard(d.subarray(i + 4, i + 4 + n)); i += 4 + n; } } await new Promise(setImmediate); } })();
  const wait = async ms => { const t = x.fm1_ms() + ms; while (x.fm1_ms() < t) await new Promise(setImmediate); };
  const press = async (id, ms = 60) => { x.fm1_key(id, 1); await wait(ms); x.fm1_key(id, 0); await wait(150); };
  return { ...F, connect, wait, press, link: () => link, cutAfter: n => { cut = n; link.wait = 4000; }, end: () => { alive = false; } };
}
/* a pattern written with these notes: [step, note] (ED_NOTES) */
const notes = (fm, t, pat, l) => fm.link.ask(12, [t, pat, 0, 0, ...w16(16), l.length, ...l.flatMap(([s, n]) => [...w16(s * 96), ...w16(94), n, 100])]);
const bpm = (fm, v) => fm.link.ask(15, [13, ...w16(v * 10), 255]);

async function projects(check) {
  const D = await plugged(), fm = D.connect(), store = memoryStore(), lib = await new Library(store).load(), told = [], K = new Keeper(fm, lib, s => told.push(s.state));
  const i = await fm.info(); check(i.proto === 2 && i.ver, "it answers: SLOOP " + i.ver);
  await notes(fm, 0, 0, [[0, 40], [4, 43], [8, 40], [12, 47]]); await notes(fm, 1, 0, [[0, 60], [0, 64], [0, 67]]); await bpm(fm, 121);
  await K.check(); check(lib.songs.length === 1 && K.state === "safe" && K.on.name === "Song 1", "the project is backed up as it is plugged in");
  const v0 = lib.songs[0].versions[0], p0 = (await lib.look(v0)).p; check(p0.bpm === 121 && p0.pats[0][0].ev.length === 4 && p0.pats[1][0].ev.length === 3, "read right: its tempo, its notes");
  check(lib.names(v0)?.length === 5 && lib.names(v0).every(n => n), "its sounds' names: " + lib.names(v0)?.join(", "));
  told.length = 0; await K.check(); check(!told.includes("reading") && lib.songs[0].versions.length === 1, "nothing changed: nothing read again");

  await notes(fm, 0, 1, [[0, 41], [2, 41]]); await K.check(); check(lib.songs.length === 1 && lib.songs[0].versions.length === 2, "a change: a new version of the same song");
  await fm.link.ask(15, [5, 1, 0, 0]); await D.wait(300); await bpm(fm, 99); await K.check(); check(K.state === "playing" && lib.songs[0].versions.length === 2, "while it plays: left alone");
  await fm.stop(); await K.check(); check(lib.songs[0].versions.length === 3, "stopped: backed up");
  await D.press(B.HOME); await D.press(B.SAVE); await D.press(B.SAVE); D.x.fm1_enc(E.KNOB1, 1); await D.wait(3000);
  const m = await fm.mark(SAVED); check(m, "SAVE on the FM-1 keeps a project"); const n0 = lib.songs[0].versions.length; await K.check(); check(lib.songs[0].versions.length - n0 <= 1, "saved on it: at most one more version");

  await lib.rename(lib.songs[0], "Acid: night/shift"); check(lib.songs[0].name === "Acid night shift" && lib.memo.on === lib.songs[0].name, "a new name, safe for a file");
  /* another song on it: none of the notes the same */
  for (let t = 0; t < 5; t++) for (let k = 0; k < 8; k++) await notes(fm, t, k, []);
  await notes(fm, 0, 0, [[1, 52], [3, 55], [7, 59]]); await K.check(); check(lib.songs.length === 2 && lib.song("Acid night shift") && K.on.name !== "Acid night shift", "another song: kept apart, as " + K.on.name);
  const other = K.on.name; await notes(fm, 2, 0, [[0, 72], [6, 74]]);                 /* and a change no one has backed up yet */

  const first = lib.song("Acid night shift").versions.at(-1), parts = []; await K.open(first, x => parts.push(x));
  const now = readProject(await fm.read(NOW)); check(now.digest === p0.digest && now.bpm === 121, "opened from the library: the FM-1 plays that one, to the note");
  check(parts.length > 1 && parts.at(-1) === 1, "it says how far it is"); check(K.on.name === "Acid night shift" && lib.memo.on === K.on.name, "the app knows which one is on it");
  check((await lib.look(lib.song(other).versions[0])).p.pats[2][0]?.ev.length === 2, "what was on it, not backed up yet, was backed up first");
  /* two within one second (a file's name has no less): the later one is the latest, whichever they are */
  const two = await Promise.all(lib.song(other).versions.slice(0, 2).map(v => store.read(v.path))), won = []; for (const l of [two, [...two].reverse()]) { const q = await new Library(memoryStore()).load(); await q.add(l[0], { at: new Date(2027, 0, 1, 12, 0, 0, 100) }); await q.add(l[1], { at: new Date(2027, 0, 1, 12, 0, 0, 900) }); won.push(q.songs.length === 1 && q.songs[0].versions[0].digest === readProject(l[1]).digest); } check(won.join() === "true,true", "two backups within a second: in their order");
  const count = lib.songs.map(s => s.versions.length).join(); await K.check(); check(lib.songs.map(s => s.versions.length).join() === count, "no version added for it");
  const lib2 = await new Library(store).load(), K2 = new Keeper(D.connect(), lib2); await K2.check(); check(lib2.songs.map(s => s.versions.length).join() === count && K2.on.name === "Acid night shift", "plugged in again, the app started again: recognised, nothing added");
  await notes(K2.fm, 0, 2, [[0, 40], [1, 41], [5, 42]]); await K2.check(); check(lib2.song("Acid night shift").versions.length === +count.split(",")[lib.songs.findIndex(s => s.name === "Acid night shift")] + 1, "played on from there: a version of that song");

  const s = lib2.song("Acid night shift"), n = s.versions.length, to = await lib2.split(s.versions[1], "Acid night shift"); check(to === "Acid night shift 2" && lib2.song(to).versions.length === 1 && lib2.song(s.name).versions.length === n - 1, "a version made a song of its own");
  await lib2.remove(lib2.song(to).versions); check(!lib2.song(to), "a song deleted");
  const d = await store.read(first.path); const s3b = pack([{ kind: 0, data: d }]); check(await lib2.bring(d, "x.s3p") === "Already here, in Acid night shift" && await lib2.bring(s3b, "y.s3b").then(t => /Acid night shift/.test(t)), "a file that is here already is not added twice");
  const f = d.slice(); new DataView(f.buffer).setFloat32(5, 140, true); await lib2.bring(f, "From a friend.s3p"); check(lib2.song("From a friend")?.versions.length === 1, "a friend's file: a song of its own, by its name");
  check(await lib2.bring(new Uint8Array(40), "junk").catch(() => "no") === "no" && await lib2.bring(d.subarray(0, 300), "cut.s3p").catch(() => "no") === "no", "a file that is not one, or cut short, is refused");
  check(D.late() === 0, "no late sound (" + D.late() + ")"); D.end();
}

async function faults(check) {
  const D = await plugged(); let fm = D.connect(); const store = memoryStore(), lib = await new Library(store).load(); let K = new Keeper(fm, lib);
  await notes(fm, 0, 0, [[0, 40], [4, 43], [8, 40], [12, 47]]); await K.check(); const v = lib.songs[0].versions[0];
  for (let k = 0; k < 8; k++) await notes(fm, 1, k, Array.from({ length: 16 }, (_, i) => [i, 50 + (i * 7 + k) % 24])); await K.check();
  await K.open(lib.songs[0].versions[0]); const kept = await fm.mark(SAVED);

  await notes(fm, 2, 0, [[0, 72]]); const before = await fm.mark(NOW), write = store.write; store.write = async () => { throw new Error("No room"); };
  const no = await K.open(v).then(() => "", e => e.message); store.write = write;
  check(no === "No room" && (await fm.mark(NOW)).crc === before.crc && (await fm.mark(SAVED)).crc === kept.crc, "no room on the phone to back it up: nothing is sent, the FM-1 as it was");
  await K.check();
  /* the cable pulled halfway through a project */
  const big = lib.songs[0].versions[0]; await K.open(v); const was = await fm.mark(SAVED), d = await store.read(big.path); D.cutAfter(3);
  const why = await fm.write(SAVED, d).then(() => "", e => e.message); check(/did not answer/.test(why), "the cable pulled while a project is sent: the app says so (" + why + ")");
  await D.wait(12000); fm = D.connect(); K = new Keeper(fm, lib); const m = await fm.mark(SAVED); check(m?.crc === was.crc, "plugged in again: the project it had is still there");
  await K.check(); await K.open(big); check((await fm.mark(SAVED)).crc === crc32(d), "and sending works again");
  check(await fm.write(SAVED, new Uint8Array(400)).then(() => 0, () => 1), "a file that is no project is refused"); await D.wait(500); check((await fm.mark(SAVED)).crc === crc32(d), "and the one there stays");

  /* your sounds: 2 sounds, 2 FM patches, the drum kits */
  const us = new Uint8Array(8 + 32 * 80); us.set([0x53, 0x33, 0x55, 0x53, 1, 0, 32, 80]); const rec = (k, name) => { const o = 8 + 80 * k; us[o] = 0xA5; for (let i = 0; i < name.length; i++) us[o + 4 + i] = name.charCodeAt(i); us.fill(64, o + 28, o + 76); }; rec(0, "WARP DRIVE"); rec(5, "UFO BASS");
  const fmb = new Uint8Array(16 + 27 * 128); fmb.set([0x53, 0x33, 0x46, 0x36, 1, 0, 27, 0, 3]); for (let k = 0; k < 2; k++) { for (let i = 0; i < 118; i++) fmb[16 + 128 * k + i] = i % 17 === 14 ? 50 : 40; [..."ALIEN " + k].forEach((c, i) => fmb[16 + 128 * k + 118 + i] = c.charCodeAt(0)); } fmb.set(w32(crc32(fmb.subarray(16))), 12);
  await fm.write(SOUNDS, us); await fm.writeBank(0, fmb); await K.check(true); const set = lib.sets[0], names = soundNames(unpack(await store.read(set.path)));
  check(names.sounds.join() === "WARP DRIVE,UFO BASS" && names.fm.length === 2 && /ALIEN/.test(names.fm[0]), "your sounds and FM patches backed up: " + [...names.sounds, ...names.fm].join(", "));
  const none = us.slice(); none.fill(0, 8); await fm.write(SOUNDS, none); await K.check(); check(soundNames(unpack(await store.read(lib.sets[0].path))).sounds.length === 0 || lib.sets.length === 1, "two erased on the FM-1: the backup before is still there");
  check(lib.sets.some(s => s.path === set.path), "no backup of sounds is replaced"); await K.putSounds(set); const back = await fm.read(SOUNDS); check(crc32(back.subarray(0, us.length)) === crc32(us), "put back on the FM-1, byte for byte");
  check(D.late() === 0, "no late sound (" + D.late() + ")"); D.end();
}

/* ---- samples */
const tone = (f, n, g = .5) => Float32Array.from({ length: n }, (_, i) => g * Math.sin(2 * Math.PI * f * i / RATE)), rms = (x, a = 0, b = x.length) => { let s = 0; for (let i = a; i < b; i++) s += x[i] * x[i]; return Math.sqrt(s / (b - a)); };
let seed = 7; const noise = () => (seed = seed * 1103515245 + 12345 & 0x7fffffff) / 0x40000000 - 1;
/* a bar of drums: 8 hits, each a burst that dies away, at these times */
const HITS = [0, 5000, 9000, 14000, 18000, 22000, 27000, 31000], beat = (g = .8) => { const x = new Float32Array(36000); HITS.forEach((h, k) => { for (let i = 0; i < 4500 && h + i < x.length; i++) x[h + i] += g * Math.exp(-i / 900) * (k & 1 ? noise() : Math.sin(i * .02 * (1 + k / 8)) + .3 * noise() * Math.exp(-i / 60)); }); return x; };

async function made(check) {                              /* with no FM-1: what a sample is made of */
  const x = tone(440, 12000), d = build({ name: "Été night drive", parts: [x], loop: 6000, root: 57, loud: false }), s = readSample(d), y = sounds(d)[0]; let e = 0; for (let i = 200; i < x.length; i++) e += (x[i] - y[i]) ** 2;
  const snr = 20 * Math.log10(rms(x, 200) / Math.sqrt(e / (x.length - 200))); check(snr > 30, "a sound made for the FM-1 and heard again: " + snr.toFixed(0) + " dB clean"); check(s.name === "ETE NIGH" && s.zones[0].key === 57 && s.zones[0].looped && s.zones[0].ls === 6000 && s.rate === RATE, "its name in the FM-1's letters, its key, its loop");
  /* SLOOP's editor makes the same bytes */
  const web = readFileSync(new URL("../../web/src/files.js", import.meta.url), "utf8"), from = web.indexOf("const STEP = ["), ima = new Function("clamp", web.slice(from, web.indexOf("async function decodeTo", from)) + "return ima;")((v, a, b) => Math.max(a, Math.min(b, v))), z = ima(beat(), 9000), m = build({ name: "A", parts: [beat()], loop: 9000, loud: false }); seed = 7; const w = ima(beat(), 9000); seed = 7; const mine = build({ name: "A", parts: [beat()], loop: 9000, loud: false });
  check(z && m && Buffer.compare(Buffer.from(w.data), Buffer.from(mine.subarray(512))) === 0 && new DataView(mine.buffer).getInt16(32 + 22, true) === w.st[0] && mine[32 + 24] === w.st[1], "the same bytes as SLOOP's own editor makes");
  const low = resample(tone(1000, 22050), RATE, 11025), high = resample(tone(9000, 22050), RATE, 11025); check(low.length === 11025 && Math.abs(rms(low, 500, 10500) / rms(tone(1000, 22050)) - 1) < .01 && rms(high, 500, 10500) < .002, "at a lower rate: what fits is kept, what does not is gone (" + (20 * Math.log10(rms(high, 500, 10500) / .354)).toFixed(0) + " dB)");
  const l = readSample(build({ name: "L", parts: [tone(200, MOST + 4000)] })), ll = readSample(build({ name: "L", parts: [tone(200, RATE * 14)] })); check(l.rate === 16000 && ll.rate === 11025 && build({ name: "L", parts: [tone(200, MOST)] }).length <= 0x14000, "a long one: 16 kHz, then 11, and never more than a slot"); check((() => { try { build({ name: "L", parts: [tone(200, RATE * 15)] }); return false; } catch (e) { return /too long/.test(e.message); } })(), "one too long is refused");
  seed = 7; const b = beat(), c = hitCuts(b, 0, b.length, 16), near = HITS.slice(1).every(h => c.some(k => Math.abs(k - h) < 220)); check(c.length === 7 && near, "cut on its hits: " + c.join(" ")); check(hitCuts(b, 0, b.length, 4).length === 3 && evenCuts(0, 16000, 16).length === 15 && hitCuts(new Float32Array(30000), 0, 30000, 16).length === 0, "no more slices than asked; silence has none");
  const bad = d.slice(); bad[900] ^= 1; const no = d => { try { readSample(d); return false; } catch { return true; } }; check(no(bad) && no(d.subarray(0, 3000)) && no(new Uint8Array(600)) && shortName("***") === "SAMPLE", "a damaged one, or one cut short, is refused");
}
async function samples(check) {
  const D = await plugged(); let fm = D.connect(); const store = memoryStore(), lib = await new Library(store).load(); let K = new Keeper(fm, lib); const mod = await WebAssembly.compile(readFileSync(new URL("../../phone/www/sloop.wasm", import.meta.url)));
  await K.check(); check(K.slots.length === 4 && K.slots.every(s => s === null) && !lib.samples.length, "four empty slots");
  seed = 7; const b = beat(), cuts = hitCuts(b, 0, b.length, 8), at = [0, ...cuts, b.length], drums = build({ name: "Warehouse beat", parts: at.slice(1).map((e, i) => b.subarray(at[i], e)) }), vox = build({ name: "Vox", parts: [tone(330, 20000)], root: 64 });
  const v = (await lib.addSample(drums, "Warehouse beat")).v, parts = []; await K.put(1, v, x => parts.push(x)); check(Buffer.compare(await fm.read(3, null, 1), drums) === 0 && parts.at(-1) === 1, "a break sent to USR2, and there byte for byte"); const s = await fm.slots(); check(s[1].name === "WAREHOUS" && s[1].zones === 8 && !s[0] && !s[2], "the FM-1 lists it: " + s[1].name + ", " + s[1].zones + " slices");

  /* a project that plays it: USR SLICE on track 1, SRC that slot; slices 1 to 4 on the beats */
  const nm = await fm.readNames(), find = w => nm.sounds.findIndex(n => n === w), live = (...a) => fm.link.ask(15, a); await live(10, 0, ...w16(find("USR SLICE"))); await fm.link.ask(3, [0, 0, ...w16(2)]);
  for (let t = 0; t < 5; t++) await notes(fm, t, 0, []); await notes(fm, 0, 0, [[0, 60], [4, 61], [8, 62], [12, 63]]); await bpm(fm, 120); await K.check();
  const P = K.on, song = await lib.find(P.digest), used = (await facts(mod, { project: await store.read(song.v.path) })).slots; check(used.join() === "1" && lib.had(P.digest)[1] === v.id && lib.had(P.digest)[0] === 0, "a project that plays it: the app knows which sample it had, and where");
  const got = lib.plays(P.digest, used), r = await render(mod, { project: await store.read(song.v.path), samples: [null, (await lib.lookSample(got[0].v)).d] }, { loops: 1 }), step = i => { let e = 0; for (let k = 0; k < 4000; k++) { const o = 6 * (Math.round(i * 22050) + k); e += Math.abs((r.data[o] | r.data[o + 1] << 8 | r.data[o + 2] << 16) << 8 >> 8); } return e / 4000 / 8388608; };
  check(got[0].v?.id === v.id && [0, 1, 2, 3].every(i => step(i) > .01), "exported with no FM-1, every slice sounds: " + [0, 1, 2, 3].map(i => step(i).toFixed(2)).join(" "));

  /* another in its place, sent by SLOOP's own editor; then found again */
  await fm.sendSample(1, vox); await fm.sendSample(3, build({ name: "Four", parts: [tone(100, 3000)] })); await K.check(); check(lib.samples.length === 3 && lib.sample(idOf(vox))?.name === "VOX" && lib.sample(idOf(vox)).path.startsWith("Samples/VOX "), "samples put on it by something else are backed up by themselves"); check(lib.had(P.digest)[1] === v.id && K.apart(P.digest, used).join() === "1", "and the project on it still knows the one it had");
  await K.put(1, v); check(lib.had(P.digest)[1] === v.id, "the break back in its slot"); await K.put(3, null); check((await fm.slots())[3] === null && lib.samples.length === 3, "a slot emptied; its sample stays in the library");
  /* another project, another sample in that slot; then the first opened again */
  for (let t = 0; t < 5; t++) await notes(fm, t, 0, []); await notes(fm, 0, 0, [[1, 65], [3, 66], [6, 67]]); await notes(fm, 1, 0, [[0, 50], [7, 53]]); await K.check(); check(K.on.digest !== P.digest && K.on.name !== P.name, "another project on it"); await K.put(1, lib.sample(idOf(vox))); await notes(fm, 1, 1, [[0, 55], [3, 58]]); await K.check(); const other = K.on; check(K.apart(P.digest, used).join() === "1", "the first one's sample is not there any more");
  await K.open((await lib.find(P.digest)).v, () => {}, used); check(Buffer.compare(await fm.read(3, null, 1), drums) === 0 && K.slots[1].v.id === v.id, "opened again: its break is back in USR2 with it"); check(lib.had(other.digest)[1] === idOf(vox) && lib.had(P.digest)[1] === v.id, "and each project keeps its own"); const n = lib.songs.reduce((k, s) => k + s.versions.length, 0); await K.check(); check(lib.songs.reduce((k, s) => k + s.versions.length, 0) === n && lib.had(P.digest)[1] === v.id, "nothing added by it");
  /* the app started again, and another sample there meanwhile */
  await fm.sendSample(1, vox); fm = D.connect(); const lib2 = await new Library(store).load(), K2 = new Keeper(fm, lib2); await K2.check(); check(lib2.had(P.digest)[1] === v.id && K2.apart(P.digest, used).join() === "1", "another sample there when it is plugged in: the app says so"); await K2.putBack(used); check(idOf(await fm.head(1)) === v.id, "and puts the right one back"); await fm.sendSample(1, vox); await K2.check(); await K2.keepSlots(); check(lib2.had(P.digest)[1] === idOf(vox), "or takes the new one as its own");

  check(D.late() === 0, "no late sound (" + D.late() + ")"); D.end();
}
/* what must never happen: a sample lost */
async function kept(check) {
  const D = await plugged(); let fm = D.connect(); const store = memoryStore(), lib = await new Library(store).load(), vox = build({ name: "Vox", parts: [tone(330, 20000)] }), v = (await lib.addSample(build({ name: "Beat", parts: [beat()] }))).v; let K = new Keeper(fm, lib);
  await fm.sendSample(1, vox); await notes(fm, 0, 0, [[0, 40], [4, 43]]); await K.check();
  const mystery = build({ name: "Only one", parts: [tone(700, 9000)] }); await fm.sendSample(2, mystery); const write = store.write; store.write = async () => { throw new Error("No room"); }; let why = await K.put(2, lib.sample(v.id)).then(() => "", e => e.message); store.write = write; check(why === "No room" && idOf(await fm.head(2)) === idOf(mystery), "no room on the phone to back it up: nothing is sent, the slot as it was");
  await K.check(); D.cutAfter(30); why = await K.put(2, lib.sample(v.id)).then(() => "", e => e.message); check(/did not answer/.test(why) && !!lib.sample(idOf(mystery)), "the cable pulled while one is sent: the app says so, and what was there is in the library"); await D.wait(12000);
  fm = D.connect(); K = new Keeper(fm, lib); await K.check(); check(K.slots[2] === null, "plugged in again: that slot is empty, no half of a sample"); await K.put(2, lib.sample(idOf(mystery))); check(Buffer.compare(await fm.read(3, null, 2), mystery) === 0, "and what was there is put back");
  /* on SLOOP 3's own firmware: it gives no samples back */
  const real = fm.head; fm.head = async () => false; const lib4 = await new Library(memoryStore()).load(), K4 = new Keeper(fm, lib4); await K4.check(); check(K4.slots[1].name === "VOX" && K4.slots[1].v === null && !lib4.samples.length && lib4.had(K4.on.digest) === null, "SLOOP 3's own firmware: its samples by name, and the app does not say they are safe"); const w = (await lib4.addSample(vox)).v; why = await K4.put(2, w).then(() => "", e => e.message); check(/could not be backed up/.test(why) && await K4.put(2, w, null, true).then(() => true) && (await fm.slots())[2].name === "VOX", "one is replaced there only when the person says so"); fm.head = real;
  /* files */
  const project = await store.read(lib.songs[0].versions[0].path), digest = readProject(project).digest, drums = (await lib.lookSample(lib.sample(v.id))).d, used = [1], bundle = pack([{ kind: 0, data: project }, { kind: SMP, place: 1, data: drums }]), lib5 = await new Library(memoryStore()).load(); check(await lib5.bring(bundle, "Night.s3b") === "Added Night, BEAT" && lib5.plays(digest, used)[0].v.name === "BEAT", "a project shared with its sample: both come in, and belong together"); check(await lib5.bring(drums, "Mine 0badcafe.fsmp") === "Already here: BEAT", "a sample that is here already is not added twice"); const rn = await lib5.renameSample(lib5.samples[0], "Night: beat"); check(rn.name === "Night beat" && lib5.sample(v.id) === rn, "renamed, and still the same one");
  check(D.late() === 0, "no late sound (" + D.late() + ")"); D.end();
}

/* files with something wrong in them, and what a second file or backup must not lose: no FM-1 needed */
async function library(check) {
  const song = new Uint8Array(readFileSync(new URL("song.s3p", import.meta.url))), other = song.slice(); new DataView(other.buffer).setFloat32(5, 130, true); const digest = readProject(song).digest;
  const one = (name, f) => build({ name, parts: [Float32Array.from({ length: 4000 }, (_, i) => .5 * Math.sin(i * f))] }), kick = one("Kick", .02), hat = one("Hat", .9), many = build({ name: "Many", parts: [1, 2, 3].map(k => Float32Array.from({ length: 900 }, (_, i) => Math.sin(i * k / 9))) });
  /* a header that lies: each number of a zone (at 32: where, how long, loop from, loop to, rate, root, key range) */
  const lie = (o, w, at = 32) => { const d = many.slice(); new DataView(d.buffer).setUint32(at + o, w, true); return d; }, no = d => { try { readSample(d); return false; } catch (e) { return /damaged|cut short|not a sample/.test(e.message); } };
  const huge = [0x7FFFFFFF, 0x80000000, 0xFFFFFFFE, 0xFFFFFFFF, 163840]; check(readSample(many).slices === 3 && huge.every(w => no(lie(4, w)) && no(lie(4, w, 60))), "a sample said to be longer than its file: refused");
  check(huge.every(w => no(lie(0, w)) && no(lie(8, w)) && no(lie(12, w))) && no(lie(12, 0)), "one that starts or loops outside itself: refused"); check([0, 1, 500, 0xFFFFFFFF, 0x40001 + 4].every(w => no(lie(16, w))), "one at a rate that cannot be: refused");
  { let bad = 0, t = performance.now(), n = 0, r = 1; const rnd = () => (r = Math.imul(r, 1103515245) + 12345 >>> 0) / 2 ** 32; for (; n < 3000; n++) { const d = many.slice(); for (let k = 0; k < 3; k++) d[4 + Math.floor(rnd() * 130)] = Math.floor(rnd() * 256); try { const s = readSample(d), l = sounds(d, s).reduce((a, p) => a + p.length, 0); if (l > 16 * 2 * d.length || s.seconds > 3600) bad++; } catch (e) { if (!/damaged|cut short|not a sample/.test(e.message)) bad++; } } check(!bad && performance.now() - t < 20000 * pace.SLOW, n + " samples with 3 bytes wrong: refused, or read; none too long, none stops the app"); }
  const st = memoryStore(), lib = await new Library(st).load(); check(await lib.bring(lie(4, 0xFFFFFFFE), "x.fsmp").then(() => 0, e => /damaged/.test(e.message)) && !lib.samples.length, "such a file added: it says so, and nothing is kept");
  /* the names of a project's sounds, for each of its backups */
  const A = ["BASS", "ARP", "BELL", "KIT", "PAD"], C = ["LEAD", "ARP", "BELL", "KIT", "PAD"]; const r1 = await lib.add(song, { sounds: A }), r2 = await lib.add(other, { sounds: C }); check(r2.song.name === r1.song.name && lib.names(r1.v)?.join() === A.join() && lib.names(r2.v)?.join() === C.join(), "two backups of a project: each with its tracks' names");
  { const again = await new Library(st).load(); check(again.names((await again.find(readProject(other).digest)).v)?.join() === C.join(), "and when the app starts again"); again.memo.names = {}; await again.keep(); await again.add(other, { sounds: C }); check((await new Library(st).load()).names(r2.v)?.join() === C.join(), "names lost before come back with the FM-1"); }
  /* a project with its samples, where the project is already known */
  const file = pack([{ kind: 0, data: song }, { kind: SMP, place: 1, data: kick }]), uses = hex => Object.keys(lib.memo.uses).length && lib.had(hex); lib.memo.uses[digest.toString(16).padStart(8, "0")] = [0, 0, 0, 0]; await lib.keep(); await lib.bring(file, "x.s3b"); check(uses(digest)?.join() === [0, idOf(kick), 0, 0].join(), "a file of a project with its samples: they go with it, also where its slots were empty");
  await lib.bring(pack([{ kind: 0, data: song }, { kind: SMP, place: 1, data: hat }, { kind: SMP, place: 2, data: hat }]), "y.s3b"); check(uses(digest).join() === [0, idOf(kick), idOf(hat), 0].join(), "a sample it has stays its own; an empty slot is filled");
  await lib.remove([lib.sample(idOf(kick))]); await lib.bring(pack([{ kind: 0, data: song }, { kind: SMP, place: 1, data: hat }]), "z.s3b"); check(uses(digest)[1] === idOf(hat), "one that is gone from the phone gives way");
}

if (isMainThread) await onBoth(import.meta.url, "phone app test", (check, name, r) => { for (const [c, w] of r) check(c, name + ": " + w); }, ["projects", "sounds and faults", "samples", "samples kept", "files"]);
else {
  const out = [], check = (c, w) => out.push([!!c, w]);
  try { await (workerData.part === "projects" ? projects : workerData.part === "samples" ? samples : workerData.part === "samples kept" ? kept : workerData.part === "files" ? library : faults)(check); if (workerData.part === "samples kept" && !workerData.chip) await made(check); } catch (e) { check(false, "it went on to the end: " + (e.stack || e)); }
  parentPort.postMessage(out); process.exit(0);
}
