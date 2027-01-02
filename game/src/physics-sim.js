/** Stone motion: linear pebble drag, curl that blooms as the rock slows, asymmetric by turn. */

import { LANE_HALF, findLacquerKnots, laneBiasFor, polishFromStone } from './lacquer-lanes-remember-every-path.js';
import { generateInlayTiles, inlayBiasAt, inlayTilesForState, mergeIceBias } from './lacquer-inlay-ice.js';
import { HALLS, BROOM_STYLES } from './data-skips.js';
import { PHYSICS, SHEET } from './config.js';
import { resolveStoneCollisions, spawnImpactBurst } from './collisions.js';
import { recordBrushTrail, spawnFrostParticles } from './physics/sweep-friction.js';
import { bindCurlIce, computeCurlAcceleration, releaseVelocity, stepStoneMotion } from './physics/stone-curl-sim.js';

import { doubleLaneBias } from './skip-ability-cards-once-per-match.js';
import { iceReportFor } from './ice-report-hall-weather.js';

export { computeCurlAcceleration, releaseVelocity, stepStoneMotion };

export function hallIceProfile(hall, end, stonesThrown) {
  const found = resolveHall(hall);
  const pebble = pebbleProfile(end);
  // F3 ice report is the physics: per-hall friction/curl with the
  // deterministic per-end drift (and Hội An's late-end slowdown) priced
  // in. iceSpeed stays as 1/friction for the drag integrator below.
  const report = iceReportFor(found.id || hall, pebble.end, stonesThrown);
  return {
    hallId: report.hallId,
    hallName: found.name || report.name,
    iceSpeed: report.iceSpeed,
    curlFactor: report.curl,
    friction: report.friction,
    tempC: report.tempC,
    iceReport: report,
    stonesThrown: report.stonesThrown,
    pebbleDrag: pebble.drag,
    pebbleCurl: pebble.curl,
    end: pebble.end,
  };
}

export function pebbleProfile(end) {
  // Pebble keenness wears across the match: fresh pebble in End 1 runs keen
  // and curls true; by End 8 the sheet is heavier and the curl has faded a
  // touch, so late draws need more weight and a wider line.
  const e = Math.max(1, Math.min(8, Math.round(end || 1)));
  const wear = e - 1;
  return { end: e, drag: 1 + wear * 0.006, curl: 1 - wear * 0.008, keenness: 1 - wear * 0.02 };
}

export function setActiveHall(hall, end, stonesThrown) {
  activeIce = hallIceProfile(hall, end, stonesThrown);
  return activeIce;
}

export function activeIceProfile() {
  return activeIce;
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
  // Inlay tiles (End 3+): explicit shot.inlayTiles wins, else derive from
  // shot.seed/end so previews match live ice; neither given, no inlay.
  const inlayTiles = Array.isArray(shot.inlayTiles)
    ? shot.inlayTiles
    : shot.seed != null || shot.end != null
      ? generateInlayTiles(
        shot.seed != null ? shot.seed : 1,
        shot.end != null ? shot.end : 1,
        shot.inlayWear != null ? shot.inlayWear : shot.wear,
      )
      : [];
  // Forecast honours the armed ability exactly like the live throw.
  if (shot.ability) stone.ability = shot.ability;
  const points = [];
  for (let i = 0; i < 1600; i++) {
    const laneBias = stone.ability && stone.ability.laneReadTwice
      ? doubleLaneBias(laneBiasCached(shot.lanes, stone))
      : laneBiasCached(shot.lanes, stone);
    const bias = mergeIceBias(
      laneBias,
      inlayBiasAt(inlayTiles, stone.x, stone.y),
    );
    stepStoneMotion(stone, 1 / 40, sweep, bias, shotEnv(shot));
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

export function stepWorld(state, dt) {
  const capped = Math.min(PHYSICS.maxDt, Math.max(0, dt));
  const substep = state && state.fastSim ? 1 / 40 : PHYSICS.substep;
  const n = Math.max(1, Math.round(capped / substep));
  const h = capped / n;
  for (let i = 0; i < n; i++) stepWorldOnce(state, h);
}

function stepWorldOnce(state, dt) {
  const sweeping = state.sweeping && state.phase === 'slide';
  if (sweeping) state.sweepHeat = Math.min(1, state.sweepHeat + dt * 1.15);
  else state.sweepHeat = Math.max(0, state.sweepHeat - dt * 0.7);
  const sweepPower = state.sweepPower != null ? state.sweepPower : 1;
  const sweepAmt = sweeping ? Math.min(1, Math.max(0.42, state.sweepHeat) * sweepPower) : 0;
  const env = shotEnv(state);
  const inlayTiles = inlayTilesForState(state);
  const delivery = state.delivery;
  for (let i = 0; i < state.stones.length; i++) {
    const stone = state.stones[i];
    if (!stone.alive || !stone.moving) continue;
    const sweep = stone === delivery ? sweepAmt : 0;
    // F2 Lacquer Corner: this stone reads the lacquer lane twice.
    const laneBias = stone.ability && stone.ability.laneReadTwice
      ? doubleLaneBias(cachedLaneBias(state.lanes, stone))
      : cachedLaneBias(state.lanes, stone);
    const bias = mergeIceBias(
      laneBias,
      inlayBiasAt(inlayTiles, stone.x, stone.y),
    );
    stepStoneMotion(stone, dt, sweep, bias, env);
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

function simulateRelease(weight, aimY, spin, sweep, env) {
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
    stepStoneMotion(stone, dt, sweep, null, env);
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
export function measureIceTelemetry(weight, aimY, spin, sweep, hall, end, stonesThrown) {
  const w = Math.round(Math.max(0, Math.min(1, weight ?? 0.39)) * 200) / 200;
  const a = Math.round((aimY || 0) * 200) / 200;
  const turn = spin >= 0 ? 1 : -1;
  const sw = Math.round(Math.max(0, Math.min(1, sweep || 0)) * 20) / 20;
  const env = hall != null || end != null || stonesThrown != null
    ? hallIceProfile(hall, end, stonesThrown) : activeIce;
  const key = `${w}|${a}|${turn}|${sw}|${env.hallId}|${env.end}|${env.friction}|${env.curlFactor}`;
  const cachedRead = telemetryCache.get(key);
  if (cachedRead) return cachedRead;
  const centre = simulateRelease(w, 0, turn, 0, env);
  const dry = simulateRelease(w, a, turn, 0, env);
  const wet = simulateRelease(w, a, turn, sw, env);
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
function releaseStop(weight, env) {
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
  const dt = 1 / 60;
  let passed = false;
  for (let i = 0; i < 12000; i++) {
    stepStoneMotion(stone, dt, 0, null, env);
    if (stone.x >= SHEET.backX) passed = true;
    if (!stone.moving || stone.x > SHEET.backBoard + 0.5) break;
    if (Math.abs(stone.y) > SHEET.halfWidth + 0.6) break;
  }
  return { x: stone.x, passed };
}

function searchWeight(pred) {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2;
    if (pred(mid)) hi = mid;
    else lo = mid;
  }
  return hi;
}

const zoneCache = new Map();

/** GUARD ends at the 12-ft front. TAKEOUT begins once the stone passes the back line. Bounds move with the hall ice and the wearing pebble. */
export function weightZoneBounds(hall, end, stonesThrown) {
  const env = hall != null || end != null || stonesThrown != null
    ? hallIceProfile(hall, end, stonesThrown) : activeIce;
  const key = `${env.hallId}|${env.end}|${env.friction}|${env.curlFactor}`;
  const cached = zoneCache.get(key);
  if (cached) return cached;
  const front = SHEET.teeX - SHEET.houseR;
  const bounds = {
    draw: searchWeight((t) => releaseStop(t, env).x >= front),
    take: searchWeight((t) => releaseStop(t, env).passed),
  };
  zoneCache.set(key, bounds);
  return bounds;
}

export function weightZone(t, hall, end, stonesThrown) {
  const bounds = weightZoneBounds(hall, end, stonesThrown);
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

function resolveHall(hall) {
  if (hall && typeof hall === 'object' && (hall.iceSpeed != null || hall.curlFactor != null)) return hall;
  const list = Array.isArray(HALLS) ? HALLS : [];
  if (typeof hall === 'string') {
    for (let i = 0; i < list.length; i++) {
      if (list[i].id === hall || list[i].name === hall) return list[i];
    }
  }
  if (typeof hall === 'string') {
    const report = iceReportFor(hall, 1, 0);
    if (report.hallId === hall) return { id: hall, name: report.name };
  }
  for (let i = 0; i < list.length; i++) if (list[i].id === 'cuu-long') return list[i];
  return list[0] || { id: 'cuu-long', name: 'Cửu Long Ice Hall', iceSpeed: 1, curlFactor: 1 };
}

function iceProfile(env) {
  if (!env) return activeIce;
  if (env.iceSpeed != null && env.pebbleDrag != null) return env;
  if (env.hall != null || env.hallId != null || env.end != null) {
    // hallId wins over a stale hall object so Hội An never prices as Huế.
    return hallIceProfile(env.hallId != null ? env.hallId : env.hall,
      env.end, env.stonesThrown);
  }
  if (env.iceSpeed != null || env.curlFactor != null) {
    return hallIceProfile(env, env.end, env.stonesThrown);
  }
  return activeIce;
}

function resolveBroom(source) {
  const raw = source && (source.broomStyle || source.broom);
  if (raw && typeof raw === 'object' && (raw.carryBoost != null || raw.curlHold != null)) return raw;
  const id = typeof raw === 'string' ? raw : source && source.broomStyleId;
  const list = Array.isArray(BROOM_STYLES) ? BROOM_STYLES : [];
  for (let i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
  return null;
}

function shotEnv(source) {
  if (!source) return activeIce;
  const ice = iceProfile(source);
  const broom = resolveBroom(source);
  if (!broom) return ice;
  return {
    ...ice,
    carryBoost: broom.carryBoost != null ? broom.carryBoost : 1,
    curlHold: broom.curlHold != null ? broom.curlHold : 1,
    laneBoost: broom.laneBoost != null ? broom.laneBoost : 1,
  };
}

let activeIce = hallIceProfile(null, 1);

// Stone curl/motion/release live in physics/stone-curl-sim.js; it reads the
// hall ice through this binder, installed at load before any stone steps.
bindCurlIce(iceProfile);

const biasCache = new WeakMap();

/** laneBiasFor with the knot braid cached per lane set: identical values
 * (knot drag 0.78 / curl 1.22, lane drag 1-0.12s / curl 1+0.15s), without
 * re-braiding every knot on every physics substep. */
export function laneBiasCached(lanes, stone) {
  if (!lanes || !lanes.length || !stone) return laneBiasFor(lanes, stone);
  let points = 0;
  for (let i = 0; i < lanes.length; i++) points += (lanes[i].points || []).length;
  let entry = biasCache.get(lanes);
  if (!entry || entry.len !== lanes.length || Math.abs(entry.points - points) >= 8) {
    entry = { len: lanes.length, points, knots: findLacquerKnots(lanes) };
    biasCache.set(lanes, entry);
  }
  for (let i = 0; i < entry.knots.length; i++) {
    if (Math.hypot(stone.x - entry.knots[i].x, stone.y - entry.knots[i].y) <= 0.45) {
      return { drag: 0.78, curl: 1.22, knot: true };
    }
  }
  let best = null;
  let bestStrength = -1;
  for (let i = 0; i < lanes.length; i++) {
    const lane = lanes[i];
    if (!lane || lane.ownerId === stone.id) continue;
    if (!lane.points || lane.points.length < 2) continue;
    if (!nearPolyline(lane.points, stone.x, stone.y, LANE_HALF)) continue;
    const strength = lane.strength != null ? lane.strength : lane.heat != null ? lane.heat : 0.92;
    if (strength > bestStrength) {
      best = lane;
      bestStrength = strength;
    }
  }
  if (!best) return null;
  return { drag: 1 - 0.12 * bestStrength, curl: 1 + 0.15 * bestStrength, team: best.team };
}

function cachedLaneBias(lanes, stone) {
  return laneBiasCached(lanes, stone);
}

function nearPolyline(points, x, y, half) {
  for (let i = 1; i < points.length; i++) {
    if (segmentDistance(x, y, points[i - 1], points[i]) <= half) return true;
  }
  return false;
}

function segmentDistance(x, y, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = dx * dx + dy * dy;
  if (len < 1e-8) return Math.hypot(x - a.x, y - a.y);
  let t = ((x - a.x) * dx + (y - a.y) * dy) / len;
  if (t < 0) t = 0;
  if (t > 1) t = 1;
  return Math.hypot(x - (a.x + dx * t), y - (a.y + dy * t));
}
