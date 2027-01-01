// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops: the library on the phone, and what goes between it and the FM-1.
//   Projects/NAME/2026-12-30 14.05.12 1a2b3c4d.s3p   a project as it was then (its digest, project.js), as SLOOP's editor saves one
//   Sounds/2026-12-30 14.05.12 1a2b3c4d.s3b          your sounds, FM patches and drum kits
//   Samples/NAME 1a2b3c4d.fsmp                       a sample as a slot of the FM-1 holds it (samples.js)
// The files are all there is to it: one added, renamed or taken away by hand (the Files app) is simply so. Nothing is ever
// deleted by itself. .library.json: the project on the FM-1, the names of the sounds, and which samples each backup of a
// project had in the 4 slots.
import { readProject, isProject, alike } from "./project.js";
import { SAVED, SOUNDS, NOW, SAMPLE } from "./fm1.js";
import { crc32, u32, w32 } from "./midi.js";
import { readSample, isSample, idOf, slotName } from "./samples.js";
const hex = n => n.toString(16).padStart(8, "0"), two = n => String(n).padStart(2, "0"), MEMO = ".library.json", EMPTY = { on: null, names: {}, uses: {} };
export const stamp = t => t.getFullYear() + "-" + two(t.getMonth() + 1) + "-" + two(t.getDate()) + " " + two(t.getHours()) + "." + two(t.getMinutes()) + "." + two(t.getSeconds());
export const cleanName = s => s.normalize("NFC").replace(/[\/\\:*?"<>|\x00-\x1f\x7f]/g, " ").replace(/\s+/g, " ").trim().replace(/^\.+/, "").slice(0, 48).trim();
const low = s => s.normalize("NFC").toLowerCase();
function filed(path, size) {                               /* a file's place, time and digest, from its path */
  const p = path.split("/"), f = p.pop(), m = /^(\d{4})-(\d\d)-(\d\d) (\d\d)\.(\d\d)\.(\d\d)(?: ([0-9a-f]{8}))?/.exec(f);
  return { path, size, dir: p.join("/"), file: f, at: m ? new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : null, digest: m?.[7] ? parseInt(m[7], 16) : null };
}
/* SLOOP's backup file: "S3BK", 1, its count; then each part: its kind, its place, its length, its bytes. Kinds 0 a project
 * and 1 your sounds are SLOOP's; 0x46 your FM patches, 0x53 your drum kits, and 0x4D a sample (its place: its slot) are ours */
export const FMS = 0x46, KITS = 0x53, SMP = 0x4D;
export function pack(parts) {
  const o = new Uint8Array(parts.reduce((n, p) => n + 6 + p.data.length, 8)); o.set([0x53, 0x33, 0x42, 0x4B, 1, parts.length, 0, 0]); let at = 8;
  for (const p of parts) { o.set([p.kind, p.place || 0, ...w32(p.data.length)], at); o.set(p.data, at + 6); at += 6 + p.data.length; } return o;
}
export function unpack(d) {
  if (d.length < 8 || d[0] !== 0x53 || d[1] !== 0x33 || d[2] !== 0x42 || d[3] !== 0x4B) throw new Error("This is not a SLOOP 3 project or backup");
  const l = []; let at = 8;
  for (let i = 0; i < d[5]; i++) { if (at + 6 > d.length || at + 6 + u32(d, at + 2) > d.length) throw new Error("The backup is cut short"); const n = u32(d, at + 2); l.push({ kind: d[at], place: d[at + 1], data: d.slice(at + 6, at + 6 + n) }); at += 6 + n; }
  return l;
}
/* what a backup of sounds holds, by name: { sounds: [...], fm: [...], kits: 0 or 4 } */
export function soundNames(parts) {
  const txt = (d, a, n) => { let s = ""; for (let i = a; i < a + n && d[i]; i++) s += String.fromCharCode(d[i]); return s.trim(); }, r = { sounds: [], fm: [], kits: 0 };
  for (const { kind, data: d } of parts) {
    if (kind === SOUNDS) for (let k = 0; k < 32 && 8 + 80 * (k + 1) <= d.length; k++) { if (d[8 + 80 * k] === 0xA5) r.sounds.push(txt(d, 12 + 80 * k, 12) || "Sound " + (k + 1)); }
    if (kind === FMS) for (let k = 0; k < 27 && d.length >= 3472; k++) if (u32(d, 8) >>> k & 1) r.fm.push(txt(d, 16 + 128 * k + 118, 10) || "Patch " + (k + 1));
    if (kind === KITS) r.kits = 4;
  }
  return r;
}

export class Library {
  constructor(store) { this.store = store; this.songs = []; this.sets = []; this.samples = []; this.memo = { ...EMPTY, names: {}, uses: {} }; this.seen = new Map(); }
  async load() {
    const by = new Map(), smp = []; this.sets = [];
    for (const { path, size } of await this.store.list()) {
      const f = filed(path, size), p = path.split("/");
      if (p[0] === "Projects" && p.length === 3 && /\.s3p$/i.test(path)) { if (!by.has(p[1])) by.set(p[1], []); by.get(p[1]).push(f); }
      else if (p[0] === "Sounds" && p.length === 2 && /\.s3b$/i.test(path)) this.sets.push(f);
      else if (p[0] === "Samples" && p.length === 2 && /\.fsmp$/i.test(path)) { const m = /^(.*?)(?: ([0-9a-f]{8}))?\.fsmp$/i.exec(p[1]); smp.push({ path, size, name: m[1] || "Sample", id: m[2] ? parseInt(m[2], 16) : null }); }
      else if (path === MEMO) try { this.memo = { names: {}, uses: {}, on: null, ...JSON.parse(new TextDecoder().decode(await this.store.read(path))) }; } catch { }
    }
    for (const v of smp) if (v.id === null) v.id = (await this.lookSample(v)).s?.id ?? null;      /* (one named by hand) */
    this.samples = smp.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }) || (a.path < b.path ? -1 : 1));
    const late = (a, b) => (b.at || 0) - (a.at || 0) || (a.path < b.path ? 1 : -1);
    this.songs = [...by].map(([name, versions]) => ({ name, versions: versions.sort(late) })).sort((a, b) => late(a.versions[0], b.versions[0])); this.sets.sort(late);
    return this;
  }
  keep() { return this.store.write(MEMO, new TextEncoder().encode(JSON.stringify(this.memo))); }
  song(name) { return this.songs.find(s => low(s.name) === low(name || "")) || null; }
  free(name) { let n = name, k = 2; while (this.song(n)) n = name + " " + k++; return n; }
  /* a version's project, read once: { p } or { bad: why } */
  async look(v) {
    if (!this.seen.has(v.path)) this.seen.set(v.path, await this.store.read(v.path).then(d => ({ p: readProject(d) })).catch(e => ({ bad: e.message })));
    const s = this.seen.get(v.path); if (s.p && v.digest === null) v.digest = s.p.digest; return s;
  }
  async find(digest) { for (const s of this.songs) for (const v of s.versions) { if (v.digest === null) await this.look(v); if (v.digest === digest) return { song: s, v }; } return null; }
  /* which song is it a new version of? The one it shares most notes with; the one on the FM-1 when equal. Null: a new song */
  async whose(p) {
    let best = null, most = 0.15;
    for (const s of this.songs) { const l = await this.look(s.versions[0]); if (!l.p) continue; const a = alike(p, l.p) + (s.name === this.memo.on ? 0.001 : 0); if (a > most) { most = a; best = s; } }
    return best;
  }
  /* a project's bytes put in the library: { song, v, fresh } (fresh: it was not there yet) */
  async add(d, { name = null, at = new Date(), sounds = null } = {}) {
    const p = readProject(d), old = await this.find(p.digest), known = hex(p.digest); if (old) { if (sounds && !this.memo.names[known]) { this.memo.names[known] = sounds; await this.keep(); } return { ...old, p, fresh: false }; }
    const to = name === null ? (await this.whose(p))?.name || this.free("Song " + (this.songs.length + 1)) : this.free(cleanName(name) || "Song");
    const newest = this.song(to)?.versions[0].at; if (newest && at - newest < 1000 && newest - at < 6e4) at = new Date(+newest + 1000);   /* (two within a second: in their order) */
    const path = "Projects/" + to + "/" + stamp(at) + " " + hex(p.digest) + ".s3p";
    await this.store.write(path, d); if (sounds) { this.memo.names[known] = sounds; await this.keep(); }       /* (kept first: load() reads the memo again) */
    await this.load(); return { ...await this.find(p.digest), p, fresh: true };
  }
  /* ---- your samples. lookSample: { s, d } (what it is, its bytes) or { bad: why } */
  async lookSample(v) {
    if (!this.seen.has(v.path)) this.seen.set(v.path, await this.store.read(v.path).then(d => ({ s: readSample(d), d })).catch(e => ({ bad: e.message }))); return this.seen.get(v.path);
  }
  sample(id) { return id ? this.samples.find(v => v.id === id) || null : null; }
  freeSample(name) { const is = n => this.samples.some(v => low(v.name) === low(n)); let n = cleanName(name) || "Sample", k = 2; const to = n; while (is(n)) n = to + " " + k++; return n; }
  async addSample(d, name = null) {
    const s = readSample(d), old = this.sample(s.id); if (old) return { v: old, fresh: false };
    const path = "Samples/" + this.freeSample(name || s.name) + " " + hex(s.id) + ".fsmp"; await this.store.write(path, d); await this.load(); return { v: this.sample(s.id), fresh: true };
  }
  async renameSample(v, name) {
    const to = cleanName(name); if (!to) throw new Error("Give it a name"); if (to === v.name) return v; const at = low(to) === low(v.name) ? to : this.freeSample(to);
    this.seen.delete(v.path); await this.store.move(v.path, "Samples/" + at + " " + hex(v.id) + ".fsmp"); await this.load(); return this.sample(v.id);
  }
  /* what was in the 4 slots with this backup of a project: [its number, or 0 for an empty one], or null: not known */
  had(digest) { return this.memo.uses[hex(digest ?? 0)] || null; }
  /* what it plays in these slots: { k, v } the sample, { k, empty }, or { k, lost: why }. now: the FM-1's slots, for a project not seen with its own */
  plays(digest, slots, now = null) {
    const had = this.had(digest); return slots.map(k => {
      if (had) return had[k] ? (v => v ? { k, v } : { k, lost: "Its sample in " + slotName(k) + " is no longer on this phone." })(this.sample(had[k])) : { k, empty: true };
      return now ? now[k]?.v ? { k, v: now[k].v } : now[k] ? { k, lost: "The sample in " + slotName(k) + " could not be read from the FM-1." } : { k, empty: true } : { k, lost: "It plays your sample in " + slotName(k) + ", which is not on this phone yet. Connect the FM-1." };
    });
  }
  names(v) { return this.memo.names[hex(v.digest ?? 0)] || null; }
  async rename(song, name) {
    const to = cleanName(name); if (!to) throw new Error("Give it a name"); if (to === song.name) return song.name;
    const other = this.song(to); if (other && other !== song && other.name !== song.name) throw new Error("There is already a project called " + other.name);
    const was = this.memo.on === song.name; await this.store.move("Projects/" + song.name, "Projects/" + to);
    if (was) this.memo.on = to; await this.keep(); await this.load(); return to;
  }
  /* a version taken out as a song of its own */
  async split(v, name) { const to = this.free(cleanName(name) || "Song"); await this.store.move(v.path, "Projects/" + to + "/" + v.file); await this.load(); return to; }
  async remove(l) { for (const v of l) { await this.store.remove(v.path); this.seen.delete(v.path); } await this.load(); if (this.memo.on && !this.song(this.memo.on)) { this.memo.on = null; await this.keep(); } }
  async addSet(parts, at = new Date()) {
    const d = pack(parts), crc = crc32(d), old = this.sets.find(s => s.digest === crc); if (old) return { v: old, fresh: false };
    const newest = this.sets[0]?.at; if (newest && at - newest < 1000 && newest - at < 6e4) at = new Date(+newest + 1000);
    await this.store.write("Sounds/" + stamp(at) + " " + hex(crc) + ".s3b", d); await this.load(); return { v: this.sets.find(s => s.digest === crc), fresh: true };
  }
  /* a file from elsewhere: a project (.s3p), or a backup of SLOOP's editor or ours (.s3b). What came in, in words */
  async bring(d, file) {
    if (isProject(d)) { const r = await this.add(d, { name: file.replace(/\.[^.]*$/, "") }); return r.fresh ? "Added " + r.song.name : "Already here, in " + r.song.name; }
    if (isSample(d)) { const r = await this.addSample(d, file.replace(/\.[^.]*$/, "").replace(/ [0-9a-f]{8}$/, "")); return r.fresh ? "Added " + r.v.name : "Already here: " + r.v.name; }
    const parts = unpack(d), got = [], pr = parts.filter(p => p.kind === 0), sm = parts.filter(p => p.kind === SMP), so = parts.filter(p => p.kind !== 0 && p.kind !== SMP), had = [0, 0, 0, 0];
    for (const p of sm) { const r = await this.addSample(p.data); had[p.place & 3] = r.v.id; got.push(r.v.name); }
    for (const p of pr) { const r = await this.add(p.data, { name: file.replace(/\.[^.]*$/, "") + (pr.length > 1 ? " " + (p.place + 1) : "") }); got.unshift(r.song.name); if (sm.length) { const was = this.had(r.p.digest); this.memo.uses[hex(r.p.digest)] = was ? was.map((h, k) => (h && (this.sample(h) || !had[k]) ? h : had[k])) : had; await this.keep(); } }     /* (a slot known to be empty, or whose sample is gone, takes the file's; one it has stays) */
    if (so.length) { await this.addSet(so); got.push("your sounds"); }
    if (!got.length) throw new Error("There is nothing in this backup"); return "Added " + got.join(", ");
  }
}

/* the FM-1 plugged in, kept backed up: check() as often as wanted. state: "reading" "playing" "empty" "edited" "safe".
 * gap: at least so long (ms) between two versions of what is being made, unless forced */
export class Keeper {
  constructor(fm, lib, tell = () => {}, gap = 0) { this.fm = fm; this.lib = lib; this.tell = tell; this.gap = gap; this.at = 0; this.on = null; this.last = {}; this.state = null; this.soundsOn = null; this.slots = null; this.bad = new Set(); this.job = Promise.resolve(); }
  only(f) { const p = this.job.then(f); this.job = p.catch(() => {}); return p; }          /* one thing at a time */
  set(state, more = {}) { this.state = state; this.tell({ state, ...more }); }
  check(force) { return this.only(() => this.sync(force)); }
  async sync(force) {
    const { fm, lib, last } = this, same = (a, b) => a === b || (a && b && a.crc === b.crc && a.len === b.len), met = [];
    if (!fm.names) await fm.readNames();
    let l = await fm.live(); if (l.playing || l.rec) { if (!force) { this.set("playing"); return; } await fm.stop(); }
    /* the saved one first, then the one being made: the latest */
    for (const kind of [SAVED, NOW]) {
      const m = await fm.mark(kind); if (kind in last && same(m, last[kind])) continue;
      if (kind === NOW && !force && Date.now() - this.at < this.gap) { this.set("edited"); return; }
      if (m) {
        this.set("reading", { part: 0 }); const d = await fm.read(kind, x => this.tell({ state: "reading", part: x })), p = readProject(d);
        if (p.notes || p.bars) {
          const r = await lib.add(d, { at: new Date(Date.now() - (kind === SAVED ? 1000 : 0)), sounds: p.sounds.map(k => fm.sound(k)) });
          if (lib.memo.on !== r.song.name || r.fresh) { lib.memo.on = r.song.name; await lib.keep(); }
          this.on = { name: r.song.name, digest: p.digest }; met.push(p.digest);
        } else if (kind === NOW) this.on = null;
      }
      last[kind] = m; if (kind === NOW) this.at = Date.now();
    }
    const s = await fm.mark(SOUNDS); if (force || !this.soundsOn || !same(s, last[SOUNDS])) { await this.syncSounds(); last[SOUNDS] = s; }
    await this.syncSamples(); await this.remember(met);
    this.set(this.on ? "safe" : "empty");
  }
  /* your samples in its 4 slots, each kept in the library: slots, null for an empty one, else { name, zones, id, v }; v null:
   * it could not be read (id null: SLOOP 3's own firmware gives none back) */
  async syncSamples() {
    const { fm, lib } = this, now = [], l = await fm.slots();
    for (let k = 0; k < l.length; k++) {
      const h = l[k] && await fm.head(k); if (!l[k] || h === null) { now.push(null); continue; } if (!h) { now.push({ ...l[k], id: null, v: null }); continue; }
      const id = idOf(h); let v = lib.sample(id);
      if (!v && !this.bad.has(id)) {
        this.set("reading", { part: 0 }); const d = await fm.read(SAMPLE, x => this.tell({ state: "reading", part: x }), k).catch(e => { if (e.lost) throw e; this.bad.add(id); return null; });   /* (damaged: the others go on) */
        if (d) v = (await lib.addSample(d)).v;
      }
      now.push({ ...l[k], id, v });
    }
    this.slots = now;
  }
  /* what is in the slots goes with a project met with them. A sample it is known to play is never forgotten for another by
   * itself: the app says that it is not there, and the person chooses (putBack, keepSlots) */
  async remember(met = [], over = false) {
    const { lib, slots } = this; if (!slots || slots.some(s => s && s.id === null)) return; const ids = slots.map(s => s?.id || 0); let any = false;
    for (const d of new Set([...met, ...(this.on ? [this.on.digest] : [])])) { const had = lib.had(d), now = had && !over ? had.map((h, k) => h || ids[k]) : ids; if (now.join() !== had?.join()) { lib.memo.uses[hex(d)] = now; any = true; } } if (any) await lib.keep();
  }
  /* the slots that do not hold what this project had in them, of those it plays, and that the library can put back */
  apart(digest, used) { const had = this.lib.had(digest); return this.slots && had ? used.filter(k => had[k] && this.slots[k]?.id !== had[k] && this.lib.sample(had[k])) : []; }
  async fill(k, v, part, blind) {
    const d = await this.lib.store.read(v.path), was = this.slots; readSample(d);
    if (was[k] && !was[k].v && !blind) throw new Error("What is in " + slotName(k) + " could not be backed up, so it was left as it is");
    this.slots = null; await this.fm.sendSample(k, d, part); const h = await this.fm.head(k); if (h !== false && (!h || idOf(h) !== v.id)) throw new Error("The FM-1 did not keep the sample");
    this.slots = was.map((s, i) => (i === k ? { ...(this.lib.seen.get(v.path)?.s || readSample(d)), zones: d[6], id: h ? v.id : null, v } : s));
  }
  /* a sample of the library in a slot (v null: the slot emptied). What it held is backed up first; blind: it may be lost */
  put(k, v, part, blind = false) { return this.only(async () => {
    await this.syncSamples(); if (v) await this.fill(k, v, part, blind); else { if (this.slots[k] && !this.slots[k].v && !blind) throw new Error("What is in " + slotName(k) + " could not be backed up, so it was left as it is"); await this.fm.eraseSample(k); this.slots[k] = null; }
    await this.remember(); this.set(this.on ? "safe" : "empty");
  }); }
  putBack(used, part) { return this.only(async () => { await this.syncSamples(); await this.back(used, part); this.set("safe"); }); }
  async back(used, part) { const l = this.apart(this.on.digest, used), had = this.lib.had(this.on.digest); for (let i = 0; i < l.length; i++) await this.fill(l[i], this.lib.sample(had[l[i]]), x => part?.((i + x) / l.length)); }
  keepSlots() { return this.only(async () => { await this.syncSamples(); await this.remember([], true); this.set("safe"); }); }     /* the ones there now are its own */
  async syncSounds() {
    const { fm, lib } = this, parts = [], m = await fm.mark(SOUNDS), add = (kind, data) => data && parts.push({ kind, data });
    if (m) add(SOUNDS, await fm.read(SOUNDS)); add(FMS, await fm.bank(0)); add(KITS, await fm.bank(1));
    const n = soundNames(parts), any = n.sounds.length + n.fm.length + n.kits; this.soundsOn = { ...n, v: any ? (await lib.addSet(parts)).v : null };
  }
  /* a project from the library onto the FM-1, and its samples in the slots it plays (used). What it holds is backed up first:
   * if that fails, nothing is sent */
  open(v, part, used = []) { return this.only(async () => {
    const d = await this.lib.store.read(v.path), p = readProject(d);
    await this.sync(true);
    const more = this.apart(p.digest, used).length; await this.fm.write(SAVED, d, x => part?.(more ? x * .2 : x));
    const now = await this.settle(); this.last = { ...this.last, [SAVED]: await this.fm.mark(SAVED), [NOW]: now };
    const f = await this.lib.find(p.digest); this.lib.memo.on = f.song.name; await this.lib.keep();
    this.on = { name: f.song.name, digest: p.digest }; await this.back(used, x => part?.(.2 + .8 * x)); this.set("safe");
  }); }
  /* until the project it was sent is the one it plays */
  async settle() { let a = await this.fm.mark(NOW); for (let k = 0; k < 12; k++) { await new Promise(r => setTimeout(r, 150)); const b = await this.fm.mark(NOW); if (a && b && a.crc === b.crc && k > 1) return b; a = b; } return a; }
  putSounds(v, part) { return this.only(async () => {
    const parts = unpack(await this.lib.store.read(v.path)); await this.sync(true); let k = 0;
    for (const p of parts) { if (p.kind === SOUNDS) await this.fm.write(SOUNDS, p.data); else if (p.kind === FMS || p.kind === KITS) await this.fm.writeBank(p.kind === FMS ? 0 : 1, p.data); part?.(++k / parts.length); }
    await this.fm.readNames(); await this.syncSounds(); this.set(this.on ? "safe" : "empty");
  }); }
}
