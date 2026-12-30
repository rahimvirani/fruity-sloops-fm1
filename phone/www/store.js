// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops: where the app keeps its files, by path ("Projects/Acid night/2026-12-30 14.05.12 1a2b3c4d.s3p").
//   list() -> [{ path, size }]   read(path) -> bytes   write(path, bytes)   remove(path)   move(from, to): a file, or all under "from/"
// In the phone apps: real files, which the Files app shows (native.js). In a browser: its own database. Memory: for tests.
export function memoryStore(m = new Map()) {
  return { kind: "memory", m,
    list: async () => [...m].map(([path, d]) => ({ path, size: d.length })),
    read: async p => { if (!m.has(p)) throw new Error("No file " + p); return m.get(p).slice(); },
    write: async (p, d) => { m.set(p, d.slice()); }, remove: async p => { m.delete(p); },
    move: async (a, b) => { for (const [p, d] of [...m]) if (p === a || p.startsWith(a + "/")) { m.delete(p); m.set(b + p.slice(a.length), d); } } };
}
export async function browserStore() {
  const db = await new Promise((ok, no) => { const o = indexedDB.open("fruity-sloops-app", 1); o.onupgradeneeded = () => o.result.createObjectStore("files"); o.onsuccess = () => ok(o.result); o.onerror = () => no(o.error); });
  const tx = (mode, f) => new Promise((ok, no) => { const t = db.transaction("files", mode), q = f(t.objectStore("files")); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error || new Error("The browser could not store it")); });
  navigator.storage?.persist?.().catch(() => {});       /* (asked to keep it when short of room) */
  const each = (s, f) => { s.openCursor().onsuccess = e => { const c = e.target.result; if (c) { f(c); c.continue(); } }; };
  return { kind: "browser",
    list: async () => { const l = []; await tx("readonly", s => each(s, c => l.push({ path: c.key, size: c.value.length }))); return l; },
    read: async p => { const d = await tx("readonly", s => s.get(p)); if (!d) throw new Error("No file " + p); return d; },
    write: (p, d) => tx("readwrite", s => { s.put(d.slice(), p); }), remove: p => tx("readwrite", s => { s.delete(p); }),
    move: (a, b) => tx("readwrite", s => each(s, c => { if (c.key === a || c.key.startsWith(a + "/")) { s.put(c.value, b + c.key.slice(a.length)); c.delete(); } })) };
}
export async function openStore() { try { return await browserStore(); } catch { return memoryStore(); } }
