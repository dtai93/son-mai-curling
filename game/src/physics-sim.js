/** Ice telemetry and weight zones, on the stone-motion core. */
import { SHEET } from './config.js';
import { LANE_HALF, findLacquerKnots, laneBiasFor } from './lacquer-lanes-remember-every-path.js';
import {
  computeCurlAcceleration, hallIceProfile, pebbleProfile, setActiveHall,
  activeIceProfile, stepStoneMotion, predictShotTrajectory, releaseVelocity,
  stepWorld, activeIce, registerEffectsHandler, laneBiasCached,
} from './physics-core.js';

export {
  computeCurlAcceleration, hallIceProfile, pebbleProfile, setActiveHall,
  activeIceProfile, stepStoneMotion, predictShotTrajectory, releaseVelocity,
  stepWorld, laneBiasCached,
};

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
  const sign = cm > 0 ? '+' : '';
  const text = cm === 0 ? '' : `LACQUER LANE ${sign}${cm}cm curl`;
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
