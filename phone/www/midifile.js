// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops: a song's notes (render.js notes) as a MIDI file: a track each, in the FM-1's order, the synths on channels 1
// to 4 and the drums on 10, as the FM-1's own MIDI OUT. A channel each matters: FL Studio makes an instrument of each one.
import { TRACKS, DRUMS } from "./fm1.js";
const vlq = v => { const b = [v & 127]; while ((v >>>= 7)) b.unshift(v & 127 | 128); return b; }, be = (v, n) => Array.from({ length: n }, (_, i) => v >>> 8 * (n - 1 - i) & 255);
const chunk = (id, d) => [...[...id].map(c => c.charCodeAt(0)), ...be(d.length, 4), ...[].concat(d)], text = (type, s) => { const d = [...new TextEncoder().encode(s)]; return [0, 255, type, ...vlq(d.length), ...d]; };
export const channel = t => t === DRUMS ? 9 : TRACKS.indexOf(t);
/* tracks: those wanted, by their number in a project; names: [track] -> its name in the file. All end with the song's last bar */
export function midiFile({ bpm, end, per, on }, { title = "", tracks = TRACKS, names = [] } = {}) {
  const us = Math.round(6e7 / bpm), parts = [chunk("MTrk", [...text(3, title), 0, 255, 81, 3, ...be(us, 3), 0, 255, 88, 4, 4, 2, 24, 8, ...vlq(end), 255, 47, 0])];
  for (const t of TRACKS.filter(t => tracks.includes(t))) {
    const c = channel(t), ev = on.filter(n => n.t === t).flatMap(n => [[n.tick, 1, 0x90 | c, n.note, n.vel], [Math.min(end, n.tick + n.len), 0, 0x80 | c, n.note, 64]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);   /* (at the same tick, what ends first) */
    if (!ev.length) continue; const d = text(3, names[t] || "TRACK " + (TRACKS.indexOf(t) + 1)); let at = 0;
    for (const [k, , ...m] of ev) { d.push(...vlq(k - at), ...m); at = k; } d.push(...vlq(end - at), 255, 47, 0); parts.push(chunk("MTrk", d));
  }
  let n = 0; const all = [chunk("MThd", [...be(1, 2), ...be(parts.length, 2), ...be(per, 2)]), ...parts], out = new Uint8Array(all.reduce((s, p) => s + p.length, 0)); for (const p of all) { out.set(p, n); n += p.length; } return out;
}
/* what to do with the zip: FL Studio takes neither the tempo nor the places from it by itself */
export const flSteps = ({ name, bpm, bars, midi, down }) => [
  name, "", "Tempo: " + bpm + " BPM, 4/4" + (bars ? ", " + bars + (bars === 1 ? " bar" : " bars") : ""), "",
  "In FL Studio:", "1. Set the project's tempo to " + bpm + " first.",
  "2. Drag the WAV files onto the track names at the left of the Playlist: each gets a track of its own. They are all the same", "   length and start at bar 1. If they are not at the start, move them there.",
  ...(midi ? ["3. For the notes: File > Import > MIDI file, and choose " + midi + ".", "   Each of the FM-1's tracks is on its own MIDI channel; the drums are on channel 10, with General MIDI notes."] : []), "",
  "If a WAV sounds stretched, turn off its time stretching in the clip's settings: at " + bpm + " BPM it needs none.",
  ...(down > .1 ? ["The WAV files are all " + down.toFixed(1) + " dB lower than on the FM-1, so that none clips."] : []), "", "Made with Fruity Sloops, for the M-VAVE FM-1. Not made or endorsed by Image-Line.", ""].join("\r\n");
