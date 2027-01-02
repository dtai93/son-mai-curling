/** Lacquer lanes core: remembered paths polish the ice, gold-jade
 * knots braid where lanes cross, and riding a lane biases drag/curl. */
import { SHEET } from './config.js';
import { broomById } from './data-skips.js';

export function findLacquerKnots(lanes) {
  const knots = [];
  const list = lanes || [];
  for (let i = 0; i < list.length && knots.length < 4; i++) {
    for (let j = 0; j < list.length && knots.length < 4; j++) {
      if (list[i].team !== 'hong' || list[j].team !== 'bach') continue;
      const hit = closestApproach(list[i].points, list[j].points);
      if (!hit || hit.dist > 0.42) continue;
      if (knots.some((k) => Math.hypot(k.x - hit.x, k.y - hit.y) < 1.2)) continue;
      knots.push({ x: hit.x, y: hit.y, boost: 0.22 });
    }
  }
  return knots;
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

/** Radius (metres) of the Gold-Jade Knot zone: the same disc laneBiasFor boosts. */
export const KNOT_ZONE_R = 0.45;

/** Knot hit-test for one point. `lanesOrKnots` is either a lane list (knots are */
export function knotHitTest(lanesOrKnots, point, radius = KNOT_ZONE_R) {
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  const knots = knotsOf(lanesOrKnots);
  for (let i = 0; i < knots.length; i++) {
    if (Math.hypot(point.x - knots[i].x, point.y - knots[i].y) <= radius) return knots[i];
  }
  return null;
}
export function knotsOf(lanesOrKnots) {
  const list = lanesOrKnots || [];
  const lanes = [];
  const knots = [];
  for (let i = 0; i < list.length; i++) {
    const entry = list[i];
    if (!entry) continue;
    if (Array.isArray(entry.points)) lanes.push(entry);
    else if (Number.isFinite(entry.x) && Number.isFinite(entry.y)) knots.push(entry);
  }
  return lanes.length ? knots.concat(findLacquerKnots(lanes)) : knots;
}

/** Knot curl stays 1.22 unless a lane (or the list) asks for a harder braid.
 * The value lives on the lane object so a rollout that copies each lane
 * keeps the same braid the live stone rides. */
export function knotCurlOf(lanes) {
  let custom = lanes && typeof lanes.knotCurl === 'number' ? lanes.knotCurl : 0;
  const list = lanes || [];
  for (let i = 0; i < list.length; i++) {
    const lane = list[i];
    if (lane && typeof lane.knotCurl === 'number' && lane.knotCurl > custom) custom = lane.knotCurl;
  }
  return custom > 1.22 ? custom : 1.22;
}

/** One heading kick (radians) as the stone enters the braid. 0 keeps the old knot. */
export function kickRadOf(lanes) {
  let kick = lanes && typeof lanes.kickRad === 'number' ? lanes.kickRad : 0;
  const list = lanes || [];
  for (let i = 0; i < list.length; i++) {
    const lane = list[i];
    if (lane && typeof lane.kickRad === 'number' && Math.abs(lane.kickRad) > Math.abs(kick)) kick = lane.kickRad;
  }
  return kick;
}

/** Lane curl stays 1 + 0.15·strength unless that lane sets curlGain. */
export function laneCurlOf(lane) {
  const gain = lane && typeof lane.curlGain === 'number' ? lane.curlGain : 0.15;
  return 1 + gain * strengthOf(lane);
}

export function laneBiasFor(lanes, stone) {
  if (!lanes || !stone) return null;
  if (knotHitTest(lanes, stone)) {
    return { drag: 0.78, curl: knotCurlOf(lanes), knot: true, kickRad: kickRadOf(lanes) };
  }
  let best = null;
  for (let i = 0; i < lanes.length; i++) {
    const lane = lanes[i];
    if (!lane || lane.ownerId === stone.id) continue;
    if (!lane.points || lane.points.length < 2) continue;
    if (!nearPolyline(lane.points, stone.x, stone.y, LANE_HALF)) continue;
    if (!best || strengthOf(lane) > strengthOf(best)) best = lane;
  }
  if (!best) return null;
  const s = strengthOf(best);
  return { drag: 1 - 0.12 * s, curl: laneCurlOf(best), team: best.team };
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

export const LANE_HALF = 0.27;
const MAX_LANES = 10;

export function strengthOf(lane) {
  if (typeof lane.strength === 'number') return lane.strength;
  if (typeof lane.heat === 'number') return lane.heat;
  return 0.92;
}

function closestApproach(aPoints, bPoints) {
  if (!aPoints || !bPoints || aPoints.length < 2 || bPoints.length < 2) return null;
  let best = null;
  for (let i = 1; i < aPoints.length; i++) {
    for (let j = 1; j < bPoints.length; j++) {
      const hit = segmentClosest(aPoints[i - 1], aPoints[i], bPoints[j - 1], bPoints[j]);
      if (!best || hit.dist < best.dist) best = hit;
    }
  }
  return best;
}

function segmentClosest(p1, p2, p3, p4) {
  let best = { dist: Infinity, x: p1.x, y: p1.y };
  const samples = [p1, p2];
  for (let i = 0; i < samples.length; i++) {
    const q = closestOnSegment(samples[i], p3, p4);
    const d = Math.hypot(samples[i].x - q.x, samples[i].y - q.y);
    if (d < best.dist) best = { dist: d, x: (samples[i].x + q.x) / 2, y: (samples[i].y + q.y) / 2 };
  }
  const ends = [p3, p4];
  for (let i = 0; i < ends.length; i++) {
    const q = closestOnSegment(ends[i], p1, p2);
    const d = Math.hypot(ends[i].x - q.x, ends[i].y - q.y);
    if (d < best.dist) best = { dist: d, x: (ends[i].x + q.x) / 2, y: (ends[i].y + q.y) / 2 };
  }
  return best;
}

function closestOnSegment(p, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = dx * dx + dy * dy;
  if (len < 1e-8) return { x: a.x, y: a.y };
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len;
  t = Math.max(0, Math.min(1, t));
  return { x: a.x + dx * t, y: a.y + dy * t };
}

function nearPolyline(points, x, y, half) {
  for (let i = 1; i < points.length; i++) {
    if (segmentDistance(x, y, points[i - 1], points[i]) <= half) return true;
  }
  return false;
}

export function segmentDistance(x, y, a, b) {
  const q = closestOnSegment({ x, y }, a, b);
  return Math.hypot(x - q.x, y - q.y);
}
