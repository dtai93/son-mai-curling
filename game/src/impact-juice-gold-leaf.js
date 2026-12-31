/** Impact juice: gold-leaf flake bursts, radial rings, sparks, motion streaks, camera micro-shake and the S/A/B/C shot-grade toast. */

import { PALETTE } from './config.js';
import { noteBox } from './layout-log.js';
import { mulberry32, seedFrom } from './random.js';
import { SANS, labelWidth, roundRect, text } from './theme.js';

const GOLD_SHADES = ['#F2D16B', '#C9A227', '#FFE9A8', '#E8B84B', '#FFF3C4'];

/**
 * Spawn the collision burst at a real impact point. 20-30 rotating
 * gold-leaf quads plus sparks and one radial ring; deterministic for
 * a given rng, so the staged replay frame is reproducible. The burst
 * lives on state.juice (one live burst, replaced by the next hit)
 * and carries the camera micro-shake amplitude for live play.
 */
export function spawnGoldLeafBurst(state, hit, rng) {
  if (!state || !hit) return null;
  const rand = rng || state.rng || mulberry32(seedFrom(`${hit.x}|${hit.y}|${hit.power}`));
  const power = Math.max(0.35, Math.min(2.4, hit.power || 1));
  const count = 20 + Math.floor(rand() * 11); // 20..30 flakes
  const flakes = [];
  for (let i = 0; i < count; i++) {
    const ang = rand() * Math.PI * 2;
    const sp = (0.25 + rand() * 0.95) * power;
    flakes.push({
      x: hit.x,
      y: hit.y,
      vx: Math.cos(ang) * sp,
      vy: Math.sin(ang) * sp,
      w: 0.06 + rand() * 0.1,
      h: 0.03 + rand() * 0.055,
      rot: rand() * Math.PI,
      spin: (rand() - 0.5) * 14,
      shade: GOLD_SHADES[i % GOLD_SHADES.length],
      life: 0.55 + rand() * 0.5,
    });
  }
  const sparks = [];
  for (let i = 0; i < 14; i++) {
    const ang = rand() * Math.PI * 2;
    const sp = (0.9 + rand() * 1.5) * power;
    sparks.push({
      x: hit.x, y: hit.y,
      vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
      life: 0.22 + rand() * 0.25,
    });
  }
  state.juice = {
    x: hit.x,
    y: hit.y,
    power,
    age: 0,
    flakes,
    sparks,
    ringLife: 0.32,
    shake: Math.min(5, 1.5 + power * 1.8),
    hits: ((state.juice && state.juice.hits) || 0) + 1,
  };
  return state.juice;
}

/** Age the live burst / toast; called from the match loop only. */
export function tickJuice(state, dt) {
  if (!state) return;
  if (state.juice) {
    state.juice.age += dt;
    if (state.juice.age > 1.2) state.juice = null;
  }
  if (state.shotToast) {
    state.shotToast.age = (state.shotToast.age || 0) + dt;
    if (state.shotToast.age > 3.2) state.shotToast = null;
  }
  if (state.commentaryCall) {
    state.commentaryCall.age = (state.commentaryCall.age || 0) + dt;
    if (state.commentaryCall.age > 4.5) state.commentaryCall = null;
  }
}

/**
 * Camera micro-shake offset in px. Live game only: staged screenshot
 * scenes (state.shotName) always return zero so captures stay exact.
 */
export function cameraShakeOffset(state) {
  const juice = state && state.juice;
  if (!juice || state.shotName || state.frozen) return { x: 0, y: 0 };
  const t = juice.age / 0.35;
  if (t >= 1) return { x: 0, y: 0 };
  const amp = juice.shake * (1 - t);
  return {
    x: Math.sin(juice.age * 90) * amp,
    y: Math.cos(juice.age * 117) * amp * 0.7,
  };
}

/**
 * Shot-grade toast from the real shot outcome. `event` carries what
 * actually happened: callId, removed (rival stones cleared from the
 * house), hits, bestCm (own stone to button), lying, centreGuard,
 * freezeGapCm. A double that clears two earns S · CLEAN DOUBLE;
 * nothing here is staged text.
 */
export function gradeShotToast(event) {
  const e = event || {};
  const call = String(e.callId || 'draw').toLowerCase();
  const removed = e.removed || 0;
  const bestCm = e.bestCm == null ? 999 : e.bestCm;
  let grade = 'C';
  let label = 'OFF LINE';
  if (call.includes('double')) {
    if (removed >= 2) { grade = 'S'; label = 'CLEAN DOUBLE'; }
    else if (removed === 1) { grade = 'B'; label = 'HALF THE DOUBLE'; }
    else { grade = 'C'; label = 'DOUBLE MISSED'; }
  } else if (call.includes('take') || call.includes('hit') || call.includes('peel') || call.includes('hack')) {
    if (removed >= 2) { grade = 'S'; label = 'CLEAN DOUBLE'; }
    else if (removed === 1 && bestCm <= 183) { grade = 'A'; label = 'HIT AND STICK'; }
    else if (removed === 1) { grade = 'B'; label = 'TAKEOUT DONE'; }
    else { grade = 'C'; label = 'WHIFFED IT'; }
  } else if (call.includes('guard')) {
    if (e.centreGuard) { grade = 'A'; label = 'GUARD HOLDS'; }
    else if (e.guard) { grade = 'B'; label = 'GUARD POSTED'; }
    else { grade = 'C'; label = 'GUARD DRIFTED'; }
  } else if (call.includes('freeze')) {
    const gap = e.freezeGapCm == null ? 999 : e.freezeGapCm;
    if (gap <= 10) { grade = 'S'; label = 'FROZEN SOLID'; }
    else if (gap <= 25) { grade = 'A'; label = 'TIGHT FREEZE'; }
    else if (gap <= 60) { grade = 'B'; label = 'FREEZE CLOSE'; }
    else { grade = 'C'; label = 'FREEZE SHORT'; }
  } else if (call.includes('come')) {
    if (bestCm <= 30 && e.lying) { grade = 'S'; label = 'AROUND AND IN'; }
    else if (bestCm <= 90 && e.lying) { grade = 'A'; label = 'COME-AROUND'; }
    else if (bestCm <= 183) { grade = 'B'; label = 'IN THE HOUSE'; }
    else { grade = 'C'; label = 'CAUGHT THE GUARD'; }
  } else {
    if (bestCm <= 15 && e.lying) { grade = 'S'; label = 'PERFECT WEIGHT'; }
    else if (bestCm <= 45 && e.lying) { grade = 'A'; label = 'BUTTON DRAW'; }
    else if (bestCm <= 183) { grade = 'B'; label = 'IN THE HOUSE'; }
    else { grade = 'C'; label = 'HEAVY HANDED'; }
  }
  return { grade, label, text: `${grade} · ${label}`, age: 0 };
}

/** Paint the gold-leaf burst (flakes + ring + sparks) at its age. */
export function paintImpactJuice(ctx, cam, state) {
  const juice = state && state.juice;
  if (!juice || !cam) return 0;
  const age = juice.age || 0;
  const [cx, cy] = cam.toScreen(juice.x, juice.y);
  const ppm = cam.ppm || 100;
  ctx.save();
  ctx.beginPath();
  ctx.rect(cam.rect.x, cam.rect.y, cam.rect.w, cam.rect.h);
  ctx.clip();
  // Radial ring expanding from the contact point.
  const ringT = Math.min(1, age / juice.ringLife);
  if (ringT < 1) {
    ctx.beginPath();
    ctx.arc(cx, cy, 8 + ringT * ppm * 0.42, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(242, 209, 107, ${(0.85 * (1 - ringT)).toFixed(3)})`;
    ctx.lineWidth = 6 - ringT * 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 4 + ringT * ppm * 0.34, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255, 248, 236, ${(0.7 * (1 - ringT)).toFixed(3)})`;
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  // Sparks: short bright streaks flying off the granite.
  ctx.lineCap = 'round';
  for (const spark of juice.sparks) {
    if (age > spark.life) continue;
    const x = spark.x + spark.vx * age;
    const y = spark.y + spark.vy * age;
    const [sx, sy] = cam.toScreen(x, y);
    const [tx, ty] = cam.toScreen(x - spark.vx * 0.045, y - spark.vy * 0.045);
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(sx, sy);
    ctx.strokeStyle = 'rgba(255, 233, 168, 0.95)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  // Gold-leaf flakes: rotating quads with a dark lacquer edge.
  let drawn = 0;
  let l = Infinity; let t = Infinity; let r = -Infinity; let b = -Infinity;
  for (const flake of juice.flakes) {
    if (age > flake.life) continue;
    const drag = 1 - Math.min(0.55, age * 0.9);
    const x = flake.x + flake.vx * age * drag;
    const y = flake.y + flake.vy * age * drag - age * age * 0.35;
    const [sx, sy] = cam.toScreen(x, y);
    const w = Math.max(4, flake.w * ppm);
    const h = Math.max(2.5, flake.h * ppm);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(flake.rot + flake.spin * age);
    ctx.globalAlpha = Math.max(0.25, 1 - age / flake.life);
    ctx.fillStyle = flake.shade;
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.strokeStyle = 'rgba(122, 23, 18, 0.55)';
    ctx.lineWidth = 1;
    ctx.strokeRect(-w / 2, -h / 2, w, h);
    ctx.restore();
    drawn += 1;
    l = Math.min(l, sx - w); r = Math.max(r, sx + w);
    t = Math.min(t, sy - w); b = Math.max(b, sy + w);
  }
  ctx.restore();
  if (drawn > 0) {
    const ringR = 8 + ringT * ppm * 0.42;
    noteBox('main', {
      l: Math.min(l, cx - ringR), t: Math.min(t, cy - ringR),
      r: Math.max(r, cx + ringR), b: Math.max(b, cy + ringR),
      kind: 'gold-leaf-burst',
    });
  }
  return drawn;
}

/**
 * Motion streaks behind fast stones. Live: from each moving stone's
 * real velocity. Replay: state.streaks holds world-space segments
 * sampled from the simulated exit flights at the collision moment.
 */
export function paintMotionStreaks(ctx, cam, state) {
  if (!cam || !state) return 0;
  const segments = [];
  if (Array.isArray(state.streaks) && state.streaks.length) {
    for (const s of state.streaks) segments.push(s);
  } else {
    for (const stone of state.stones || []) {
      if (!stone.alive || !stone.moving) continue;
      const speed = Math.hypot(stone.vx, stone.vy);
      if (speed < 0.45) continue;
      segments.push({
        x: stone.x, y: stone.y,
        vx: stone.vx, vy: stone.vy, team: stone.team,
      });
    }
  }
  if (!segments.length) return 0;
  ctx.save();
  ctx.beginPath();
  ctx.rect(cam.rect.x, cam.rect.y, cam.rect.w, cam.rect.h);
  ctx.clip();
  ctx.lineCap = 'round';
  let drawn = 0;
  let l = Infinity; let t = Infinity; let r = -Infinity; let b = -Infinity;
  for (const seg of segments) {
    const speed = Math.hypot(seg.vx, seg.vy) || 1;
    const ux = seg.vx / speed;
    const uy = seg.vy / speed;
    const px = -uy;
    const py = ux;
    const len = Math.min(0.72, 0.28 + speed * 0.2);
    for (let k = -1; k <= 1; k++) {
      const off = k * 0.13;
      const tail = len * (k === 0 ? 1 : 0.72);
      const [x0, y0] = cam.toScreen(seg.x + px * off - ux * 0.42, seg.y + py * off - uy * 0.42);
      const [x1, y1] = cam.toScreen(
        seg.x + px * off - ux * (0.42 + tail), seg.y + py * off - uy * (0.42 + tail));
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x0, y0);
      ctx.strokeStyle = k === 0 ? 'rgba(242, 209, 107, 0.9)' : 'rgba(255, 248, 236, 0.75)';
      ctx.lineWidth = k === 0 ? 4 : 2.5;
      ctx.stroke();
      drawn += 1;
      l = Math.min(l, x0, x1); r = Math.max(r, x0, x1);
      t = Math.min(t, y0, y1); b = Math.max(b, y0, y1);
    }
  }
  ctx.restore();
  if (drawn > 0) noteBox('main', { l, t, r, b, kind: 'motion-streaks' });
  return drawn;
}

/**
 * Big lacquer shot-grade toast: gold S/A/B/C badge disc plus the
 * earned label, e.g. "S · CLEAN DOUBLE". Box is caller-placed.
 */
export function paintShotGradeToast(ctx, toast, box) {
  if (!toast || !box) return null;
  const { x, y, w, h } = box;
  ctx.save();
  ctx.shadowColor = 'rgba(43, 27, 18, 0.45)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  roundRect(ctx, x, y, w, h, 12);
  ctx.fillStyle = '#5A1410';
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 3;
  ctx.strokeStyle = PALETTE.gold;
  ctx.stroke();
  roundRect(ctx, x + 4, y + 4, w - 8, h - 8, 9);
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(242, 209, 107, 0.65)';
  ctx.stroke();
  // Grade badge disc.
  const br = h / 2 - 6;
  const bx = x + 10 + br;
  const by = y + h / 2;
  ctx.beginPath();
  ctx.arc(bx, by, br, 0, Math.PI * 2);
  ctx.fillStyle = toast.grade === 'S' ? PALETTE.goldBright
    : toast.grade === 'A' ? '#F4E9D8' : toast.grade === 'B' ? '#E8B84B' : '#C9B8A3';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = PALETTE.deep;
  ctx.stroke();
  ctx.font = `800 ${Math.round(br * 1.25)}px ${SANS}`;
  ctx.fillStyle = PALETTE.deep;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(toast.grade, bx, by + 1);
  // Label, shrunk to fit the card.
  const label = toast.label || '';
  const tx = bx + br + 14;
  let size = 26;
  while (size > 15 && labelWidth(size, label) > x + w - tx - 12) size -= 1;
  text(ctx, label, tx, y + (h - size) / 2 - 1, size, PALETTE.ivory, 'left', '800');
  ctx.restore();
  noteBox('main', { l: x, t: y, r: x + w, b: y + h, kind: 'shot-grade-toast' });
  return box;
}
