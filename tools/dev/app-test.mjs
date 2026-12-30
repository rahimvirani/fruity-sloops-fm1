// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops (2026-12-30): the phone app's own code (phone/www) against the emulated FM-1, over its USB, on both chips:
// backing up, opening a project from the library, your sounds, and what must never happen: a project lost.
//   node tools/dev/app-test.mjs [firmware.area]
import { isMainThread, parentPort, workerData } from "node:worker_threads";
import { onBoth, start, B, E } from "./fm1-run.mjs";
import { Link, crc32, w16, w32 } from "../../phone/www/midi.js";
import { FM1, SAVED, SOUNDS, NOW } from "../../phone/www/fm1.js";
import { readProject } from "../../phone/www/project.js";
import { memoryStore } from "../../phone/www/store.js";
import { Library, Keeper, unpack, pack, soundNames } from "../../phone/www/library.js";

async function plugged() {
  const F = await start(workerData), { x, run } = F; x.fm1_usb_plug(); run(5000);
  let link = null, alive = true, cut = Infinity;
  const give = b => { const p = x.fm1_alloc(b.length); new Uint8Array(x.memory.buffer, p, b.length).set(b); x.fm1_usb_send(p, b.length); };
  const connect = () => { link?.close(); cut = Infinity; link = new Link(b => { if (--cut < 0) return; give(b); }, 4000); return new FM1(link); };
  /* the FM-1 goes on by itself, faster than time */
  (async () => { while (alive) { run(6); const k = x.fm1_usb_take(); if (k) { const d = new Uint8Array(x.memory.buffer, x.fm1_usb_out(), k).slice(), v = new DataView(d.buffer); for (let i = 0; i < k; ) { const n = v.getUint32(i, true); link?.heard(d.subarray(i + 4, i + 4 + n)); i += 4 + n; } } await new Promise(setImmediate); } })();
  const wait = async ms => { const t = x.fm1_ms() + ms; while (x.fm1_ms() < t) await new Promise(setImmediate); };
  const press = async (id, ms = 60) => { x.fm1_key(id, 1); await wait(ms); x.fm1_key(id, 0); await wait(150); };
  return { ...F, connect, wait, press, link: () => link, cutAfter: n => { cut = n; }, end: () => { alive = false; } };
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

if (isMainThread) await onBoth(import.meta.url, "phone app test", (check, name, r) => { for (const [c, w] of r) check(c, name + ": " + w); }, ["projects", "sounds and faults"]);
else {
  const out = [], check = (c, w) => out.push([!!c, w]);
  try { await (workerData.part === "projects" ? projects : faults)(check); } catch (e) { check(false, "it went on to the end: " + (e.stack || e)); }
  parentPort.postMessage(out); process.exit(0);
}
