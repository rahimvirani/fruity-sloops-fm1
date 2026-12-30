// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops: a project file into a WAV, as the phone app makes it.   node tools/dev/wav.mjs PROJECT.s3p OUT.wav [stem: 0 to 5]
import { readFileSync, writeFileSync } from "node:fs";
import { render, level, wavHead, ALL } from "../../phone/www/render.js";
const [from, to, stem] = process.argv.slice(2), r = await render(await WebAssembly.compile(readFileSync(new URL("../../phone/www/sloop.wasm", import.meta.url))), { project: new Uint8Array(readFileSync(from)) }, { stem: stem ? +stem : ALL });
if (stem) await level([r]); writeFileSync(to, Buffer.concat([wavHead(r.data.length), r.data])); console.log(to + ": " + (r.frames / 44100).toFixed(1) + " s");
