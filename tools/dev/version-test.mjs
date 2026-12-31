// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops: the version one place says (web/brand.json) is the firmware's and the app's, and what the app says of an older
// or newer FM-1.   node tools/dev/version-test.mjs
import { readFileSync } from "node:fs";
import { VERSION, SITE, compare, advice } from "../../phone/www/version.js";
let fails = 0; const check = (c, w) => { console.log((c ? "ok   " : "FAIL ") + w); if (!c) fails++; };
const at = p => readFileSync(new URL("../../" + p, import.meta.url), "utf8"), brand = JSON.parse(at("web/brand.json")), fw = at("fw/main.c");
check(VERSION === brand.version && fw.includes(`#define FRUITY "${VERSION}"`), "one version everywhere: " + VERSION);
check(brand.base === "SLOOP " + /#define VERSION "([^"]+)"/.exec(fw)[1], "made from " + brand.base); check(brand.site.includes(SITE), "one address: " + SITE);
const l = ["0.9", "1.0-beta.1", "1.0-beta.2", "1.0-beta.10", "1.0", "1.0.1", "1.1-beta.1", "1.1", "2.0"];
check(l.every((a, i) => l.every((b, k) => Math.sign(compare(a, b)) === Math.sign(i - k))), "older and newer told apart");
check(advice("1.0", "1.1")?.title === "Update your FM-1" && advice("1.1", "1.0")?.title === "Update this app", "an older FM-1, an older app: said");
check(!advice("1.0", "1.0") && !advice(null, "1.0") && !advice("what", "1.0"), "the same, SLOOP's own firmware, an unknown one: nothing said");
console.log("version: " + fails + " failed"); process.exit(fails ? 1 : 0);
