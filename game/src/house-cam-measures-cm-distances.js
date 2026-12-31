/** House Cam measures: centimetre distance from each stone's edge to the button, plus the PiP frame, measure lines and labels drawn over the top-down house view. */

import { SHEET, PALETTE } from './config.js';

export { measureStoneCm, measureHouseStones, drawHouseCamOverlay };

/** House Cam picture-in-picture rectangle in 1280x800 frame pixels (spec M3). */
export const HOUSE_PIP_RECT = Object.freeze({ x: 984, y: 64, w: 280, h: 180 });

/**
 * Orthographic house frustum half-height in metres (spec section 5: 2.6 m).
 * The half-width is derived from the 280x180 PiP aspect (2.6 * 14/9 m)
 * instead of the square 2.6 m in the spec table, so rendering into the
 * 280x180 viewport does not stretch the house rings horizontally.
 * PiP is the spec maximum 280x180, top-right, clear of the call strip.
 * One uniform pixels-per-metre scale then serves both axes, and the
 * projection helpers below line up exactly with the rendered PiP.
 */
export const HOUSE_CAM_HALF_HEIGHT_M = 2.6;
export const HOUSE_CAM_HALF_WIDTH_M = HOUSE_CAM_HALF_HEIGHT_M * (HOUSE_PIP_RECT.w / HOUSE_PIP_RECT.h);

/** Button position in sheet coordinates: x along the sheet, y across it (world Z). */
export const BUTTON = Object.freeze({ x: SHEET.teeX, y: 0 });

const TEAM_COLOURS = { hong: PALETTE.cinnabar, bach: PALETTE.jade };

function stoneRadius(stone) {
  return stone && Number.isFinite(stone.r) && stone.r > 0 ? stone.r : SHEET.stoneR;
}

/**
 * Centimetre measure for one stone: distance from its centre to the button
 * minus the stone radius, in centimetres, rounded. Negative means the stone
 * covers the button. This is the spec M3 formula, kept literal (no clamp).
 */
function measureStoneCm(stone) {
  if (!stone || !Number.isFinite(stone.x) || !Number.isFinite(stone.y)) return null;
  const distM = Math.hypot(stone.x - BUTTON.x, stone.y - BUTTON.y);
  return Math.round((distM - stoneRadius(stone)) * 100);
}

/**
 * Every live stone measured to the button, nearest first. Deterministic
 * tie-break by team then id so equal distances never reorder between runs.
 * inHouse matches rules.js measureButtonDistances (dist <= houseR + r*0.92).
 */
function measureHouseStones(stones) {
  const out = [];
  for (const stone of Array.isArray(stones) ? stones : []) {
    if (!stone || stone.alive === false) continue;
    if (!Number.isFinite(stone.x) || !Number.isFinite(stone.y)) continue;
    const distM = Math.hypot(stone.x - BUTTON.x, stone.y - BUTTON.y);
    const r = stoneRadius(stone);
    out.push({
      id: stone.id,
      team: stone.team,
      x: stone.x,
      y: stone.y,
      distM,
      cm: Math.round((distM - r) * 100),
      inHouse: distM <= SHEET.houseR + r * 0.92,
      stone,
    });
  }
  out.sort((a, b) => (a.distM - b.distM)
    || String(a.team).localeCompare(String(b.team))
    || String(a.id).localeCompare(String(b.id)));
  out.forEach((entry, i) => { entry.rank = i + 1; });
  return out;
}

/** The two nearest live stones to the button: shot rock first, then #2. */
export function nearestTwoStones(stones) {
  return measureHouseStones(stones).slice(0, 2);
}

/** Label for one measured entry, e.g. "SHOT ROCK 12 cm" or "#2 38 cm". */
export function measureLabel(entry) {
  if (!entry) return '';
  const head = entry.rank === 1 && entry.inHouse ? 'SHOT ROCK' : `#${entry.rank}`;
  return `${head} ${entry.cm} cm`;
}

/** One-line summary for the PiP, e.g. "SHOT ROCK 12 cm · #2 38 cm". */
export function houseMeasureSummary(stones) {
  const nearest = nearestTwoStones(stones);
  if (!nearest.length) return 'NO MEASURE';
  return nearest.map(measureLabel).join(' · ');
}

/** Uniform PiP scale in pixels per metre for a rect (default HOUSE_PIP_RECT). */
export function housePipPxPerMetre(rect = HOUSE_PIP_RECT) {
  return Math.min(rect.w / (2 * HOUSE_CAM_HALF_WIDTH_M), rect.h / (2 * HOUSE_CAM_HALF_HEIGHT_M));
}

/**
 * Project a sheet point (x along sheet, y across sheet = world Z) into PiP
 * frame pixels. The house camera looks straight down with sheet +X pointing
 * up in the PiP, so larger x is higher on screen and larger y is to the
 * right. Matches the orthographic rig in
 * broadcast-cameras-3d-follow-aim-house-pip-replay.js exactly.
 */
export function projectHousePip(x, y, rect = HOUSE_PIP_RECT) {
  const scale = housePipPxPerMetre(rect);
  const px = rect.x + rect.w / 2 + (y - BUTTON.y) * scale;
  const py = rect.y + rect.h / 2 - (x - BUTTON.x) * scale;
  return {
    x: px,
    y: py,
    inside: px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h,
  };
}

/** Radius in PiP pixels of a stone as rendered (visual radius, config scale). */
export function housePipStoneRadiusPx(rect = HOUSE_PIP_RECT) {
  return SHEET.stoneR * SHEET.stoneScale * housePipPxPerMetre(rect);
}

function roundedRectPath(g, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + rr, y);
  g.lineTo(x + w - rr, y);
  g.arcTo(x + w, y, x + w, y + rr, rr);
  g.lineTo(x + w, y + h - rr);
  g.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  g.lineTo(x + rr, y + h);
  g.arcTo(x, y + h, x, y + h - rr, rr);
  g.lineTo(x, y + rr);
  g.arcTo(x, y, x + rr, y, rr);
  g.closePath();
}

/** Largest font size <= size at which the whole string fits maxW (no truncation). */
function fitFont(g, str, size, maxW) {
  let fitted = size;
  g.font = `bold ${fitted}px system-ui, sans-serif`;
  while (fitted > 12 && g.measureText(str).width > maxW) {
    fitted -= 0.5;
    g.font = `bold ${fitted}px system-ui, sans-serif`;
  }
  return fitted;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Draw the House Cam HUD overlay on a 2D canvas context: rounded lacquer
 * frame with gold border, "HOUSE CAM" title, measure lines from the button
 * to the two nearest stones with team-coloured rings, rank chips, and the
 * cm summary pill (whole line, shrink-to-fit). The PiP scene itself is rendered underneath (WebGL
 * viewport or render target); this only draws on top and never clears.
 * Returns layout data for the sidecar: rect, summary and per-stone measures
 * with pixel endpoints. All text is bold 16px or larger.
 */
function drawHouseCamOverlay(g, stones, options = {}) {
  const rect = options.rect || HOUSE_PIP_RECT;
  const title = options.title == null ? 'HOUSE CAM' : String(options.title);
  const nearest = nearestTwoStones(stones);
  const summary = nearest.length ? nearest.map(measureLabel).join(' · ') : 'NO MEASURE';
  const buttonPx = projectHousePip(BUTTON.x, BUTTON.y, rect);
  const stoneRPx = housePipStoneRadiusPx(rect);

  const measures = nearest.map((entry) => {
    const to = projectHousePip(entry.x, entry.y, rect);
    return {
      rank: entry.rank,
      id: entry.id,
      team: entry.team,
      cm: entry.cm,
      inHouse: entry.inHouse,
      label: measureLabel(entry),
      from: { x: buttonPx.x, y: buttonPx.y },
      to: { x: to.x, y: to.y },
    };
  });

  if (!g) return { rect: { ...rect }, title, summary, button: buttonPx, measures };

  g.save();

  // Measure lines and stone rings, clipped to the PiP interior.
  g.save();
  roundedRectPath(g, rect.x + 3, rect.y + 3, rect.w - 6, rect.h - 6, 10);
  g.clip();
  for (const m of measures) {
    const colour = TEAM_COLOURS[m.team] || PALETTE.gold;
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(255,255,255,0.85)';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(m.from.x, m.from.y);
    g.lineTo(m.to.x, m.to.y);
    g.stroke();
    g.strokeStyle = colour;
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(m.from.x, m.from.y);
    g.lineTo(m.to.x, m.to.y);
    g.stroke();
    g.beginPath();
    g.arc(m.to.x, m.to.y, stoneRPx + 3, 0, Math.PI * 2);
    g.stroke();
  }
  // Button marker.
  g.beginPath();
  g.arc(buttonPx.x, buttonPx.y, 5, 0, Math.PI * 2);
  g.fillStyle = PALETTE.goldBright;
  g.fill();
  g.lineWidth = 2;
  g.strokeStyle = PALETTE.deep;
  g.stroke();
  g.restore();

  // Rank chips beside each measured stone.
  g.font = 'bold 16px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (const m of measures) {
    const label = `#${m.rank}`;
    const w = g.measureText(label).width + 12;
    const cx = clamp(m.to.x + stoneRPx + w / 2 + 2, rect.x + w / 2 + 4, rect.x + rect.w - w / 2 - 4);
    const cy = clamp(m.to.y - stoneRPx - 8, rect.y + 34, rect.y + rect.h - 40);
    roundedRectPath(g, cx - w / 2, cy - 11, w, 22, 11);
    g.fillStyle = 'rgba(122,23,18,0.9)';
    g.fill();
    g.fillStyle = '#FFFFFF';
    g.fillText(label, cx, cy + 1);
  }

  // Cm label chip at the midpoint of the shot-rock measure line, so
  // the measurement reads on the line itself, not only in the footer.
  if (measures.length) {
    const m = measures[0];
    const label = `${m.cm} cm`;
    g.font = 'bold 15px system-ui, sans-serif';
    const w = g.measureText(label).width + 16;
    const cx = clamp((m.from.x + m.to.x) / 2, rect.x + w / 2 + 4, rect.x + rect.w - w / 2 - 4);
    const cy = clamp((m.from.y + m.to.y) / 2 - 14, rect.y + 40, rect.y + rect.h - 72);
    roundedRectPath(g, cx - w / 2, cy - 11, w, 22, 11);
    g.fillStyle = 'rgba(255,248,236,0.95)';
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = TEAM_COLOURS[nearest[0].team] || PALETTE.gold;
    g.stroke();
    g.fillStyle = '#2B1B12';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(label, cx, cy + 1);
  }

  // Title pill, top-left inside the frame.
  if (title) {
    fitFont(g, title, 17, rect.w - 40);
    const w = g.measureText(title).width + 24;
    roundedRectPath(g, rect.x + 8, rect.y + 8, w, 26, 13);
    g.fillStyle = 'rgba(122,23,18,0.9)';
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = PALETTE.gold;
    g.stroke();
    g.fillStyle = PALETTE.goldBright;
    g.textAlign = 'left';
    g.fillText(title, rect.x + 20, rect.y + 22);
  }

  // Cm summary pill along the bottom inside the frame; the whole
  // measure line always fits by shrinking, never by truncating.
  fitFont(g, summary, 18, rect.w - 36);
  roundedRectPath(g, rect.x + 8, rect.y + rect.h - 34, rect.w - 16, 26, 13);
  g.fillStyle = 'rgba(122,23,18,0.9)';
  g.fill();
  g.lineWidth = 2;
  g.strokeStyle = PALETTE.gold;
  g.stroke();
  g.fillStyle = '#FFFFFF';
  g.textAlign = 'center';
  g.fillText(summary, rect.x + rect.w / 2, rect.y + rect.h - 20);

  // Rounded lacquer frame (4px) with gold border (2px), kept inside rect.
  roundedRectPath(g, rect.x + 2, rect.y + 2, rect.w - 4, rect.h - 4, 12);
  g.lineWidth = 4;
  g.strokeStyle = PALETTE.deep;
  g.stroke();
  roundedRectPath(g, rect.x + 5, rect.y + 5, rect.w - 10, rect.h - 10, 10);
  g.lineWidth = 2;
  g.strokeStyle = PALETTE.gold;
  g.stroke();

  g.restore();
  return { rect: { ...rect }, title, summary, button: buttonPx, measures };
}
