// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops: a song as a project of FL Studio Mobile (.flm): its tempo, and a track for each stem with its WAV from bar 1.
// It opens no FL Studio project (.flp), and its own format is not published: what is known of it is from Honeydew
// (https://github.com/daijro/honeydew, GPL-3.0-or-later, src/flm/write.rs), of which this is a small part, in JavaScript.
// The project has no sound in it, only where each WAV is: they travel in one zip, each at its place (export.js makeFLM).
const enc = new TextEncoder(), pack = (n, set) => (...l) => { const b = new Uint8Array(n * l.length), v = new DataView(b.buffer); l.forEach((x, i) => v[set](n * i, x, true)); return b; };
const i32 = pack(4, "setInt32"), i16 = pack(2, "setInt16"), f32 = pack(4, "setFloat32"), f64 = pack(8, "setFloat64"), u8 = (...l) => Uint8Array.from(l);
const join = l => { const o = new Uint8Array(l.reduce((s, b) => s + b.length, 0)); let n = 0; for (const b of l) { o.set(b, n); n += b.length; } return o; };
const part = (id, ...l) => { const b = join(l); return join([enc.encode(id), i32(b.length), b]); };                    /* a piece: its name, its length, what is in it */
const field = (n, s) => { const b = new Uint8Array(n); b.set(enc.encode(s).subarray(0, n - 1)); return b; }, text = s => { const b = enc.encode(s); return join([i32(b.length), b]); };
/* a name for a file, here and in the zip: plain letters, as the phone it goes to may take no others */
export const plain = (s, or = "Song") => s.normalize("NFKD").replace(/[^ -~]/g, "").replace(/[\\/:*?"<>|]/g, "-").replace(/\s+/g, " ").replace(/^[ .]+|[ .]+$/g, "").slice(0, 60).trim() || or;
const DB0 = .853124, BEATS = 4, NOW = d => new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19).replace("T", " ");   /* DB0: a level of 0 dB */
const CHORDS = JSON.stringify({ chords: [[0, 0], [2, 1], [4, 1], [5, 0], [7, 0], [9, 1], [11, 3], [0, 0, 4]].map(([baseNote, quality, octave = 3]) => ({ baseNote, extensions: [], octave, quality })), rootNote: 0 });
const some = () => crypto.getRandomValues(new Uint8Array(16)), gear = () => [part("RHED", i32(-1, 1, 0, -1)), part("RPRM", f32(DB0, .5, 0, 0, .5, 0))];   /* (level, pan, mute, solo, bend, pressure) */
const head = (id, row, name, hue, base) => part("CHHD", field(1024, name), i32(0), f64(row), f32(hue), f64(0, 0), i32(0, 0), some(), i32(id), text(base), text(""), text(name === base ? "" : name));
const track = (kind, flag, target, clip, name) => part("DESc", u8(kind, flag, 0, 0), i32(...target), f64(0), i32(clip, 0), field(1024, name), i32(0));

/* the longest a clip goes before it starts again: 4 beats, or twice that, or twice that... It must hold the whole WAV */
const turn = beats => { let n = BEATS; while (n < beats) n *= 2; return n; };
function stem({ name, path, hue, bars }, i) {
  const beats = bars * BEATS, folder = path.slice(0, path.lastIndexOf("/")), where = join([enc.encode("@L@\0"), enc.encode(path)]);           /* @L@: the folder of its user's own files */
  return part("CHNL", i32(0x100), enc.encode("20HC"), head(i + 1, i + 1, name, hue, "Audio Clip " + (i + 1)), part("SEND", i32(0), f32(1, 1, 1, DB0, DB0)),
    part("TRKH", track(2, 1, [-1, 0], 1, name), part("CLIP", i32(0), enc.encode("20LC"), part("CLHd", f64(beats, turn(beats), 0), i32(1), f64(beats), u8(0)), part("ZOOM", f64(0, 0, 1 / 192, 1 / 96)),
      part("CLSm", enc.encode("20LS"), part("MAIN", i32(-1), f64(-1), field(512, name), field(512, folder), u8(0), f64(0), f32(.5), u8(0, 1)), part("LINk", i32(1, -1), i16(-1), i32(-1)),
        part("STRC", u8(0), f64(1, 1), f32(.5, .5)), part("STR1", u8(0), f64(1, 0)), part("PTH1", i16(where.length), where), part("PRST", text(""), text("")), part("PRMS", f32(DB0, .5, .5, 0, 0, 0, 0, 1, 1, 1, .5))),
      part("EVN2", i16(20)))));
}
/* stems: [{ name, path: in the zip, hue: 0 to 1, bars: the WAV's length }] -> the project's bytes */
export function flm({ title, bpm, stems, at = new Date() }) {
  const day = NOW(at), rack = (kind, ...l) => part("RACK", i32(kind), enc.encode("10KR"), ...gear(), ...l);
  return join([enc.encode("10LF"),
    part("HEAD", i32(0, 0), field(256, title), f64(bpm, 0, 0, 0, 0, 0, .01, .02), some(), i32(0, 0), u8(1, 1), i32(stems.length + 1), text("4.10.19")),     /* (the version whose files these are like) */
    part("KEYB", text(CHORDS), i32(0, 0), text("Major"), i32(0), f32(.5, 0), u8(0)),
    part("META", field(256, day.replaceAll(":", "-")), f64(0), field(256, ""), field(256, title), u8(0), field(2048, ""), field(256, day)), part("TDIV", u8(4, BEATS)),
    rack(0, part("RSMP", enc.encode("10MS"), i32(0), part("PADS", u8(...Array(22).keys())))), ...stems.map(() => rack(0x100)),
    part("CHNL", i32(0), enc.encode("20HC"), head(0, 0, "MASTER", .976, "MASTER"), part("TRKH", track(1, 0, [0, 0], 0, "Level"))), ...stems.map(stem)]);
}
