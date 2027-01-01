// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops: the firmware this app goes with (web/brand.json's version; the build checks). The app asks nothing of the
// internet: it knows of a newer firmware when it is itself the newer one.
export const VERSION = "3", SITE = "rahimvirani.github.io/fruity-sloops-fm1";
/* (a version is one whole number, tools/bump.py) what to say of an FM-1's firmware (null: SLOOP 3's own), or nothing */
export function advice(on, app = VERSION) {
  const c = on ? on - app : 0;
  return c < 0 ? { title: "Update your FM-1", text: `Your FM-1 has Fruity Sloops ${on}, and this app was made for ${app}. On a computer with Chrome or Edge, open ${SITE}. Your project and sounds stay on the FM-1.` }
    : c > 0 ? { title: "Update this app", text: `Your FM-1 has Fruity Sloops ${on}, and this app was made for ${app}. Backups still work, but an export may not sound the same.` } : null;
}
