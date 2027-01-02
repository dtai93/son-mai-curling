import { SHEET } from './config.js';
import { broomById } from './data-skips.js';
import { mulberry32, seedFrom } from './random.js';

/** Lacquer lanes core: remembered paths polish the ice, gold-jade
 * knots braid where lanes cross, and riding a lane biases drag/curl. */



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

/** Lacquer inlay ice: mother-of-pearl (xà cừ, +8% glide) and eggshell (vỏ trứng, +25% curl) tiles revealed by wear from End 3, fixed by match seed. */



/** HUD legend for the inlay tiles. */
export const INLAY_LEGEND = 'XÀ CỪ +GLIDE · VỎ TRỨNG +CURL';

/** Deterministic inlay tiles for a match. No tiles before End 3. From End 3 */
export function generateInlayTiles(seed, end, wear) {
  const e = Number.isFinite(end) ? Math.round(end) : 1;
  if (e < 3) return [];
  const w = Number.isFinite(wear) ? clamp(wear, 0, 1) : wearForEnd(e);
  const count = 4 + Math.round(w * 2);
  const layout = inlayLayout(seed);
  const grow = 0.82 + 0.36 * w;
  const tiles = [];
  for (let i = 0; i < count; i++) {
    const base = layout[i];
    tiles.push({
      id: base.id,
      kind: base.kind,
      x: base.x,
      y: base.y,
      rx: Math.min(0.58, base.rx * grow),
      ry: Math.min(0.27, base.ry * grow),
      angle: base.angle,
      strength: 1,
    });
  }
  return tiles;
}

/** Tiles for a game state, derived from state.seed / state.end and */
export function inlayTilesForState(state) {
  if (!state || typeof state !== 'object') return [];
  const end = Number.isFinite(state.end) ? Math.round(state.end) : 1;
  if (end < 3) return [];
  const seed = state.seed != null ? state.seed : state.inlaySeed != null ? state.inlaySeed : 1;
  const wear = Number.isFinite(state.inlayWear) ? state.inlayWear
    : Number.isFinite(state.wear) ? state.wear : null;
  const key = `${seed}|${end}|${wear == null ? '' : wear}`;
  if (Array.isArray(state.inlayTiles) && state.inlayTilesKey === key) return state.inlayTiles;
  if (Array.isArray(state.inlayTiles) && state.inlayTiles.length && state.inlayTilesKey == null) {
    try { state.inlayTilesKey = key; } catch (err) { void err; }
    return state.inlayTiles;
  }
  const tiles = generateInlayTiles(seed, end, wear == null ? undefined : wear);
  try {
    state.inlayTiles = tiles;
    state.inlayTilesKey = key;
  } catch (err) { void err; }
  return tiles;
}

/** Ice bias at a sheet point from the inlay tiles covering it. Pearl at */
export function inlayBiasAt(tiles, x, y) {
  if (!Array.isArray(tiles) || !tiles.length) return null;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  let drag = 1;
  let curl = 1;
  let best = null;
  let bestF = 0;
  for (let i = 0; i < tiles.length; i++) {
    const tile = tiles[i];
    if (!tile || !(tile.rx > 0) || !(tile.ry > 0)) continue;
    const dx = x - tile.x;
    const dy = y - tile.y;
    const reach = Math.max(tile.rx, tile.ry);
    if (dx * dx + dy * dy > reach * reach) continue;
    const cos = Math.cos(tile.angle || 0);
    const sin = Math.sin(tile.angle || 0);
    const lx = (dx * cos + dy * sin) / tile.rx;
    const ly = (-dx * sin + dy * cos) / tile.ry;
    const q = lx * lx + ly * ly;
    if (q >= 1) continue;
    const strength = Number.isFinite(tile.strength) ? clamp(tile.strength, 0, 1) : 1;
    const f = strength * 0.5 * (1 + Math.cos(Math.PI * Math.sqrt(q)));
    if (f <= 0.001) continue;
    if (tile.kind === 'pearl') drag *= 1 - 0.08 * f;
    else if (tile.kind === 'eggshell') curl *= 1 + 0.25 * f;
    else continue;
    if (f > bestF) {
      bestF = f;
      best = tile;
    }
  }
  if (!best) return null;
  return { drag, curl, inlay: true, kind: best.kind, tileId: best.id };
}

/** Merge two ice biases (e.g. lacquer-lane bias with inlay bias): drag and */
export function mergeIceBias(a, b) {
  if (!a) return b || null;
  if (!b) return a;
  const merged = {
    ...a,
    ...b,
    drag: (Number.isFinite(a.drag) ? a.drag : 1) * (Number.isFinite(b.drag) ? b.drag : 1),
    curl: (Number.isFinite(a.curl) ? a.curl : 1) * (Number.isFinite(b.curl) ? b.curl : 1),
  };
  if (a.knot || b.knot) merged.knot = true;
  return merged;
}

/** Default wear from the end: fresh inlay showing at End 3, fully worn by End 8. */
function wearForEnd(end) {
  return clamp((Math.min(8, end) - 3) / 5, 0, 1);
}

const layoutCache = new Map();

/** The six seed-fixed tile seats, in reveal order. Kinds and flanks are */
function inlayLayout(seed) {
  const key = String(seed == null ? 1 : seed);
  const cached = layoutCache.get(key);
  if (cached) return cached;
  const rand = mulberry32(seedFrom(`lacquer-inlay:${key}`));
  const kinds = shuffled(rand, ['pearl', 'eggshell', 'pearl', 'eggshell', 'pearl', 'eggshell']);
  const signs = shuffled(rand, [1, -1, 1, -1, 1, -1]);
  const seats = [];
  for (let i = 0; i < 6; i++) {
    let bestSeat = null;
    let bestClear = -Infinity;
    for (let attempt = 0; attempt < 40; attempt++) {
      const seat = {
        id: `inlay-${i + 1}`,
        kind: kinds[i],
        x: 30.8 + rand() * 3.8,
        y: signs[i] * (0.85 + rand() * 0.7),
        rx: 0.40 + rand() * 0.16,
        ry: 0.18 + rand() * 0.08,
        angle: (rand() - 0.5) * 0.6,
      };
      let clear = Infinity;
      for (let j = 0; j < seats.length; j++) {
        clear = Math.min(clear, Math.hypot(seat.x - seats[j].x, seat.y - seats[j].y));
      }
      if (clear > bestClear) {
        bestClear = clear;
        bestSeat = seat;
      }
      if (clear >= 1.15) break;
    }
    // Keep the rotated ellipse clear of the centre path (stone radius
    for (let guard = 0; guard < 8; guard++) {
      const extent = Math.hypot(
        bestSeat.rx * 1.18 * Math.sin(bestSeat.angle),
        bestSeat.ry * 1.18 * Math.cos(bestSeat.angle),
      );
      if (Math.abs(bestSeat.y) - extent >= 0.34) break;
      bestSeat.angle *= 0.6;
    }
    seats.push(bestSeat);
  }
  if (layoutCache.size > 64) layoutCache.clear();
  layoutCache.set(key, seats);
  return seats;
}

function shuffled(rand, list) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

function clamp(value, lo, hi) {
  return Math.max(lo, Math.min(hi, value));
}

/** Lacquer lane ageing, resurfacing and seeding, on the lanes core. */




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
