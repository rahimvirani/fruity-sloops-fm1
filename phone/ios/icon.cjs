// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops: icon.svg as the PNGs that Xcode and Android want.   node phone/ios/icon.cjs
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const svg = fs.readFileSync(path.join(__dirname, 'icon.svg'), 'utf8'), bare = svg.replace(/<rect .*?\/>/, ''), droid = '../android/src/main/res/drawable-xxxhdpi/';
/* Android draws the back itself, and cuts the front to a circle or a square: only its middle (66 of 108) is always seen */
const front = more => `<div style="width:432px;height:432px;display:grid;place-items:center;overflow:hidden">${bare.replace('width="1024" height="1024"', `width="288" height="288" style="${more}"`)}</div>`;
(async () => { const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1024, height: 1024 } });
  const shot = async (html, size, to) => { await p.setViewportSize({ width: size, height: size }); await p.setContent('<style>body{margin:0;background:transparent}svg{display:block}</style>' + html); await p.screenshot({ path: path.join(__dirname, to), omitBackground: true }); };
  await shot(svg, 1024, 'FruitySloops/Assets.xcassets/AppIcon.appiconset/icon.png');
  await shot(front(''), 432, droid + 'icon_front.png');
  await shot(front('filter:brightness(0) invert(1)').replace(/<ellipse .*?\/>/g, ''), 432, droid + 'icon_one.png');      /* (its shape alone: Android 13 colours it to the wallpaper) */
  await b.close(); })();
