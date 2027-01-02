import { SHEET } from './config.js';
import { iceHallId, iceReportFor } from './ice-report-hall-weather.js';

/** Ice wear core: the pebble grid stones and brooms polish, read
 * back as drag/curl bias by the physics. */



export const ICE_WEAR_COLS = 12;
export const ICE_WEAR_ROWS = 36;
export const ICE_WEAR_BOUNDS = Object.freeze({
  x0: SHEET.hogX, x1: SHEET.backX, y0: -SHEET.halfWidth, y1: SHEET.halfWidth,
});
export const BURNISHED_MM = 1.05;
const FLOOR_MM = 0.72;
const STONE_WEAR = 0.14;
const SWEEP_WEAR = 0.20;
const SIGMA = 0.19;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const round = (v, p) => Math.round(v * 10 ** p) / 10 ** p;
const endOf = (end) => clamp(Math.round(Number.isFinite(end) ? end : 1), 1, 8);

export function createIceWear(hall, end) {
  const report = iceReportFor(hall, endOf(end), 0);
  return {
    hallId: report.hallId,
    basePebbleMm: report.basePebbleMm,
    end: endOf(end),
    cols: ICE_WEAR_COLS, rows: ICE_WEAR_ROWS,
    cells: new Array(ICE_WEAR_COLS * ICE_WEAR_ROWS).fill(report.basePebbleMm),
    version: 0, totalWearMm: 0,
  };
}

function isGrid(g) {
  return !!g && Array.isArray(g.cells)
    && g.cells.length === ICE_WEAR_COLS * ICE_WEAR_ROWS
    && Number.isFinite(g.basePebbleMm);
}

export function ensureIceWear(state) {
  if (!state || typeof state !== 'object') return createIceWear(null, 1);
  const hallId = iceHallId(state.hallId || state.hall);
  if (!isGrid(state.iceWear) || state.iceWear.hallId !== hallId) {
    state.iceWear = createIceWear(hallId, state.end);
  }
  state.iceWear.end = endOf(state.end != null ? state.end : state.iceWear.end);
  return state.iceWear;
}

function gridOf(stateOrGrid) {
  if (isGrid(stateOrGrid)) return stateOrGrid;
  if (stateOrGrid && isGrid(stateOrGrid.iceWear)) return stateOrGrid.iceWear;
  return null;
}

export function iceWearPebbleAt(stateOrGrid, x, y) {
  const g = gridOf(stateOrGrid);
  if (!g || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  const { x0, x1, y0, y1 } = ICE_WEAR_BOUNDS;
  if (x < x0 || x > x1 || y < y0 || y > y1) return null;
  const fx = ((x - x0) / (x1 - x0)) * (ICE_WEAR_ROWS - 1);
  const fy = ((y - y0) / (y1 - y0)) * (ICE_WEAR_COLS - 1);
  const rx = Math.min(ICE_WEAR_ROWS - 2, Math.floor(fx));
  const cy = Math.min(ICE_WEAR_COLS - 2, Math.floor(fy));
  const tx = fx - rx;
  const ty = fy - cy;
  const at = (r, c) => g.cells[r * ICE_WEAR_COLS + c];
  return (at(rx, cy) * (1 - tx) + at(rx + 1, cy) * tx) * (1 - ty)
    + (at(rx, cy + 1) * (1 - tx) + at(rx + 1, cy + 1) * tx) * ty;
}

export function iceWearBiasAt(stateOrGrid, x, y, end) {
  const g = gridOf(stateOrGrid);
  const pebbleMm = iceWearPebbleAt(g, x, y);
  if (pebbleMm == null) return null;
  const drag = 1 - 0.10 * clamp((1.12 - pebbleMm) / (1.12 - FLOOR_MM), 0, 1);
  const e = endOf(end != null ? end : g.end);
  const edge = clamp((Math.abs(y) - 1.35) / (SHEET.halfWidth - 1.35), 0, 1);
  const late = e < 4 ? 0 : clamp((e - 3) / 5, 0, 1);
  const untouched = clamp((pebbleMm - (g.basePebbleMm - 0.06)) / 0.06, 0, 1);
  const curl = 1 + 0.16 * edge * late * untouched;
  if (drag >= 0.9995 && curl <= 1.0005) return null;
  return {
    drag, curl, pebbleMm: round(pebbleMm, 3), iceWear: true,
    burnished: pebbleMm < BURNISHED_MM, frostWing: curl > 1.01,
  };
}

export function stampIceWear(state, stone, dt, sweep) {
  if (!state || !stone || !(dt > 0)) return 0;
  const { x0, x1, y0, y1 } = ICE_WEAR_BOUNDS;
  if (stone.x < x0 - 0.3 || stone.x > x1 + 0.3
    || Math.abs(stone.y) > SHEET.halfWidth) return 0;
  const g = ensureIceWear(state);
  const rate = STONE_WEAR
    + SWEEP_WEAR * clamp(Number.isFinite(sweep) ? sweep : 0, 0, 1);
  const rowM = (x1 - x0) / ICE_WEAR_ROWS;
  const colM = (y1 - y0) / ICE_WEAR_COLS;
  const rC = Math.floor(((stone.x - x0) / (x1 - x0)) * ICE_WEAR_ROWS);
  const cC = Math.floor(((stone.y - y0) / (y1 - y0)) * ICE_WEAR_COLS);
  let worn = 0;
  for (let r = rC - 2; r <= rC + 2; r++) {
    if (r < 0 || r >= ICE_WEAR_ROWS) continue;
    const dx = x0 + (r + 0.5) * rowM - stone.x;
    for (let c = cC - 2; c <= cC + 2; c++) {
      if (c < 0 || c >= ICE_WEAR_COLS) continue;
      const dy = y0 + (c + 0.5) * colM - stone.y;
      const w = Math.exp(-(dx * dx + dy * dy) / (2 * SIGMA ** 2));
      if (w < 0.01) continue;
      const i = r * ICE_WEAR_COLS + c;
      const next = Math.max(FLOOR_MM, g.cells[i] - rate * dt * w);
      worn += g.cells[i] - next;
      g.cells[i] = next;
    }
  }
  if (worn > 0) { g.version += 1; g.totalWearMm += worn; }
  return worn;
}

/** Ice wear reset, pebble readout and summary, on the wear core. */




const clamp_wear_end_evolution = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const round_wear_end_evolution = (v, p) => Math.round(v * 10 ** p) / 10 ** p;
const endOf_wear_end_evolution = (end) => clamp_wear_end_evolution(Math.round(Number.isFinite(end) ? end : 1), 1, 8);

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
  const e = endOf_wear_end_evolution(g.end);
  const late = e < 4 ? 0 : clamp_wear_end_evolution((e - 3) / 5, 0, 1);
  return {
    hallId: g.hallId,
    end: e,
    basePebbleMm: g.basePebbleMm,
    avgPebbleMm: round_wear_end_evolution(sum / g.cells.length, 3),
    fastChannelPct: round_wear_end_evolution((burnished / g.cells.length) * 100, 1),
    burnishedCells: burnished,
    frostWingCurlPct: round_wear_end_evolution(16 * late * (edgeCells ? edgeUntouched / edgeCells : 0), 1),
    version: g.version,
  };
}
