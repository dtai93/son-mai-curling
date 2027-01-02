/** Lacquer inlay fast lanes: mother-of-pearl (xà cừ, +8% glide) and
 * eggshell (vỏ trứng, +25% curl) tiles revealed by wear from End 3, fixed
 * by match seed, plus the polished lacquer-lane bias a stone rides (lane
 * drag 1-0.12s / curl 1+0.15s, Gold-Jade Knot drag 0.78 / curl 1.22).
 * Moved from lacquer-inlay-ice.js and lacquer-lanes-remember-every-path.js
 * in FIX9 Part C; numbers unchanged. Leaf module: mulberry32 / seedFrom
 * below mirror random.js exactly. */

// Deterministic Mulberry32 PRNG (mirror of random.js).
function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seedFrom(text) {
  let h = 2166136261;
  const s = String(text);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}


/** HUD legend for the inlay tiles. */
export const INLAY_LEGEND = 'XÀ CỪ +GLIDE · VỎ TRỨNG +CURL';

/**
 * Deterministic inlay tiles for a match. No tiles before End 3. From End 3
 * the worn pebble exposes 4-6 elliptical tiles past the hog line
 * (x 30.8-34.6 m), offset to either flank (|y| 0.85-1.55 m) so the centre
 * draw path and stones resting on it stay clear; a stone must be played
 * out to a flank to ride one. Both kinds and both flanks always appear.
 * Same seed and wear always give the same tiles; raising wear only adds
 * tiles and widens the ones already showing, never moves them.
 *
 * @param {number|string} [seed] Match seed (default 1).
 * @param {number} [end] End number; below 3 returns [].
 * @param {number} [wear] Ice wear 0..1; defaults from the end
 *   (End 3 = 0, End 8 = 1). Drives tile count (4 + round(2*wear)) and size.
 * @returns {Array<{id: string, kind: 'pearl'|'eggshell', x: number,
 *   y: number, rx: number, ry: number, angle: number, strength: number}>}
 *   Ellipse tiles in sheet metres; angle in radians, strength 0..1.
 */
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

/**
 * Tiles for a game state, derived from state.seed / state.end and
 * state.inlayWear (or state.wear). The result is cached on
 * state.inlayTiles, keyed by seed/end/wear, so live physics, the aim
 * preview, plans and the landing forecast all read the identical tiles
 * and a new end re-derives instead of serving stale ones. A preset
 * state.inlayTiles array (e.g. a staged scene) is adopted as-is for the
 * current seed/end/wear. Returns [] before End 3.
 *
 * @param {object} [state] Game state: seed, end, inlayWear/wear, inlayTiles.
 * @returns {Array<object>} Tiles as from generateInlayTiles.
 */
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

/**
 * Ice bias at a sheet point from the inlay tiles covering it. Pearl at
 * full strength multiplies drag by 0.92 (+8% glide); eggshell multiplies
 * curl by 1.25 (+25% curl). The effect fades smoothly to nothing at the
 * ellipse edge (cosine falloff, scaled by tile strength), and overlapping
 * tiles stack multiplicatively.
 *
 * @param {Array<object>} [tiles] Tiles from generateInlayTiles.
 * @param {number} x Sheet x in metres.
 * @param {number} y Sheet y in metres.
 * @returns {{drag: number, curl: number, inlay: true,
 *   kind: 'pearl'|'eggshell', tileId: string}|null}
 *   Bias multipliers, or null when no tile covers the point. kind/tileId
 *   name the strongest tile under the point.
 */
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

/**
 * Merge two ice biases (e.g. lacquer-lane bias with inlay bias): drag and
 * curl multiply, other flags (knot, team, inlay, kind, tileId) carry over.
 * Either side may be null.
 *
 * @param {object|null} [a] Bias {drag, curl, ...} or null.
 * @param {object|null} [b] Bias {drag, curl, ...} or null.
 * @returns {object|null} Merged bias, the non-null side, or null.
 */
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

/** The six seed-fixed tile seats, in reveal order. Kinds and flanks are
 * dealt alternating-then-shuffled so any revealed prefix of 4+ holds both
 * kinds on both sides; seats keep their distance from each other. */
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
    // 0.292 m): flatten the tilt until its flank edge stays off centre.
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

// --- Polished lacquer-lane bias and Gold-Jade Knots (from
// lacquer-lanes-remember-every-path.js) ---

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

/** Radius (metres) of the Gold-Jade Knot zone: the same disc laneBiasFor boosts. */
export const KNOT_ZONE_R = 0.45;

/**
 * Knot hit-test for one point. `lanesOrKnots` is either a lane list (knots are
 * braided from it via findLacquerKnots) or a precomputed knot list
 * ([{x, y}, ...], e.g. snapshotted before a shot so the moving stone's own
 * fresh lane cannot braid a new knot under itself). Returns the knot hit, or null.
 */
export function knotHitTest(lanesOrKnots, point, radius = KNOT_ZONE_R) {
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  const knots = knotsOf(lanesOrKnots);
  for (let i = 0; i < knots.length; i++) {
    if (Math.hypot(point.x - knots[i].x, point.y - knots[i].y) <= radius) return knots[i];
  }
  return null;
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

function knotsOf(lanesOrKnots) {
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

export function laneBiasFor(lanes, stone) {
  if (!lanes || !stone) return null;
  if (knotHitTest(lanes, stone)) {
    return { drag: 0.78, curl: 1.22, knot: true };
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
  return { drag: 1 - 0.12 * s, curl: 1 + 0.15 * s, team: best.team };
}

export const LANE_HALF = 0.27;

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

function segmentDistance(x, y, a, b) {
  const q = closestOnSegment({ x, y }, a, b);
  return Math.hypot(x - q.x, y - q.y);
}
