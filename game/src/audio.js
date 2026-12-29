/** Stone slide rumble, granite collision clack, and broom sweep hiss, plus a chiêng chime. Synthesized in WebAudio. No samples and no network. */

let audioCtx = null;
let noiseBuffer = null;
let slideGain = null;
let slideFilter = null;
let sweepGain = null;
let sweepFilter = null;
let started = false;

function context() {
  if (audioCtx) return audioCtx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  audioCtx = new AC();
  const seconds = 1.2;
  const rate = audioCtx.sampleRate;
  noiseBuffer = audioCtx.createBuffer(1, Math.floor(rate * seconds), rate);
  const data = noiseBuffer.getChannelData(0);
  let seed = 0x1234567;
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    data[i] = ((seed >>> 8) & 255) / 128 - 1;
  }
  slideFilter = audioCtx.createBiquadFilter();
  slideFilter.type = 'lowpass';
  slideFilter.frequency.value = 420;
  slideGain = audioCtx.createGain();
  slideGain.gain.value = 0;
  const slide = audioCtx.createBufferSource();
  slide.buffer = noiseBuffer;
  slide.loop = true;
  slide.connect(slideFilter);
  slideFilter.connect(slideGain);
  slideGain.connect(audioCtx.destination);
  slide.start();
  sweepFilter = audioCtx.createBiquadFilter();
  sweepFilter.type = 'bandpass';
  sweepFilter.frequency.value = 1800;
  sweepFilter.Q.value = 0.7;
  sweepGain = audioCtx.createGain();
  sweepGain.gain.value = 0;
  const sweep = audioCtx.createBufferSource();
  sweep.buffer = noiseBuffer;
  sweep.loop = true;
  sweep.connect(sweepFilter);
  sweepFilter.connect(sweepGain);
  sweepGain.connect(audioCtx.destination);
  sweep.start();
  return audioCtx;
}

export function unlockAudio() {
  const ctx = context();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume();
  started = true;
}

export function playStoneSlide(speed) {
  if (!started || !slideGain) return;
  const now = audioCtx.currentTime;
  const gain = Math.max(0, Math.min(0.08, (speed || 0) * 0.028));
  slideGain.gain.setTargetAtTime(gain, now, 0.08);
  slideFilter.frequency.setTargetAtTime(280 + gain * 2200, now, 0.1);
}

export function playSweepSwish(on, heat) {
  if (!started || !sweepGain) return;
  const now = audioCtx.currentTime;
  const gain = on ? 0.035 + Math.max(0, Math.min(1, heat || 0)) * 0.05 : 0;
  sweepGain.gain.setTargetAtTime(gain, now, 0.05);
}

export function playGraniteClack(power) {
  const ctx = context();
  if (!ctx || !started) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(210 + Math.min(2, power || 1) * 40, t);
  osc.frequency.exponentialRampToValueAtTime(70, t + 0.12);
  gain.gain.setValueAtTime(Math.min(0.22, 0.06 + (power || 1) * 0.05), t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.18);
  const click = ctx.createBufferSource();
  click.buffer = noiseBuffer;
  const cg = ctx.createGain();
  const cf = ctx.createBiquadFilter();
  cf.type = 'highpass';
  cf.frequency.value = 900;
  cg.gain.setValueAtTime(0.08, t);
  cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
  click.connect(cf);
  cf.connect(cg);
  cg.connect(ctx.destination);
  click.start(t);
  click.stop(t + 0.06);
}

export function playGongChime(kind) {
  const ctx = context();
  if (!ctx || !started) return;
  const notes = kind === 'win' ? [220, 277.2, 329.6, 440] : kind === 'loss' ? [196, 164.8] : [261.6, 329.6];
  const t0 = ctx.currentTime;
  for (let i = 0; i < notes.length; i++) {
    const t = t0 + i * 0.18;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = notes[i];
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.08, t + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 1.45);
  }
}
