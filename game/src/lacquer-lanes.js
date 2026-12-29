/** Gold-leaf lanes polished into the pebble. A later stone rides them faster and curls a little harder. */

import { SHEET } from './config.js';

export const LANE_HALF = 0.27;
const MAX_LANES = 6;

export function laneBiasFor(lanes, stone) {
  if (!lanes || !stone) return null;
  for (let i = 0; i < lanes.length; i++) {
    const lane = lanes[i];
    if (!lane || lane.ownerId === stone.id) continue;
    if (!lane.points || lane.points.length < 2) continue;
    if (nearPolyline(lane.points, stone.x, stone.y, LANE_HALF)) {
      return { drag: 0.9, curl: 1.14 };
    }
  }
  return null;
}

export function polishFromStone(state, stone, swept) {
  if (!state || !state.lanes || !stone || !stone.alive) return;
  if (stone.x < SHEET.hogX - 0.4) return;
  let lane = null;
  for (let i = 0; i < state.lanes.length; i++) {
    if (state.lanes[i].ownerId === stone.id) lane = state.lanes[i];
  }
  if (!lane) {
    while (state.lanes.length >= MAX_LANES) state.lanes.shift();
    lane = {
      ownerId: stone.id,
      team: stone.team,
      points: [],
      heat: swept ? 0.85 : 0.55,
    };
    state.lanes.push(lane);
    state.lanesUsed = (state.lanesUsed || 0) + 1;
  }
  const last = lane.points[lane.points.length - 1];
  if (!last || Math.hypot(stone.x - last.x, stone.y - last.y) > 0.42) {
    lane.points.push({ x: stone.x, y: stone.y });
    if (lane.points.length > 42) lane.points.shift();
  }
  if (swept) lane.heat = Math.min(1, (lane.heat || 0.5) + 0.015);
}

export function seedLane(ownerId, team, points) {
  return {
    ownerId,
    team,
    points: points.map((point) => ({ x: point.x, y: point.y })),
    heat: 0.92,
  };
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
