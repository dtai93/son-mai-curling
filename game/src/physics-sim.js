import { laneBiasFor, polishFromStone, findLacquerKnots, knotCurlOf, laneCurlOf, kickRadOf, LANE_HALF, segmentDistance, generateInlayTiles, inlayBiasAt, inlayTilesForState, mergeIceBias } from './lacquer-lanes-remember-every-path.js';
import { HALLS, BROOM_STYLES } from './data-skips.js';
import { PHYSICS, SHEET, doubleLaneBias } from './config.js';
import { resolveStoneCollisions, spawnImpactBurst } from './collisions.js';
import { recordBrushTrail, spawnFrostParticles } from './physics/sweep-friction.js';
import { bindCurlIce, computeCurlAcceleration, releaseVelocity, stepStoneMotion } from './physics/stone-curl-sim.js';
import { iceReportFor } from './ice-report-hall-weather.js';
import { iceWearBiasAt, stampIceWear } from './ice-wear-end-evolution.js';
import { goldSeamsForState, sampleGoldSeam } from './gold-seam-lanes.js';
import { scoreEnd } from './rules/end-scoring-hammer.js';

/** Stone motion core: pebble drag, curl that blooms as the rock */







export { computeCurlAcceleration, releaseVelocity, stepStoneMotion };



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
  const seams = resolveShotSeams(shot);
  const points = [];
  for (let i = 0; i < 1600; i++) {
    const laneBias = stone.ability && stone.ability.laneReadTwice
      ? doubleLaneBias(laneBiasCached(shot.lanes, stone))
      : laneBiasCached(shot.lanes, stone);
    const bias = mergeIceBias(
      mergeIceBias(laneBias, inlayBiasAt(inlayTiles, stone.x, stone.y)),
      wearGrid ? iceWearBiasAt(wearGrid, stone.x, stone.y, shot.end) : null,
    );
    const seam = sampleGoldSeam(seams, stone.x, stone.y);
    stone.onGoldSeam = seam.onSeam;
    stone.seamDistanceM = seam.distanceM;
    stepStoneMotion(stone, 1 / 40, sweep, biasWithSeam(bias, seam), shotEnv(shot));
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
  const seams = seamsForWorld(state);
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
    const seam = sampleGoldSeam(seams, stone.x, stone.y);
    stone.onGoldSeam = seam.onSeam;
    stone.seamDistanceM = seam.distanceM;
    stepStoneMotion(stone, dt, sweep, biasWithSeam(bias, seam), env);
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

/** Live matches grow seams on first contact. Forecast-only rollouts stay
 * bare unless the caller already stored goldSeams (sweep clones, puzzles). */
function seamsForWorld(state) {
  if (!state || typeof state !== 'object') return [];
  if (Array.isArray(state.goldSeams)) return state.goldSeams;
  if (state.forecastOnly) return [];
  return goldSeamsForState(state);
}

/** shot.goldSeams wins. shot.state uses the cached match seams. Absent means bare ice. */
function resolveShotSeams(shot) {
  if (!shot || typeof shot !== 'object') return null;
  if (Array.isArray(shot.goldSeams)) return shot.goldSeams;
  if (shot.state && typeof shot.state === 'object') return goldSeamsForState(shot.state);
  return null;
}

function biasWithSeam(bias, seam) {
  if (!seam) return bias;
  const friction = Number.isFinite(seam.frictionScale) ? seam.frictionScale : 1;
  const curl = Number.isFinite(seam.curlScale) ? seam.curlScale : 1;
  if (friction === 1 && curl === 1) return bias;
  const next = bias ? { ...bias } : {};
  next.seamFriction = friction;
  next.seamCurl = curl;
  return next;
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

export function measureRestVsForecast(forecast, restPos) {
  const ghost = pointOf(forecast);
  const rest = pointOf(restPos);
  const dx = rest.x - ghost.x;
  const dy = rest.y - ghost.y;
  const meters = Math.hypot(dx, dy);
  const cm = Math.round(meters * 100);
  return {
    meters,
    cm,
    dx,
    dy,
    ghost,
    rest,
    label: `rest ${cm} cm from forecast`,
  };
}

function pointOf(value) {
  if (!value || typeof value !== 'object') return { x: 0, y: 0 };
  if (value.mean && Number.isFinite(value.mean.x) && Number.isFinite(value.mean.y)) {
    return { x: value.mean.x, y: value.mean.y };
  }
  if (value.ghost && Number.isFinite(value.ghost.x) && Number.isFinite(value.ghost.y)) {
    return { x: value.ghost.x, y: value.ghost.y };
  }
  if (Number.isFinite(value.stopX) && Number.isFinite(value.stopY)) {
    return { x: value.stopX, y: value.stopY };
  }
  if (Number.isFinite(value.x) && Number.isFinite(value.y)) {
    return { x: value.x, y: value.y };
  }
  return { x: 0, y: 0 };
}

/** Ice telemetry and weight zones, on the stone-motion core. */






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

/** Release speed, hog-to-hog split, curl and the sweep-split rests. */
export function broadcastTelemetry(state, split) {
  const s = state || {};
  const weight = typeof s.weight === 'number' ? s.weight : 0.39;
  const aimY = typeof s.aimY === 'number' ? s.aimY : 0;
  const spin = s.spin < 0 ? -1 : 1;
  const sweep = s.sweeping ? Math.max(0.05, Math.min(1, s.sweepHeat || 0.3)) : 0;
  const speed = releaseVelocity(SHEET.hackX, 0, aimY, weight, spin).speed;
  const ice = measureIceTelemetry(weight, aimY, spin, sweep, s.hallId, s.end, s.stonesThrown);
  const hog = ice.splitSeconds || ice.hogSeconds || 0;
  const curlCm = Math.round(Math.abs(ice.curlMeters || 0) * 100);
  let sweepDeltaCm = 0;
  let buttonCm = 0;
  const swept = split && split.sweptOutcome && split.sweptOutcome.rest;
  const dry = split && split.unsweptOutcome && split.unsweptOutcome.rest;
  if (swept && dry) {
    sweepDeltaCm = Math.round(Math.hypot(swept.x - dry.x, swept.y - dry.y) * 100);
    const rest = s.sweeping ? swept : dry;
    buttonCm = Math.round(Math.hypot(rest.x - SHEET.teeX, rest.y) * 100);
  } else if (s.delivery) {
    buttonCm = Math.round(Math.hypot(s.delivery.x - SHEET.teeX, s.delivery.y) * 100);
  }
  return { speed, hog, curlCm, sweepDeltaCm, buttonCm };
}

function yOnRising(points, x) {
  if (!points) return null;
  for (let i = 1; i < points.length; i++) {
    const x0 = points[i - 1].x;
    const x1 = points[i].x;
    if (!(x1 > x0)) continue;
    if (x >= x0 && x <= x1) {
      const t = (x - x0) / (x1 - x0);
      return points[i - 1].y + (points[i].y - points[i - 1].y) * t;
    }
  }
  return null;
}

/** Lateral centimetres the lacquer braid adds, with-lanes minus bare ice.
 * Signed. The crossing point is the gold-jade knot when the lanes braid one. */
export function laneCurlDelta(state) {
  const s = state || {};
  const lanes = s.lanes || [];
  if (!lanes.length) return { cm: 0, cross: null, text: '', withPath: [], barePath: [] };
  const moving = s.delivery && s.delivery.moving && s.delivery.vx != null;
  const shot = {
    x: moving ? s.delivery.x : SHEET.hackX,
    y: moving ? s.delivery.y : 0,
    aimY: s.aimY == null ? 0 : s.aimY,
    weight: typeof s.weight === 'number' ? s.weight : 0.39,
    spin: s.spin < 0 ? -1 : 1,
    sweep: s.sweeping ? Math.max(0.05, Math.min(1, s.sweepHeat || 0.3)) : 0,
    hallId: s.hallId,
    end: s.end,
    stonesThrown: s.stonesThrown,
    seed: s.seed,
    iceWear: s.iceWear || null,
  };
  if (moving) {
    shot.vx = s.delivery.vx;
    shot.vy = s.delivery.vy;
    shot.spin = s.delivery.spin < 0 ? -1 : 1;
  }
  const withPath = predictShotTrajectory({ ...shot, lanes }) || [];
  const barePath = predictShotTrajectory({ ...shot, lanes: [] }) || [];
  let cm = 0;
  let xAt = null;
  if (withPath.length && barePath.length) {
    const lo = Math.max(withPath[0].x, barePath[0].x);
    let hi = Math.min(withPath[withPath.length - 1].x, barePath[barePath.length - 1].x);
    // A rested stone's tag is the bend up to that stone, not past the house.
    if (!moving && s.delivery && Number.isFinite(s.delivery.x)) {
      hi = Math.min(hi, s.delivery.x);
    }
    for (let x = lo; x <= hi; x += 0.2) {
      const ya = yOnRising(withPath, x);
      const yb = yOnRising(barePath, x);
      if (ya == null || yb == null) continue;
      const d = Math.round((ya - yb) * 100);
      if (Math.abs(d) > Math.abs(cm)) {
        cm = d;
        xAt = x;
      }
    }
  }
  const knots = findLacquerKnots(lanes);
  const cross = knots[0]
    ? { x: knots[0].x, y: knots[0].y }
    : (xAt == null ? null : { x: xAt, y: yOnRising(withPath, xAt) || 0 });
  // The ±Ncm curl badge is gone. The gold-seam rule line is the player-facing read.
  const text = '';
  return { cm, cross, text, withPath, barePath };
}

/** Add the lane's lateral bend onto a traveled trail. The last point stays
 * on the stone, so a replay frost can kink at the braid and still end at the rest. */
export function bendPathByLanes(points, delta) {
  const withPath = delta && delta.withPath;
  const barePath = delta && delta.barePath;
  if (!points || points.length < 2 || !withPath || !withPath.length) return points ? points.slice() : [];
  const last = points.length - 1;
  const endX = points[last].x;
  // Hold the lane's lateral bend, then ease onto the stone over the last 0.7 m.
  const blend = 0.7;
  const bent = points.map((p, i) => {
    if (i === last) return { x: p.x, y: p.y, speed: p.speed };
    const ya = yOnRising(withPath, p.x);
    const yb = yOnRising(barePath, p.x);
    const d = ya == null || yb == null ? 0 : ya - yb;
    const back = Math.max(0, (p.x - (endX - blend)) / blend);
    const keep = 1 - Math.min(1, back);
    return { x: p.x, y: p.y + d * keep, speed: p.speed };
  });
  return bent;
}

/** One whitespace-separated line. Units stay glued so each figure is one word. */
export function formatTacticalRail(parts) {
  const chips = (parts.calls || []).map((c) => `${c.label} ${c.pct}%`).join(' ');
  const speed = `${Number(parts.speed).toFixed(2)}m/s`;
  const hog = `${Number(parts.hog).toFixed(2)}s`;
  const curl = `curl${parts.curlCm}cm`;
  const delta = `Δ${parts.sweepDeltaCm}cm`;
  const button = `btn${parts.buttonCm}cm`;
  const win = `WIN ${parts.winPct}% ${parts.winTeam}`;
  const text = `${chips} ${speed} ${hog} ${curl} ${delta} ${button} ${win} ${parts.read}`;
  return { text, speed, hog, curl, delta, button, win };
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

registerEffectsHandler(ageEffects);

/** Full-delivery sweep pair. Same integrator, same seams, sweep 1 versus sweep 0. */
export const SWEEP_OUTCOME_DT = 1 / 40;
const SWEEP_OUTCOME_STEPS = 1800;
const sweepOutcomeCache = new Map();

function seamsForSweep(state, params) {
  if (params && Array.isArray(params.goldSeams)) return params.goldSeams;
  if (state && Array.isArray(state.goldSeams)) return state.goldSeams;
  if (!state || state.shotName || state.forecastOnly) return null;
  return goldSeamsForState(state);
}

function sweepRelease(state, params) {
  const aimY = params && params.aimY != null ? params.aimY : (state && state.aimY != null ? state.aimY : 0);
  const weight = params && params.weight != null ? params.weight : (state && state.weight != null ? state.weight : 0.39);
  const spin = params && params.spin != null ? params.spin : (state && state.spin != null ? state.spin : 1);
  const team = (params && params.team) || (state && state.thrower) || 'hong';
  if (params && params.vx != null) {
    return {
      team,
      x: params.x != null ? params.x : SHEET.hackX,
      y: params.y != null ? params.y : 0,
      vx: params.vx,
      vy: params.vy || 0,
      spin,
    };
  }
  const vel = releaseVelocity(SHEET.hackX, 0, aimY, weight, spin);
  return { team, x: SHEET.hackX, y: 0, vx: vel.vx, vy: vel.vy, spin };
}

function sweepCacheKey(state, params) {
  const release = sweepRelease(state, params);
  const movingId = state && state.delivery && state.delivery.moving ? state.delivery.id : null;
  const stones = ((state && state.stones) || []).filter((stone) => stone && stone.id !== movingId);
  const stoneSig = stones.map((stone) => (
    `${stone.id}:${stone.team}:${stone.alive === false ? 0 : 1}:${Math.round((stone.x || 0) * 50)}:${Math.round((stone.y || 0) * 50)}`
  )).join(',');
  const seams = seamsForSweep(state, params);
  const seamSig = (seams || []).map((seam) => {
    const point = seam && seam.points && seam.points[0];
    return point ? Math.round(point.y * 20) : 0;
  }).join(',');
  return [
    release.team,
    Math.round(release.x * 50), Math.round(release.y * 50),
    Math.round(release.vx * 100), Math.round(release.vy * 100),
    release.spin >= 0 ? 1 : -1,
    state && state.hallId, state && state.end, state && state.seed,
    seamSig, stoneSig,
  ].join('|');
}

/** Lightweight clone ready for stepWorld. sweepAmount is 1 (full sweep) or 0. */
export function buildSweepSim(state, shotParams, sweepAmount) {
  const source = state || {};
  const params = shotParams || {};
  const release = sweepRelease(source, params);
  const movingId = source.delivery && source.delivery.moving ? source.delivery.id : null;
  const stones = (source.stones || []).filter((stone) => stone && stone.id !== movingId).map((stone) => ({
    ...stone,
    moving: false,
    vx: 0,
    vy: 0,
  }));
  const delivery = {
    id: 'sweep-sim',
    team: release.team,
    x: release.x,
    y: release.y,
    vx: release.vx,
    vy: release.vy,
    spin: release.spin,
    handle: release.spin >= 0 ? -0.7 : 0.7,
    r: SHEET.stoneR,
    alive: true,
    moving: true,
    crossedHog: false,
    out: null,
  };
  stones.push(delivery);
  const swept = sweepAmount >= 1;
  return {
    stones,
    delivery,
    phase: 'slide',
    sweeping: swept,
    sweepHeat: swept ? 1 : 0,
    sweepPower: 1,
    fastSim: true,
    forecastOnly: true,
    goldSeams: seamsForSweep(source, params),
    hallId: source.hallId,
    hall: source.hall,
    end: source.end || 1,
    stonesThrown: source.stonesThrown || 0,
    seed: source.seed,
    inlaySeed: source.inlaySeed,
    inlayWear: source.inlayWear,
    wear: source.wear,
    iceWear: source.iceWear && source.iceWear.cells
      ? { ...source.iceWear, cells: source.iceWear.cells.slice() }
      : null,
    lanes: (source.lanes || []).map((lane) => (
      { ...lane, points: (lane.points || []).map((point) => ({ ...point })) }
    )),
    broomStyleId: source.broomStyleId,
    broomStyle: source.broomStyle,
    broom: source.broom,
    particles: [],
    impacts: [],
    trails: [],
    activeTrail: null,
    rng: () => 0.5,
  };
}

function runSweepSim(sim) {
  const path = [{ x: sim.delivery.x, y: sim.delivery.y }];
  for (let i = 0; i < SWEEP_OUTCOME_STEPS; i++) {
    stepWorld(sim, SWEEP_OUTCOME_DT);
    if (i % 2 === 0) path.push({ x: sim.delivery.x, y: sim.delivery.y });
    if (!sim.stones.some((stone) => stone.alive && stone.moving)) break;
  }
  const rest = { x: sim.delivery.x, y: sim.delivery.y };
  const last = path[path.length - 1];
  if (last.x !== rest.x || last.y !== rest.y) path.push({ ...rest });
  return { path, rest, stones: sim.stones };
}

function sweepTag(prefix, team, scored) {
  const points = scored && scored.points ? scored.points : 0;
  const winner = scored && scored.team;
  if (!winner || !points) return `${prefix}: BLANK`;
  if (winner === team) return `${prefix}: SCORE ${points}`;
  return `${prefix}: RIVAL ${points}`;
}

function packSweepRun(prefix, team, run, scored) {
  return {
    points: scored && scored.points ? scored.points : 0,
    path: run.path,
    restPos: run.rest,
    winner: scored && scored.team ? scored.team : null,
    score: scored,
    tag: sweepTag(prefix, team, scored),
  };
}

/**
 * Two full stepWorld deliveries of the same release: sweep 1.0 and sweep 0.
 * scoreEnd prices both final layouts. Gold seams ride along when the match has them.
 */
export function simulateSweepOutcomes(state, shotParams) {
  if (!state) return null;
  const params = shotParams || {};
  const key = sweepCacheKey(state, params);
  const cached = sweepOutcomeCache.get(key);
  if (cached) return cached;
  const team = (params.team) || state.thrower || 'hong';
  const sweptRun = runSweepSim(buildSweepSim(state, params, 1));
  const dryRun = runSweepSim(buildSweepSim(state, params, 0));
  const sweptScore = scoreEnd(sweptRun.stones);
  const dryScore = scoreEnd(dryRun.stones);
  const swept = packSweepRun('SWEEP', team, sweptRun, sweptScore);
  const unswept = packSweepRun('NO SWEEP', team, dryRun, dryScore);
  const diverges = Math.hypot(
    (swept.restPos.x || 0) - (unswept.restPos.x || 0),
    (swept.restPos.y || 0) - (unswept.restPos.y || 0),
  ) >= 0.03;
  const result = { swept, unswept, diverges };
  if (sweepOutcomeCache.size >= 16) sweepOutcomeCache.delete(sweepOutcomeCache.keys().next().value);
  sweepOutcomeCache.set(key, result);
  return result;
}
