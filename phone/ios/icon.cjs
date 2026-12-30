// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops: icon.svg as the PNG Xcode wants.   node phone/ios/icon.cjs
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
(async () => { const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1024, height: 1024 } });
  await p.setContent('<style>body{margin:0}svg{display:block}</style>' + fs.readFileSync(path.join(__dirname, 'icon.svg'), 'utf8'));
  await p.screenshot({ path: path.join(__dirname, 'FruitySloops/Assets.xcassets/AppIcon.appiconset/icon.png') }); await b.close(); })();
