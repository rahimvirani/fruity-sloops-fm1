// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops: sound into the app: a file read, or an input recorded (the phone's microphone, or the FM-1 itself, which is
// a USB sound input too). Always one channel at 22.05 kHz, as the FM-1's slots hold it.
import { RATE, wav } from "./samples.js";
export const LONGEST = 60;                                 /* seconds recorded at once */
const FILE = 600;                                          /* seconds of a file kept */
export const isSound = f => /^(audio|video)\//.test(f.type) || /\.(wav|aiff?|mp3|m4a|aac|flac|ogg|opus|caf|mp4|mov)$/i.test(f.name);
export async function decode(bytes) {
  const C = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext, b = await new C(1, 1, RATE).decodeAudioData(bytes).catch(() => { throw new Error("This sound file cannot be read here"); });
  const n = Math.min(b.length, FILE * RATE), x = new Float32Array(n); if (!n) throw new Error("There is no sound in it");
  for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) x[i] += d[i] / b.numberOfChannels; } return x;
}
/* the inputs there are: [{ id, name }], their names only once one has been allowed */
export async function inputs() { try { return (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === "audioinput" && d.deviceId && d.label && d.deviceId !== "default" && d.deviceId !== "communications").map(d => ({ id: d.deviceId, name: d.label })); } catch { return []; } }
const TAP = "registerProcessor('fs-tap',class extends AudioWorkletProcessor{process(i){const c=i[0];if(c.length){const o=c[0].slice();for(let k=1;k<c.length;k++)for(let n=0;n<o.length;n++)o[n]+=c[k][n];if(c.length>1)for(let n=0;n<o.length;n++)o[n]/=c.length;this.port.postMessage(o,[o.buffer])}return true}})";
/* to be called from a tap. level(peak, seconds) as it goes; done() when it stops by itself. -> { stop(): the sound } */
export async function record({ id = null, level = () => {}, done = () => {} }) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("This browser cannot record. Add a sound file instead");
  const C = globalThis.AudioContext || globalThis.webkitAudioContext, ac = new C(), l = []; let n = 0, st = null, over = false; ac.resume?.();
  const end = () => { over = true; st?.getTracks().forEach(t => { t.onended = null; t.stop(); }); ac.close().catch(() => {}); };
  try {
    st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, ...(id && { deviceId: { exact: id } }) } }); await ac.resume();
    const take = d => { if (over) return; l.push(d); n += d.length; let p = 0; for (const v of d) { const a = Math.abs(v); if (a > p) p = a; } level(p, n / ac.sampleRate); if (n > LONGEST * ac.sampleRate) { over = true; done(); } };
    let tap = null; const url = URL.createObjectURL(new Blob([TAP], { type: "text/javascript" }));
    try { await ac.audioWorklet.addModule(url); tap = new AudioWorkletNode(ac, "fs-tap"); tap.port.onmessage = e => take(e.data); }
    catch { tap = ac.createScriptProcessor(4096, 1, 1); tap.onaudioprocess = e => take(e.inputBuffer.getChannelData(0).slice()); } finally { URL.revokeObjectURL(url); }
    const quiet = ac.createGain(); quiet.gain.value = 0; ac.createMediaStreamSource(st).connect(tap); tap.connect(quiet); quiet.connect(ac.destination); st.getTracks()[0].onended = () => { if (!over) { over = true; done(); } };
  } catch (e) { end(); throw e.name === "NotAllowedError" || e.name === "SecurityError" ? new Error(globalThis.fsNative ? "The microphone is off for this app. Turn it on in Settings, Fruity Sloops" : "The microphone is not allowed for this page. Allow it in the browser's site settings") : e.name === "NotFoundError" ? new Error("No microphone was found") : e; }
  return { from: st.getAudioTracks()[0].label, stop: async () => { const rate = ac.sampleRate; end(); if (n < rate / 50) throw new Error("Nothing was recorded"); const x = new Float32Array(n); let at = 0; for (const d of l) { x.set(d, at); at += d.length; } return decode(wav(x, rate).buffer); }, cancel: end };
}
