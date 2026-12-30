// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops (2026-12-29): the emulated FM-1's page: fm1-emu's own panel, the hands on it, the sound, and its USB on
// the channel tools/dev/web/midi-bridge.js listens to.
const $ = i => document.getElementById(i), P = (await WebAssembly.instantiate(await (await fetch("./fm1.wasm")).arrayBuffer(), { env: { fm1_jit_compile: () => 0 } })).instance.exports;
const W = P.panel_width(), H = P.panel_height(), cv = $("panel"), cx = cv.getContext("2d"); cv.width = W; cv.height = H;
const lx = $("lcd").getContext("2d"), li = lx.createImageData(240, 240);
let w; const usb = new BroadcastChannel("fm1-usb"), q = new URLSearchParams(location.search);
const state = window.FM1 = { ms: 0, late: 0, usb: 0, speed: 0, peak: 0, halted: 0, error: null, kept: 0, lcd: null };
let chip = +(q.get("chip") ?? 0), node = null; $("chip").value = chip;
function start(wipe) {                                    /* a fresh start, on the chip chosen */
  if (w) w.terminate();
  w = new Worker("./worker.js", { type: "module" }); w.onmessage = heard; w.onerror = e => { $("st").textContent = "Stopped: " + (e.message || "the emulator did not load"); };
  Object.assign(state, { ms: 0, late: 0, usb: 0, speed: 0, halted: 0, error: null });
  w.postMessage({ boot: { chip, mhz: +(q.get("mhz") || 120), wipe } });
}
function heard({ data: d }) {
  if (d.l) { for (const v of d.l) if (Math.abs(v) > state.peak) state.peak = Math.abs(v); if (node) node.port.postMessage(d); return; }
  if (d.midi) { usb.postMessage({ from: Array.from(d.midi) }); return; }
  Object.assign(state, d);
  if (d.lcd) {
    new Uint16Array(P.memory.buffer, P.panel_lcd(), 240 * 240).set(d.lcd);
    for (let i = 0; i < 57600; i++) { const v = d.lcd[i], r = v >> 11, g = v >> 5 & 63, b = v & 31, o = i * 4; li.data[o] = r << 3 | r >> 2; li.data[o + 1] = g << 2 | g >> 4; li.data[o + 2] = b << 3 | b >> 2; li.data[o + 3] = 255; }
    lx.putImageData(li, 0, 0);
  }
  if (d.leds) new Float32Array(P.memory.buffer, P.panel_leds(), 41).set(d.leds);
  $("st").textContent = state.error ? "Stopped: " + state.error : `${(state.ms / 1000).toFixed(0)} s, speed ${(state.speed * 100).toFixed(0)}%, late sound blocks ${state.late}, USB ${state.usb ? "connected" : "waiting"}`;
}
start(q.has("wipe"));
usb.onmessage = ({ data }) => { if (data.to) w.postMessage({ midi: data.to }); };
(function draw() { const p = P.panel_draw(); if (p) cx.putImageData(new ImageData(new Uint8ClampedArray(P.memory.buffer, p, W * H * 4).slice(), W, H), 0, 0); requestAnimationFrame(draw); })();

const clicks = {}; let pot = 900;
const key = (id, on) => { P.panel_set(0, id, on); w.postMessage({ key: [id, on] }); };
const turn = (i, n) => { if (!n) return;
  if (i === 7) { pot = Math.max(0, Math.min(1023, pot + n * 24)); P.panel_set(2, 0, pot); w.postMessage({ pot }); return; }
  clicks[i] = (clicks[i] || 0) + n; P.panel_set(1, i, clicks[i]); todo[i] = (todo[i] || 0) + n; };
/* one click at a time, as a hand turns: several at once are too quick for the firmware, which misses some */
const todo = {}; setInterval(() => { for (const i in todo) if (todo[i]) { const d = Math.sign(todo[i]); todo[i] -= d; w.postMessage({ enc: [P.panel_enc_id(+i), d] }); } }, 25);
const hit = e => { const r = cv.getBoundingClientRect(); return P.panel_hit((e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height); };
const held = new Map();
cv.onpointerdown = e => { const h = hit(e); if (h < 0) return; cv.setPointerCapture(e.pointerId); held.set(e.pointerId, { h, y: e.clientY }); if (h >= 100) key(h - 100, 1); };
cv.onpointermove = e => { const g = held.get(e.pointerId); if (!g || g.h >= 100) return; const n = Math.trunc((g.y - e.clientY) / 8); if (n) { g.y -= n * 8; turn(g.h, n); } };
cv.onpointerup = cv.onpointercancel = e => { const g = held.get(e.pointerId); held.delete(e.pointerId); if (g && g.h >= 100) key(g.h - 100, 0); };
cv.addEventListener("wheel", e => { const h = hit(e); if (h >= 0 && h < 100) { e.preventDefault(); turn(h, e.deltaY < 0 ? 1 : -1); } }, { passive: false });
const KEYS = {}; ["KeyZ","KeyS","KeyX","KeyD","KeyC","KeyV","KeyG","KeyB","KeyH","KeyN","KeyJ","KeyM"].forEach((k, i) => KEYS[k] = 21 + i);   /* C4 .. */
["KeyQ","Digit2","KeyW","Digit3","KeyE","KeyR","Digit5","KeyT"].forEach((k, i) => KEYS[k] = 33 + i); KEYS.Space = 12;
addEventListener("keydown", e => { if (KEYS[e.code] === undefined || e.target.closest?.("#phone") || e.repeat || e.ctrlKey || e.metaKey) return; e.preventDefault(); key(KEYS[e.code], 1); });
addEventListener("keyup", e => { if (KEYS[e.code] !== undefined) key(KEYS[e.code], 0); });
$("snd").onclick = async () => {
  if (node) { node.disconnect(); node = null; $("snd").textContent = "Turn sound on"; return; }
  const a = new AudioContext({ sampleRate: 44100 }); await a.audioWorklet.addModule("./audio.js");
  node = new AudioWorkletNode(a, "fm1-out", { outputChannelCount: [2] }); node.connect(a.destination); $("snd").textContent = "Turn sound off";
};
$("chip").onchange = () => { chip = +$("chip").value; start(false); };
$("wipe").onclick = () => start(true);
for (const [b, id] of [["play", 12], ["home", 8]]) { $(b).onpointerdown = () => key(id, 1); $(b).onpointerup = $(b).onpointerleave = () => key(id, 0); }
$("ed").hidden = location.hostname !== "localhost";
/* the phone app in this same page (phone/www), its Web MIDI the FM-1 above: on a tap, once the FM-1 runs */
$("app").onclick = async () => {
  if (!state.usb) { $("app").textContent = "The FM-1 is still starting: try again"; return; }
  $("app").hidden = true; $("phone").hidden = false; document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href: "./app/app.css" }));
  await new Promise((ok, no) => document.head.append(Object.assign(document.createElement("script"), { src: "./midi-bridge.js", onload: ok, onerror: no })));
  const a = await (await import("./app/app.js")).mount($("phone"), { share: false }); a.connect(); state.app = a;
};
state.key = key; state.turn = turn;
