/** ICE REPORT chip drawing; the hall-weather physics (conditions, drift,
 * iceReportFor) lives in physics/pebble-wear-and-ice-drift.js (FIX9
 * Part C) and is re-exported here for existing importers. */

import { iceReportFor } from './physics/pebble-wear-and-ice-drift.js';

export {
  ICE_HALL_IDS, iceHallId, iceReportFor, iceReportForState, frostSparklePoints,
} from './physics/pebble-wear-and-ice-drift.js';

export const ICE_REPORT_RECT = Object.freeze({ x: 12, y: 100, w: 150, h: 40 });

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
