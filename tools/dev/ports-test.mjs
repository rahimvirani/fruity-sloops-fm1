// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops (2026-12-30): which FM-1 the phone app talks to (phone/www/ports.js): plugged in, out, in again, with one that
// is still listed but gone, and one that answers only once it is opened again. The FM-1 here only says who it is.
//   node tools/dev/ports-test.mjs
import { frame } from "../../phone/www/midi.js";
let fails = 0; const check = (c, w) => { console.log((c ? "ok   " : "FAIL ") + w); if (!c) fails++; };
const real = setTimeout, wait = ms => new Promise(r => real(r, ms)); globalThis.setTimeout = (f, ms, ...a) => real(f, ms / 50, ...a);      /* (its patience, shortened) */
globalThis.window = globalThis; const midi = { inputs: new Map(), outputs: new Map(), onstatechange: null };
Object.defineProperty(globalThis, "navigator", { value: { requestMIDIAccess: async () => midi }, configurable: true });
const INFO = [3, 0, 0, 0, 0, 0, 0, 0, 0, 0, ..."3.4.7\x001.0-beta.1"].map(c => typeof c === "string" ? c.charCodeAt(0) : c), S = {};
function plug(id, name = "FM-1 SLOOP") {
  const i = { id: id + "i", name, state: "connected", onmidimessage: null }, o = { id: id + "o", name, state: "connected", send: () => { if (S[id]) real(() => i.onmidimessage?.({ data: Uint8Array.from(frame(1, INFO)) }), 1); } };
  midi.inputs.set(i.id, i); midi.outputs.set(o.id, o);
}
const pull = id => { midi.inputs.delete(id + "i"); midi.outputs.delete(id + "o"); }, told = [];
globalThis.fsNative = { afresh: async id => { told.push("again " + id); if (S.asleep) S[S.asleep] = true; } };
const { watch } = await import("../../phone/www/ports.js");
await watch({ up: ({ info }) => told.push("up " + info.ver + " " + info.fruity), down: () => told.push("down"), other: w => told.push(w ? "other" : "none") });
const news = async (ms = 60) => { midi.onstatechange?.({}); await wait(ms); return told.splice(0).join(", "); }; told.length = 0;
S.a = true; plug("a"); check(await news() === "up 3.4.7 1.0-beta.1", "plugged in: found"); pull("a"); check(/^down/.test(await news()), "pulled out: gone");
plug("ghost"); S.b = true; plug("b"); check(/up 3\.4\.7/.test(await news(400)), "in again, with a dead one of the same name before it: found"); pull("b"); pull("ghost"); await news();
S.asleep = "c"; plug("c"); const t = await news(500); check(/other.*again co.*up 3\.4\.7/.test(t), "one that does not answer: opened again, then found: " + t);
console.log("ports: " + fails + " failed"); process.exit(fails ? 1 : 0);
