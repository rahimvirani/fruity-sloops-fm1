/* The Mac build's test (.github/workflows/ios.yml): typed into the iPhone app's page by its DEBUG build, FS_RUN: exports the
 * project put in its files in all five ways, as a person would, and leaves how long it took in Export/took.txt */
(async () => { const say = t => fsNative.store.write("Export/took.txt", new TextEncoder().encode(t + "\n"));
  try {
  const wait = ms => new Promise(r => setTimeout(r, ms)), key = async t => { for (;;) { const b = [...document.querySelectorAll("button")].find(b => b.textContent.includes(t) && !b.disabled); if (b) return b; await wait(50); } };
  const worker = await new Promise(r => { try { const w = new Worker(new URL("render-worker.js", location.href), { type: "module" }); w.onmessage = () => r("yes"); w.onerror = () => r("no"); setTimeout(() => r("no answer"), 3000); } catch (e) { r("no: " + e); } });
  (await key("Export")).click(); (await key("Make the WAV")).click(); let t = performance.now(); while (!document.querySelector(".wavs")) await wait(20); const song = performance.now() - t;
  (await key("Stems")).click(); (await key("Make 5 stems")).click(); t = performance.now(); while (document.querySelectorAll(".wavs li").length < 6) await wait(20); const stems = performance.now() - t;
  (await key("MIDI")).click(); (await key("Make the MIDI file")).click(); while (!document.querySelector('[aria-label="Acid night MIDI"]')) await wait(20);
  (await key("FL Studio")).click(); (await key("Make the zip")).click(); t = performance.now(); while (!document.querySelector('[aria-label="Acid night for FL Studio"]')) await wait(20); const fl = performance.now() - t;
  (await key("FL Studio Mobile")).click(); (await key("Make the project")).click(); while (!document.querySelector('[aria-label="Acid night for FL Studio Mobile"]')) await wait(20);
  await say(`song ${Math.round(song)} ms, 5 stems ${Math.round(stems)} ms, zip ${Math.round(fl)} ms, workers: ${worker}`);
  } catch (e) { await say("FAILED: " + e); }
})();
