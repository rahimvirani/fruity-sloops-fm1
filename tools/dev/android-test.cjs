// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops (2026-12-30): the Android app itself (phone/android), on an Android emulator or a phone in USB debugging,
// against the emulated FM-1: its bytes go through Android's own MIDI (tools/dev/android-fm1 is the plug). Used as a person
// would, by touch where Android's own screens are, with pictures (build/android).
//   (cd phone/android && ./gradlew assembleDebug); node tools/dev/android-test.cjs       (FM1_SLOW, FM1_CHIP: pace.cjs)
const { isMainThread, Worker, workerData, parentPort } = require('worker_threads'), path = require('path'), fs = require('fs'), net = require('net'), root = path.resolve(__dirname, '../..');
if (!isMainThread) return void (async () => {
  /* the emulated FM-1, at the speed of time, on a TCP port */
  const { start } = await import('./fm1-run.mjs'), { joiner } = await import('../../phone/www/native.js'), F = await start(workerData), { x, run } = F; x.fm1_usb_plug(); run(6000); let to = null;
  const s = net.createServer(c => { to = c; c.setNoDelay(true); const whole = joiner(b => { const p = x.fm1_alloc(b.length); new Uint8Array(x.memory.buffer, p, b.length).set(b); x.fm1_usb_send(p, b.length); }); c.on('data', whole); c.on('error', () => {}); c.on('close', () => { if (to === c) to = null; }); });
  s.listen(8643, '127.0.0.1', () => parentPort.postMessage('ready')); let t0 = Date.now() - x.fm1_ms();
  parentPort.on('message', ([e, n]) => F.turn(e, n));
  for (;;) { if (x.fm1_ms() < Date.now() - t0) run(6); else await new Promise(r => setTimeout(r, 2)); if (Date.now() - t0 - x.fm1_ms() > 500) t0 = Date.now() - x.fm1_ms();
    const k = x.fm1_usb_take(); if (k) { const d = new Uint8Array(x.memory.buffer, x.fm1_usb_out(), k).slice(), v = new DataView(d.buffer); for (let i = 0; i < k; ) { const n = v.getUint32(i, true); to?.write(d.subarray(i + 4, i + 4 + n)); i += 4 + n; } } await new Promise(setImmediate); }
})();
const { _android } = require('playwright'), { execFileSync } = require('child_process'), pace = require('./pace.cjs');
const OUT = path.join(root, 'build/android'), APP = 'io.github.rahimvirani.fruitysloops', FM1 = APP + '.fm1', LONG = pace.patience(20000); fs.mkdirSync(OUT, { recursive: true });
const ADB = process.env.ADB || (process.env.ANDROID_HOME ? process.env.ANDROID_HOME + '/platform-tools/adb' : 'adb'), adb = (...a) => execFileSync(ADB, a, { maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] }), sh = c => adb('shell', c).toString();
/* the cable: the tests' FM-1 plugged in or not (or loose: in and out so many times at once), told to Android as USB tells it, which it hides from apps unless allowed */
const cable = (on, loose = 0) => sh(`am start-foreground-service -n ${FM1}/.Cable --ez in ${!!on} --ei loose ${loose}`);
const q = s => "'" + s.replace(/'/g, "'\\''") + "'", wait = ms => new Promise(r => setTimeout(r, ms * pace.SLOW)), SONG = path.join(__dirname, 'song.s3p');
let fails = 0; const check = (c, w) => { console.log((c ? 'ok   ' : 'FAIL ') + w); if (!c) fails++; };
const until = async (f, ms = LONG) => { const end = Date.now() + ms; let e; do { try { const r = await f(); if (r) return r; } catch (x) { e = x; } await wait(300); } while (Date.now() < end); return e ? Promise.reject(e) : null; };
/* the library's files, as they are on the phone (a debug build lets the computer see them) */
const files = () => sh(`run-as ${APP} find files/library -type f`).split('\n').map(s => s.trim().replace('files/library/', '')).filter(s => s && s[0] !== '.'), file = p => adb('exec-out', `run-as ${APP} cat ${q('files/library/' + p)}`);
/* Android's own screens: what is on them, and a finger on it */
const seen = () => { sh('uiautomator dump /data/local/tmp/ui.xml'); return [...adb('exec-out', 'cat /data/local/tmp/ui.xml').toString().matchAll(/<node [^>]*>/g)].map(([n]) => { const at = k => (n.match(new RegExp(' ' + k + '="([^"]*)"')) || [])[1] || '', b = at('bounds').match(/\d+/g) || [0, 0, 0, 0]; return { text: at('text') || at('content-desc'), pkg: at('package'), x: (+b[0] + +b[2]) >> 1, y: (+b[1] + +b[3]) >> 1 }; }); };
const touch = async (re, ms) => { const n = await until(() => seen().find(n => re.test(n.text)), ms); if (!n) throw new Error('Not on the screen: ' + re + ', but: ' + [...new Set(seen().map(n => n.text).filter(Boolean))].join(', ')); sh(`input tap ${n.x} ${n.y}`); return n; };
const pic = n => fs.writeFileSync(path.join(OUT, n + '.png'), adb('exec-out', 'screencap -p')), top = () => sh('dumpsys activity activities | grep -m1 -E "topResumedActivity|mResumedActivity"'), back = async () => { sh('input keyevent BACK'); await wait(500); };

(async () => { for (const [chip, name] of [[0, 'older chip'], [1, 'newer chip']].filter(([, n]) => pace.wanted(n))) {
  const fm = new Worker(__filename, { workerData: { chip, fw: path.join(root, 'build/fw/fw.area') } }); fm.on('error', e => check(false, name + ': the FM-1: ' + e)); await new Promise(r => fm.once('message', r)); const turn = (e, n) => fm.postMessage([e, n]);
  let device = null; try {
    adb('reverse', 'tcp:8643', 'tcp:8643'); for (const p of [APP, FM1]) try { adb('uninstall', p); } catch {} sh('settings put global hidden_api_policy 1'); sh('rm -rf "/sdcard/Download/Fruity Sloops" /sdcard/Download/Acid*');
    adb('install', path.join(root, 'tools/dev/android-fm1/build/outputs/apk/debug/fm1-debug.apk')); cable(false); await wait(1500); adb('install', '-r', path.join(root, 'phone/android/build/outputs/apk/debug/FruitySloops-debug.apk')); sh(`am start -W -n ${APP}/.MainActivity`);
    [device] = await _android.devices(); device.setDefaultTimeout(LONG); const errors = [];
    let app; const open = async () => { app = await (await device.webView({ pkg: APP }, { timeout: LONG })).page(); app.setDefaultTimeout(LONG); app.on('pageerror', e => errors.push(String(e))); app.on('console', m => m.type() === 'error' && errors.push(m.text() + ' ' + (m.location().url || ''))); }; await open();
    /* away from the page and back: joined to it, Playwright keeps it visible and Chromium keeps the screen on, whatever the app wants */
    const alone = async f => { await device.close(); await wait(1500); try { return await f(); } finally { [device] = await _android.devices(); device.setDefaultTimeout(LONG); await open(); } }, lit = () => /KEEP_SCREEN_ON/.test(sh(`dumpsys window windows | grep -A30 "${APP}/"`));
    const btn = (t, o = {}) => app.getByRole('button', { name: t, ...o }), hint = t => app.waitForFunction(t => document.querySelector('.hint').textContent.includes(t), t, { timeout: LONG }), dialog = t => app.locator('dialog').getByRole('button', { name: t }).click();
    await app.getByText('No FM-1 connected').waitFor(); await wait(1000); pic(chip + '-1-alone'); check(true, name + ': it starts: ' + (await app.evaluate(() => navigator.userAgent.match(/Chrome\/[\d.]+/)[0])));
    const box = await app.evaluate(() => [innerWidth, innerHeight, document.documentElement.scrollWidth]); check(box[2] <= box[0], name + ': it fits: ' + box.slice(0, 2).join(' x '));

    /* plugged in */
    cable(true); await app.getByText(/On the FM.1 now/).waitFor(); await hint('Its project and sounds are backed up'); await wait(500); pic(chip + '-2-backed-up');
    check(await app.locator('.card.now h2').textContent() === 'Song 1' && files().filter(p => /^Projects\/Song 1\/[\d-]+ [\d.]+ [0-9a-f]{8}\.s3p$/.test(p)).length === 1, name + ': plugged in, backed up by itself: ' + files().join(', '));
    check(await alone(lit), name + ': the screen stays on meanwhile');
    await app.locator('.item').first().click(); await btn('Rename').click(); await app.locator('dialog input').fill('Night/shift'); await dialog('Rename'); await app.locator('.card h2', { hasText: 'Night shift' }).waitFor(); check(files().every(p => !p.startsWith('Projects/Song 1/')) && files().some(p => p.startsWith('Projects/Night shift/')), name + ': renamed, its folder too');
    turn(0, 9); await wait(3000);   /* (its SELECT knob: the tempo) */
    await btn('Projects', { exact: true }).last().click(); await btn('Back up now').click(); await app.waitForTimeout(400); await hint('Its project and sounds are backed up'); await app.locator('.item').first().click(); await app.locator('.ver').nth(1).waitFor();
    await app.locator('.ver').nth(1).click(); await btn('Open on the FM-1').click(); await dialog('Open'); await hint('Night shift is on the FM-1'); check(await app.locator('.ver').nth(1).getByText('On the FM-1').count() === 1, name + ': an older backup opened on the FM-1');

    /* a file from the phone, chosen in Android's own screen */
    adb('push', SONG, '/sdcard/Download/Acid night.s3p'); sh('am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d "file:///sdcard/Download/Acid%20night.s3p"'); await btn('Projects', { exact: true }).last().click(); await btn('Add file').click(); await wait(1500); pic(chip + '-3-files');
    if (!seen().some(n => /^Acid night/.test(n.text))) { await touch(/^Show roots$/); await wait(700); await touch(/^Downloads$/); await wait(700); } await touch(/^Acid night/); await hint('Added Acid night'); check(true, name + ': a file added from Downloads');

    /* the five exports; the WAV the same to the last byte as the tests' own */
    await app.locator('.item', { hasText: 'Acid night' }).click(); await btn('Export song').click(); let t = Date.now(); await btn('Make the WAV').click(); await hint('The song is ready'); const took = Date.now() - t; await wait(500); pic(chip + '-4-song');
    const r = await import('../../phone/www/render.js'), own = Buffer.from((await r.render(await WebAssembly.compile(fs.readFileSync(path.join(root, 'phone/www/sloop.wasm'))), { project: new Uint8Array(fs.readFileSync(SONG)) })).data), wav = file('Export/Acid night/Acid night.wav');
    check(wav.length > 1e6 && Buffer.compare(wav.subarray(44), own) === 0, name + ': the song, the one the tests make: ' + (wav.length / 1e6).toFixed(1) + ' MB in ' + took + ' ms');
    await app.getByRole('radio', { name: 'Stems' }).click(); await btn(/^Make \d stems/).click(); await hint('stems are ready'); await app.getByRole('radio', { name: 'MIDI' }).click(); await btn('Make the MIDI file').click(); await hint('The MIDI file is ready'); await app.getByRole('radio', { name: 'FL Studio' }).click(); await btn('Make the zip').click(); await hint('The zip is ready'); await app.getByRole('radio', { name: 'FL Studio Mobile' }).click(); await btn('Make the project').click(); await hint('The project is ready');
    const ex = files().filter(p => p.startsWith('Export/')), flm = file(ex.find(p => p.endsWith('/Acid night.zip'))); check(flm.includes('Acid night.flm') && flm.includes('My Samples/Acid night/5 '), name + ': the project for FL Studio Mobile: ' + (flm.length / 1e6).toFixed(1) + ' MB'); fs.writeFileSync(path.join(OUT, 'fl.zip'), file(ex.find(p => p.endsWith(' BPM.zip')))); execFileSync('python3', ['-c', 'import sys,zipfile; sys.exit(zipfile.ZipFile(sys.argv[1]).testzip() is not None)', path.join(OUT, 'fl.zip')]);
    check(ex.filter(p => /stems\/.*\.wav$/.test(p)).length === 5 && ex.some(p => p.endsWith('.mid')), name + ': five stems, a MIDI file and a whole zip: ' + ex.length + ' files');
    const card = n => app.getByRole('region', { name: n, exact: true }); await card('Acid night').getByRole('button', { name: /^Play / }).click(); await card('Acid night').getByRole('button', { name: /^Stop / }).waitFor(); await wait(1500); check(await card('Acid night').getByRole('button', { name: /^Stop / }).count() === 1 && await app.locator('.hint.bad').count() === 0, name + ': it plays here'); await card('Acid night').getByRole('button', { name: /^Stop / }).click();

    /* the share sheet, and Save to Downloads in it: one file, then several */
    for (const [n, l] of [['Acid night', 1], ['Acid night stems', 5]]) { await card(n).getByRole('button', { name: 'Save or share' }).click(); await until(() => seen().some(n => /^Downloads$/.test(n.text))); pic(chip + '-5-share-' + l); await touch(/^Downloads$/);
      const saved = await until(() => { const s = sh('ls "/sdcard/Download/Fruity Sloops" 2>/dev/null').split('\n').filter(s => /\.wav\s*$/.test(s)); return s.length === (l === 1 ? 1 : 6) && s; }); check(!!saved, name + ': ' + l + ' saved to Downloads: ' + (saved || []).map(s => s.trim()).join(', ')); await wait(1000); }
    check(Buffer.compare(adb('exec-out', 'cat "/sdcard/Download/Fruity Sloops/Acid night.wav"'), wav) === 0, name + ': whole');

    /* back: a question, a screen, the first screen, out; and in again as it was */
    await btn('Projects', { exact: true }).last().click(); await app.locator('.item').first().click(); await btn('Delete').click(); await app.locator('dialog').waitFor(); await back(); check(await app.locator('dialog').count() === 0 && await btn('Rename').count() === 1, name + ': back leaves a question, and does nothing'); await back(); check(await btn('Add file').count() === 1, name + ': then the screen');
    await btn('Sounds').click(); await back(); check(await btn('Add file').count() === 1, name + ': from another screen, to Projects'); await back(); check(!top().includes(APP + '/'), name + ': then out of the app'); await app.evaluate(() => { window.same = 1; }); sh(`am start -W -n ${APP}/.MainActivity`); check(await app.evaluate(() => window.same) === 1, name + ': in again, as it was');

    /* its files in Android's Files app: there, renamed, and the app knows */
    sh(`am start -W -a android.intent.action.VIEW -t vnd.android.document/root -d content://${APP}.library/root/library`); await touch(/^Projects$/); await until(() => seen().some(n => n.text === 'Acid night')); pic(chip + '-6-files-app'); check(seen().some(n => n.text === 'Night shift'), name + ': the projects are in the Files app');
    sh(`am start -W -n ${APP}/.MainActivity`); sh(`run-as ${APP} mv ${q('files/library/Projects/Acid night')} ${q('files/library/Projects/Acid dawn')}`); 
    await alone(async () => { sh('input keyevent HOME'); await wait(1500); sh(`am start -W -n ${APP}/.MainActivity`); await wait(2500); });
    check(await app.evaluate(() => window.same) === 1 && await app.locator('.item', { hasText: 'Acid dawn' }).count() === 1, name + ': a folder renamed by hand is a project renamed');

    /* the microphone: asked for by Android, once */
    await btn('Sounds').click(); await btn(/^Record/).first().click(); await wait(500); await btn('Start recording').click(); await touch(/^(While using the app|Only this time)$/); await wait(2500); pic(chip + '-7-record'); check(await app.locator('.hint.bad').count() === 0 && /0:0[1-9]/.test(await app.locator('.lcd.big').textContent()), name + ': the microphone records: ' + await app.locator('.lcd.big').textContent()); await back(); await btn('Projects', { exact: true }).last().click();

    /* unplugged, plugged in again, then closed and opened */
    cable(false); await app.getByText('No FM-1 connected').waitFor(); check(!await alone(lit), name + ': unplugged: it says so, and the screen may go off');
    cable(true); await app.getByText(/On the FM.1 now/).waitFor(); check(true, name + ': plugged in again, found');
    /* a loose cable: it comes and goes faster than it is opened */
    await app.evaluate(() => { window.same = 2; }); sh('logcat -c'); for (let i = 0; i < 8; i++) { cable(false, 5); cable(true); } cable(false, 20); await wait(2500); const gone = (sh('logcat -d -s FruityMidi:*').match(/cannot be opened:|has no ports yet/g) || []).length; check(await app.evaluate(() => window.same) === 2 && await app.getByText('No FM-1 connected').count() === 1, name + ': a loose cable: the app goes on (gone before it was opened: ' + gone + ' times)'); cable(true); await app.getByText(/On the FM.1 now/).waitFor(); check(true, name + ': then plugged in well: found');
    /* (several times: the FM-1 may be found before, while or after the page asks) */
    for (let i = 0; i < 12; i++) { await alone(async () => { sh(`am force-stop ${APP}`); await wait(500); sh(`am start -W -n ${APP}/.MainActivity`); await wait(1500); }); await app.getByText(/On the FM.1 now/).waitFor(); } await hint('Its project and sounds are backed up'); check(await app.locator('.item').count() === 2, name + ': closed and opened twelve times: its projects, and the FM-1 plugged in already'); pic(chip + '-8-again');
    check(!errors.length, name + ': no error in the page ' + errors.slice(0, 3).join(' | '));
  } catch (e) { check(false, name + ': ' + String(e.stack || e).split('\n').slice(0, 6).join(' ')); try { pic(chip + '-failed'); console.log(sh('logcat -d -v time -s FruityFM1:* FruityMidi:* MidiService:* MidiManager:* MidiDeviceServer:* AndroidRuntime:E | tail -90')); } catch {} }
  await device?.close().catch(() => {}); await fm.terminate();
} console.log('Android app: ' + fails + ' failed'); process.exit(fails ? 1 : 0); })();
