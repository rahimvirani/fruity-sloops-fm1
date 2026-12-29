// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops (2026-12-29): the emulated FM-1's sound, queued by tools/dev/web/emu.js.
registerProcessor("fm1-out", class extends AudioWorkletProcessor {
  constructor() { super(); this.q = []; this.at = 0; this.n = 0; this.go = false;
    this.port.onmessage = ({ data }) => { this.q.push(data); this.n += data.l.length; while (this.n > 12000) this.drop(); }; }
  drop() { this.n -= this.q[0].l.length - this.at; this.q.shift(); this.at = 0; }
  process(_, [o]) {
    if (!this.go && this.n < 2000) return true;
    this.go = true;
    for (let i = 0; i < o[0].length; i++) {
      if (!this.q.length) { this.go = false; break; }
      const b = this.q[0]; o[0][i] = b.l[this.at]; if (o[1]) o[1][i] = b.r[this.at];
      this.n--; if (++this.at === b.l.length) { this.q.shift(); this.at = 0; }
    }
    return true;
  }
});
