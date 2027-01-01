/** Ice report chip and frost sparkles, on the ice-report core. */
import {
  ICE_REPORT_RECT, ICE_HALL_IDS, iceHallId, iceReportFor, clamp, round,
} from './ice-report-core.js';

export { ICE_REPORT_RECT, ICE_HALL_IDS, iceHallId, iceReportFor };

export function iceReportForState(state) {
  if (!state) return iceReportFor(null, 1, 0);
  return iceReportFor(state.hallId || state.hall, state.end, state.stonesThrown);
}

/**
 * Deterministic frost-sparkle points on the sheet (world x/y metres) for
 * the Huế world dressing: same seed, same sparkle, every capture.
 */
export function frostSparklePoints(seed, count) {
  let a = ((seed >>> 0) || 1) * 2654435761 >>> 0;
  const rand = () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const n = clamp(Math.round(count || 220), 0, 600);
  const points = [];
  for (let i = 0; i < n; i++) {
    points.push({
      x: round(2 + rand() * 36.5, 3),
      y: round((rand() * 2 - 1) * 2.0, 3),
      r: round(0.02 + rand() * 0.045, 3),
      a: round(0.35 + rand() * 0.6, 3),
    });
  }
  return points;
}

/**
 * Draw the ICE REPORT chip (max 150x40) on a 2D canvas: icon +
 * temperature + speed/curl arrows, nothing else (FIX2 H). `record` is an
 * optional text recorder (text, x, y, size, maxW) so the HUD layout log
 * gates the drawn text exactly like every other HUD string.
 */
export function drawIceReportChip(g, report, rect, record) {
  const r = rect || ICE_REPORT_RECT;
  const rep = report && report.chipText ? report : iceReportFor(null, 1, 0);
  if (!g) return r;
  g.save();
  const rad = 8;
  g.beginPath();
  g.moveTo(r.x + rad, r.y);
  g.lineTo(r.x + r.w - rad, r.y);
  g.quadraticCurveTo(r.x + r.w, r.y, r.x + r.w, r.y + rad);
  g.lineTo(r.x + r.w, r.y + r.h - rad);
  g.quadraticCurveTo(r.x + r.w, r.y + r.h, r.x + r.w - rad, r.y + r.h);
  g.lineTo(r.x + rad, r.y + r.h);
  g.quadraticCurveTo(r.x, r.y + r.h, r.x, r.y + r.h - rad);
  g.lineTo(r.x, r.y + rad);
  g.quadraticCurveTo(r.x, r.y, r.x + rad, r.y);
  g.closePath();
  g.fillStyle = 'rgba(16,42,66,0.94)';
  g.fill();
  g.lineWidth = 1.5;
  g.strokeStyle = rep.frost >= 0.5 ? '#BFE3FF' : rep.gloss >= 0.8 ? '#8FE8FF' : '#C9A227';
  g.stroke();
  const label = `ICE ${rep.chipText}`;
  g.font = '800 17px system-ui, Arial, Helvetica, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#EAF6FF';
  g.fillText(label, r.x + r.w / 2, r.y + r.h / 2 + 1, r.w - 14);
  if (record) {
    const w = Math.min(g.measureText(label).width, r.w - 14);
    record(label, r.x + r.w / 2, r.y + r.h / 2 + 1, 17, r.w - 14, w);
  }
  g.restore();
  return r;
}
