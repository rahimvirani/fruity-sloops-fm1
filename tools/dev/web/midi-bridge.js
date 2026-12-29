// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops (2026-12-29): put before a page's own scripts: its Web MIDI finds the emulated FM-1 of the dev server's
// other tab (tools/dev/web/emu.js), and nothing else in that page changes.
(() => {
  const ch = new BroadcastChannel("fm1-usb"), id = "emulated-fm1", name = "FM-1 SLOOP 3";
  const inp = Object.assign(new EventTarget(), { id, name, type: "input", state: "connected", connection: "open", onmidimessage: null, open: async () => inp, close: async () => inp });
  const out = { id, name, type: "output", state: "connected", connection: "open", send: d => ch.postMessage({ to: Array.from(d) }), open: async () => out, close: async () => out };
  ch.onmessage = ({ data }) => {
    if (!data.from) return;
    const e = Object.assign(new Event("midimessage"), { data: Uint8Array.from(data.from) });
    if (inp.onmidimessage) inp.onmidimessage(e); inp.dispatchEvent(e);
  };
  navigator.requestMIDIAccess = async () => Object.assign(new EventTarget(), { inputs: new Map([[id, inp]]), outputs: new Map([[id, out]]), sysexEnabled: true, onstatechange: null });
})();
