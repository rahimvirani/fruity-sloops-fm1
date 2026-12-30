// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops: the FM-1's USB protocol (app/edproto.h), for the phone app. From SLOOP 3's web editor (web/src/core.js).
export const ED = { INFO: 1, READ: 5, WBEGIN: 6, WDATA: 7, WEND: 8, SAMPLE: 13, BANK: 14, LIVE: 15, NAMES: 20 };
export const BAD = 1, BUSY = 2, NONE = 3, WHY = ["", "it did not understand", "it is busy saving", "nothing there", "the bytes did not arrive whole", "it cannot read this file", "its memory did not take it"];
export const u16 = (a, i) => a[i] | a[i + 1] << 8, u32 = (a, i) => (a[i] | a[i + 1] << 8 | a[i + 2] << 16 | a[i + 3] << 24) >>> 0;
export const w16 = v => [v & 255, v >> 8 & 255], w32 = v => [v & 255, v >> 8 & 255, v >> 16 & 255, v >>> 24];
export const str = (a, i, n) => { let s = ""; for (let k = 0; k < n && a[i + k]; k++) s += String.fromCharCode(a[i + k]); return s; };
export const sleep = ms => new Promise(r => setTimeout(r, ms));
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? n >>> 1 ^ 0xEDB88320 : n >>> 1; return n; });
export function crc32(d, was = 0) { let c = ~was; for (const b of d) c = CRC[(c ^ b) & 255] ^ c >>> 8; return ~c >>> 0; }

export function frame(cmd, raw) {                         /* the bytes packed 8 to 7 */
  const o = [0xF0, 0x7D, 0x53, 0x33, cmd]; let acc = 0, bits = 0;
  for (const b of raw) { acc |= b << bits; bits += 8; while (bits >= 7) { o.push(acc & 127); acc >>= 7; bits -= 7; } }
  if (bits) o.push(acc & 127); o.push(0xF7); return o;
}
export function unpack(d) { const o = []; let acc = 0, bits = 0; for (const b of d) { acc |= (b & 127) << bits; bits += 7; if (bits >= 8) { o.push(acc & 255); acc >>= 8; bits -= 8; } } return o; }

/* is it that request's answer? One that came late, or another page's, must not be taken for the next one's */
function answers(cmd, q, c, b) {
  if (c === 0) return true; if (c !== cmd) return false;
  const at = n => { for (let k = 0; k < n; k++) if (b[k] !== (q[k] & 255)) return false; return true; };
  if (c === ED.READ) return at(6);
  if (c === ED.NAMES) return at(3);
  if (c === ED.LIVE) return at(1);
  if (c === ED.WDATA) return u32(b, 4) === u32(q, 0) + q.length - 4;
  if (c === ED.SAMPLE) return q[0] === 0 ? b[0] === 0 : at(2) && (q[0] !== 2 || u32(b, 2) === u32(q, 2) + q.length - 6);
  if (c === ED.BANK) return at(1) && (q[0] === 1 ? at(4) : q[0] === 3 ? b[1] === q[1] && u16(b, 2) === u16(q, 2) + q.length - 4 : true);
  return true;
}
/* a wire to one FM-1: send(bytes) puts a message on it; every message that comes is given to heard(bytes) */
export class Link {
  constructor(send, wait = 3000) { this.send = send; this.wait = wait; this.q = Promise.resolve(); this.w = null; this.shut = false; }
  heard(d) {
    if (d.length < 6 || d[0] !== 0xF0 || d[1] !== 0x7D || d[2] !== 0x53 || d[3] !== 0x33) return;
    const b = unpack(d.slice(5, d.length - 1)), w = this.w; if (!w || !answers(w.cmd, w.raw, d[4], b)) return;
    this.w = null; w.done(d[4], b);
  }
  close() { this.shut = true; if (this.w) { const w = this.w; this.w = null; w.gone(); } }
  ask(cmd, raw = []) {                                    /* one request at a time */
    const p = this.q.then(() => new Promise((ok, no) => {
      const lost = why => no(Object.assign(new Error(why), { lost: true }));
      if (this.shut) { lost("The FM-1 was unplugged"); return; }
      const t = setTimeout(() => { this.w = null; lost("The FM-1 did not answer"); }, this.wait);
      this.w = { cmd, raw, gone: () => { clearTimeout(t); lost("The FM-1 was unplugged"); },
        done: (c, b) => { clearTimeout(t); if (c) ok(b); else no(Object.assign(new Error("The FM-1 refused: " + (WHY[b[0]] || "code " + b[0])), { code: b[0] })); } };
      try { this.send(frame(cmd, raw)); } catch (e) { this.w = null; clearTimeout(t); lost(String(e.message || e)); }
    }));
    this.q = p.catch(() => {}); return p;
  }
  async busy(cmd, raw, tries = 80) { for (;;) try { return await this.ask(cmd, raw); } catch (e) { if (e.code !== BUSY || !--tries) throw e; await sleep(250); } }   /* again while it saves */
}
