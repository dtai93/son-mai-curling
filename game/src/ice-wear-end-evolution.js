/** Ice wear reset, pebble readout and summary, on the wear core. */
import {
  ICE_WEAR_COLS, ICE_WEAR_ROWS, ICE_WEAR_BOUNDS, BURNISHED_MM,
  createIceWear, ensureIceWear, iceWearBiasAt, stampIceWear, iceWearPebbleAt,
} from './ice-wear-core.js';

export {
  ICE_WEAR_COLS, ICE_WEAR_ROWS, ICE_WEAR_BOUNDS, BURNISHED_MM,
  createIceWear, ensureIceWear, iceWearBiasAt, stampIceWear, iceWearPebbleAt,
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const round = (v, p) => Math.round(v * 10 ** p) / 10 ** p;
const endOf = (end) => clamp(Math.round(Number.isFinite(end) ? end : 1), 1, 8);

export function resetIceWear(state) {
  if (!state || typeof state !== 'object') return null;
  state.iceWear = createIceWear(state.hallId || state.hall, state.end);
  return iceWearSummary(state);
}

export function iceWearSummary(state) {
  const g = state && typeof state === 'object'
    ? ensureIceWear(state) : createIceWear(null, 1);
  let sum = 0;
  let burnished = 0;
  let edgeCells = 0;
  let edgeUntouched = 0;
  for (let r = 0; r < ICE_WEAR_ROWS; r++) {
    for (let c = 0; c < ICE_WEAR_COLS; c++) {
      const v = g.cells[r * ICE_WEAR_COLS + c];
      sum += v;
      if (v < BURNISHED_MM) burnished += 1;
      if (c < 2 || c >= ICE_WEAR_COLS - 2) {
        edgeCells += 1;
        if (v >= g.basePebbleMm - 0.02) edgeUntouched += 1;
      }
    }
  }
  const e = endOf(g.end);
  const late = e < 4 ? 0 : clamp((e - 3) / 5, 0, 1);
  return {
    hallId: g.hallId,
    end: e,
    basePebbleMm: g.basePebbleMm,
    avgPebbleMm: round(sum / g.cells.length, 3),
    fastChannelPct: round((burnished / g.cells.length) * 100, 1),
    burnishedCells: burnished,
    frostWingCurlPct: round(16 * late * (edgeCells ? edgeUntouched / edgeCells : 0), 1),
    version: g.version,
  };
}
