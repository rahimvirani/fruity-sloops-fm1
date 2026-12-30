// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops (2026-12-30): the web site, as one folder for GitHub Pages: the installer, demo/ (the FM-1 in the browser,
// with the phone app beside it), editor.html and cheat.html.   node tools/site.mjs [DIR]     (after fw/build.sh and tools/dev/setup.sh)
// It makes files only. .github/workflows/pages.yml puts them on line, by hand, once web/brand.json says "released": true.
import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
const root = fileURLToPath(new URL("../", import.meta.url)), dir = path.resolve(process.argv[2] || path.join(root, "build/site")), brand = JSON.parse(await readFile(root + "web/brand.json"));
await rm(path.join(dir, "demo"), { recursive: true, force: true }); await mkdir(dir, { recursive: true });
execFileSync(process.execPath, [root + "tools/dev/serve.mjs", "--out", path.join(dir, "demo")], { stdio: "inherit" });
await copyFile(root + "build/fw/installer-fm1.html", path.join(dir, "index.html"));
await copyFile(root + "web/editor.html", path.join(dir, "editor.html"));
await writeFile(path.join(dir, "cheat.html"), (await readFile(root + "web/cheat.html", "utf8")).replaceAll("__NAME__", brand.name).replaceAll("__SITE__", brand.site).replaceAll("__MARK__", (await readFile(root + "web/mark.png")).toString("base64")));
await writeFile(path.join(dir, ".nojekyll"), "");
console.log(`${dir}: ${brand.name} ${brand.version}, ${brand.released ? "released" : "a test build, not to be put on line"}`);
