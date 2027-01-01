/** Lacquer lane ageing, resurfacing and seeding, on the lanes core. */
import {
  findLacquerKnots, laneOwnership, KNOT_ZONE_R, knotHitTest, knotsOf,
  laneBiasFor, polishFromStone, LANE_HALF, strengthOf, segmentDistance,
} from './lacquer-lanes-core.js';

export {
  findLacquerKnots, laneOwnership, KNOT_ZONE_R, knotHitTest,
  laneBiasFor, polishFromStone, LANE_HALF,
};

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

/**
 * Knot hit-test for a whole stone path: segment-based, so a sparse sample
 * whose segment crosses the knot zone still counts as riding it. `points` is
 * [{x, y}, ...]; a null entry breaks the path (separate throws). Returns the
 * first knot ridden, or null.
 */
export function pathKnotHit(points, lanesOrKnots, radius = KNOT_ZONE_R) {
  const knots = knotsOf(lanesOrKnots);
  if (!knots.length || !Array.isArray(points) || !points.length) return null;
  for (let i = 0; i < points.length; i++) {
    const point = points[i];
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
    const hit = knotHitTest(knots, point, radius);
    if (hit) return hit;
    const prev = i > 0 ? points[i - 1] : null;
    if (!prev || !Number.isFinite(prev.x) || !Number.isFinite(prev.y)) continue;
    for (let k = 0; k < knots.length; k++) {
      if (segmentDistance(knots[k].x, knots[k].y, prev, point) <= radius) return knots[k];
    }
  }
  return null;
}

/** True when the stone path actually passes through a Gold-Jade Knot zone. */
export function pathRidesKnot(points, lanesOrKnots, radius = KNOT_ZONE_R) {
  return pathKnotHit(points, lanesOrKnots, radius) !== null;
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

