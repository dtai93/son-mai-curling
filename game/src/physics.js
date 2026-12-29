/** Stone motion: linear pebble drag, curl that blooms as the rock slows, asymmetric by turn. */

import { PHYSICS, SHEET, weightToSpeed } from './config.js';
import { resolveStoneCollisions, spawnImpactBurst } from './collisions.js';
import { applySweepFriction, recordBrushTrail, spawnFrostParticles } from './sweeping.js';

export function computeCurlAcceleration(speed, spin, sweep) {
  const turn = spin >= 0 ? 1 : -1;
  const asym = spin >= 0 ? 1 : PHYSICS.outTurn;
  const s = Math.max(0, Math.min(1, sweep || 0));
  const rise = 0.62 + 0.5 / (0.85 + Math.max(0, speed));
  const mag = PHYSICS.curl * asym * rise * (1 - 0.92 * s);
  return turn * mag + PHYSICS.fall * (1 - 0.5 * s);
}

export function stepStoneMotion(stone, dt, sweep) {
  let speed = Math.hypot(stone.vx, stone.vy);
  if (!stone.moving || speed < PHYSICS.stopSpeed) {
    stone.vx = 0;
    stone.vy = 0;
    stone.moving = false;
    return stone;
  }
  const decel = applySweepFriction(speed, typeof sweep === 'number' ? sweep : 0);
  speed = Math.max(0, speed - decel * dt);
  if (speed < PHYSICS.stopSpeed) {
    stone.vx = 0;
    stone.vy = 0;
    stone.moving = false;
    return stone;
  }
  const sweepAmt = typeof sweep === 'number' ? sweep : 0;
  const aLat = computeCurlAcceleration(speed, stone.spin, sweepAmt);
  let dHead = (aLat / Math.max(speed, 0.3)) * dt;
  const cap = 0.38 * dt;
  if (dHead > cap) dHead = cap;
  if (dHead < -cap) dHead = -cap;
  const heading = Math.atan2(stone.vy, stone.vx) + dHead;
  stone.vx = Math.cos(heading) * speed;
  stone.vy = Math.sin(heading) * speed;
  stone.x += stone.vx * dt;
  stone.y += stone.vy * dt;
  stone.handle += stone.spin * (1.6 + speed * 0.85) * dt;
  return stone;
}

export function predictShotTrajectory(shot) {
  const stone = {
    x: shot.x,
    y: shot.y,
    vx: shot.vx,
    vy: shot.vy,
    spin: shot.spin || 1,
    handle: 0,
    moving: true,
    r: SHEET.stoneR,
  };
  if (shot.vx == null) {
    const vel = releaseVelocity(shot.x, shot.y, shot.aimY || 0, shot.weight ?? 0.42, shot.spin || 1);
    stone.vx = vel.vx;
    stone.vy = vel.vy;
  }
  const sweep = shot.sweep || 0;
  const points = [];
  for (let i = 0; i < 1600; i++) {
    stepStoneMotion(stone, 1 / 40, sweep);
    if (i % 2 === 0) {
      points.push({
        x: stone.x,
        y: stone.y,
        speed: Math.hypot(stone.vx, stone.vy),
      });
    }
    if (!stone.moving || stone.x > SHEET.backBoard + 0.4) break;
    if (Math.abs(stone.y) > SHEET.halfWidth + 0.4) break;
  }
  return points;
}

export function releaseVelocity(x, y, aimY, weight, spin) {
  const speed = weightToSpeed(weight);
  const dist = Math.max(0.8, SHEET.hogX - x);
  let vy = ((aimY || 0) - y) / (dist / speed) * 0.8;
  const cap = speed * 0.55;
  if (vy > cap) vy = cap;
  if (vy < -cap) vy = -cap;
  const vx = Math.sqrt(Math.max(0.05, speed * speed - vy * vy));
  return { vx, vy, speed };
}

export function stepWorld(state, dt) {
  const capped = Math.min(PHYSICS.maxDt, Math.max(0, dt));
  const n = Math.max(1, Math.round(capped / PHYSICS.substep));
  const h = capped / n;
  for (let i = 0; i < n; i++) stepWorldOnce(state, h);
}

function stepWorldOnce(state, dt) {
  const sweeping = state.sweeping && state.phase === 'slide';
  if (sweeping) state.sweepHeat = Math.min(1, state.sweepHeat + dt * 1.15);
  else state.sweepHeat = Math.max(0, state.sweepHeat - dt * 0.7);
  const sweepAmt = sweeping ? Math.max(0.42, state.sweepHeat) : 0;
  const delivery = state.delivery;
  for (let i = 0; i < state.stones.length; i++) {
    const stone = state.stones[i];
    if (!stone.alive || !stone.moving) continue;
    const sweep = stone === delivery ? sweepAmt : 0;
    stepStoneMotion(stone, dt, sweep);
    if (stone.x >= SHEET.hogX) stone.crossedHog = true;
    if (stone === delivery && sweep > 0.2) {
      recordBrushTrail(state, stone);
      if (state.rng() < dt * 42) spawnFrostParticles(state, stone, sweep);
    }
    if (stone.x > SHEET.backBoard + stone.r * 0.15) retire(stone, 'back');
    else if (Math.abs(stone.y) > SHEET.halfWidth + stone.r * 0.05) retire(stone, 'side');
  }
  const hits = resolveStoneCollisions(state.stones);
  for (let i = 0; i < hits.length; i++) spawnImpactBurst(state, hits[i]);
  ageEffects(state, dt);
}

function retire(stone, reason) {
  stone.alive = false;
  stone.moving = false;
  stone.vx = 0;
  stone.vy = 0;
  stone.out = reason;
}

function ageEffects(state, dt) {
  const next = [];
  for (let i = 0; i < state.particles.length; i++) {
    const p = state.particles[i];
    p.age += dt;
    if (p.age >= p.life) continue;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.985;
    p.vy *= 0.985;
    next.push(p);
  }
  state.particles = next;
  const impacts = [];
  for (let i = 0; i < state.impacts.length; i++) {
    const impact = state.impacts[i];
    impact.age += dt;
    if (impact.age < impact.life) impacts.push(impact);
  }
  state.impacts = impacts;
}
