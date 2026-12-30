// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops (2026-12-30): the web pages' pictures, out of docs/img/fm1.png (tools/dev/pictures.mjs) and the app's icon:
// the installer's (web/inst-hero.webp, web/mark.png) and the Firmware Hub's card (docs/img/card.png).   node tools/dev/cards.cjs
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), at = f => path.join(__dirname, '../..', f);
const sheet = 'data:image/png;base64,' + fs.readFileSync(at('docs/img/fm1.png')).toString('base64'), icon = fs.readFileSync(at('phone/ios/icon.svg'), 'utf8');
/* the sheet's screens: 480 wide, at 32 + 508 n, 32 or 600 */
const screen = (c, r, w) => `<div style="width:${w}px;height:${w}px;border-radius:${w / 20}px;background:url(${sheet}) -${(32 + 508 * c) * w / 480}px -${(32 + 568 * r) * w / 480}px / ${2072 * w / 480}px auto"></div>`;
(async () => { const b = await chromium.launch(), p = await b.newPage(), go = async (w, h, html) => { await p.setViewportSize({ width: w, height: h }); await p.setContent('<style>*{box-sizing:border-box}body{margin:0;background:transparent}svg{display:block}</style>' + html); };
  await go(1000, 1000, `<div style="width:1000px;height:1000px;padding:24px;display:grid;grid-template-columns:464px 464px;gap:24px;background:#14181b">${screen(0, 0, 464)}${screen(1, 0, 464)}${screen(2, 0, 464)}${screen(3, 0, 464)}</div>`);
  const png = (await p.screenshot()).toString('base64');
  fs.writeFileSync(at('web/inst-hero.webp'), Buffer.from(await p.evaluate(async s => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); const c = document.createElement('canvas'); c.width = c.height = 1000; c.getContext('2d').drawImage(i, 0, 0); return c.toDataURL('image/webp', .86).split(',')[1]; }, png), 'base64'));
  await go(480, 480, screen(2, 0, 480).replace('border-radius:24px', 'border-radius:0')); await p.screenshot({ path: at('docs/img/card.png') });
  await go(128, 128, `<div style="width:128px;height:128px;border-radius:28px;overflow:hidden">${icon.replace('width="1024" height="1024"', 'width="128" height="128"')}</div>`); await p.screenshot({ path: at('web/mark.png'), omitBackground: true });
  await b.close(); })();
