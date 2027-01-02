import { mulberry32, seedFrom } from './random.js';
import { PALETTE, PHYSICS, FREEZE_GAP_M, FREEZE_MAX_SPEED, PINE_TAP_MAX_REL } from './config.js';
import { SANS, labelWidth, roundRect, text, noteBox } from './theme.js';

import { registerSmokeFreeze, computeTakeoutImpulse, resolveStoneCollisions } from './physics/stone-collisions.js';
export { registerSmokeFreeze, computeTakeoutImpulse, resolveStoneCollisions };

/** Granite contacts core: equal-mass impulse exchange honouring */



const GOLD_SHADES = ['#F2D16B', '#C9A227', '#FFE9A8', '#E8B84B', '#FFF3C4'];

/** Spawn the collision burst at a real impact point. 20-30 rotating */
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

export function spawnImpactBurst(state, hit) {
  const rng = state.rng;
  const power = Math.max(0.35, Math.min(2.4, hit.power));
  const count = 10 + ((power * 7) | 0);
  for (let i = 0; i < count; i++) {
    const ang = rng() * Math.PI * 2;
    const sp = (0.35 + rng() * 1.5) * power;
    state.particles.push({
      x: hit.x,
      y: hit.y,
      vx: Math.cos(ang) * sp,
      vy: Math.sin(ang) * sp,
      life: 0.32 + rng() * 0.38,
      age: 0,
      r: 0.03 + rng() * 0.07,
      kind: 'shard',
      tint: i % 3 === 0 ? '#f4d482' : i % 3 === 1 ? '#f7fbff' : '#ffd0c4',
    });
  }
  state.impacts.push({
    x: hit.x,
    y: hit.y,
    age: 0,
    life: 0.62,
    power,
    nx: hit.nx,
    ny: hit.ny,
    bx: hit.bx,
    by: hit.by,
    ax: hit.ax,
    ay: hit.ay,
  });
  // v7-M5 F6: every real granite contact also bursts gold leaf.
  spawnGoldLeafBurst(state, hit);
  if (state.particles.length > 240) {
    state.particles.splice(0, state.particles.length - 240);
  }
}

/** Impact juice: gold-leaf flake bursts, radial rings, sparks, motion streaks, camera micro-shake and the S/A/B/C shot-grade toast. */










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

/** Smoke Freeze, on the granite contacts core. */



export { PINE_TAP_MAX_REL };

function abilityOf(stone) {
  return stone && stone.ability && typeof stone.ability === 'object' ? stone.ability : null;
}

function speedOf(stone) {
  return Math.hypot(stone.vx || 0, stone.vy || 0);
}

/** A pine guard only roots once it has come to rest as a guard. */
function rootedPine(stone) {
  const ability = abilityOf(stone);
  return !!(ability && ability.pineGuard && speedOf(stone) < 0.05);
}

/**
 * Smoke Freeze: any moving stone carrying ability.freezeGap that is about
 * to touch another live stone (its velocity line would actually make
 * contact, closing, at draw/freeze weight) stops dead with exactly that
 * surface gap, repositioned along the line of centres. Spent on use:
 * ability.freezeGap is zeroed and ability.freezeUsed set, so a later tap
 * cannot re-trigger it. Returns the stones frozen this call. Called by
 * resolveStoneCollisions before impulses, so stepWorld honours it too.
 */
export function applySmokeFreeze(stones) {
  const frozen = [];
  const live = [];
  for (let i = 0; i < stones.length; i++) if (stones[i].alive) live.push(stones[i]);
  for (let i = 0; i < live.length; i++) {
    const stone = live[i];
    const ability = abilityOf(stone);
    if (!ability || !(ability.freezeGap > 0) || !stone.moving) continue;
    const speed = speedOf(stone);
    if (speed < PHYSICS.stopSpeed || speed > FREEZE_MAX_SPEED) continue;
    const ux = stone.vx / speed;
    const uy = stone.vy / speed;
    let best = null;
    for (let j = 0; j < live.length; j++) {
      const other = live[j];
      if (other === stone) continue;
      const dx = other.x - stone.x;
      const dy = other.y - stone.y;
      const dist = Math.hypot(dx, dy);
      const touch = stone.r + other.r;
      const gap = dist - touch;
      if (gap > ability.freezeGap) continue;
      if (dist < 1e-6) continue;
      // Closing, and the velocity line really would make contact
      // (passing beside a stone must not freeze in mid-sheet).
      const along = dx * ux + dy * uy;
      if (along <= 0) continue;
      const perp = Math.abs(dx * uy - dy * ux);
      if (perp >= touch) continue;
      const closing = (stone.vx - (other.vx || 0)) * (dx / dist)
        + (stone.vy - (other.vy || 0)) * (dy / dist);
      if (closing <= 0) continue;
      if (!best || gap < best.gap) best = { other, dx, dy, dist, gap };
    }
    if (!best) continue;
    const nx = best.dx / best.dist;
    const ny = best.dy / best.dist;
    const want = stone.r + best.other.r + ability.freezeGap;
    stone.x = best.other.x - nx * want;
    stone.y = best.other.y - ny * want;
    stone.vx = 0;
    stone.vy = 0;
    stone.moving = false;
    ability.freezeUsed = true;
    ability.freezeGap = 0;
    frozen.push(stone);
  }
  return frozen;
}


registerSmokeFreeze(applySmokeFreeze);
