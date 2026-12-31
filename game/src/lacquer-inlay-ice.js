/** Lacquer inlay ice: mother-of-pearl (xà cừ) and eggshell (vỏ trứng) tiles
 * set into the sheet, revealed as the pebble wears from End 3 on. Pearl
 * glides (+8%, drag 0.92); eggshell grips the turn (+25% curl, curl 1.25).
 * The layout is fixed by the match seed — the same inlay all match — while
 * wear (defaulted from the end) exposes more tiles and widens them. */

import { mulberry32, seedFrom } from './random.js';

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
