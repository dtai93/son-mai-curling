
/** Living Lacquer Memory: gold-leaf and jade lanes persist 5 ends, braid knots, resurface twice.
 * Lane bias / knot hit-tests live in physics/lacquer-inlay-fast-lanes.js
 * (FIX9 Part C) and are re-exported here for existing importers. */

import { SHEET } from './config.js';
import { broomById } from './data-skips.js';
import { strengthOf } from './physics/lacquer-inlay-fast-lanes.js';

export {
  findLacquerKnots, KNOT_ZONE_R, knotHitTest, pathKnotHit, pathRidesKnot,
  laneBiasFor, LANE_HALF,
} from './physics/lacquer-inlay-fast-lanes.js';

export function ageLacquerLanes(lanes) {
  const aged = [];
  for (let i = 0; i < (lanes || []).length; i++) {
    const lane = lanes[i];
    if (!lane || !lane.points || lane.points.length < 2) continue;
    lane.age = (lane.age || 0) + 1;
    lane.strength = strengthOf(lane) * 0.68;
    lane.heat = lane.strength;
    if (lane.strength >= 0.16) aged.push(lane);
  }
  return aged.slice(-10);
}

export function resurfaceIce(state) {
  if (!state) return false;
  if (typeof state.resurfacesLeft !== 'number') state.resurfacesLeft = 2;
  if (state.resurfacesLeft <= 0) return false;
  state.resurfacesLeft -= 1;
  state.resurfacesUsed = (state.resurfacesUsed || 0) + 1;
  state.lanes = [];
  state.message = 'Ice resurfaced — lacquer memory wiped.';
  if (Array.isArray(state.log)) state.log.push(state.message);
  if (state.onResurface) state.onResurface();
  return true;
}

export function laneOwnership(lanes) {
  let hong = 0;
  let bach = 0;
  let depth = 0;
  for (let i = 0; i < (lanes || []).length; i++) {
    const lane = lanes[i];
    if (lane.team === 'hong') hong += strengthOf(lane);
    else if (lane.team === 'bach') bach += strengthOf(lane);
    depth = Math.max(depth, (lane.age || 0) + 1);
  }
  const total = hong + bach;
  return {
    hong: total > 0 ? hong / total : 0,
    bach: total > 0 ? bach / total : 0,
    depth: Math.min(5, depth),
  };
}

export function polishFromStone(state, stone, swept) {
  if (!state || !state.lanes || !stone || !stone.alive) return;
  if (stone.x < SHEET.hogX - 0.4) return;
  let lane = null;
  for (let i = 0; i < state.lanes.length; i++) {
    if (state.lanes[i].ownerId === stone.id) lane = state.lanes[i];
  }
  const laneBoost = typeof state.laneBoost === 'number'
    ? state.laneBoost
    : broomById(state.broomStyleId || state.broomStyle).laneBoost;
  if (!lane) {
    while (state.lanes.length >= MAX_LANES) state.lanes.shift();
    const strength = Math.min(1, (swept ? 0.85 : 0.62) * laneBoost);
    lane = { ownerId: stone.id, team: stone.team, points: [], age: 0, strength, heat: strength };
    state.lanes.push(lane);
    state.lanesUsed = (state.lanesUsed || 0) + 1;
  }
  const last = lane.points[lane.points.length - 1];
  if (!last || Math.hypot(stone.x - last.x, stone.y - last.y) > 0.42) {
    lane.points.push({ x: stone.x, y: stone.y });
    if (lane.points.length > 42) lane.points.shift();
  }
  if (swept) {
    lane.strength = Math.min(1, strengthOf(lane) + 0.015 * laneBoost);
    lane.heat = lane.strength;
  }
}

export function seedLane(ownerId, team, points, age = 0, strength = 0.92) {
  return {
    ownerId,
    team,
    points: points.map((point) => ({ x: point.x, y: point.y })),
    age,
    strength,
    heat: strength,
  };
}

const MAX_LANES = 10;
