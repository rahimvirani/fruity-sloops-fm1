// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops: one render at a time, beside the page (export.js).
import { render } from "./render.js";
onmessage = async ({ data: { mod, files, stem, loops } }) => {
  try { const r = await render(mod, files, { stem, loops, part: part => postMessage({ part }) }); postMessage({ r }, [r.data.buffer]); }
  catch (e) { postMessage({ bad: e.message || String(e) }); }
};
postMessage({ ready: true });
