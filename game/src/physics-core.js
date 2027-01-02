/** Stone motion core: pebble drag, curl that blooms as the rock */
import { laneBiasFor, polishFromStone, findLacquerKnots, knotCurlOf, laneCurlOf, kickRadOf, LANE_HALF, segmentDistance } from './lacquer-lanes-core.js';
import { generateInlayTiles, inlayBiasAt, inlayTilesForState, mergeIceBias } from './lacquer-inlay-ice.js';
import { HALLS, BROOM_STYLES } from './data-skips.js';
import { PHYSICS, SHEET, doubleLaneBias } from './config.js';
import { resolveStoneCollisions, spawnImpactBurst } from './collisions-core.js';
import { recordBrushTrail, spawnFrostParticles } from './sweeping-cuts-friction-and-curl.js';
import { bindCurlIce, computeCurlAcceleration, releaseVelocity, stepStoneMotion } from './physics/stone-curl-sim.js';
export { computeCurlAcceleration, releaseVelocity, stepStoneMotion };
import { iceReportFor } from './ice-report-core.js';
import { iceWearBiasAt, stampIceWear } from './ice-wear-core.js';

let effectsHandler = null;
export function registerEffectsHandler(handler) { effectsHandler = handler; }

export function hallIceProfile(hall, end, stonesThrown) {
  const found = resolveHall(hall);
  const pebble = pebbleProfile(end);
  // F3 ice report is the physics: per-hall friction/curl with the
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
  // FIX6 PART3: forecast reads the real wear grid (never stamps it),
  const wearGrid = shot.iceWear || (shot.state && shot.state.iceWear) || null;
  const points = [];
  for (let i = 0; i < 1600; i++) {
    const laneBias = stone.ability && stone.ability.laneReadTwice
      ? doubleLaneBias(laneBiasCached(shot.lanes, stone))
      : laneBiasCached(shot.lanes, stone);
    const bias = mergeIceBias(
      mergeIceBias(laneBias, inlayBiasAt(inlayTiles, stone.x, stone.y)),
      wearGrid ? iceWearBiasAt(wearGrid, stone.x, stone.y, shot.end) : null,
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
      ? doubleLaneBias(laneBiasCached(state.lanes, stone))
      : laneBiasCached(state.lanes, stone);
    const bias = mergeIceBias(
      mergeIceBias(laneBias, inlayBiasAt(inlayTiles, stone.x, stone.y)),
      iceWearBiasAt(state, stone.x, stone.y, state.end),
    );
    stepStoneMotion(stone, dt, sweep, bias, env);
    if (stone.x >= SHEET.hogX) {
      stone.crossedHog = true;
      polishFromStone(state, stone, sweep > 0.2);
      // FIX6 PART3: stone + broom polish the pebble grid (hog->back).
      if (!state.forecastOnly) stampIceWear(state, stone, dt, sweep); // forecasts read wear, never stamp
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
  if (effectsHandler) effectsHandler(state, dt);
}

function retire(stone, reason) {
  stone.alive = false;
  stone.moving = false;
  stone.vx = 0;
  stone.vy = 0;
  stone.out = reason;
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

export let activeIce = hallIceProfile(null, 1);

const biasCache = new WeakMap();

/** laneBiasFor with the knot braid cached per lane set: identical values */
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
      return { drag: 0.78, curl: knotCurlOf(lanes), knot: true, kickRad: kickRadOf(lanes) };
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
  return { drag: 1 - 0.12 * bestStrength, curl: laneCurlOf(best), team: best.team };
}

function nearPolyline(points, x, y, half) {
  for (let i = 1; i < points.length; i++) {
    if (segmentDistance(x, y, points[i - 1], points[i]) <= half) return true;
  }
  return false;
}

bindCurlIce(iceProfile);
