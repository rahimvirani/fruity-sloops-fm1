// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops: the firmware this app goes with (web/brand.json's version; the build checks). The app asks nothing of the
// internet: it knows of a newer firmware when it is itself the newer one.
export const VERSION = "1.0-beta.1", SITE = "rahimvirani.github.io/fruity-sloops-fm1";
/* 1.2, 1.2.3, 1.2-beta.3: a beta comes before its release. Below 0: a is older than b */
export function compare(a, b) {
  const n = v => { const [r, p] = v.split("-"), l = r.split(".").map(Number); while (l.length < 3) l.push(0); return [...l, p ? parseInt(p.split(".")[1]) || 0 : 1e9]; };
  const x = n(a), y = n(b); for (let i = 0; i < 4; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0;
}
/* what to say of an FM-1's firmware (null: SLOOP 3's own), or nothing */
export function advice(on, app = VERSION) {
  const c = on ? compare(on, app) : 0;
  return c < 0 ? { title: "Update your FM-1", text: `Fruity Sloops ${app} is out, and your FM-1 has ${on}. On a computer with Chrome or Edge, open ${SITE}. Your project and sounds stay on the FM-1.` }
    : c > 0 ? { title: "Update this app", text: `Your FM-1 has Fruity Sloops ${on}, and this app was made for ${app}. Backups still work, but an export may not sound the same.` } : null;
}
