/** Granite clack, broom swish, chiêng gong and ice-resurface scrape, synthesized live in WebAudio. No samples, no network. */

export function playGraniteClack(power) {
  const ctx = context();
  if (!ctx || !synth.started) return;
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
  noiseBurst(ctx, t, 0.06, 0.08, 'highpass', 900, 900);
}

export function playSweepSwish(on, heat) {
  if (!synth.started || !synth.sweepGain) return;
  const now = synth.ctx.currentTime;
  const gain = on ? 0.035 + Math.max(0, Math.min(1, heat || 0)) * 0.05 : 0;
  synth.sweepGain.gain.setTargetAtTime(gain, now, 0.05);
  if (on) {
    synth.sweepFilter.frequency.setTargetAtTime(1400 + Math.max(0, Math.min(1, heat || 0)) * 900, now, 0.08);
  }
}

export function playGongChime(kind) {
  const ctx = context();
  if (!ctx || !synth.started) return;
  const notes = kind === 'win' ? [220, 277.2, 329.6, 440] : kind === 'loss' ? [196, 164.8] : [261.6, 329.6];
  const t0 = ctx.currentTime;
  for (let i = 0; i < notes.length; i++) {
    const t = t0 + i * 0.18;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const overtone = ctx.createOscillator();
    const overtoneGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = notes[i];
    overtone.type = 'sine';
    overtone.frequency.value = notes[i] * 2.76;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.08, t + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
    overtoneGain.gain.setValueAtTime(0.0001, t);
    overtoneGain.gain.exponentialRampToValueAtTime(0.018, t + 0.02);
    overtoneGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    osc.connect(gain);
    gain.connect(ctx.destination);
    overtone.connect(overtoneGain);
    overtoneGain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 1.45);
    overtone.start(t);
    overtone.stop(t + 0.6);
  }
}

export function playResurfaceScrape() {
  const ctx = context();
  if (!ctx || !synth.started) return;
  const t = ctx.currentTime;
  // A blade dragged the length of the sheet: band-passed noise sweeping up,
  // a low granite rumble underneath, then a soft frost settle.
  noiseBurst(ctx, t, 0.85, 0.11, 'bandpass', 420, 2600);
  noiseBurst(ctx, t + 0.08, 0.7, 0.05, 'lowpass', 320, 180);
  noiseBurst(ctx, t + 0.78, 0.35, 0.03, 'highpass', 3200, 5200);
}

export function unlockAudio() {
  const ctx = context();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume();
  synth.started = true;
}

export function playStoneSlide(speed) {
  if (!synth.started || !synth.slideGain) return;
  const now = synth.ctx.currentTime;
  const gain = Math.max(0, Math.min(0.08, (speed || 0) * 0.028));
  synth.slideGain.gain.setTargetAtTime(gain, now, 0.08);
  synth.slideFilter.frequency.setTargetAtTime(280 + gain * 2200, now, 0.1);
}

function noiseBurst(ctx, t, seconds, peak, type, fromHz, toHz) {
  const src = ctx.createBufferSource();
  src.buffer = synth.noise;
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.Q.value = type === 'bandpass' ? 1.1 : 0.7;
  filter.frequency.setValueAtTime(Math.max(40, fromHz), t);
  filter.frequency.exponentialRampToValueAtTime(Math.max(40, toHz), t + seconds);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(peak, t + Math.min(0.09, seconds * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start(t);
  src.stop(t + seconds + 0.05);
}

function context() {
  if (synth.ctx) return synth.ctx;
  if (typeof window === 'undefined') return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  const ctx = new AC();
  synth.ctx = ctx;
  const seconds = 1.2;
  const rate = ctx.sampleRate;
  synth.noise = ctx.createBuffer(1, Math.floor(rate * seconds), rate);
  const data = synth.noise.getChannelData(0);
  let seed = 0x1234567;
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    data[i] = ((seed >>> 8) & 255) / 128 - 1;
  }
  synth.slideFilter = ctx.createBiquadFilter();
  synth.slideFilter.type = 'lowpass';
  synth.slideFilter.frequency.value = 420;
  synth.slideGain = ctx.createGain();
  synth.slideGain.gain.value = 0;
  const slide = ctx.createBufferSource();
  slide.buffer = synth.noise;
  slide.loop = true;
  slide.connect(synth.slideFilter);
  synth.slideFilter.connect(synth.slideGain);
  synth.slideGain.connect(ctx.destination);
  slide.start();
  synth.sweepFilter = ctx.createBiquadFilter();
  synth.sweepFilter.type = 'bandpass';
  synth.sweepFilter.frequency.value = 1800;
  synth.sweepFilter.Q.value = 0.7;
  synth.sweepGain = ctx.createGain();
  synth.sweepGain.gain.value = 0;
  const sweep = ctx.createBufferSource();
  sweep.buffer = synth.noise;
  sweep.loop = true;
  sweep.connect(synth.sweepFilter);
  synth.sweepFilter.connect(synth.sweepGain);
  synth.sweepGain.connect(ctx.destination);
  sweep.start();
  return ctx;
}

const synth = {
  ctx: null,
  noise: null,
  slideGain: null,
  slideFilter: null,
  sweepGain: null,
  sweepFilter: null,
  started: false,
};
