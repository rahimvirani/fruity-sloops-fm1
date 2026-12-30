// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops (2026-12-30): what the iPhone app gives the page (phone/ios), played by the browser tests.
/* what phone/ios does, played by this test: its files, and USB that comes in pieces, with clock in the middle, as CoreMIDI's may */
function iphone(m, q) {
  if (q.op === 'list') return [...m].map(([path, d]) => ({ path, size: Buffer.from(d, 'base64').length }));
  if (q.op === 'read') { if (!m.has(q.path)) throw new Error('No such file'); return m.get(q.path); }
  if (q.op === 'write') m.set(q.path, q.more ? Buffer.concat([Buffer.from(m.get(q.path), 'base64'), Buffer.from(q.data, 'base64')]).toString('base64') : q.data);
  if (q.op === 'share') m.shared = q.files.map(f => f.name + (m.has(f.path) ? '' : ' MISSING')); if (q.op === 'remove') m.delete(q.path);
  if (q.op === 'move') for (const [p, d] of [...m]) if (p === q.from || p.startsWith(q.from + '/')) { m.delete(p); m.set(q.to + p.slice(q.from.length), d); }
  return true;
}
function fakeShell() {
  delete window.Worker;                                    /* (and no workers: the export then runs in the page) */
  const ch = new BroadcastChannel('fm1-usb'), here = [{ id: '-7', name: 'FM-1 SLOOP 3', dir: 'in' }, { id: '9', name: 'FM-1 SLOOP 3', dir: 'out' }]; let up = false;
  ch.onmessage = ({ data }) => { if (!data.from) return; for (let i = 0; i < data.from.length; i += 48) { const p = data.from.slice(i, i + 48); if (i) p.splice(20, 0, 0xF8); window.fsNative?.midi('-7', btoa(String.fromCharCode(...p))); } };
  window.webkit = { messageHandlers: { fs: { postMessage: async q => {
    if (q.op === 'midi') { setTimeout(() => { up = true; fsNative.ports(here); }, 7000); return up ? here : []; }      /* (plugged in a while after) */
    if (q.op === 'send') { ch.postMessage({ to: Array.from(atob(q.data), c => c.charCodeAt(0)) }); return true; }
    if (q.op === 'awake') return true; return fsFiles(q); } } } };
}
module.exports = { iphone, fakeShell };
