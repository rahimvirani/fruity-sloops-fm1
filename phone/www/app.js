// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops: the phone app. It does what the FM-1 cannot: keeps its projects and sounds safe, and moves them. Music is
// made on the FM-1. mount(element): the app in that element.
import { Library, Keeper, pack, unpack, soundNames, SMP } from "./library.js";
import { slotName } from "./samples.js";
import { sampler } from "./sampler.js";
import { isSound } from "./record.js";
import { TRACKS } from "./fm1.js";
import { openStore } from "./store.js";
import { canMIDI, allowed, watch } from "./ports.js";
import { about, make, makeMidi, makeFL, makeFLM, zip, size, stemName, inOrder } from "./export.js";
import { advice } from "./version.js";
import "./native.js";
const COL = ["#5aa9ff", "#4fdc82", "#ffd84a", "#ff87dd", "#ff9d3d"], NS = "http://www.w3.org/2000/svg", GAP = 60000, LOOK = 10000;
const ICON = { projects: "M3 6h8v4H3zM13 6h8v4h-8zM7 14h10v4H7z", sounds: "M6 4v16M12 4v16M18 4v16M4 9h4M10 14h4M16 7h4", export: "M12 3v11M7 10l5 5 5-5M4 20h16", play: "M8 5v14l11-7z", stop: "M7 6h10v12H7z", go: "M9 5l7 7-7 7", back: "M15 5l-7 7 7 7" };

const el = (tag, at = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(at)) if (k.startsWith("on")) e[k] = v; else if (v === true) e.setAttribute(k, ""); else if (v !== false && v != null) e.setAttribute(k, v); e.append(...kids.flat().filter(k => k != null && k !== false).map(k => tag === "p" && typeof k === "string" ? k.replace(/FM-1/g, "FM\u20111") : k)); return e; };   /* (a line never breaks inside FM-1) */
const svg = (tag, at, ...kids) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); e.append(...kids); return e; };
const icon = (n, s = 24) => svg("svg", { width: s, height: s, viewBox: "0 0 24 24", "aria-hidden": "true" }, svg("path", { d: ICON[n], fill: "none", stroke: "currentColor", "stroke-width": 2.2, "stroke-linecap": "round", "stroke-linejoin": "round" }));
const clock = s => Math.floor(s / 60) + ":" + two(Math.floor(s % 60)), two = n => String(n).padStart(2, "0"), mega = b => (b < 1e6 ? "under 1" : Math.round(b / 1e6)) + " MB";
const many = (n, one, more = one + "s") => n + " " + (n === 1 ? one : more);
function when(t, now = new Date()) {
  if (!t) return "No date"; const day = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()), ago = Math.round((day(now) - day(t)) / 864e5), h = t.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return (ago === 0 ? "Today" : ago === 1 ? "Yesterday" : t.toLocaleDateString([], { day: "numeric", month: "short", ...(t.getFullYear() !== now.getFullYear() && { year: "numeric" }) })) + " " + h;
}
/* a project as the FM-1's Playlist draws it: a lane a track, a clip for each pattern (1 to 8) that has notes, its notes in it */
function clips(p, label) {
  const W = 80, H = 24, g = svg("svg", { class: "clips", viewBox: `0 0 ${W * 8} ${H * 5}`, preserveAspectRatio: "none", role: "img", "aria-label": label || "The patterns of the project" });
  g.append(svg("rect", { width: W * 8, height: H * 5, fill: "#181d21" }));
  TRACKS.forEach((t, r) => { for (let i = 0; i < 8; i++) {
    const x = i * W, y = r * H, c = p?.pats[t][i]; g.append(svg("rect", { x: x + 1, y: y + 1, width: W - 2, height: H - 2, fill: i & 1 ? "#232a2f" : "#283036" })); if (!c) continue;
    g.append(svg("rect", { x: x + 1, y: y + 1, width: W - 2, height: H - 2, rx: 2, fill: COL[r], opacity: .3 }), svg("rect", { x: x + 1, y: y + 1, width: W - 2, height: 4, rx: 1, fill: COL[r] }));
    const lo = Math.min(...c.ev.map(e => e.note)), hi = Math.max(...c.ev.map(e => e.note)), k = (W - 6) / (c.steps * 96);
    for (const e of c.ev) g.append(svg("rect", { x: (x + 3 + e.tick * k).toFixed(1), y: (y + (hi === lo ? 12 : 18 - 11 * (e.note - lo) / (hi - lo))).toFixed(1), width: Math.max(2.5, Math.min(e.len, c.steps * 96 - e.tick) * k).toFixed(1), height: 2.6, fill: COL[r] }));
  } }); return g;
}

export async function mount(root, { share = true, look = LOOK, gap = GAP } = {}) {
  const S = { tab: "projects", all: false, song: null, ver: null, set: null, fm: null, keeper: null, st: null, wrong: null, busy: null, asked: false, exp: null, what: "song", off: new Set(), loops: 4, made: null, playing: null, kind: "samples", smp: null, rec: null, edit: null };
  const led = el("div", { class: "led", role: "status" }), hint = el("div", { class: "hint", role: "status" }), view = el("div", { class: "view" }), nav = el("nav", { "aria-label": "Screens" }), file = el("input", { type: "file", hidden: true, multiple: true, "aria-label": "Files to add" }); S.file = file;
  root.classList.add("fs"); root.replaceChildren(el("header", {}, el("div", { class: "bar" }, el("h1", {}, "Fruity Sloops"), led), hint), view, nav, file);
  const store = window.fsNative?.store || await openStore(), lib = await new Library(store).load(); let said = 0;
  const say = (text, how = "") => { clearTimeout(said); hint.className = "hint " + how; hint.textContent = text; if (how) said = setTimeout(rest, 6000); };
  const bar = x => { hint.querySelector("b")?.remove(); if (x != null) hint.append(el("b", { style: "width:" + Math.round(x * 100) + "%" })); };
  /* the hint line when nothing else is to be said */
  function rest() {
    const t = S.st?.state; say(S.busy ? S.busy : S.wrong ? S.wrong : !S.fm ? (store.kind === "memory" ? "This browser keeps nothing: what is backed up here is lost when the page closes" : "Plug in your FM-1 to back it up")
      : t === "playing" ? "Playing. It is backed up when you stop." : t === "edited" ? "Changed since the last backup. The next one is in a moment." : t === "empty" ? "The project on the FM-1 is empty" : t === "safe" ? "Its project and sounds are backed up" : "Reading the FM-1");
  }
  /* something that takes time, or can fail: one at a time */
  async function work(text, f, done) {
    if (S.busy) return; S.busy = text; clearTimeout(said); draw(); say(text); let end = null;
    try { const r = await f(x => bar(x)); end = [typeof done === "function" ? done(r) : done, "good"]; } catch (e) { console.warn(e); end = [e.message || String(e), "bad"]; }
    S.busy = null; draw(); if (end[0]) say(...end); else rest();
  }
  function ask(title, text, yes, { red = false, value = null } = {}) {                  /* a question of the app's own: true, or the text typed; else null */
    return new Promise(ok => {
      const i = value !== null && el("input", { type: "text", value, maxlength: 48, autocomplete: "off", "aria-label": title }), d = el("dialog", { "aria-label": title });
      d.append(el("form", { method: "dialog", onsubmit: e => { e.preventDefault(); d.close("yes"); } }, el("h2", {}, title), text && el("p", { class: "dim" }, text), i,
        el("div", { class: "keys" }, el("button", { type: "button", onclick: () => d.close("") }, "Cancel"), el("button", { class: red ? "red" : "pri", style: "flex:1 1 90px;min-height:46px;font-size:16px" }, yes))));
      d.onclose = () => { const y = d.returnValue === "yes"; d.remove(); ok(y ? (i ? i.value : true) : null); }; root.append(d); d.showModal(); if (i) i.select();
    });
  }
  function choose(title, text, l) {                       /* one of a few: its number, or null */
    return new Promise(ok => { const d = el("dialog", { "aria-label": title }); d.append(el("form", { method: "dialog" }, el("h2", {}, title), text && el("p", { class: "dim" }, text), el("div", { class: "slots" }, l.map((o, i) => el("button", { type: "button", disabled: !!o.off, onclick: () => d.close(String(i)) }, el("b", {}, o.text), el("span", { class: "dim", style: "grid-column:2/4" }, o.more)))), el("button", { type: "button", onclick: () => d.close("") }, "Cancel")));
      d.onclose = () => { const v = d.returnValue; d.remove(); ok(v === "" ? null : +v); }; root.append(d); d.showModal(); });
  }
  const giveBytes = async (d, name, type = "application/octet-stream") => { if (!window.fsNative) return hand([new File([d], name, { type })], name); const path = "Export/Shared/" + name.replace(/\//g, " "); await store.write(path, d); try { await window.fsNative.share([{ path, name }]); } finally { await store.remove(path); } };
  /* a project given: with your samples it plays, in one file (.s3b), or alone (.s3p) */
  async function giveProject(v, name, plays) {
    const l = plays.filter(p => p.v); if (!l.length) return give(v, name + ".s3p"); const parts = [{ kind: 0, data: await store.read(v.path) }];
    for (const p of l) parts.push({ kind: SMP, place: p.k, data: await store.read(p.v.path) }); return giveBytes(pack(parts), name + ".s3b");
  }
  const give = async (v, name) => window.fsNative ? window.fsNative.share([{ path: v.path, name }]) : hand([new File([await store.read(v.path)], name, { type: "application/octet-stream" })], name);
  async function hand(l, name) {                           /* files out of the app: shared, or saved (several: a zip) */
    if (navigator.canShare?.({ files: l })) { try { await navigator.share({ files: l }); } catch (e) { if (e.name !== "AbortError") throw e; } return; }
    const one = l.length === 1, a = el("a", { href: URL.createObjectURL(one ? l[0] : await zip(l.map(f => ({ name: f.name, blob: f })))), download: one ? name : name + ".zip" }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  file.onchange = () => { const l = [...file.files]; file.value = ""; const snd = l.filter(isSound); if (snd.length && S.edit) { say("Save what you are making first, or leave it", "bad"); return; }
    if (l.length) work("Adding", async () => { const t = []; if (snd.length) { await bench.add(snd); if (snd.length > 1) t.push(snd.length > 16 ? "The first 16 sounds, a slice each" : many(snd.length, "sound") + ", a slice each"); } for (const f of l) if (!isSound(f)) t.push(await lib.bring(new Uint8Array(await f.arrayBuffer()), f.name)); return t.join(". "); }, r => r); };

  const rack = (p, names) => el("div", { class: "rack" }, el("ul", { "aria-label": "Tracks" }, TRACKS.map((t, r) => el("li", { style: "color:" + COL[r] }, r + 1 + " " + (names?.[t] || (r === 4 ? "DRUMS" : "SYNTH"))))), clips(p));
  const bpm = p => el("div", { class: "lcd" }, p ? p.bpm.toFixed(1) : "--", el("small", {}, "BPM"));
  /* your samples a project plays, and if the FM-1 has others there now */
  function plays(v, A, here) {
    const l = lib.plays(v.digest, A?.slots || [], here ? S.keeper.slots : null), off = here ? S.keeper.apart(v.digest, A?.slots || []) : [], known = l.filter(p => p.v); if (!l.length) return null;
    return el("div", { class: "uses" }, known.length > 0 && el("p", { class: "dim" }, "Plays your " + (known.length > 1 ? "samples " : "sample ") + known.map(p => p.v.name + " (" + slotName(p.k) + ")").join(", ") + "."), l.filter(p => p.lost).map(p => el("p", { class: "warn" }, p.lost)),
      off.length > 0 && [el("p", { class: "warn" }, off.map(slotName).join(" and ") + " on the FM-1 " + (off.length > 1 ? "do not have its samples" : "does not have its sample") + " now."), el("div", { class: "keys" }, el("button", { disabled: !!S.busy, onclick: () => work("Sending its samples", b => S.keeper.putBack(A.slots, b), "What it plays is back on the FM-1") }, off.length > 1 ? "Put them back" : "Put it back"), el("button", { disabled: !!S.busy, onclick: () => work("Keeping them", () => S.keeper.keepSlots(), "It plays the samples there now") }, "Use what is there"))]);
  }
  const onIt = v => S.keeper?.on && v.digest === S.keeper.on.digest;

  async function projects() {
    const out = [], K = S.keeper, on = K?.on && await lib.find(K.on.digest);
    if (S.fm) {
      const L = on && await lib.look(on.v), t = S.st?.state, A = on && L.p ? await known(on.v) : null;
      out.push(el("section", { class: "card now", "aria-label": "On the FM-1 now" },
        el("div", { class: "bar" }, el("div", {}, el("p", { class: "dim" }, "On the FM-1 now"), el("h2", {}, on ? on.song.name : t === "empty" ? "Empty project" : "Reading")), on && bpm(L.p)), on && rack(L.p, lib.names(on.v)), on && plays(on.v, A, true),
        on && el("div", { class: "bar" }, el("p", { class: "dim" }, t === "edited" || t === "playing" ? "Last backed up " + when(on.v.at).replace(/^[TY]/, c => c.toLowerCase()) : el("span", { class: "good" }, "Backed up")),
          el("button", { disabled: !!S.busy, onclick: () => work("Backing up", () => K.check(true), "Its project and sounds are backed up") }, "Back up now"))));
      if (S.advice) out.push(el("section", { class: "card", role: "note", "aria-label": S.advice.title }, el("h2", {}, S.advice.title), el("p", { class: "dim" }, S.advice.text)));
    } else out.push(el("section", { class: "card" }, el("h2", {}, S.wrong ? "FM-1 not ready" : "No FM-1 connected"),
      el("p", { class: "dim" }, S.wrong || (canMIDI() ? "Connect it to this phone with a USB-C cable. Its project and sounds are then backed up by themselves." : "This browser cannot use USB music devices. Use the Android or iPhone app, or Chrome on a computer.")),
      canMIDI() && !S.asked && el("div", { class: "keys" }, el("button", { class: "pri", onclick: connect }, "Connect"))));
    out.push(el("div", { class: "head" }, el("h2", {}, "Projects"), el("button", { onclick: () => file.click() }, "Add file")));
    const l = el("div", { class: "list" });
    for (const s of lib.songs) { const v = s.versions[0], L = await lib.look(v);
      l.append(el("button", { class: "item", onclick: () => { S.song = s.name; S.ver = null; S.all = false; draw(true); } }, clips(L.p), el("div", {}, el("strong", {}, s.name), el("span", { class: "dim" }, (L.p ? L.p.bpm + " BPM, " : "") + when(v.at))), icon("go", 20))); }
    if (!lib.songs.length) l.append(el("p", { class: "dim", style: "padding:4px" }, "Nothing here yet. Projects appear when you plug in your FM-1, or when you add a project file."));
    out.push(l); return out;
  }
  async function song(s) {
    const v = s.versions.find(x => x.path === S.ver) || s.versions[0], L = await lib.look(v), P = L.p, here = onIt(v), A = P ? await known(v) : null, uses = A?.slots || [];
    const shown = S.all ? s.versions : s.versions.slice(0, 20), P2 = []; for (const x of shown) P2.push((await lib.look(x)).p);
    const pickV = x => { S.ver = x.path; draw(); };
    return [ el("div", { class: "head" }, el("button", { class: "back", onclick: () => { S.song = null; draw(true); } }, icon("back", 20), "Projects")),
      el("section", { class: "card" }, el("div", { class: "bar" }, el("div", {}, el("h2", {}, s.name), el("p", { class: "dim" }, P ? many(P.notes, "note") + (P.bars ? ", song of " + many(P.bars, "bar") : "") : L.bad)), bpm(P)), P && rack(P, lib.names(v)), A && plays(v, A, here),
        el("div", { class: "keys" },
          el("button", { class: "pri", disabled: !S.fm || !P || here || !!S.busy, onclick: async () => {
            if (await ask("Open " + s.name + " on the FM-1?", "It replaces the project on the FM-1, which is backed up here first." + (S.keeper.apart(v.digest, uses).length ? " Its samples go in " + S.keeper.apart(v.digest, uses).map(slotName).join(" and ") + " too." : ""), "Open")) work("Opening " + s.name + " on the FM-1", b => S.keeper.open(v, b, uses), s.name + " is on the FM-1"); } }, here ? "This is on the FM-1" : S.fm ? "Open on the FM-1" : "Connect the FM-1 to open it"),
          el("button", { disabled: !P, onclick: () => { S.exp = { name: s.name, path: v.path }; S.tab = "export"; draw(true); } }, "Export song"),
          share && el("button", { disabled: !!S.busy, onclick: () => work("Sharing", () => giveProject(v, s.name, lib.plays(v.digest, uses, here ? S.keeper.slots : null))) }, "Share"),
          el("button", { disabled: !!S.busy, onclick: async () => { const n = await ask("Rename the project", null, "Rename", { value: s.name }); if (n !== null) work("Renaming", async () => { const to = await lib.rename(s, n); if (S.keeper?.on?.name === s.name) S.keeper.on.name = to; S.song = to; S.ver = null; }); } }, "Rename"),
          el("button", { class: "red", disabled: !!S.busy, onclick: async () => { if (await ask("Delete " + s.name + "?", "Deletes its " + many(s.versions.length, "backup") + " from this phone. The FM-1 is not changed.", "Delete", { red: true })) work("Deleting", async () => { await lib.remove(s.versions); S.song = null; }, s.name + " deleted"); } }, "Delete"))),
      el("div", { class: "head" }, el("h2", {}, "Backups"), s.versions.length > 1 && el("button", { disabled: !!S.busy, onclick: async () => {
        const n = await ask("Make this backup its own project", "It leaves " + s.name + " and gets a name of its own.", "Make it", { value: lib.free(s.name) }); if (n !== null) work("Moving", async () => { S.song = await lib.split(v, n); S.ver = null; if (here) { S.keeper.on.name = lib.memo.on = S.song; await lib.keep(); } }); } }, "Split off")),
      el("div", { class: "list", role: "radiogroup", "aria-label": "Backups" }, shown.map((x, i) => el("button", { class: "item ver", role: "radio", "aria-checked": String(x === v), onclick: () => pickV(x) }, el("i"), el("div", {}, el("span", {}, when(x.at)), P2[i] && el("span", { class: "dim", style: "display:block" }, P2[i].bpm + " BPM, " + many(P2[i].notes, "note"))), onIt(x) ? el("span", { class: "tag" }, "On the FM-1") : el("span")))), shown.length < s.versions.length && el("button", { onclick: () => { S.all = true; draw(); } }, "Show all " + s.versions.length) ];
  }
  const inSet = n => [[n.sounds, "sound"], [n.fm, "FM patch", "FM patches"]].filter(([l]) => l.length).map(([l, a, b]) => many(l.length, a, b)).concat(n.kits ? ["your drum kits"] : []).join(", ") || "Empty";
  async function sounds() {
    const K = S.keeper, n = K?.soundsOn, out = [];
    out.push(el("section", { class: "card" + (S.fm ? " now" : "") }, el("div", {}, el("p", { class: "dim" }, S.fm ? "On the FM-1 now" : "No FM-1 connected"), el("h2", {}, !S.fm ? "Your own sounds" : !n ? "Reading" : n.v ? inSet(n) : "None of your own yet")),
      n?.v ? [n.sounds.length + n.fm.length > 0 && el("p", { class: "names" }, [...n.sounds, ...n.fm].join(", ")), el("p", { class: "good dim", style: "color:var(--gr)" }, "Backed up")] : el("p", { class: "dim" }, "Sounds you save on the FM-1, FM patches and drum kits are backed up here.")));
    out.push(el("div", { class: "head" }, el("h2", {}, "Backups"))); const l = el("div", { class: "list" });
    for (const v of lib.sets) {
      let c = null; try { c = soundNames(unpack(await store.read(v.path))); } catch (e) { c = null; }
      const open = S.set === v.path, here = n?.v?.path === v.path;
      l.append(el("button", { class: "item ver", "aria-expanded": String(open), onclick: () => { S.set = open ? null : v.path; draw(); } }, el("i", { style: open ? "background:var(--or)" : "" }), el("div", {}, el("strong", {}, when(v.at)), el("span", { class: "dim" }, c ? inSet(c) : "This file cannot be read")), here ? el("span", { class: "tag" }, "On the FM-1") : el("span")));
      if (open) l.append(el("section", { class: "card" }, c && el("p", { class: "names" }, [...c.sounds, ...c.fm].join(", ") || inSet(c)), el("div", { class: "keys" },
        el("button", { class: "pri", disabled: !S.fm || !c || here || !!S.busy, onclick: async () => { if (await ask("Put these on the FM-1?", "They replace your own sounds on the FM-1, which are backed up here first.", "Put them on")) work("Sending your sounds", b => K.putSounds(v, b), "Your sounds are on the FM-1"); } }, here ? "These are on the FM-1" : S.fm ? "Put on the FM-1" : "Connect the FM-1 to use them"),
        share && el("button", { disabled: !!S.busy, onclick: () => work("Sharing", () => give(v, "Sounds " + v.file.slice(0, 10) + ".s3b")) }, "Share"),
        el("button", { class: "red", disabled: !!S.busy, onclick: async () => { if (await ask("Delete this backup?", "The FM-1 is not changed.", "Delete", { red: true })) work("Deleting", () => lib.remove([v]), "Backup deleted"); } }, "Delete"))));
    }
    if (!lib.sets.length) l.append(el("p", { class: "dim", style: "padding:4px" }, "Nothing here yet.")); out.push(l); return out;
  }
  /* WAV files: a project's song, or a file for each track */
  const seen = new Map(), known = v => { const k = v.path + "|" + (lib.sets[0]?.path || ""); if (!seen.has(k)) seen.set(k, about(lib, v).catch(e => ({ bad: e.message || String(e) }))); return seen.get(k); };
  const pick = (label, l, on, set) => el("div", { class: "pick", role: "radiogroup", "aria-label": label }, l.map(([k, t]) => el("button", { role: "radio", "aria-checked": String(k === on), disabled: !!S.busy, onclick: () => { set(k); draw(); } }, t)));
  async function exporter() {
    const s = lib.song(S.exp?.name) || lib.song(S.keeper?.on?.name) || lib.songs[0], out = [el("div", { class: "head" }, el("h2", {}, "Export"))];
    if (!s) return [...out, el("p", { class: "dim", style: "padding:4px" }, "Nothing to export yet. Projects appear when you plug in your FM-1, or when you add a project file.")];
    const v = s.versions.find(x => x.path === S.exp?.path) || s.versions[0], L = await lib.look(v), A = L.p ? await known(v) : { bad: L.bad }, names = lib.names(v), mine = A.bad ? [] : lib.plays(v.digest, A.slots, S.keeper?.slots), lost = mine.filter(p => p.lost);
    const l = A.bad ? [] : inOrder(A.stems), on = l.filter(t => !S.off.has(t)), fl = S.what === "fl", mob = fl && S.where === "phone", stems = fl || S.what === "stems", mid = S.what === "midi", n = stems ? on.length : 1, far = A.bars ? 1 : S.loops;
    out.push(el("section", { class: "card" }, el("div", { class: "bar" },
      el("select", { "aria-label": "Project", disabled: !!S.busy, onchange: e => { S.exp = { name: e.target.value }; S.off.clear(); draw(); } }, lib.songs.map(x => el("option", { value: x.name, selected: x === s }, x.name))), bpm(L.p)),
      el("p", { class: "dim" }, (v === s.versions[0] ? "Latest backup, " : "Backup of ") + when(v.at).replace(/^[TY]/, c => c.toLowerCase())), L.p && rack(L.p, names),
      A.bad ? el("p", { class: "warn" }, A.bad) : !l.length ? el("p", { class: "warn" }, "There are no notes to play in this project.") : [
        pick("What to export", [["song", "Song"], ["stems", "Stems"], ["midi", "MIDI"], ["fl", "FL Studio"]], S.what, k => { S.what = k; }),
        mid && el("p", { class: "dim" }, "Every note of the song, a MIDI track for each of the FM-1's, to play with other instruments."), 
        fl && pick("Which FL Studio", [["pc", "On a computer"], ["phone", "FL Studio Mobile"]], S.where || "pc", k => { S.where = k; }),
        mob && el("p", { class: "dim" }, "A project with the tempo set and each stem on its own track. Save the zip to Files, then in FL Studio Mobile tap Import and choose it. The notes come as a MIDI file beside it. This is new and not yet tried in FL Studio Mobile."),
        fl && !mob && el("p", { class: "dim" }, "One zip: the stems, their notes as MIDI, and the tempo with what to do in FL Studio."),
        !A.bars && el("div", {}, el("p", { class: "dim", style: "margin-bottom:8px" }, "It has no song on the Playlist, so its patterns are looped. How many times?"), pick("Times", [1, 2, 4, 8].map(k => [k, String(k)]), S.loops, k => { S.loops = k; })),
        stems && el("div", { class: "stems", role: "group", "aria-label": "Tracks to export" }, l.map(t => el("button", { role: "checkbox", "aria-checked": String(!S.off.has(t)), disabled: !!S.busy, style: "--c:" + (COL[TRACKS.indexOf(t)] || "#c9d2d8"), onclick: () => { S.off.has(t) ? S.off.delete(t) : S.off.add(t); draw(); } }, el("i"), stemName(t, names)))),
        stems && A.dust && el("p", { class: "dim" }, "DUST works on the whole mix, so it is not in the stems."),
        !mid && lost.map(p => el("p", { class: "warn" }, p.lost)),
        !mid && A.lost && el("p", { class: "warn" }, "It plays an FM patch of yours that is not backed up here. Connect the FM-1 first, or it will sound different."),
        el("button", { class: "pri big", disabled: !!S.busy || !n || (!mid && lost.length > 0), onclick: () => work("Making the " + (mob ? "project" : fl ? "zip" : mid ? "MIDI file" : stems ? "stems" : "song"), async b => {
          const r = await (mob ? makeFLM : fl ? makeFL : mid ? makeMidi : make)(lib, v, A, { name: s.name, stems: stems ? on : null, loops: S.loops, plays: mine, names, part: b }); hush(); S.made = await keep(s.name + (mob ? " for FL Studio Mobile" : fl ? " for FL Studio" : mid ? " MIDI" : stems ? " stems" : ""), r); return r;
        }, r => (mob ? "The project is ready" : r.files.length > 1 ? r.files.length + " stems are ready" : "The " + (fl ? "zip" : mid ? "MIDI file" : stems ? "stem" : "song") + " is ready") + (r.down > .1 ? ", all " + r.down.toFixed(1) + " dB lower so none clips" : "")) }, mob ? "Make the project" : fl ? "Make the zip" : mid ? "Make the MIDI file" : stems ? "Make " + many(n, "stem") : "Make the WAV"),
        el("p", { class: "dim" }, mid ? clock(A.seconds * far) + " at " + A.bpm + " BPM" : clock(A.seconds * far) + " and the echo's end, 44.1 kHz, 24-bit, about " + mega(size(A, n, S.loops)))]));
    for (const m of [S.made, ...await onDisk()].filter(Boolean)) out.push(el("section", { class: "card", "aria-label": m.name }, el("div", { class: "bar" }, el("div", {}, el("h2", {}, m.name), !m.path && el("p", { class: "dim" }, "Kept until this page closes")), m.path && el("button", { class: "red", disabled: !!S.busy, onclick: async () => { if (await ask("Delete " + m.name + "?", "It goes from this phone. The project stays.", "Delete", { red: true })) work("Deleting", async () => { hush(); for (const f of m.files) await store.remove(f.path); }, "Deleted"); } }, "Delete")),
      el("ul", { class: "wavs" }, m.files.map(f => { const id = m.name + "/" + f.name, going = S.playing?.id === id; return el("li", {}, /\.wav$/i.test(f.name) && el("button", { "aria-label": (going ? "Stop " : "Play ") + f.name, onclick: () => going ? (hush(), draw()) : listen(id, f) }, icon(going ? "stop" : "play", 20)), el("span", {}, f.name)); })),
      share && el("button", { class: "pri", disabled: !!S.busy, onclick: () => work("Sharing", () => window.fsNative ? window.fsNative.share(m.files) : hand(m.files.map(f => new File([f.blob], f.name, { type: f.blob.type })), m.files.length > 1 ? m.name : m.files[0].name)) }, window.fsNative || navigator.canShare ? "Save or share" : "Save")));
    return out;
  }
  /* on a phone the files are the app's own, in Export; in a browser they are in memory */
  async function keep(name, r) {
    if (!window.fsNative) return { name, files: r.files };
    for (const f of (await onDisk()).find(m => m.name === name)?.files || []) await store.remove(f.path);
    for (const f of r.files) await store.write("Export/" + name + "/" + f.name, f.blob); S.fresh = name; return null;
  }
  async function onDisk() {
    if (!window.fsNative) return []; const by = new Map();
    for (const { path } of await store.list()) { const p = path.split("/"); if (p[0] === "Export" && p.length === 3 && /\.(wav|mid|zip)$/i.test(path)) { if (!by.has(p[1])) by.set(p[1], []); by.get(p[1]).push({ path, name: p[2] }); } }
    return [...by].map(([name, files]) => ({ name, path: "Export/" + name, files: files.sort((a, b) => (a.name < b.name ? -1 : 1)) })).sort((a, b) => (b.name === S.fresh) - (a.name === S.fresh) || (a.name < b.name ? -1 : 1));   /* (the one just made first) */
  }
  function hush() { const p = S.playing; S.playing = null; if (p) { p.a.pause(); URL.revokeObjectURL(p.a.src); } }
  async function listen(id, f) {
    hush(); const a = new Audio(), p = S.playing = { id, a }, off = () => { if (S.playing === p) { hush(); draw(); } }; a.onended = off; draw();
    try { a.src = URL.createObjectURL(f.blob || new Blob([await store.read(f.path)], { type: "audio/wav" })); if (S.playing === p) await a.play(); } catch (e) { if (S.playing === p) { off(); say("It cannot be played here: " + e.message, "bad"); } }
  }
  const bench = sampler({ S, lib, store, el, svg, icon, work, ask, choose, say, draw, many, giveBytes, share, pick, listen, hush, known });
  /* the Sounds screen: samples, and the sounds saved on the FM-1. A sample being looked at or made has it all */
  const both = async () => S.kind === "sounds" && !S.edit && !S.rec ? [kinds(), ...await sounds()] : [!S.edit && !S.rec && !S.smp && kinds(), ...await bench.screen()];
  const kinds = () => pick("What to show", [["samples", "Samples"], ["sounds", "Saved sounds"]], S.kind, k => { S.kind = k; });
  let drawing = false, more = false, top = false;
  async function draw(up) {
    top ||= !!up; if (drawing) { more = true; return; } drawing = true;
    do { more = false;
      led.className = "led" + (S.fm ? " on" : ""); led.replaceChildren(el("i"), S.fm ? "FM-1 connected" : "No FM-1");
      nav.replaceChildren(...[["projects", "Projects"], ["export", "Export"], ["sounds", "Sounds"]].map(([k, t]) => el("button", { "aria-current": S.tab === k ? "page" : null, onclick: () => { hush(); S.tab = k; S.song = S.smp = null; if (S.rec && !S.rec.on) S.rec = null; draw(true); } }, icon(k), t)));
      try { const s = S.song && lib.song(S.song), kids = await (S.tab === "sounds" ? both() : S.tab === "export" ? exporter() : s ? song(s) : projects()), y = top ? 0 : view.scrollTop, i = [...view.querySelectorAll("button")].indexOf(document.activeElement);
        const l = kids.filter(Boolean); if (l.length !== 1 || view.childNodes.length !== 1 || l[0] !== view.firstChild) { view.replaceChildren(...l); view.scrollTop = y; } top = false; S.edit?.shown?.(); if (i >= 0 && !up) view.querySelectorAll("button")[i]?.focus({ preventScroll: true }); } catch (e) { console.error(e); say(e.message, "bad"); }
    } while (more); drawing = false;
  }

  let rescan = null, timer = 0;
  const tick = async () => { clearTimeout(timer); const K = S.keeper; if (!K) return; if (!S.busy && !document.hidden) try { await K.check(); } catch (e) { if (S.keeper === K && !e.moved && !e.lost) say(e.message, "bad"); } if (S.keeper === K) timer = setTimeout(tick, look); };
  async function connect() {
    if (S.asked) return; S.asked = true; draw();
    try { rescan = await watch({
      up: ({ fm, info }) => { S.wrong = null; S.fm = fm; window.fsNative?.awake(true); let was = ""; S.keeper = new Keeper(fm, lib, st => { S.st = st; if (st.state === "reading") { if (!S.busy) { if (was !== "reading") rest(); bar(st.part); } } else if (!S.busy && st.state !== was) rest(); if (st.state !== was) { was = st.state; draw(); } }, gap); S.advice = advice(info.fruity); say("FM-1 connected, " + (info.fruity ? "Fruity Sloops " + info.fruity : "SLOOP " + info.ver), "good"); draw(); tick(); },
      down: () => { clearTimeout(timer); window.fsNative?.awake(false); S.fm = S.keeper = S.st = S.advice = null; draw(); if (!S.busy) rest(); },
      other: w => { S.wrong = w; draw(); rest(); } }); } catch (e) { S.asked = false; S.wrong = e.name === "SecurityError" || e.name === "NotAllowedError" ? "USB music devices are not allowed for this page. Allow them in the browser's site settings." : String(e.message || e); draw(); rest(); }
  }
  /* Android's back: a question is left, then a screen, then to Projects; false: nothing to go back from, the phone's home */
  if (window.fsNative) window.fsNative.back = () => {
    const d = root.querySelector("dialog[open]"), b = view.querySelector(".back"); if (d) { d.close(""); return true; }
    if (b) { b.click(); return true; } if (S.tab !== "projects") { nav.querySelector("button").click(); return true; } return false;
  };
  document.addEventListener("visibilitychange", async () => { if (document.hidden || S.busy) return; await lib.load(); draw(); rescan?.(); tick(); });   /* (files may have come by the Files app) */
  await draw(); rest(); if (canMIDI() && await allowed()) connect();
  return { S, lib, connect };
}
