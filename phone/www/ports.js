// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops: finds the FM-1 on the phone's USB, by Web MIDI (Chrome) or the phone app's own (native.js), and says when
// it comes and goes. Each port that may be one is asked: the one that answers is it (as SLOOP's editor does).
import { Link } from "./midi.js";
import { FM1 } from "./fm1.js";
const LIKELY = /SLOOP|FM-?1|Felucca|H[üu]gelton/i, NOT = /Update|ota-/i;
export const canMIDI = () => !!navigator.requestMIDIAccess;
/* may it look without being asked? A browser wants a tap first, once */
export async function allowed() { if (window.fsNative) return true; try { return (await navigator.permissions.query({ name: "midi", sysex: true })).state === "granted"; } catch { return false; } }
/* up({ fm, info }) when an FM-1 answers, down() when it is gone, other(why) when what is there cannot be used */
export async function watch({ up, down, other }) {
  const midi = await navigator.requestMIDIAccess({ sysex: true }); let cur = null, looking = false, again = false, told = null, later = 0;
  const ports = m => [...m.values()].filter(p => p.state !== "disconnected" && LIKELY.test(p.name || "") && !NOT.test(p.name || ""));
  async function look() {
    if (looking) { again = true; return; } looking = true;
    try { do { again = false;
      if (cur && !ports(midi.outputs).some(p => p.id === cur.out.id)) { const c = cur; cur = null; c.inp.onmidimessage = null; c.link.close(); down(); }
      if (cur) continue;
      let why = null, mute = [];
      for (const out of ports(midi.outputs)) {
        const like = m => ports(m).filter(p => p.name === out.name), inp = like(midi.inputs)[like(midi.outputs).indexOf(out)] || ports(midi.inputs)[0]; if (!inp) continue;   /* (two of one name: each its own) */
        const link = new Link(d => out.send(d)), fm = new FM1(link); inp.onmidimessage = e => link.heard(e.data);
        try {
          await out.open?.(); await inp.open?.(); const info = await fm.info().catch(() => fm.info());
          if (info.proto < 2) { why = "This FM-1 has an older SLOOP 3 (" + info.ver + "). Update it, then plug it in again."; throw 0; }
          cur = { out, inp, link }; why = null; up({ fm, info }); break;
        } catch { inp.onmidimessage = null; link.close(); mute.push(out.id); why ||= "An FM-1 is plugged in, but it does not answer. It needs SLOOP 3 or Fruity Sloops."; }
      }
      if (why !== told) { told = why; if (why || !cur) other(why); }
      if (why) { clearTimeout(later); later = setTimeout(async () => { for (const id of mute) await window.fsNative?.afresh?.(id); look(); }, 3000); }          /* (still starting, perhaps: asked again) */
    } while (again); } finally { looking = false; }
  }
  midi.onstatechange = look; await look(); return look;
}
