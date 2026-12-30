// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops (2026-12-29): the browser FM-1 and SLOOP's web editor side by side in Chromium, once for each flash
// chip: the editor finds the FM-1, plays it, saves, and the save is there after a restart.   node tools/dev/web-test.cjs
const { chromium } = require('playwright'), pace = require('./pace.cjs');
const path = require('path'), fs = require('fs'), OUT = path.resolve(__dirname, '../../build/emu'); fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const check = (c, w) => { console.log((c ? 'ok   ' : 'FAIL ') + w); if (!c) fails++; };
(async () => {
  const { serve } = await import('./serve.mjs'); const s = await serve(0), url = 'http://localhost:' + s.address().port;
  const br = await chromium.launch({ args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
  await pace.each([[0, 'older chip'], [1, 'newer chip']].filter(([, n]) => pace.wanted(n)), async ([chip, name]) => { try {
    const cx = await br.newContext({ viewport: { width: 1200, height: 900 } }), errors = []; cx.setDefaultTimeout(pace.patience(30000));
    const fm = await cx.newPage(), ed = await cx.newPage(); for (const p of [fm, ed]) p.on('pageerror', e => errors.push(String(e)));
    const up = () => fm.waitForFunction(() => window.FM1 && (window.FM1.error || (window.FM1.usb && window.FM1.ms > 5000)), null, { timeout: pace.patience(60000) });
    await fm.goto(url + '/?chip=' + chip); await up();
    check(!(await fm.evaluate(() => FM1.error)), name + ': the FM-1 starts in the browser');
    const link = async () => { await ed.goto(url + '/editor'); await ed.click('#con'); await ed.waitForFunction(() => typeof info !== 'undefined' && !!info, null, { timeout: pace.patience(30000) }); await ed.waitForTimeout(2000 * pace.SLOW); };
    await link(); check(await ed.evaluate(() => info.proto === 2), name + ': the web editor finds it');
    await ed.evaluate(() => act(13, 1333 & 255, 1333 >> 8, 255)); await ed.waitForTimeout(1500 * pace.SLOW);
    check(await ed.evaluate(async () => { const d = await retryBusy(() => fileRead(2, 0), 80); await fileWrite(0, 0, d); const b = await retryBusy(() => fileRead(0, 0), 80); return d.length > 100 && d.length === b.length && d.every((x, i) => x === b[i]); }), name + ': the project saved from the editor, read back the same');
    check(await fm.waitForFunction(() => FM1.kept > 1, null, { timeout: pace.patience(15000) }).then(() => 1, () => 0), name + ': kept in the browser');
    await fm.evaluate(() => { FM1.peak = 0; }); await ed.evaluate(() => act(5, 1)); await fm.waitForTimeout(2500 * pace.SLOW);
    const r = await fm.evaluate(() => ({ peak: FM1.peak, speed: FM1.speed, late: FM1.late })); check(r.peak > 0.02, name + ': PLAY from the editor sounds (peak ' + r.peak.toFixed(2) + ')');
    console.log('     ' + name + ': speed here ' + (r.speed * 100).toFixed(0) + '% of real time (two FM-1s at once), late sound blocks ' + r.late);
    await fm.screenshot({ path: OUT + '/browser-' + chip + '.png' }); await ed.screenshot({ path: OUT + '/editor-' + chip + '.png' });
    await fm.reload(); await up(); await link(); await ed.evaluate(() => act(16, 255)); await ed.waitForTimeout(800 * pace.SLOW);
    const bpm = await ed.evaluate(() => LV && LV.bpm); check(Math.abs(bpm - 133.3) < 0.06, name + ': the save there after a restart (tempo ' + bpm + ')');
    check(!errors.length, name + ': no error in the pages ' + errors.slice(0, 3).join(' | ')); await cx.close();
  } catch (e) { check(false, name + ': ' + String(e).split('\n')[0]); } }, pace.WINDOWS);
  await br.close(); s.close(); console.log('browser test: ' + fails + ' failed'); process.exit(fails ? 1 : 0);
})();
