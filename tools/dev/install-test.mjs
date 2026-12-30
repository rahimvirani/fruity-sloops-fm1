// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops (2026-12-30): an FM-1 as delivered, to Fruity Sloops, on both flash chips, started from its flash chip as
// the real one is (the emulated mask ROM loads the boot loader, that starts the firmware):
//   whole       M-VAVE's firmware takes m-bootloader's update over USB; PLAY held: its menu, MIDI MODE; the installer page in
//               Chromium backs up the 1 MB, installs, the cable pulled half way and the FM-1 switched off and on; Fruity Sloops
//               starts and sounds; the way back to M-VAVE's firmware and to Fruity Sloops again
//   power       the power lost at different moments of the install: the boot loader still there, the install done again;
//               and while the boot loader itself is written: the FM-1 starts, or waits in the ROM's download mode
//   buttons     keys and knobs at random: no restart, no halt, and it starts again on what they left
// Neither file is ours to keep here, so give both (each project's own releases):
//   node tools/dev/install-test.mjs FM-1_015.fwsc fm1-uboot-3.1.fwsc [PICTURES]      FM1_PART=whole, FM1_CHIP=newer: pace.cjs
import { createRequire } from "node:module";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import pace from "./pace.cjs";
const root = fileURLToPath(new URL("../../", import.meta.url)), WEB = path.join(root, ".dev/emu-web"), PAGE = path.join(root, "build/fw/installer-fm1.html");
const PLAY = 12, OCTUP = 1, KNOB = 1, UPDATE = [0xF0, 0x22, 0x24, 0x35, 0x7F, 0xF7], FINISH = 0xF0000000;

if (isMainThread) {
  const [stock, boot, pics] = process.argv.slice(2);
  if (!stock || !boot || !existsSync(stock) || !existsSync(boot)) { console.log("install-test: not run. It needs M-VAVE's FM-1_015.fwsc and m-bootloader's fm1-uboot-*.fwsc: node tools/dev/install-test.mjs FM-1_015.fwsc fm1-uboot-3.1.fwsc"); process.exit(process.argv.length > 2 ? 1 : 0); }
  let fails = 0;
  const l = [[0, "older chip (P25Q80)"], [1, "newer chip (UC25HQ80)"]].flatMap(([chip, name]) => ["whole", "power", "buttons"].map(part => [chip, name, part])).filter(([, name, part]) => pace.wanted(name, part));
  await pace.each(l, ([chip, name, part]) => new Promise(done => {
    let end = 0; const say = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + name + ", " + part + ": " + what); if (!ok) fails++; };
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { chip, part, stock, boot, pics } });
    w.on("message", r => r.end ? end = 1 : say(r.ok, r.what)); w.on("error", e => say(false, String(e && e.stack || e))); w.on("exit", () => { if (!end) say(false, "stopped before its end"); done(); });
  }), pace.WINDOWS);
  console.log("install-test: " + fails + " failed"); process.exit(fails ? 1 : 0);
}

const { chip, part, stock, boot, pics } = workerData, check = (ok, what) => parentPort.postMessage({ ok: !!ok, what });
/* a .fwsc: 48-byte blocks, one byte of each not data; the package inside */
function unwrap(f) { const d = readFileSync(f), o = []; let i = 0; while (i < 20 || d[(i + 1) * 48 - 1] === 0x7d) o.push(d.subarray(i * 48, i++ * 48 + 47)); return Buffer.concat([...o, d.subarray(i * 48)]); }
/* MIDI MODE's frames (m-bootloader's docs/SPEC.md 11.6) */
function frame(cmd, body) { let s = 0; for (const b of body) s += b; const raw = [0, 0x59, cmd, body.length & 255, body.length >> 8 & 255, body.length >> 16, ...body, ~s & 255], o = [0xF0]; let a = 0, n = 0; for (const b of raw) { a |= b << n; n += 8; while (n >= 7) { o.push(a & 127); a >>= 7; n -= 7; } } if (n) o.push(a & 127); o.push(0xF7); return o; }
function unframe(d) { const o = []; let a = 0, n = 0; for (const b of d.slice(1, -1)) { a |= (b & 127) << n; n += 7; if (n >= 8) { o.push(a & 255); a >>= 8; n -= 8; } } return o; }
const le32 = (q, i) => (q[i] | q[i + 1] << 8 | q[i + 2] << 16 | q[i + 3] << 24) >>> 0;
const { jitImports } = await import(path.join(WEB, "jit.js")), wasm = await WebAssembly.compile(readFileSync(path.join(WEB, "fm1_web.wasm")));
/* an FM-1 switched on: by its flash chip's contents, or M-VAVE's file (fwsc), which the emulator makes a chip of */
async function on(image, fwsc) {
  let x; x = (await WebAssembly.instantiate(wasm, { env: jitImports(() => x) })).exports; const p = x.fm1_alloc(image.length); new Uint8Array(x.memory.buffer, p, image.length).set(image);
  x.fm1_jit(1, 16); x.fm1_flash_part(chip); if (fwsc) x.fm1_boot_fwsc(p, image.length, 0, 0, 360); else x.fm1_boot_chip(p, image.length, 360);
  let peak = 0, bad = 0; const text = p => { const m = new Uint8Array(x.memory.buffer); let s = ""; while (m[p]) s += String.fromCharCode(m[p++]); return s; };
  const m = { x, halted: () => x.fm1_halted() ? text(x.fm1_halted()) : "", flash: () => new Uint8Array(x.memory.buffer, x.fm1_flash(), 1 << 20).slice(), bad: () => bad,
    run(ms, small) { const end = x.fm1_ms() + ms; peak = 0; while (x.fm1_ms() < end && !x.fm1_halted()) { x.fm1_render(small ? 16 : 256, small ? 200_000 : 3_000_000); if (!small) for (const v of new Float32Array(x.memory.buffer, x.fm1_out_l(), 256)) { if (!(Math.abs(v) <= 1.0001)) bad++; peak = Math.max(peak, Math.abs(v)); } } return peak; },
    tap(k, ms = 120) { x.fm1_key(k, 1); const p = m.run(ms); x.fm1_key(k, 0); m.run(200); return p; },
    send(b) { const p = x.fm1_alloc(b.length); new Uint8Array(x.memory.buffer, p, b.length).set(b); x.fm1_usb_send(p, b.length); },
    take() { const k = x.fm1_usb_take(); if (!k) return []; const d = new Uint8Array(x.memory.buffer, x.fm1_usb_out(), k).slice(), v = new DataView(d.buffer), l = []; for (let i = 0; i < k;) { const n = v.getUint32(i, true); l.push(d.slice(i + 4, i + 4 + n)); i += 4 + n; } return l; },
    plug() { x.fm1_usb_plug(); m.run(1500); m.take(); },
    isBoot() { m.take(); m.send(frame(0x12, [])); m.run(300, 1); return m.take().map(unframe).some(q => q[2] === 0x12 && String.fromCharCode(...q.slice(6, 11)) === "MBOOT"); },
    pic(name) { if (!pics) return; const o = Buffer.alloc(172800); new Uint16Array(x.memory.buffer, x.fm1_lcd(), 57600).forEach((v, i) => { o[i * 3] = (v >> 11) * 255 / 31; o[i * 3 + 1] = (v >> 5 & 63) * 255 / 63; o[i * 3 + 2] = (v & 31) * 255 / 31; }); writeFileSync(path.join(pics, `install-${name}-${chip}.ppm`), Buffer.concat([Buffer.from("P6 240 240 255\n"), o])); } };
  return m;
}
/* PLAY held while it is switched on, then the menu's third line */
async function midiMode(flash) { const m = await on(flash); m.x.fm1_key(PLAY, 1); m.run(1700); m.x.fm1_key(PLAY, 0); m.run(1200); m.pic("menu"); m.tap(OCTUP); m.tap(OCTUP); m.tap(PLAY); m.run(300); m.plug(); return m; }
/* a package given to what asks for it, as an installer does; until it restarts (times), loses its power (cut: at that write from now) or asks no more */
function serve(m, pkg, { cut = 0, restarts = 1 } = {}) {
  const r0 = m.x.fm1_resets(); let last = m.x.fm1_ms(), reads = 0, done = false; if (cut) m.x.fm1_flash_cut(cut); m.send(UPDATE);
  while (!m.halted() && m.x.fm1_ms() - last < 10000) {
    m.x.fm1_render(16, 200_000); if (cut && m.x.fm1_flash_was_cut()) return "power lost"; if (m.x.fm1_resets() - r0 >= restarts) return "restarted";
    for (const d of m.take()) { const q = unframe(d); if (q[2] !== 0x30) continue; last = m.x.fm1_ms(); reads++; const at = le32(q, 7), n = q[11] | q[12] << 8 | q[13] << 16, b = new Uint8Array(n).fill(at === FINISH ? 0 : 255); if (at < pkg.length) b.set(pkg.subarray(at, Math.min(pkg.length, at + n))); m.send(frame(0x30, [...q.slice(6, 14), ...b])); if (at === FINISH) done = true; }
  }
  return m.halted() || `silent after ${reads} reads${done ? ", done" : ""}`;
}
const same = (a, b, from, to) => Buffer.compare(Buffer.from(a.subarray(from, to)), Buffer.from(b.subarray(from, to))) === 0;
const sounds = m => m.tap(PLAY, 1500) > 0.05;
async function starts(flash, what) { const m = await on(flash); m.run(4500); m.pic(what.replace(/\W+/g, "-")); check(!m.halted() && !m.x.fm1_resets() && !m.x.fm1_usb_mode(), what + ": it starts, no restart " + m.halted()); return m; }

const factory = (await on(readFileSync(stock), 1)).flash(), bootPkg = unwrap(boot);
/* m-bootloader put in by M-VAVE's own update: the FM-1 restarts into M-VAVE's loader, which writes it, and restarts again */
async function withBoot() { const m = await on(factory); m.run(5000); m.plug(); const r = serve(m, bootPkg, { restarts: 2 }); m.run(500); return [m.flash(), r]; }
/* the installer page's package, as the page makes it, for the parts without the page */
async function pagePackage() { const { chromium } = createRequire(import.meta.url)("playwright"), b = await chromium.launch(), pg = await b.newPage(); await pg.goto("file://" + PAGE); const p = await pg.evaluate(() => { const p = buildPackage(AREA, 0x980F).pkg; let s = ""; for (const v of p) s += String.fromCharCode(v); return btoa(s); }); await b.close(); return Buffer.from(p, "base64"); }

if (part === "whole") {
  const [flash, r] = await withBoot(); check(r === "restarted" && !same(flash, factory, 0, 0x4000), "M-VAVE's firmware takes m-bootloader's update: " + r); await starts(flash, "M-VAVE's firmware through m-bootloader");
  let m = await midiMode(flash); check(m.isBoot(), "PLAY held, MIDI MODE: m-bootloader answers");
  /* the page, its MIDI the FM-1's USB */
  const { chromium } = createRequire(import.meta.url)("playwright"), b = await chromium.launch(), pg = await (await b.newContext({ acceptDownloads: true, locale: "en-US" })).newPage(), errs = []; pg.on("pageerror", e => errs.push(e.message)); pg.setDefaultTimeout(pace.patience(60000));
  let stop = false, away = false, ours = null, inq = [], outq = [], recv = null; const push = () => { if (recv && outq.length) { const r = recv, d = outq; recv = null; outq = []; r(d); } };
  await pg.exposeFunction("__tx", d => { if (!away) inq.push(d); }); await pg.exposeFunction("__rx", () => new Promise(r => { recv = r; push(); }));
  await pg.addInitScript(() => {
    const inp = { name: "ota-FM-1_900", state: "connected", onmidimessage: null }, out = { name: inp.name, state: "connected", send: d => { window.__tx([...d]); } }, access = { inputs: new Map([["a", inp]]), outputs: new Map([["a", out]]), onstatechange: null };
    navigator.requestMIDIAccess = async () => access; window.__port = s => { inp.state = out.state = s; if (access.onstatechange) access.onstatechange({ port: out }); };
    (async () => { for (;;) for (const d of await window.__rx()) if (inp.onmidimessage) inp.onmidimessage({ data: Uint8Array.from(d) }); })();
  });
  const restarted = () => { if (!ours && m.x.fm1_resets()) ours = m.flash(); };      /* the flash as the install left it, before the firmware's first start writes its own */
  const pump = (async () => { for (let n = 0; !stop && !m.halted(); n++) {
    while (inq.length) m.send(inq.shift()); m.x.fm1_render(16, 200_000); restarted(); if (away) m.take(); else for (const d of m.take()) outq.push([...d]);
    if (outq.length) { push(); for (const e = performance.now() + 40; !inq.length && performance.now() < e && !stop;) await new Promise(r => setImmediate(r)); } else if (n % 2) await new Promise(r => setImmediate(r)); } })();
  await pg.goto("file://" + PAGE); await pg.click("label.check:has(#ok1)"); await pg.click("#n1"); await pg.click("#mbNo"); await pg.click("#mbDone"); await pg.click("#con"); await pg.waitForSelector("#device:not(.hide)"); check(true, "the page finds it: " + (await pg.textContent("#devMeta"))); await pg.click("#n3");
  const [dl] = await Promise.all([pg.waitForEvent("download", { timeout: pace.patience(120000) }), pg.click("#bak")]); check(Buffer.compare(readFileSync(await dl.path()), Buffer.from(m.flash())) === 0, "the backup is the flash chip, byte for byte"); await pg.click("#n4");
  const before = m.flash(); await pg.click("#go"); await pg.waitForFunction(() => parseInt(document.getElementById("ipct").textContent) >= 60, null, { polling: 50 });
  away = true; inq = []; outq = []; await pg.evaluate(() => window.__port("disconnected")); await pg.waitForSelector("#err5:not(.hide)"); check(true, "the cable pulled: the page says so");
  m = await on(m.flash()); m.run(4000); m.plug(); check(m.isBoot(), "switched off and on: MIDI MODE by itself"); away = false; await pg.evaluate(() => window.__port("connected")); await pg.waitForFunction(() => !document.getElementById("go").disabled);
  await pg.click("#go"); await pg.waitForSelector("#p6:not(.hide)", { timeout: pace.patience(120000) }); stop = true; await pump; await b.close(); for (let i = 0; i < 400 && !ours; i++) { m.run(10, 1); restarted(); } check(ours && !errs.length && !m.halted(), "found again and installed " + errs.join(" | "));
  check(same(before, ours, 0, 0x4000) && same(before, ours, 0x78000, 0x100000), "the install wrote neither the boot loader nor what is yours (from 0x78000)"); m = await starts(ours, "Fruity Sloops"); check(sounds(m), "Fruity Sloops plays");
  m = await midiMode(ours); check(serve(m, unwrap(stock)) === "restarted", "M-VAVE's firmware put back"); m = await starts(m.flash(), "M-VAVE's firmware again");
  m = await midiMode(m.flash()); check(serve(m, await pagePackage()) === "restarted", "and Fruity Sloops once more"); m = await starts(m.flash(), "Fruity Sloops again"); check(sounds(m), "Fruity Sloops plays again");
}
if (part === "power") {
  const pkg = await pagePackage(), [flash] = await withBoot();
  for (const cut of [1, 700, 1950]) { let m = await midiMode(flash); const r = serve(m, pkg, { cut }), f = m.flash(); m = await on(f); m.run(4000); m.plug(); check(r === "power lost" && same(f, flash, 0, 0x4000) && m.isBoot(), `the power lost at write ${cut} of the install: MIDI MODE by itself`); check(serve(m, pkg) === "restarted", "  installed again"); await starts(m.flash(), "  Fruity Sloops"); }
  for (const cut of [40, 110, 140]) { let m = await on(factory); m.run(4000); m.plug(); const r = serve(m, bootPkg, { cut, restarts: 2 }); m = await on(m.flash()); m.run(3500); const rom = m.x.fm1_usb_mode(); check(r === "power lost" && !m.halted() && (rom || m.x.fm1_lcd_revision() > 0), `the power lost at write ${cut} of the boot loader's own update: ${rom ? "the ROM's download mode, for M-Flasher" : "M-VAVE's firmware starts"}`); }
}
if (part === "buttons") {
  const [flash] = await withBoot(); let m = await midiMode(flash); check(serve(m, await pagePackage()) === "restarted", "installed"); m = await on(m.flash()); m.run(4500);
  let s = 0x9E3779B9 + chip * 77; const rnd = n => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s % n; }, held = new Set(), t0 = m.x.fm1_ms(); let n = 0;
  const key = (k, d) => { if (d && (k === 0 && held.has(1) || k === 1 && held.has(0))) return; n++; m.x.fm1_key(k, d); d ? held.add(k) : held.delete(k); };      /* (never OCT- with OCT+: the way into download mode) */
  while (m.x.fm1_ms() - t0 < 40000 && !m.halted() && !m.x.fm1_resets()) { const w = rnd(100);
    if (w < 45) { const k = rnd(3) ? 14 + rnd(27) : rnd(14); key(k, 1); m.run(20 + rnd(rnd(12) ? 150 : 1400)); key(k, 0); } else if (w < 65) { n++; m.x.fm1_enc(rnd(7), (rnd(2) ? 1 : -1) * (1 + rnd(rnd(5) ? 3 : 20))); m.run(10 + rnd(80)); }
    else if (w < 85) { const k = rnd(40); if (held.has(k)) key(k, 0); else if (held.size < 4) key(k, 1); m.run(10 + rnd(200)); } else if (w < 93) { for (const k of [...held]) key(k, 0); m.run(rnd(400)); } else m.run(rnd(1200)); }
  for (const k of [...held]) key(k, 0); m.run(1500); const rev = m.x.fm1_lcd_revision(); for (let i = 0; i < 6; i++) { m.tap(8); m.x.fm1_enc(KNOB, 1); m.run(150); }
  check(!m.halted() && !m.x.fm1_resets() && !m.bad() && m.x.fm1_lcd_revision() > rev, `${n} presses and turns in 40 s: no restart, no halt, it still answers ` + m.halted()); await starts(m.flash(), "on what they left");
}
parentPort.postMessage({ end: 1 }); process.exit(0);
