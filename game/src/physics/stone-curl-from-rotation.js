/** Stone curl: lateral acceleration, one motion step, release velocity.
 * Moved verbatim from physics-sim.js (FIX5); the constants mirror
 * PHYSICS.curl / PHYSICS.fall / PHYSICS.outTurn / PHYSICS.stopSpeed and
 * SHEET.hogX in config.js exactly, and weightToSpeed / doubleLaneBias are
 * the exact config.js / skip-ability-cards-once-per-match.js bodies.
 * Only import is ./sweep-cuts-friction-and-curl.js. The hall ice profile is installed
 * by physics-sim.js via bindCurlIce(iceProfile) at load, before any stone
 * steps; the default resolver only covers direct importers of this module.
 */

import { applySweepFriction } from './sweep-cuts-friction-and-curl.js';

export const CURL = 0.0095;
export const FALL = -0.0007;
export const OUT_TURN = 1.16;
export const STOP_SPEED = 0.048;
export const HOG_X = 29.62;

let resolveIce = (env) => {
  if (env && env.curlFactor != null && env.pebbleCurl != null) return env;
  return { curlFactor: 1, pebbleCurl: 1, pebbleDrag: 1, iceSpeed: 1 };
};

/** physics-sim installs its hall ice profile before any stone steps. */
export function bindCurlIce(fn) {
  if (typeof fn === 'function') resolveIce = fn;
}

/** Map the 0..1 gauge onto release speed. The band is narrow, the way real weight is. */
function weightToSpeed(t) {
  const u = Math.max(0, Math.min(1, t));
  return 2.12 + u * 1.42;
}

function doubleLaneBias(bias) {
  if (!bias || bias.laneDoubled) return bias || null;
  const drag = Number.isFinite(bias.drag) ? bias.drag : 1;
  const curl = Number.isFinite(bias.curl) ? bias.curl : 1;
  return {
    ...bias,
    drag: Math.max(0.45, Math.min(1.6, 1 + 2 * (drag - 1))),
    curl: Math.max(0.4, Math.min(1.9, 1 + 2 * (curl - 1))),
    laneDoubled: true,
  };
}

export function computeCurlAcceleration(speed, spin, sweep, env) {
  const ice = resolveIce(env);
  const turn = spin >= 0 ? 1 : -1;
  const asym = spin >= 0 ? 1 : OUT_TURN;
  const hold = env && env.curlHold ? env.curlHold : 1;
  const s = Math.max(0, Math.min(1, (sweep || 0) * hold));
  const rise = 0.62 + 0.5 / (0.85 + Math.max(0, speed));
  const mag = CURL * ice.curlFactor * ice.pebbleCurl * asym * rise * (1 - 0.92 * s);
  return turn * mag + FALL * ice.curlFactor * (1 - 0.5 * s);
}

export function stepStoneMotion(stone, dt, sweep, bias, env) {
  let speed = Math.hypot(stone.vx, stone.vy);
  if (!stone.moving || speed < STOP_SPEED) {
    stone.vx = 0;
    stone.vy = 0;
    stone.moving = false;
    return stone;
  }
  const ability = stone.ability && typeof stone.ability === 'object' ? stone.ability : null;
  // F2 Lacquer Corner, direct-call path: a pure lane/knot bias (no inlay
  // merged in) is read twice. stepWorld/predict already doubled it at the
  // source and marked laneDoubled, so this never doubles twice.
  if (ability && ability.laneReadTwice && bias && !bias.inlay && !bias.laneDoubled
    && (bias.knot || bias.team)) {
    bias = doubleLaneBias(bias);
  }
  const ice = resolveIce(env || bias);
  // Lane/knot bias from lacquer-lanes (knots arrive as drag 0.78, curl 1.22)
  // multiplies the hall profile: a fast hall on a gold-jade knot is the
  // fastest, swingiest ice on the sheet.
  const drag = (bias && bias.drag ? bias.drag : 1) * ice.pebbleDrag / Math.max(0.5, ice.iceSpeed);
  const curlMul = bias && bias.curl ? bias.curl : 1;
  const carry = env && env.carryBoost ? env.carryBoost : bias && bias.carryBoost ? bias.carryBoost : 1;
  const sweepFrictionAmt = Math.max(0, Math.min(1, (typeof sweep === 'number' ? sweep : 0) * carry));
  let decel = applySweepFriction(speed, sweepFrictionAmt) * drag;
  // F2 Lotus Draw (ability.settleDrag): extra drag as the rock dies, so
  // the settle-phase overshoot from a weight error shrinks by ~30%
  // (measured: stop from 0.5-0.7 m/s shrinks to x0.69-0.77).
  if (ability && ability.settleDrag > 0 && speed < 0.8) {
    decel *= 1 + ability.settleDrag * (1 - speed / 0.8);
  }
  speed = Math.max(0, speed - decel * dt);
  if (speed < STOP_SPEED) {
    stone.vx = 0;
    stone.vy = 0;
    stone.moving = false;
    return stone;
  }
  const sweepAmt = typeof sweep === 'number' ? sweep : 0;
  // F2 River Takeout (ability.curlScale): straighter line, scaled curl.
  const curlScale = ability && ability.curlScale != null ? ability.curlScale : 1;
  const aLat = computeCurlAcceleration(speed, stone.spin, sweepAmt, env || bias) * curlMul * curlScale;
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

export function releaseVelocity(x, y, aimY, weight, spin) {
  const speed = weightToSpeed(weight);
  const dist = Math.max(0.8, HOG_X - x);
  let vy = ((aimY || 0) - y) / (dist / speed) * 0.8;
  const cap = speed * 0.55;
  if (vy > cap) vy = cap;
  if (vy < -cap) vy = -cap;
  const vx = Math.sqrt(Math.max(0.05, speed * speed - vy * vy));
  return { vx, vy, speed };
}
