// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops: the version one place says (web/brand.json) is the firmware's and the app's, and what the app says of an older
// or newer FM-1.   node tools/dev/version-test.mjs
import { readFileSync } from "node:fs";
import { VERSION, SITE, advice } from "../../phone/www/version.js";
let fails = 0; const check = (c, w) => { console.log((c ? "ok   " : "FAIL ") + w); if (!c) fails++; };
const at = p => readFileSync(new URL("../../" + p, import.meta.url), "utf8"), brand = JSON.parse(at("web/brand.json")), fw = at("fw/main.c");
check(VERSION === brand.version && fw.includes(`#define FRUITY "${VERSION}"`), "one version everywhere: " + VERSION);
const gradle = at("phone/android/build.gradle.kts"), xcode = at("phone/ios/FruitySloops.xcodeproj/project.pbxproj"), all = [...xcode.matchAll(/(?:MARKETING|CURRENT_PROJECT)_VERSION = ([^;]+);/g)];
check(/^[1-9]\d*$/.test(VERSION), "a whole number"); check(gradle.includes(`versionCode = ${VERSION}; versionName = "${VERSION}"`) && all.length === 4 && all.every(m => m[1] === VERSION), "the Android and iPhone apps' too");
check(brand.base === "SLOOP " + /#define VERSION "([^"]+)"/.exec(fw)[1], "made from " + brand.base); check(brand.site.includes(SITE), "one address: " + SITE);
const says = (on, app) => advice(on, app)?.title; check(says("1", "2") === "Update your FM-1" && says("9", "10") === "Update your FM-1" && says("10", "9") === "Update this app", "an older FM-1, an older app: said (9 is before 10)");
check(!says("7", "7") && !says(null, "7") && !says("what", "7"), "the same, SLOOP's own firmware, an unknown one: nothing said");
console.log("version: " + fails + " failed"); process.exit(fails ? 1 : 0);
