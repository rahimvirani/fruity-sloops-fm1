// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops: the app's samples: what is in the FM-1's 4 slots, the library, a sample's own page, and the bench where one
// is made: recorded or added, trimmed, looped or cut in slices.
import { RATE, RATES, MOST, SLOTS, SLICES, SHORT, HEAD, build, sounds, join, resample, wav, shortName, slotName, rateFor, peakOf, hitCuts, evenCuts, tidyCuts } from "./samples.js";
import { record, inputs, decode, LONGEST } from "./record.js";
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), NOTE = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"], noteName = k => NOTE[k % 12] + (Math.floor(k / 12) - 1);
const secs = s => s.toFixed(s < 1 ? 2 : 1) + " s", khz = r => (r / 1000).toFixed(r % 1000 ? 2 : 0) + " kHz", H = 150;

export function sampler({ S, lib, store, el, svg, icon, work, ask, choose, say, draw, many, giveBytes, share, pick, listen, hush, known }) {
  const what = s => [s.slices ? many(s.slices, "slice") : null, secs(s.seconds)].filter(Boolean).join(", "), at = id => (S.keeper?.slots || []).flatMap((s, k) => (id && s?.id === id ? [slotName(k)] : []));
  const inSlots = id => at(id).join(", "), blob = (x, r) => ({ blob: new Blob([wav(x, r)], { type: "audio/wav" }) });
  /* a sound drawn, its slices in turn darker and lighter */
  function shape(x, cuts = [], w = 200, h = 48) {
    const g = svg("svg", { class: "shape", viewBox: `0 0 ${w} ${h}`, preserveAspectRatio: "none", "aria-hidden": "true" }), n = x.length, b = [0, ...cuts, n]; let d = "";
    for (let k = 0; k + 1 < b.length; k++) g.append(svg("rect", { x: b[k] / n * w, y: 0, width: (b[k + 1] - b[k]) / n * w, height: h, fill: k & 1 ? "#232a2f" : "#181d21" }));
    for (let i = 0; i < w; i++) { let p = 0; for (let j = Math.floor(i * n / w), e = Math.max(j + 1, Math.floor((i + 1) * n / w)), t = Math.max(1, (e - j) >> 6); j < e; j += t) p = Math.max(p, Math.abs(x[j] || 0)); p = Math.max(.6, p * h * .46); d += `M${i + .5} ${(h / 2 - p).toFixed(1)}V${(h / 2 + p).toFixed(1)}`; }
    g.append(svg("path", { d, stroke: "#ff9d3d", "stroke-width": 1 })); return g;
  }
  const heard = new Map();                                 /* a sample's sound, read once: its parts, all of it, where they meet */
  function sound(L) { let r = heard.get(L.s.id); if (!r) { const parts = sounds(L.d, L.s), l = []; let n = 0; for (const p of parts) { n += p.length; l.push(n); } heard.set(L.s.id, r = { parts, x: join(parts), cuts: l.slice(0, -1) }); if (heard.size > 60) heard.delete(heard.keys().next().value); } return r; }

  /* ---- what the FM-1 holds, and the library */
  async function list() {
    const K = S.keeper, l = K?.slots, out = [];
    out.push(el("section", { class: "card" + (S.fm ? " now" : ""), "aria-label": "On the FM-1 now" }, el("div", {}, el("p", { class: "dim" }, S.fm ? "On the FM-1 now" : "No FM-1 connected"), el("h2", {}, S.fm ? (l ? "Its 4 sample slots" : "Reading") : "Your samples")),
      !S.fm && el("p", { class: "dim" }, "The FM-1 has 4 slots for samples of your own. Connect it to see them, and to put samples in."),
      l && el("div", { class: "slots" }, l.map((s, k) => el("button", { disabled: !s?.v, onclick: () => { S.smp = s.v.id; draw(true); } }, el("b", {}, slotName(k)), el("span", {}, s ? s.v?.name || s.name : "Empty"), el("span", { class: "dim" }, s ? (s.v ? s.zones > 1 ? many(s.zones, "slice") : "" : "Not backed up") : "")))),
      l?.some(s => s?.id === null) && el("p", { class: "warn" }, "SLOOP 3's own firmware cannot give samples back, so these are not backed up. Fruity Sloops can.")));
    out.push(el("div", { class: "keys" }, el("button", { class: "big", disabled: !!S.busy, onclick: () => { S.rec = { on: null }; draw(true); } }, "Record"), el("button", { class: "big", disabled: !!S.busy, onclick: () => S.file.click() }, "Add file")), el("div", { class: "head" }, el("h2", {}, "Library")));
    const g = el("div", { class: "list" });
    for (const v of lib.samples) { const L = await lib.lookSample(v), r = L.s && sound(L), here = inSlots(v.id);
      g.append(el("button", { class: "item", onclick: () => { S.smp = v.id; draw(true); } }, r ? shape(r.x, r.cuts, 92, 46) : el("span"), el("div", {}, el("strong", {}, v.name), el("span", { class: "dim" }, L.s ? what(L.s) : L.bad), here && el("span", { class: "tag", style: "display:block" }, here)), icon("go", 20))); }
    if (!lib.samples.length) g.append(el("p", { class: "dim", style: "padding:4px" }, "Nothing here yet. Record a sound, add a sound file, or plug in your FM-1: the samples in it are kept here.")); out.push(g); return out;
  }
  /* the projects whose latest backup plays it */
  async function users(id) { const l = []; for (const s of lib.songs) { const v = s.versions[0]; await lib.look(v); const had = lib.had(v.digest); if (had?.includes(id) && (await known(v)).slots?.some(k => had[k] === id)) l.push(s.name); } return l; }
  async function one(v) {
    const L = await lib.lookSample(v), s = L.s, r = s && sound(L), here = at(v.id), id = "s" + v.id, by = await users(v.id), K = S.keeper, off = !!S.busy;
    const hear = (part, k) => listen(id + "/" + k, blob(part, s.zones[Math.max(0, k)].rate)), going = S.playing?.id.startsWith(id + "/"), one = s?.zones[0], plain = s && (s.slices ? s.zones.every(z => z.lo === z.hi && z.rate === s.rate) : true);
    const whole = () => (one.looped ? join([r.x, ...Array(3).fill(r.x.subarray(one.ls))]) : r.x);
    return [el("div", { class: "head" }, el("button", { class: "back", onclick: () => { S.smp = null; hush(); draw(true); } }, icon("back", 20), "Samples")),
      el("section", { class: "card" }, el("div", {}, el("h2", {}, v.name), el("p", { class: "dim" }, s ? what(s) + ", " + khz(s.rate) + (one.looped ? ", looped" : "") + ", " + Math.ceil((L.d.length - HEAD) / 1024) + " KB" : L.bad), here.length > 0 && el("p", { class: "good" }, "On the FM-1 in " + here.join(" and "))),
        r && el("div", { class: "still" }, shape(r.x, r.cuts, 400, 110)),
        r && s.slices > 0 && el("div", { class: "pads", role: "group", "aria-label": "Slices" }, r.parts.map((p, k) => el("button", { "aria-label": "Play slice " + (k + 1), "aria-pressed": String(S.playing?.id === id + "/" + k), onclick: () => hear(p, k) }, String(k + 1)))),
        el("div", { class: "keys" },
          el("button", { class: "pri", disabled: !S.fm || !s || off || !K?.slots, onclick: () => putOn(v) }, S.fm ? "Put on the FM-1" : "Connect the FM-1 to put it on"),
          el("button", { disabled: !s, onclick: () => going ? (hush(), draw()) : hear(whole(), -1) }, going ? "Stop" : "Play"),
          el("button", { disabled: !plain || off, onclick: () => { hush(); const z = s.zones, x = resample(r.x, s.rate, RATE), f = x.length / r.x.length; bench({ x, name: v.name, cuts: r.cuts.map(c => Math.round(c * f)), slices: s.slices > 0, loop: one.looped ? Math.round(one.ls * f) : null, root: s.slices ? 60 : clamp(Math.round(one.key), 24, 96), keys: s.slices ? z.map(q => q.lo) : null, was: v.id, rate: s.rate === RATE || !RATES.includes(s.rate) ? 0 : s.rate }); } }, "Edit"),
          share && el("button", { disabled: !s || off, onclick: () => work("Sharing", () => giveBytes(wav(r.x, s.rate), v.name + ".wav", "audio/wav")) }, "Share WAV"),
          el("button", { disabled: off, onclick: async () => { const n = await ask("Rename the sample", s && "On the FM-1 it stays " + s.name + ".", "Rename", { value: v.name }); if (n !== null) work("Renaming", () => lib.renameSample(v, n)); } }, "Rename"),
          here.length > 0 && el("button", { disabled: off, onclick: async () => { if (await ask("Take " + v.name + " off the FM-1?", "Its slot is emptied. The sample stays on this phone.", "Take off")) work("Emptying " + here.join(" and "), async () => { for (let k = 0; k < SLOTS; k++) if (K.slots[k]?.id === v.id) await K.put(k, null); }, v.name + " is off the FM-1"); } }, "Take off"),
          el("button", { class: "red", disabled: off || here.length > 0, onclick: async () => { if (await ask("Delete " + v.name + "?", by.length ? by.join(", ") + (by.length > 1 ? " play it, and" : " plays it, and") + " will not sound the same without it." : "It goes from this phone. No project here plays it.", "Delete", { red: true })) work("Deleting", async () => { await lib.remove([v]); S.smp = null; }, v.name + " deleted"); } }, "Delete")),
        here.length > 0 && el("p", { class: "dim" }, "To delete it, take it off the FM-1 first."),
        s && el("p", { class: "dim" }, s.slices ? "To play it on the FM-1: on a synth track choose USR SLICE in PRESETS and set SRC to its slot. On the drum track, find it in YOUR KITS." : "To play it on the FM-1: choose a sampled sound in PRESETS, such as GRAND PNO, and set SET to its slot."),
        by.length > 0 && el("p", { class: "dim" }, "Played by " + by.join(", ") + "."))];
  }
  async function putOn(v) {
    const K = S.keeper, on = K.on && await lib.find(K.on.digest), used = on ? (await known(on.v)).slots || [] : [];
    const k = await choose("Put " + v.name + " in which slot?", "What a slot holds is backed up here first.", K.slots.map((s, k) => ({ text: slotName(k), more: s?.id === v.id ? "It is here already" : (s ? s.v?.name || s.name : "Empty") + (used.includes(k) ? ", played by " + K.on.name : ""), off: s?.id === v.id }))); if (k === null) return;
    const s = K.slots[k], blind = !!s && !s.v; if (blind && !await ask("Replace " + s.name + "?", "It could not be backed up, so it will be lost.", "Replace", { red: true })) return;
    work("Sending " + v.name, b => K.put(k, v, b, blind), v.name + " is in " + slotName(k));
  }

  /* ---- recording */
  async function recorder() {
    const R = S.rec, l = await inputs();
    const stop = () => { const t = R.on; if (!t) return; R.on = null; window.fsNative?.awake(!!S.fm); work("Reading the recording", async () => { S.rec = null; const x = await t.stop(); bench({ x, name: "Recording", trim: true }); }); };
    if (!R.node) { R.lcd = el("div", { class: "lcd big" }, "0:00"); R.bar = el("b"); R.node = [R.lcd, el("div", { class: "meter", role: "img", "aria-label": "Level" }, R.bar)]; }
    return [el("div", { class: "head" }, el("button", { class: "back", onclick: () => { R.on?.cancel(); window.fsNative?.awake(!!S.fm); S.rec = null; draw(true); } }, icon("back", 20), "Samples")),
      el("section", { class: "card" }, el("h2", {}, R.on ? "Recording" : "Record a sound"), R.on?.from && el("p", { class: "dim" }, "From " + R.on.from), R.node,
        l.length > 1 && el("select", { "aria-label": "Record from", disabled: !!R.on, onchange: e => { R.id = e.target.value; } }, l.map(d => el("option", { value: d.id, selected: d.id === R.id }, d.name))),
        el("button", { class: "big " + (R.on ? "rec" : "pri"), disabled: !!R.wait, onclick: async () => {
          if (R.on) { stop(); return; } hush(); R.wait = true; draw();
          try { const t = await record({ id: R.id || null, level: (p, s) => { p = R.top = Math.max(p, (R.top || 0) * .985); R.bar.style.width = Math.round(100 * Math.min(1, Math.sqrt(p))) + "%"; R.bar.className = p > .98 ? "hot" : ""; R.lcd.textContent = "0:" + String(Math.min(LONGEST, Math.floor(s))).padStart(2, "0"); }, done: () => stop() }); if (S.rec === R) { R.on = t; window.fsNative?.awake(true); } else t.cancel(); } catch (e) { say(e.message, "bad"); }
          R.wait = false; draw(); } }, R.on ? "Stop" : "Start recording"),
        el("p", { class: "dim" }, "Up to " + LONGEST + " seconds. A slot of the FM-1 holds about 7 at full quality, so you choose the best part next."))];
  }

  /* ---- the bench. One element, kept while it is worked on: what is dragged must not be drawn anew under the finger */
  function bench(o) {
    const x = o.x, E = S.edit = { x, name: o.name, slices: !!o.slices, cuts: o.cuts || [], loop: o.loop ?? null, root: o.root || 60, keys: o.keys || null, was: o.was || 0, rate: o.rate || 0, loud: !o.was, hits: o.cuts ? null : true, hand: !!o.cuts, count: 16, a: 0, b: x.length, sel: -1, pos: null, zoom: 1, left: 0, w: 0, head: null };
    if (o.trim) { const p = peakOf(x) * .06; let i = 0; while (i < x.length && Math.abs(x[i]) < p) i++; let j = x.length; while (j > i && Math.abs(x[j - 1]) < p) j--; if (j - i > RATE / 20) { E.a = Math.max(0, i - 200); E.b = Math.min(x.length, j + 2000); } }     /* (the silence around a recording) */
    if (!o.cuts && E.b - E.a > MOST) E.b = E.a + MOST;
    E.pk = new Float32Array(Math.ceil(x.length / 128) * 2); for (let i = 0, k = 0; i < x.length; k += 2) { let lo = 1, hi = -1; for (const e = Math.min(x.length, i + 128); i < e; i++) { if (x[i] < lo) lo = x[i]; if (x[i] > hi) hi = x[i]; } E.pk[k] = lo; E.pk[k + 1] = hi; }
    const cv = el("canvas", { "aria-hidden": "true" }), strip = el("div", { class: "strip" }), wave = el("div", { class: "wave" }, strip), info = el("p", { class: "dim" }), rest = el("div", { class: "rest" }), save = el("button", { class: "pri", style: "min-width:96px" }, "Save"), name = el("input", { type: "text", value: E.name, maxlength: 48, autocomplete: "off", "aria-label": "Name", oninput: () => { E.name = name.value; tell(); } }), shown = el("p", { class: "dim" });
    const total = () => E.w * E.zoom, px = i => i / x.length * total(), of = p => clamp(Math.round(p / total() * x.length), 0, x.length), grips = new Map();
    const parts = () => { const b = E.slices ? [E.a, ...E.cuts, E.b] : [E.a, E.b]; return b.slice(1).map((e, i) => x.subarray(b[i], e)); }, sliceAt = i => { const b = [E.a, ...E.cuts, E.b]; for (let k = 0; k + 1 < b.length; k++) if (i >= b[k] && i < b[k + 1]) return k; return -1; };
    function paint() {
      if (!E.w) return; const d = Math.min(3, window.devicePixelRatio || 1), W = E.w; if (cv.width !== Math.round(W * d)) { cv.width = Math.round(W * d); cv.height = H * d; cv.style.width = W + "px"; }
      const g = cv.getContext("2d"), t = i => px(i) - E.left, step = x.length / total(); g.setTransform(d, 0, 0, d, 0, 0); g.fillStyle = "#181d21"; g.fillRect(0, 0, W, H);
      const b = E.slices ? [E.a, ...E.cuts, E.b] : [E.a, E.b]; for (let k = 0; k + 1 < b.length; k++) { g.fillStyle = E.slices && k === E.sel ? "#5b4a2f" : k & 1 ? "#2b3339" : "#343e45"; g.fillRect(t(b[k]), 0, t(b[k + 1]) - t(b[k]), H); }
      for (let i = 0; i < W; i++) { const s = Math.floor((E.left + i) * step), e = Math.min(x.length, Math.max(s + 1, Math.floor((E.left + i + 1) * step))); if (s >= x.length) break; let lo = 1, hi = -1;
        if (step > 512) for (let k = s >> 7; k < e >> 7; k++) { lo = Math.min(lo, E.pk[2 * k]); hi = Math.max(hi, E.pk[2 * k + 1]); } else for (let j = Math.max(0, s - 1); j < e; j++) { if (x[j] < lo) lo = x[j]; if (x[j] > hi) hi = x[j]; }
        g.fillStyle = s >= E.a && s < E.b ? "#ff9d3d" : "#6b5a49"; g.fillRect(i, H / 2 - hi * H * .46, 1, Math.max(1, (hi - lo) * H * .46)); }
      const line = (i, c) => { g.fillStyle = c; g.fillRect(t(i) - 1, 0, 2, H); }; if (E.slices) E.cuts.forEach(c => line(c, "#ffd84a")); else if (E.loop !== null) line(E.loop, "#5aa9ff"); line(E.a, "#a5e65a"); line(E.b, "#a5e65a"); if (E.pos !== null) line(E.pos, "#e6ecef"); if (E.head !== null) line(E.head, "#ffffff");
    }
    /* what can be dragged: the start, the end, the loop, the cuts */
    const evenly = () => { if (E.slices && E.hits === false && !E.hand) recut(); };                 /* (even slices stay even) */
    function hold(id, label, i, set) {
      let e = grips.get(id); if (!e) { grips.set(id, e = el("div", { class: "grip " + id.replace(/\d+/, ""), role: "slider", tabindex: 0 }));
        const go = v => { e.set(clamp(v, 0, x.length)); tell(); }; let off = null;
        e.onpointerdown = ev => { ev.preventDefault(); ev.stopPropagation(); e.setPointerCapture(ev.pointerId); off = ev.clientX - (px(e.at) - E.left); }; e.onpointermove = ev => { if (off !== null) go(of(ev.clientX - off + E.left)); }; e.onpointerup = e.onpointercancel = () => { off = null; };
        e.onclick = ev => ev.stopPropagation(); e.onkeydown = ev => { const k = { ArrowLeft: -1, ArrowRight: 1 }[ev.key]; if (k) { ev.preventDefault(); go(e.at + k * RATE * (ev.shiftKey ? .01 : .001)); } }; strip.append(e); }
      e.set = set; e.at = i; e.style.left = px(i) + "px"; for (const [k, v] of [["label", label], ["valuemin", 0], ["valuemax", (x.length / RATE).toFixed(3)], ["valuenow", (i / RATE).toFixed(3)]]) e.setAttribute("aria-" + k, v); return id;
    }
    function tell() {                                      /* all that shows it, as it is now */
      E.cuts = tidyCuts(E.cuts, E.a, E.b); if (E.loop !== null) E.loop = clamp(E.loop, E.a, E.b - 64); if (E.sel > E.cuts.length) E.sel = -1;
      const live = new Set([hold("a", "Start", E.a, v => { E.a = Math.min(Math.round(v), E.b - SHORT); evenly(); }), hold("b", "End", E.b, v => { E.b = Math.max(Math.round(v), E.a + SHORT); evenly(); })]);
      if (E.slices) E.cuts.forEach((c, k) => live.add(hold("c" + k, "Cut " + (k + 1), c, v => { E.hand = true; E.cuts[k] = clamp(Math.round(v), (k ? E.cuts[k - 1] : E.a) + SHORT, (E.cuts[k + 1] ?? E.b) - SHORT); }))); else if (E.loop !== null) live.add(hold("l", "Loop start", E.loop, v => { E.loop = Math.round(v); }));
      for (const [id, e] of grips) if (!live.has(id)) { e.remove(); grips.delete(id); }
      const n = E.b - E.a, r = rateFor(n, E.rate), over = n * r / RATE - MOST; E.over = over > 0; info.className = E.over ? "warn" : "dim";
      info.textContent = secs(n / RATE) + ", " + (E.over ? "too long by " + secs(over / r) + (E.rate && E.rate > 11025 ? ". Shorten it, or lower the quality." : ". Move the start or the end.") : khz(r) + ", " + Math.ceil(n * r / RATE / 2048) + " of 80 KB" + (E.slices ? ", " + many(E.cuts.length + 1, "slice") : ""));
      shown.textContent = "On the FM\u20111 it is called " + shortName(E.name) + "." + (E.was ? " Save keeps the one you opened, too." : ""); save.disabled = !!S.busy || E.over || !E.name.trim(); paint();
    }
    function look(z, c) { E.zoom = clamp(z, 1, Math.max(1, x.length / RATE / .08)); strip.style.width = total() + "px"; E.left = clamp(px(c) - E.w / 2, 0, total() - E.w); wave.scrollLeft = E.left; tell(); }
    const middle = () => of(E.left + E.w / 2), near = i => look(x.length / RATE / .4, i);
    const recut = () => { E.hits ??= true; E.hand = false; E.cuts = E.hits ? hitCuts(x, E.a, E.b, E.count) : evenCuts(E.a, E.b, E.count); E.keys = null; E.sel = -1; };
    let ticking = 0; function play(i, e, loop) {
      let p = x.slice(i, e); if (loop) p = join([p, ...Array(3).fill(x.slice(E.loop, E.b))]); listen("bench", blob(p, RATE)).then(() => { cancelAnimationFrame(ticking); (function f() { const q = S.playing; if (S.edit !== E || q?.id !== "bench") { E.head = null; paint(); btn(); return; } let t = i + q.a.currentTime * RATE; if (loop && t > E.b) t = E.loop + (t - E.b) % (E.b - E.loop); E.head = t; paint(); ticking = requestAnimationFrame(f); })(); btn(); }); }
    const hear = el("button", { class: "big", onclick: () => S.playing?.id === "bench" ? (hush(), btn()) : play(E.a, E.b, !E.slices && E.loop !== null) }), btn = () => { hear.textContent = S.playing?.id === "bench" ? "Stop" : "Play"; };
    strip.onclick = ev => { const i = of(ev.clientX - wave.getBoundingClientRect().left + E.left); if (i < E.a || i >= E.b) return; E.pos = i; if (E.slices) { E.sel = sliceAt(i); const b = [E.a, ...E.cuts, E.b]; play(b[E.sel], b[E.sel + 1]); } else play(i, E.b); panel(); };
    wave.onscroll = () => { E.left = wave.scrollLeft; paint(); };
    const row = (label, ...k) => el("div", {}, el("p", { class: "dim", style: "margin-bottom:6px" }, label), ...k), choice = (label, l, on, set) => row(label, el("div", { class: "pick", role: "radiogroup", "aria-label": label }, l.map(([k, t]) => el("button", { role: "radio", "aria-checked": String(k === on), onclick: () => { set(k); panel(); } }, t))));
    function panel() {
      rest.replaceChildren(choice("Use it as", [[false, "One sound"], [true, "Slices"]], E.slices, k => { E.slices = k; if (k && !E.cuts.length) recut(); }),
        ...(E.slices ? [choice("Cut it", [[true, "On its hits"], [false, "Evenly"]], E.hits, k => { E.hits = k; recut(); }), choice(E.hits === false ? "Slices" : "Slices at most", [4, 8, 12, 16].map(k => [k, String(k)]), E.count, k => { E.count = k; recut(); }),
          el("div", { class: "keys" }, el("button", { disabled: E.pos === null || E.cuts.length >= SLICES - 1, onclick: () => { E.hand = true; E.cuts.push(E.pos); E.keys = null; tell(); E.sel = -1; panel(); } }, "Cut here"), el("button", { disabled: E.sel < 0 || E.sel >= E.cuts.length, onclick: () => { E.hand = true; E.cuts.splice(E.sel, 1); E.keys = null; panel(); } }, "Join to the next")), el("p", { class: "dim" }, E.pos === null ? "Tap a slice to hear it. Drag a yellow mark to move a cut." : "Cut here cuts where you tapped last.")]
          : [choice("When a key is held", [[false, "Play once"], [true, "Loop"]], E.loop !== null, k => { E.loop = k ? E.a + Math.round((E.b - E.a) * .3) : null; }), row("The key that plays it as it is", el("select", { "aria-label": "Key", style: "width:100%", onchange: e => { E.root = +e.target.value; } }, Array.from({ length: 73 }, (_, i) => i + 24).map(k => el("option", { value: k, selected: k === E.root }, noteName(k)))))]),
        choice("Quality", [[0, "Best"], ...RATES.map(r => [r, Math.round(r / 1000) + " kHz"])], E.rate, k => { E.rate = k; }), choice("Level", [[true, "Full"], [false, "As it is"]], E.loud, k => { E.loud = k; }),
        el("div", { class: "keys" }, el("button", { onclick: () => { x.subarray(E.a, E.b).reverse(); for (let i = 0; i < E.pk.length / 2; i++) { let lo = 1, hi = -1; for (let j = i * 128; j < Math.min(x.length, i * 128 + 128); j++) { lo = Math.min(lo, x[j]); hi = Math.max(hi, x[j]); } E.pk[2 * i] = lo; E.pk[2 * i + 1] = hi; } E.cuts = E.cuts.map(c => E.a + E.b - c).reverse(); E.keys?.reverse(); E.pos = null; E.sel = -1; hush(); btn(); panel(); } }, "Reverse"))); tell();
    }
    const zoom = el("div", { class: "zoom", role: "group", "aria-label": "Zoom" }, [["All", () => look(1, 0)], ["Start", () => near(E.a)], ["End", () => near(E.b)], ["\u2212", () => look(E.zoom / 2, middle()), "Zoom out"], ["+", () => look(E.zoom * 2, middle()), "Zoom in"]].map(([t, f, l]) => el("button", { "aria-label": l, onclick: f }, t)));
    save.onclick = () => work("Saving " + E.name.trim(), async () => { const d = build({ name: E.name, parts: parts(), rate: E.rate, loop: !E.slices && E.loop !== null ? E.loop - E.a : null, root: E.root, keys: E.keys?.length === E.cuts.length + 1 ? E.keys : null, loud: E.loud }), r = await lib.addSample(d, E.name); hush(); S.edit = null; S.smp = r.v.id; return r; }, r => (r.fresh ? r.v.name + " is in the library" : "Already in the library, as " + r.v.name));
    E.node = el("div", { class: "bench" }, el("div", { class: "head" }, el("button", { class: "back", onclick: async () => { if (await ask("Leave without saving?", "What you did here is lost.", "Leave", { red: true })) { hush(); S.edit = null; draw(true); } } }, icon("back", 20), "Samples"), save),
      el("section", { class: "card" }, name, shown, el("div", { class: "scope" }, cv, wave), zoom, info, hear, rest));
    /* it takes the width it is given, now and when the phone is turned */
    new ResizeObserver(() => { const w = wave.clientWidth; if (!w || w === E.w) return; const c = E.w ? middle() : 0; E.w = w; look(E.zoom, c); }).observe(wave);
    E.shown = () => { if (Math.abs(wave.scrollLeft - E.left) > 1) wave.scrollLeft = E.left; btn(); tell(); }; if (E.slices && !E.cuts.length) recut(); btn(); panel(); draw(true);
  }
  /* sound files given: one, or several as slices of one sample, in their order */
  async function add(l) {
    const parts = []; for (const f of l.slice(0, SLICES)) parts.push(await decode(await f.arrayBuffer())); const title = l[0].name.replace(/\.[^.]*$/, ""); S.tab = "sounds"; S.kind = "samples"; S.rec = S.smp = null;
    if (parts.length === 1) bench({ x: parts[0], name: title }); else { let n = 0; const cuts = parts.slice(0, -1).map(p => (n += p.length)); bench({ x: join(parts), name: title, slices: true, cuts }); }
  }
  const screen = async () => { if (S.edit) return [S.edit.node]; if (S.rec) return recorder(); const v = S.smp && lib.sample(S.smp); return v ? one(v) : list(); };
  return { screen, add, bench };
}
