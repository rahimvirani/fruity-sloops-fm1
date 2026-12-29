// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops (2026-12-29): the emulated FM-1 (fm1-emu's WebAssembly), run at real time: the sound's clock paces it.
import { jitImports } from "./jit.js";
const RATE = 44117.647, N = 256, SECTOR = 4096;
let x, base, savedRev = 0, rev = -1, made = 0, t0 = 0, said = 0, ms0 = 0, w0 = 0;
const mem = (p, n) => new Uint8Array(x.memory.buffer, p, n);
const give = b => { const p = x.fm1_alloc(b.length); mem(p, b.length).set(b); return p; };
const flash = () => mem(x.fm1_flash(), x.fm1_flash_len());

/* the saves: the sectors that differ from a fresh unit, in this browser, one set for each flash chip */
function db(mode, f) {
  return new Promise((ok, no) => {
    const o = indexedDB.open("fruity-sloops-dev", 1);
    o.onupgradeneeded = () => o.result.createObjectStore("flash");
    o.onerror = () => no(o.error);
    o.onsuccess = () => { const t = o.result.transaction("flash", mode), q = f(t.objectStore("flash")); t.oncomplete = () => { o.result.close(); ok(q.result); }; t.onerror = () => no(t.error); };
  });
}
function changed() {
  const f = flash(), out = [];
  for (let a = 0; a < f.length; a += SECTOR) {
    let same = true; for (let i = a; same && i < a + SECTOR; i++) same = f[i] === base[i];
    if (!same) { const r = new Uint8Array(4 + SECTOR); new DataView(r.buffer).setUint32(0, a, true); r.set(f.subarray(a, a + SECTOR), 4); out.push(r); }
  }
  return new Uint8Array(out.flatMap(r => [...r]));
}
async function boot({ chip, mhz = 120, wipe }) {
  const [w, fw] = await Promise.all([fetch("./fm1.wasm").then(async r => { if (!r.ok) throw new Error(await r.text()); return r.arrayBuffer(); }), import("./fw.js")]);
  let kept; try { if (wipe) await db("readwrite", s => s.delete(chip)); kept = await db("readonly", s => s.get(chip)); } catch { }   /* (no storage here: nothing kept) */
  x = (await WebAssembly.instantiate(w, { env: jitImports(() => x) })).instance.exports;
  x.fm1_jit(1, 16); x.fm1_flash_part(chip);
  const b = Uint8Array.from(atob(fw.default), c => c.charCodeAt(0)); x.fm1_boot(give(b), b.length, 0x02000120, mhz);
  base = flash().slice();
  if (kept?.length && x.fm1_flash_restore(give(kept), kept.length)) postMessage({ error: "the saves could not be put back" });
  savedRev = x.fm1_flash_revision(); x.fm1_usb_plug();
  w0 = t0 = performance.now();
  let lastFlash = savedRev, quietAt = 0;
  const run = () => {
    const now = performance.now();
    if (now - t0 - made / RATE * 1000 > 250) { t0 = now; made = 0; }              /* too slow, or the tab slept: go on from here */
    const until = now + 40;
    while (made / RATE * 1000 < now - t0 + 60 && performance.now() < until) {     /* 60 ms ahead */
      x.fm1_render(N, 30_000_000); made += N;
      const l = new Float32Array(x.memory.buffer, x.fm1_out_l(), N).slice(), r = new Float32Array(x.memory.buffer, x.fm1_out_r(), N).slice();
      postMessage({ l, r }, [l.buffer, r.buffer]);
      const k = x.fm1_usb_take();
      if (k) { const d = mem(x.fm1_usb_out(), k).slice(), v = new DataView(d.buffer); for (let i = 0; i < k; ) { const n = v.getUint32(i, true); postMessage({ midi: d.slice(i + 4, i + 4 + n) }); i += 4 + n; } }
    }
    if (now - said > 33) {
      said = now;
      const m = { leds: new Float32Array(x.memory.buffer, x.fm1_leds(), 41).slice(), ms: x.fm1_ms(), late: x.fm1_starved(), halted: x.fm1_halted(), usb: x.fm1_usb_ready() };
      if (x.fm1_lcd_revision() !== rev) { rev = x.fm1_lcd_revision(); m.lcd = new Uint16Array(x.memory.buffer, x.fm1_lcd(), 240 * 240).slice(); }
      if (now - w0 > 1000) { m.speed = (m.ms - ms0) / (now - w0); ms0 = m.ms; w0 = now; }
      postMessage(m);
      const fr = x.fm1_flash_revision();        /* (not fm1_flash_busy: SLOOP leaves the chip select low when idle) */
      if (fr !== lastFlash) { lastFlash = fr; quietAt = now; }
      if (fr !== savedRev && now - quietAt > 500) { savedRev = fr; const s = changed(); db("readwrite", st => st.put(s, chip)).then(() => postMessage({ kept: s.length / (SECTOR + 4) }), e => postMessage({ error: String(e) })); }
      if (m.halted) { postMessage({ error: "the firmware stopped" }); return; }
    }
    setTimeout(run, 4);
  };
  run();
}
onmessage = ({ data: d }) => {
  if (d.boot) boot(d.boot).catch(e => postMessage({ error: String(e.message || e) }));
  else if (!x) return;
  else if (d.key) x.fm1_key(d.key[0], d.key[1]);
  else if (d.enc) x.fm1_enc(d.enc[0], d.enc[1]);
  else if (d.pot !== undefined) x.fm1_pot(d.pot);
  else if (d.midi) x.fm1_usb_send(give(Uint8Array.from(d.midi)), d.midi.length);
};
