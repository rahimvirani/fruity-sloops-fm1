// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops (2026-12-29): the firmware as built (build/fw/fw.area) on the emulated FM-1, once for each flash chip:
// it starts, answers over USB, saves, starts again with what it saved, and plays with no late sound.
//   node tools/dev/emu-test.mjs     (after tools/dev/setup.sh; pictures and logs in build/emu)
import { spawn } from "node:child_process";
import { mkdirSync, rmSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import pace from "./pace.cjs";
const root = fileURLToPath(new URL("../../", import.meta.url)), EMU = path.join(root, ".dev/fm1-emu/target/release/fm1-live");
const OUT = path.join(root, "build/emu"), LIVE = 15, TEMPO = 1333;
let fails = 0; const check = (c, w) => { console.log((c ? "ok   " : "FAIL ") + w); if (!c) fails++; };
const frame = (cmd, raw) => { const o = [0xF0, 0x7D, 0x53, 0x33, cmd]; let a = 0, n = 0; for (const b of raw) { a |= b << n; n += 8; while (n >= 7) { o.push(a & 127); a >>= 7; n -= 7; } } if (n) o.push(a & 127); return Buffer.from([...o, 0xF7]).toString("hex"); };
const unpack = h => { const o = []; let a = 0, n = 0; for (const v of h.slice(5, -1)) { a |= v << n; n += 7; if (n >= 8) { o.push(a & 255); a >>= 8; n -= 8; } } return o; };
function run(dir, chip, mode, ms, keys, usb) {
  mkdirSync(path.join(dir, "work"), { recursive: true });
  const env = { ...process.env, FM1_BENCH_KEYS: keys, FM1_USB_SEND: usb.map(([t, ...raw]) => t + ":" + frame(LIVE, raw)).join(";"), FM1_BENCH_WAV: path.join(dir, "sound.raw"), FM1_BENCH_JSON: path.join(dir, "bench.json") };
  return new Promise((ok, no) => {
    let log = ""; const p = spawn(EMU, ["--bin", path.join(root, "build/fw/fw.area"), "--mhz", "360", "--usb", "--flash-chip", chip, "--flash", path.join(dir, "flash.bin"), mode, String(ms)], { cwd: dir, env });
    p.stdout.on("data", d => log += d); p.stderr.on("data", d => log += d); p.on("error", no);
    p.on("exit", code => ok({ code, log, live: log.split("\n").filter(l => /usb in: +f0 7d 53 33 0f/.test(l)).map(l => unpack(l.split("usb in:")[1].trim().split(/\s+/).map(h => parseInt(h, 16)))) }));
  });
}
async function chip(name, id) {
  const dir = path.join(OUT, id); for (const d of [dir, dir + "-sound"]) rmSync(d, { recursive: true, force: true });
  const sound = () => run(dir + "-sound", id, "--bench", 8000, "5000:PLAY,5100:PLAY^", []), c_ = pace.JOBS >= 4 ? sound() : null;
  /* SAVE (the song), SAVE (the project), KNOB 1: as host/twin.c proj_save_keys */
  const a = await run(dir, id, "--shot", 9000, "5500:SAVE,5580:SAVE^,5760:SAVE,5840:SAVE^,6000:e2:+1", [[5200, 13, TEMPO & 255, TEMPO >> 8, 255]]);
  const b = await run(dir, id, "--shot", 6500, "5000:PLAY,5100:PLAY^", [[6000, 0]]);
  const c = await (c_ || sound());
  const j = JSON.parse(readFileSync(path.join(dir + "-sound", "bench.json"))), raw = readFileSync(path.join(dir + "-sound", "sound.raw"));
  let pk = 0; for (let i = 0; i + 1 < raw.length; i += 2) pk = Math.max(pk, Math.abs(raw.readInt16LE(i)));
  const bpm = l => l && l[2] | l[3] << 8;
  check(a.code === 0 && /Configured \{ product/.test(a.log), name + ": starts, its USB found");
  check(bpm(a.live[0]) === TEMPO, name + ": the tempo set over USB (" + bpm(a.live[0]) / 10 + ")");
  check(bpm(b.live[0]) === TEMPO, name + ": the saved tempo back after a restart (" + bpm(b.live[0]) / 10 + ")");
  check(b.live[0] && (b.live[0][1] & 1) === 1, name + ": PLAY plays");
  check(pk > 1000, name + ": it sounds (peak " + pk + " of 32767)");
  check(c.code === 0 && j.starvedHalves === 0, name + ": no late sound at 360 MHz (" + j.starvedHalves + ")");
}
await pace.each([["older chip (P25Q80)", "p25q80"], ["newer chip (UC25HQ80)", "uc25hq80"]].filter(([n]) => pace.wanted(n)), a => chip(...a));
console.log("emulator test: " + fails + " failed"); process.exit(fails ? 1 : 0);
