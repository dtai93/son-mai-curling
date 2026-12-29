/** Stone motion: linear pebble drag, curl that blooms as the rock slows, asymmetric by turn. */

import { PHYSICS, SHEET, weightToSpeed } from './config.js';
import { resolveStoneCollisions, spawnImpactBurst } from './collisions.js';
import { laneBiasFor, polishFromStone } from './lacquer-lanes.js';
import { applySweepFriction, recordBrushTrail, spawnFrostParticles } from './sweeping.js';

export function computeCurlAcceleration(speed, spin, sweep) {
  const turn = spin >= 0 ? 1 : -1;
  const asym = spin >= 0 ? 1 : PHYSICS.outTurn;
  const s = Math.max(0, Math.min(1, sweep || 0));
  const rise = 0.62 + 0.5 / (0.85 + Math.max(0, speed));
  const mag = PHYSICS.curl * asym * rise * (1 - 0.92 * s);
  return turn * mag + PHYSICS.fall * (1 - 0.5 * s);
}

export function stepStoneMotion(stone, dt, sweep, bias) {
  let speed = Math.hypot(stone.vx, stone.vy);
  if (!stone.moving || speed < PHYSICS.stopSpeed) {
    stone.vx = 0;
    stone.vy = 0;
    stone.moving = false;
    return stone;
  }
  const drag = bias && bias.drag ? bias.drag : 1;
  const curlMul = bias && bias.curl ? bias.curl : 1;
  const decel = applySweepFriction(speed, typeof sweep === 'number' ? sweep : 0) * drag;
  speed = Math.max(0, speed - decel * dt);
  if (speed < PHYSICS.stopSpeed) {
    stone.vx = 0;
    stone.vy = 0;
    stone.moving = false;
    return stone;
  }
  const sweepAmt = typeof sweep === 'number' ? sweep : 0;
  const aLat = computeCurlAcceleration(speed, stone.spin, sweepAmt) * curlMul;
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
    stepStoneMotion(stone, 1 / 40, sweep, laneBiasFor(shot.lanes, stone));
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
    stepStoneMotion(stone, dt, sweep, laneBiasFor(state.lanes, stone));
    if (stone.x >= SHEET.hogX) {
      stone.crossedHog = true;
      polishFromStone(state, stone, sweep > 0.2);
    }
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

function simulateRelease(weight, aimY, spin, sweep) {
  const stone = {
    x: SHEET.hackX,
    y: 0,
    vx: 0,
    vy: 0,
    spin,
    handle: 0,
    moving: true,
    r: SHEET.stoneR,
  };
  const vel = releaseVelocity(stone.x, stone.y, aimY, weight, spin);
  stone.vx = vel.vx;
  stone.vy = vel.vy;
  const dt = 1 / 120;
  let t = 0;
  let tNear = null;
  let tHog = null;
  let yAtTee = null;
  for (let i = 0; i < 9000; i++) {
    stepStoneMotion(stone, dt, sweep);
    t += dt;
    if (tNear == null && stone.x >= SHEET.nearHogX) tNear = t;
    if (tHog == null && stone.x >= SHEET.hogX) tHog = t;
    if (yAtTee == null && stone.x >= SHEET.teeX) yAtTee = stone.y;
    if (!stone.moving || stone.x > SHEET.backBoard + 0.5) break;
    if (Math.abs(stone.y) > SHEET.halfWidth + 0.6) break;
  }
  return {
    x: stone.x,
    y: stone.y,
    hog: tNear != null && tHog != null ? tHog - tNear : t,
    yAtTee,
  };
}

const telemetryCache = new Map();

/** Hog-to-hog time and curl, from the same integrator the stones use. */
export function measureIceTelemetry(weight, aimY, spin, sweep) {
  const w = Math.round(Math.max(0, Math.min(1, weight ?? 0.39)) * 200) / 200;
  const a = Math.round((aimY || 0) * 200) / 200;
  const turn = spin >= 0 ? 1 : -1;
  const sw = Math.round(Math.max(0, Math.min(1, sweep || 0)) * 20) / 20;
  const key = `${w}|${a}|${turn}|${sw}`;
  const cachedRead = telemetryCache.get(key);
  if (cachedRead) return cachedRead;
  const centre = simulateRelease(w, 0, turn, 0);
  const dry = simulateRelease(w, a, turn, 0);
  const wet = simulateRelease(w, a, turn, sw);
  const curlMeters = Math.abs(centre.yAtTee != null ? centre.yAtTee : centre.y);
  const dryCurl = Math.max(0.02, Math.abs(dry.yAtTee != null ? dry.yAtTee : dry.y));
  const wetCurl = Math.abs(wet.yAtTee != null ? wet.yAtTee : wet.y);
  const read = {
    hogSeconds: centre.hog,
    curlMeters,
    curlCut: 1 - wetCurl / dryCurl,
    carryMeters: wet.x - dry.x,
    splitSeconds: sw > 0 ? wet.hog : dry.hog,
  };
  telemetryCache.set(key, read);
  return read;
}

/** No-sweep, centre-line stop. Spin 0 still carries the locked curl; zones use x only. */
function releaseStop(weight) {
  const stone = {
    x: SHEET.hackX,
    y: 0,
    vx: 0,
    vy: 0,
    spin: 0,
    handle: 0,
    moving: true,
    r: SHEET.stoneR,
  };
  const vel = releaseVelocity(stone.x, stone.y, 0, weight, 0);
  stone.vx = vel.vx;
  stone.vy = vel.vy;
  const dt = 1 / 120;
  let passed = false;
  for (let i = 0; i < 12000; i++) {
    stepStoneMotion(stone, dt, 0);
    if (stone.x >= SHEET.backX) passed = true;
    if (!stone.moving || stone.x > SHEET.backBoard + 0.5) break;
    if (Math.abs(stone.y) > SHEET.halfWidth + 0.6) break;
  }
  return { x: stone.x, passed };
}

function searchWeight(pred) {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 28; i++) {
    const mid = (lo + hi) / 2;
    if (pred(mid)) hi = mid;
    else lo = mid;
  }
  return hi;
}

let zoneCache = null;

/** GUARD ends at the 12-ft front. TAKEOUT begins once the stone passes the back line. */
export function weightZoneBounds() {
  if (zoneCache) return zoneCache;
  const front = SHEET.teeX - SHEET.houseR;
  zoneCache = {
    draw: searchWeight((t) => releaseStop(t).x >= front),
    take: searchWeight((t) => releaseStop(t).passed),
  };
  return zoneCache;
}

export function weightZone(t) {
  const bounds = weightZoneBounds();
  if (t < bounds.draw) return 'GUARD';
  if (t < bounds.take) return 'DRAW';
  return 'TAKEOUT';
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
