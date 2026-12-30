// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops (2026-12-30): the README's pictures: the firmware as built, on the emulated FM-1, playing a song, and the
// phone app.   node tools/dev/pictures.mjs [FOLDER] [fm1 | app]     (after tools/dev/setup.sh; Playwright with Chromium)
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { B, E, start } from "./fm1-run.mjs";
import { Link, w16 } from "../../phone/www/midi.js";
import { FM1, SAVED } from "../../phone/www/fm1.js";
import { serve } from "./serve.mjs";
const { chromium } = createRequire(import.meta.url)("playwright"), at = u => fileURLToPath(new URL(u, import.meta.url)), to = process.argv[2] || at("../../docs/img"), song = readFileSync(at("song.s3p"));

const shots = {}, br = await chromium.launch(), fm1 = async () => {
  const { x, run, key, tap, turn, lcd } = await start({ chip: 0, fw: at("../../build/fw/fw.area") }), pic = n => { shots[n] = Buffer.from(lcd().buffer).toString("base64"); };
  let alive = true; const give = b => { const p = x.fm1_alloc(b.length); new Uint8Array(x.memory.buffer, p, b.length).set(b); x.fm1_usb_send(p, b.length); }, link = new Link(give, 8000), f = new FM1(link);
  x.fm1_usb_plug(); run(2350); pic("start"); run(3900);
  const listen = (async () => { while (alive) { run(6); const k = x.fm1_usb_take(); if (k) { const d = new Uint8Array(x.memory.buffer, x.fm1_usb_out(), k).slice(), v = new DataView(d.buffer); for (let i = 0; i < k; ) { const n = v.getUint32(i, true); link.heard(d.subarray(i + 4, i + 4 + n)); i += 4 + n; } } await new Promise(setImmediate); } })();
  await f.write(SAVED, new Uint8Array(song)); const ev = (bar, mute, p) => [...w16(bar), mute, p, p, p, p, p];                     /* its two sections (P1; bit n: track n off), laid out as a longer song */
  const L = [[0, 0b01110], [4, 0b00110], [8, 0b00100], [16, 0], [24, 0b01001], [28, 0]]; await link.ask(18, [0, L.length, ...w16(36), ...L.flatMap(([b, m]) => ev(b, m, 0))]);
  alive = false; await listen; const { HOME, SAVE, PLAY, SEL, KEY } = B, EDIT = 6, GLO = 7, SEQ = 11;
  tap(HOME); tap(SAVE); run(200); turn(E.PRESETS, 1); run(1800); turn(E.KNOB1, 3); tap(KEY + 21); tap(PLAY); run(2600); pic("playlist");
  tap(HOME); run(400); pic("main");
  key(GLO, 1); run(700); pic("mix"); key(GLO, 0); run(100);
  tap(HOME); tap(SEQ); run(500); pic("notes");
  tap(HOME); tap(4); run(400); pic("env");
  tap(HOME); tap(SEL); tap(SEL); tap(SEL); turn(E.KNOB2, 1); run(1500); key(KEY + 7, 1); key(KEY + 3, 1); run(300); pic("chord"); key(KEY + 3, 0); key(KEY + 7, 0);
  tap(HOME); turn(E.ALGORITHM, 4); tap(EDIT); run(560); pic("drums");
};
const s = await serve(0), only = process.argv[3], url = "http://localhost:" + s.address().port;

/* eight screens on one sheet */
if (only !== "app") { await fm1(); const p = await br.newPage({ viewport: { width: 1036, height: 584 }, deviceScaleFactor: 2 });
  await p.setContent(`<style>body{margin:0;padding:16px;background:#14181b;display:grid;grid-template-columns:repeat(4,240px);gap:16px 14px;font:600 14px Inter,system-ui,sans-serif;color:#aab4ba;text-align:center}canvas{display:block;image-rendering:pixelated;border-radius:8px;margin-bottom:9px}</style>`);
  await p.evaluate(l => { for (const [n, b, t] of l) { const d = document.createElement("div"), c = document.createElement("canvas"); c.width = c.height = 240; const g = c.getContext("2d"), i = g.createImageData(240, 240), v = new Uint16Array(Uint8Array.from(atob(b), q => q.charCodeAt(0)).buffer);
    v.forEach((w, k) => i.data.set([(w >> 11) * 255 / 31, (w >> 5 & 63) * 255 / 63, (w & 31) * 255 / 31, 255], k * 4)); g.putImageData(i, 0, 0); d.append(c, t); document.body.append(d); } },
    [["start", "Start"], ["main", "Tracks"], ["playlist", "Playlist"], ["chord", "Chords"], ["notes", "Piano roll"], ["drums", "Drum grid"], ["mix", "Mixer"], ["env", "Envelope"]].map(([n, t]) => [n, shots[n], t]));
  await p.screenshot({ path: to + "/fm1.png" }); await p.close(); }

/* the phone app: a song made, its stems */
if (only !== "fm1") { const c = await br.newContext({ viewport: { width: 400, height: 800 }, deviceScaleFactor: 2, hasTouch: true }), p = await c.newPage(), l = [], shot = async () => l.push((await p.screenshot()).toString("base64"));
  await p.goto(url + "/app/"); await p.locator("input[type=file]").setInputFiles({ name: "Acid night.s3p", mimeType: "application/octet-stream", buffer: song }); await p.locator(".item", { hasText: "Acid night" }).waitFor();
  await p.locator("nav button", { hasText: "Export" }).click(); await p.locator("select").selectOption("Acid night"); await p.getByRole("button", { name: "Make the WAV" }).click(); await p.getByText("The song is ready").waitFor(); await shot();
  await p.getByRole("radio", { name: "Stems" }).click(); await p.getByRole("button", { name: "Make 5 stems" }).click(); await p.getByText("5 stems are ready").waitFor(); await shot(); await p.locator(".view").evaluate(v => v.scrollTop = 9999); await shot();
  const q = await br.newPage({ viewport: { width: 1036, height: 680 }, deviceScaleFactor: 2 }); await q.setContent(`<style>body{margin:0;padding:16px;background:#14181b;display:flex;gap:14px}img{width:326px;border-radius:14px}</style>` + l.map(b => `<img src="data:image/png;base64,${b}">`).join("")); await q.waitForTimeout(300); await q.screenshot({ path: to + "/app.png" }); }
await br.close(); s.close(); process.exit(0);
