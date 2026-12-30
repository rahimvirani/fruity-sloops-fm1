// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops: the iPhone app's side of the page (phone/ios). Safari has no Web MIDI: the app's own USB is given to the
// page as Web MIDI, so the rest is the same everywhere. Its files are real ones, which the Files app shows. Elsewhere: nothing.
//   to the app:   webkit.messageHandlers.fs.postMessage({ op, ... }) -> a promise (Bridge.swift)
//   from the app: fsNative.ports([{ id, name, dir }]), fsNative.midi(id, base64)
const h = globalThis.webkit?.messageHandlers?.fs, BIT = 3 << 18;   /* (a long file goes over in pieces) */
export const b64 = d => { let s = ""; for (let i = 0; i < d.length; i += 8192) s += String.fromCharCode(...d.subarray(i, i + 8192)); return btoa(s); };
export const un64 = t => { const s = atob(t), d = new Uint8Array(s.length); for (let i = 0; i < d.length; i++) d[i] = s.charCodeAt(i); return d; };
/* a piece of a file: made beside the page, which goes on meanwhile */
const piece = d => d.length < 65536 ? b64(d) : new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(",") + 1)); r.onerror = () => no(r.error); r.readAsDataURL(d instanceof Blob ? d : new Blob([d])); });
/* CoreMIDI gives a long message in pieces: put together again, and other messages let through whole */
export function joiner(whole) {
  let sx = null;
  return d => { for (const b of d) {
    if (b >= 0xF8) continue;                                /* (clock: may come in the middle of one) */
    if (b === 0xF0) sx = [b]; else if (sx && b === 0xF7) { sx.push(b); whole(Uint8Array.from(sx)); sx = null; } else if (sx && b < 0x80) sx.push(b); else sx = null;
  } };
}
if (h && !globalThis.fsNative) {
  const call = (op, more = {}) => h.postMessage({ op, ...more }), access = Object.assign(new EventTarget(), { inputs: new Map(), outputs: new Map(), sysexEnabled: true, onstatechange: null });
  const inputs = new Map();
  const set = l => {
    for (const [m, dir] of [[access.inputs, "in"], [access.outputs, "out"]]) {
      const now = l.filter(p => p.dir === dir); for (const id of [...m.keys()]) if (!now.some(p => p.id === id)) { m.get(id).state = "disconnected"; m.delete(id); inputs.delete(id); }
      for (const p of now) if (!m.has(p.id)) {
        const o = { id: p.id, name: p.name, type: dir + "put", state: "connected", open: async () => o, close: async () => o, onmidimessage: null };
        if (dir === "out") o.send = d => { call("send", { id: p.id, data: b64(Uint8Array.from(d)) }).catch(() => {}); }; else inputs.set(p.id, joiner(data => o.onmidimessage?.({ data })));
        m.set(p.id, o);
      }
    }
    access.onstatechange?.({});
  };
  globalThis.fsNative = {
    ports: set, midi: (id, t) => inputs.get(id)?.(un64(t)), share: l => call("share", { files: l }),          /* [{ path, name }]: the share sheet, with all of them */
     awake: on => { call("awake", { on }).catch(() => {}); },
    store: { kind: "files", list: () => call("list"), read: async path => un64(await call("read", { path })), write: async (path, d) => { const b = d instanceof Blob, n = b ? d.size : d.length; for (let o = 0; !o || o < n; o += BIT) await call("write", { path, data: await piece(b ? d.slice(o, o + BIT) : d.subarray(o, o + BIT)), more: o > 0 }); }, remove: path => call("remove", { path }), move: (from, to) => call("move", { from, to }) },
  };
  navigator.requestMIDIAccess = async () => { set(await call("midi")); return access; };
}
