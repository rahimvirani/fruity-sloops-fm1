// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops: what the phone app asks of an FM-1: its project, its sounds, read and written.
import { ED, BAD, NONE, BUSY, u16, u32, w16, w32, str, crc32, sleep } from "./midi.js";
export const SAVED = 0, SOUNDS = 1, NOW = 2, SAMPLE = 3;   /* the files of READ (SAMPLE: 4 slots, Fruity Sloops's) */
const FM6 = 16 + 27 * 128, KIT = 4 + 16 * 22, SYN = 16 + 4 * KIT;   /* app/xbank.h */
export const TRACKS = [0, 1, 2, 4, 3], DRUMS = 3;       /* the tracks in the order the FM-1 shows them: synths 1-4, drums 5 */

export class FM1 {
  constructor(link) { this.link = link; this.names = null; }
  async info() { const b = await this.link.ask(ED.INFO); return { proto: b[0], saved: !!(u16(b, 4) & 1), sounds: u32(b, 6), ver: str(b, 10, 32), fruity: str(b, 11 + str(b, 10, 32).length, 20) || null }; }   /* (fruity: this fork's version; null: SLOOP 3's own firmware) */
  async live(op = 0, a = 0) {
    const o = (await this.link.ask(ED.LIVE, [op, a, 0, 0])).slice(1);
    return { playing: !!(o[0] & 1), rec: !!(o[0] & 6), bpm: u16(o, 1) / 10 };
  }
  stop() { return this.live(5, 0); }
  /* a file's length and CRC alone; null: there is none */
  async mark(kind, slot = 0) { try { const b = await this.link.busy(ED.READ, [kind, slot, ...w32(0), ...w16(0)]); return { len: u32(b, 6), crc: u32(b, 10) }; } catch (e) { if (e.code === NONE) return null; throw e; } }
  async read(kind, part, slot = 0) {
    for (let tries = 3; ; ) {
      let off = 0, total = 1, crc = 0, buf = null;
      while (off < total) {
        const b = await this.link.busy(ED.READ, [kind, slot, ...w32(off), ...w16(384)]), d = b.slice(14);
        total = u32(b, 6); crc = u32(b, 10); if (!buf || buf.length !== total) { if (buf) break; buf = new Uint8Array(total); }
        if (!d.length) break; buf.set(d.slice(0, total - off), off); off += d.length; part?.(Math.min(1, off / total));
      }
      if (buf && off >= total && crc32(kind === SAMPLE ? buf.subarray(512) : buf) === crc) return buf;
      if (!--tries) throw Object.assign(new Error("The FM-1 changed while it was read"), { moved: true });   /* (someone plays it) */
    }
  }
  async write(kind, d, part) {
    await this.link.busy(ED.WBEGIN, [kind, 0, ...w32(d.length)]);
    for (let off = 0; off < d.length; off += 384) { await this.link.busy(ED.WDATA, [...w32(off), ...d.subarray(off, off + 384)]); part?.(off / d.length); }
    await this.link.busy(ED.WEND, w32(crc32(d)));
    /* its memory takes a moment: then what it holds must be what was sent */
    for (let k = 0; k < 40; k++) { const m = await this.mark(kind); if (m && m.crc === crc32(d)) { part?.(1); return; } await sleep(250); }
    throw new Error("The FM-1 did not keep what was sent");
  }
  /* your FM patches (which 0) and drum kits (1): null when it holds none of yours */
  async bank(which) {
    const i = await this.link.ask(ED.BANK, [0]); if (!i[which ? 6 : 1]) return null;
    const img = new Uint8Array(which ? SYN : FM6);
    for (let off = 0; off < img.length; ) { const b = await this.link.busy(ED.BANK, [1, which, ...w16(off), ...w16(384)]), d = b.slice(6); if (!d.length) throw new Error("The FM-1 did not give its bank"); img.set(d, off); off += d.length; }
    return img;
  }
  async writeBank(which, img) {
    await this.link.busy(ED.BANK, [2, which, ...w16(img.length)]);
    for (let off = 0; off < img.length; off += 380) await this.link.busy(ED.BANK, [3, which, ...w16(off), ...img.subarray(off, off + 380)]);
    await this.link.busy(ED.BANK, [4, which]);
    const back = await this.bank(which); if (!back || crc32(back.subarray(16)) !== crc32(img.subarray(16))) throw new Error("The FM-1 did not keep what was sent");
  }
  /* what its 4 sample slots hold: [{ name, zones, kb }], null for an empty one */
  async slots() { const b = await this.link.busy(ED.SAMPLE, [0]); return Array.from({ length: b[1] }, (_, k) => { const o = 3 + 11 * k; return b[o] ? { name: str(b, o + 1, 8), zones: b[o], kb: u16(b, o + 9) } : null; }); }
  /* a slot's header (its name, its slices, its sound's CRC): null when empty; false: SLOOP 3's own firmware gives no samples back */
  async head(slot) {
    const h = new Uint8Array(480); let off = 0;
    try { while (off < 480) { const b = await this.link.busy(ED.READ, [SAMPLE, slot, ...w32(off), ...w16(Math.min(384, 480 - off))]), d = b.slice(14); if (!d.length) return null; h.set(d, off); off += d.length; } return h; }
    catch (e) { if (e.code === NONE) return null; if (e.code === BAD) return false; throw e; }
  }
  /* a slot written: d, all of it (samples.js build). The FM-1 empties it first, and checks it at the end */
  async sendSample(slot, d, part) {
    await this.stop(); const end = 512 + u32(d, 16); await this.link.busy(ED.SAMPLE, [1, slot]);
    for (let o = 512; o < end; o += 380) { await this.link.busy(ED.SAMPLE, [2, slot, ...w32(o - 512), ...d.subarray(o, Math.min(end, o + 380))]); part?.((o - 512) / end); }
    await this.link.busy(ED.SAMPLE, [3, slot, ...d.subarray(0, 480)]);
    const s = (await this.slots())[slot]; if (!s || s.zones !== d[6]) throw new Error("The FM-1 did not keep the sample"); part?.(1);
  }
  async eraseSample(slot) { await this.stop(); await this.link.busy(ED.SAMPLE, [4, slot]); }
  async readNames() {
    const n = {};
    for (const [kind, key] of [[0, "sounds"], [1, "kits"], [2, "yours"]]) {
      const l = n[key] = [];
      for (let first = 0, total = 1; first < total; ) { const b = await this.link.busy(ED.NAMES, [kind, ...w16(first)]); total = u16(b, 3); if (!b[5]) break; for (let i = 0; i < b[5]; i++) l.push(str(b, 6 + 15 * i + 2, 13)); first += b[5]; }
    }
    return this.names = n;
  }
  /* the name of a track's sound, by its number in a project (fw/main.c preset_of) */
  sound(k) { const n = this.names; if (!n || k === 0xFFFF) return ""; k &= 0x7FFF; return (k >= 3000 ? n.kits[k - 3000] : k >= 2000 ? "DX7 " + (k - 1999) : k >= 1000 ? n.yours[k - 1000] : n.sounds[k]) || ""; }
}
export { BUSY };
