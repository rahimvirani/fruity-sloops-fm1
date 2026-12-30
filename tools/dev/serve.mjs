// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops (2026-12-29): the dev server.   node tools/dev/serve.mjs [PORT]
//   /        the emulated FM-1, running build/fw/fw.area
//   node tools/dev/serve.mjs --out DIR   the FM-1's page, the phone app in it, its files in DIR, to put on a web host
//   /app/    the phone app (phone/www), wired to that FM-1 the same way
//   /editor  SLOOP's web editor, its Web MIDI wired to that FM-1 (tools/dev/web/midi-bridge.js)
import http from "node:http";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { readdirSync } from "node:fs";
const root = fileURLToPath(new URL("../../", import.meta.url));
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".wasm": "application/wasm", ".css": "text/css" };
const files = {
  "/": "tools/dev/web/index.html", "/emu.js": "tools/dev/web/emu.js", "/worker.js": "tools/dev/web/worker.js",
  "/audio.js": "tools/dev/web/audio.js", "/midi-bridge.js": "tools/dev/web/midi-bridge.js",
  "/jit.js": ".dev/emu-web/jit.js", "/fm1.wasm": ".dev/emu-web/fm1_web.wasm", "/fw.js": "build/fw/fw.area", "/editor": "web/editor.html",
};
for (const f of readdirSync(path.join(root, "phone/www"))) files["/app/" + (f === "index.html" ? "" : f)] = "phone/www/" + f;
export function serve(port = 0) {
  const s = http.createServer(async (q, r) => {
    const p = new URL(q.url, "http://x").pathname, f = Object.hasOwn(files, p) && files[p];
    if (!f) { r.writeHead(404).end("not here"); return; }
    try {
      let b = await readFile(path.join(root, f));
      if (p === "/fw.js") b = "export default \"" + b.toString("base64") + "\";\n";   /* (a script: some hosts serve no plain binary) */
      if (p === "/editor" || p === "/app/") b = b.toString().replace(/<head>/i, '<head><script src="/midi-bridge.js"></script>');
      r.writeHead(200, { "content-type": p === "/editor" || p === "/app/" ? TYPES[".html"] : TYPES[path.extname(p)] || TYPES[path.extname(f)] || "application/octet-stream", "cache-control": "no-store" }).end(b);
    } catch { r.writeHead(500).end(f + " is missing: sh tools/dev/setup.sh"); }
  });
  return new Promise(ok => s.listen(port, "127.0.0.1", () => ok(s)));
}
if (process.argv[2] === "--out") {
  const s = await serve(), dir = process.argv[3]; await mkdir(path.join(dir, "app"), { recursive: true });
  for (const p of Object.keys(files)) if (p !== "/editor" && p !== "/app/") {
    const r = await fetch("http://127.0.0.1:" + s.address().port + p); if (!r.ok) throw new Error(await r.text());
    await writeFile(path.join(dir, p === "/" ? "index.html" : p), Buffer.from(await r.arrayBuffer()));
  }
  s.close();
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const s = await serve(+(process.argv[2] || 8642));
  console.log("the FM-1:   http://localhost:" + s.address().port + "/\nthe editor: http://localhost:" + s.address().port + "/editor\nthe phone app: http://localhost:" + s.address().port + "/app/  (keep the FM-1's tab open beside it)");
}
