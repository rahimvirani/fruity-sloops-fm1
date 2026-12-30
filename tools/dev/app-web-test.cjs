// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops (2026-12-30): the phone app in Chromium at an iPhone 17 Pro Max's size, wired to the browser FM-1, on each
// chip: used as a person would, with pictures (build/app).   node tools/dev/app-web-test.cjs
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), OUT = path.resolve(__dirname, '../../build/app'); fs.mkdirSync(OUT, { recursive: true });
const SONG = fs.readFileSync(path.join(__dirname, 'song.s3p'));   /* (5 tracks, 8 bars, echo and reverb: made by hand on the emulated FM-1) */
const HERE = import('../../phone/www/render.js').then(async r => Buffer.from((await r.render(await WebAssembly.compile(fs.readFileSync(path.join(__dirname, '../../phone/www/sloop.wasm'))), { project: new Uint8Array(SONG) })).data));
let fails = 0; const check = (c, w) => { console.log((c ? 'ok   ' : 'FAIL ') + w); if (!c) fails++; };
/* what phone/ios does, played by this test: its files, and USB that comes in pieces, with clock in the middle, as CoreMIDI's may */
function iphone(m, q) {
  if (q.op === 'list') return [...m].map(([path, d]) => ({ path, size: Buffer.from(d, 'base64').length }));
  if (q.op === 'read') { if (!m.has(q.path)) throw new Error('No such file'); return m.get(q.path); }
  if (q.op === 'write') m.set(q.path, q.more ? Buffer.concat([Buffer.from(m.get(q.path), 'base64'), Buffer.from(q.data, 'base64')]).toString('base64') : q.data);
  if (q.op === 'share') m.shared = q.files.map(f => f.name + (m.has(f.path) ? '' : ' MISSING')); if (q.op === 'remove') m.delete(q.path);
  if (q.op === 'move') for (const [p, d] of [...m]) if (p === q.from || p.startsWith(q.from + '/')) { m.delete(p); m.set(q.to + p.slice(q.from.length), d); }
  return true;
}
function fakeShell() {
  delete window.Worker;                                    /* (and no workers: the export then runs in the page) */
  const ch = new BroadcastChannel('fm1-usb'), here = [{ id: '-7', name: 'FM-1 SLOOP 3', dir: 'in' }, { id: '9', name: 'FM-1 SLOOP 3', dir: 'out' }]; let up = false;
  ch.onmessage = ({ data }) => { if (!data.from) return; for (let i = 0; i < data.from.length; i += 48) { const p = data.from.slice(i, i + 48); if (i) p.splice(20, 0, 0xF8); window.fsNative?.midi('-7', btoa(String.fromCharCode(...p))); } };
  window.webkit = { messageHandlers: { fs: { postMessage: async q => {
    if (q.op === 'midi') { setTimeout(() => { up = true; fsNative.ports(here); }, 7000); return up ? here : []; }      /* (plugged in a while after) */
    if (q.op === 'send') { ch.postMessage({ to: Array.from(atob(q.data), c => c.charCodeAt(0)) }); return true; }
    if (q.op === 'awake') return true; return fsFiles(q); } } } };
}
(async () => {
  const { serve } = await import('./serve.mjs'); const s = await serve(0), url = 'http://localhost:' + s.address().port;
  const br = await chromium.launch({ args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
  await Promise.all([[0, 'older chip'], [1, 'newer chip'], [1, 'as the iPhone app']].map(async ([chip, name]) => { try {
    const cx = await br.newContext({ viewport: { width: 440, height: 956 }, deviceScaleFactor: 2, hasTouch: true }), errors = [];
    const fm = await cx.newPage(), app = await cx.newPage(); for (const p of [fm, app]) p.on('pageerror', e => errors.push(String(e))); app.on('console', m => m.type() === 'error' && errors.push(m.text()));
    const ios = name === 'as the iPhone app', files = new Map(); if (ios) { await app.exposeFunction('fsFiles', q => iphone(files, q)); await app.addInitScript(fakeShell); }
    const pic = n => app.screenshot({ path: OUT + '/' + n + '-' + (ios ? 'ios' : chip) + '.png' }), hint = t => app.waitForFunction(t => document.querySelector('.hint').textContent.includes(t), t, { timeout: 30000 });
    const wide = () => app.evaluate(() => { const v = document.querySelector('.view'); return v.scrollWidth <= v.clientWidth && document.documentElement.scrollWidth <= innerWidth; });
    await app.goto(url + '/app/'); await app.getByText('No FM-1 connected').waitFor(); await pic('1-alone'); check(await wide(), name + ': the first screen fits');
    await fm.goto(url + '/?chip=' + chip); await fm.waitForFunction(() => window.FM1 && (window.FM1.error || (window.FM1.usb && window.FM1.ms > 5000)), null, { timeout: 60000 });
    if (!ios) await app.getByRole('button', { name: 'Connect' }).click(); await app.getByText(/On the FM.1 now/).waitFor({ timeout: 20000 }); await app.locator('.item').first().waitFor({ timeout: 30000 }); await hint('Its project and sounds are backed up'); await pic('2-backed-up');
    check(await app.locator('.card.now h2').textContent() === 'Song 1', name + ': plugged in, backed up by itself'); check(await wide(), name + ': the library fits');
    await app.locator('.item').first().click(); await app.getByRole('button', { name: 'Rename' }).click(); await app.locator('dialog input').fill('Night shift'); await pic('3-rename'); await app.locator('dialog').getByRole('button', { name: 'Rename' }).click();
    await app.locator('.card h2', { hasText: 'Night shift' }).waitFor(); check(await app.getByRole('button', { name: 'This is on the FM-1' }).isDisabled(), name + ': renamed; it knows it is the one on the FM-1');
    /* a change on the FM-1 (its SELECT knob on the main screen: the tempo), then the older one opened again */
    await fm.evaluate(() => { for (let i = 0; i < 9; i++) setTimeout(() => FM1.turn(1, 1), i * 120); }); await fm.waitForTimeout(2500);
    await app.getByRole('button', { name: 'Projects', exact: true }).last().click(); await app.getByRole('button', { name: 'Back up now' }).click(); await app.waitForTimeout(400); await hint('Its project and sounds are backed up');
    await app.locator('.item').first().click(); const vs = app.locator('.ver'); await vs.nth(1).waitFor({ timeout: 5000 }).catch(() => {}); const n = await vs.count(); check(n === 2, name + ': a change on it is a second backup (' + n + ')');
    if (n === 2) { await vs.nth(1).click(); await pic('4-project'); check(await wide(), name + ': a project fits');
      await app.getByRole('button', { name: 'Open on the FM-1' }).click(); await pic('5-ask'); await app.locator('dialog').getByRole('button', { name: 'Open' }).click(); await hint('Night shift is on the FM-1'); await pic('6-opened');
      check(await app.locator('.ver').nth(1).getByText('On the FM-1').count() === 1, name + ': the older one opened on the FM-1'); await fm.screenshot({ path: OUT + '/fm1-' + chip + '.png' }); }
    await app.reload(); await app.locator('.item').first().waitFor(); check(await app.locator('.item strong').first().textContent() === 'Night shift', name + ': still there when the app is started again');
    await app.getByRole('button', { name: 'Sounds' }).click(); await app.waitForTimeout(500); await pic('7-sounds'); check(await wide(), name + ': the sounds fit');
    await app.getByRole('button', { name: 'Projects', exact: true }).click(); await app.locator('input[type=file]').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello there, not a project') }); await hint('not a SLOOP 3 project or backup'); check(true, name + ': a wrong file is refused, and it says why');
    /* the song, then the stems, as WAV files: a beat of notes on two tracks (the emptied FM-1 has none worth it) */
    await app.locator('input[type=file]').setInputFiles({ name: 'Acid night.s3p', mimeType: 'application/octet-stream', buffer: SONG }); await hint('Added Acid night'); await app.locator('.item', { hasText: 'Acid night' }).click(); await app.getByRole('button', { name: 'Export WAV' }).click();
    await app.getByRole('button', { name: 'Make the WAV' }).waitFor(); await app.waitForTimeout(300); await app.evaluate(() => { window.gone = 0; let t = performance.now(); (function f() { const n = performance.now(); window.gone = Math.max(window.gone, n - t); t = n; requestAnimationFrame(f); })(); });
    const got = async n => { if (ios) { await app.getByRole('button', { name: 'Save or share' }).last().click(); await app.waitForTimeout(300); return files.shared; } const [d] = await Promise.all([app.waitForEvent('download'), app.getByRole('button', { name: /^Save/ }).click()]); await d.saveAs(OUT + '/' + n + '-' + chip); return [d.suggestedFilename()]; };
    await app.getByRole('button', { name: 'Make the WAV' }).click(); await hint('The song is ready'); await pic('9-song'); const g1 = await got('song.wav'); check(g1.join() === 'Acid night.wav', name + ': the song saved: ' + g1.join(', '));
    const wav = ios ? Buffer.from(files.get('Export/Acid night/Acid night.wav'), 'base64') : fs.readFileSync(OUT + '/song.wav-' + chip); check(wav.length === wav.readUInt32LE(40) + 44 && wav.readUInt32LE(24) === 44100 && Buffer.compare(wav.subarray(44), await HERE) === 0, name + ': whole, and the one the tests make: ' + (wav.length / 1e6).toFixed(1) + ' MB');
    await app.getByRole('radio', { name: 'Stems' }).click(); await app.getByRole('checkbox', { name: '2 ' }).click(); await app.getByRole('button', { name: 'Make 4 stems' }).click(); await hint('4 stems are ready'); check(await wide(), name + ': the export fits'); await pic('10-stems'); const g2 = await got('stems.zip');
    check(ios ? g2.length === 4 && g2.every(n => /^Acid night - [1345] [A-Z ]+\.wav$/.test(n)) : g2.join() === 'Acid night stems.zip', name + ': four stems saved: ' + g2.join(', ')); check(await app.evaluate(() => window.gone) < 1500, name + ': the page goes on meanwhile (' + Math.round(await app.evaluate(() => window.gone)) + ' ms at most)');
    await app.getByRole('button', { name: /^Play / }).first().click(); await app.getByRole('button', { name: /^Stop / }).waitFor({ timeout: 5000 }); check(true, name + ': it plays here'); await app.getByRole('button', { name: /^Stop / }).click();
    if (ios) { await app.getByRole('button', { name: 'Delete' }).first().click(); await app.locator('dialog').getByRole('button', { name: 'Delete' }).click(); await hint('Deleted'); check([...files.keys()].filter(p => p.startsWith('Export/')).length === 4, name + ': an export deleted, the other kept'); }
    await app.setViewportSize({ width: 320, height: 640 }); await app.waitForTimeout(200); check(await wide(), name + ': it fits a small phone'); await pic('8-small');
    if (ios) { const l = [...files.keys()]; check(l.filter(p => /^Projects\/Night shift\/[\d-]+ [\d.]+ [0-9a-f]{8}\.s3p$/.test(p)).length === 2 && !l.some(p => p.startsWith('Projects/Song 1/')), name + ': its files, as the Files app shows them: ' + l.filter(p => p[0] !== '.').join(', ')); }
    check(!errors.length, name + ': no error in the pages ' + errors.slice(0, 3).join(' | ')); await cx.close();
  } catch (e) { check(false, name + ': ' + String(e).split('\n').slice(0, 3).join(' ')); } }));
  await br.close(); s.close(); console.log('phone app in a browser: ' + fails + ' failed'); process.exit(fails ? 1 : 0);
})();
