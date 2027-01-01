/** House Cam measures + FIX4 item 0 tactical view: centimetre distance from each stone's edge to the button, plus a clean top-down house painted over the PiP (rings, team-coloured stones numbered 1/2/3, the three plan paths as gold/red/jade arrows with their win % at the tips, measure lines and the cm summary pill). The readable 2D tactics inside the 3D shot, restoring the information density of 193edd3. */

import { SHEET, PALETTE } from './config.js';

export { measureStoneCm, measureHouseStones, drawHouseCamOverlay, setHouseCamPlans };

/** House Cam tactical rectangle in 1280x800 frame pixels (FIX4 item 0: about 330x240, top-right). Excluded from the opaque-UI gate. */
export const HOUSE_PIP_RECT = Object.freeze({ x: 938, y: 64, w: 330, h: 240 });

/**
 * Orthographic house frustum half-height in metres (spec section 5: 2.6 m).
 * The half-width is derived from the 330x240 PiP aspect instead of the
 * square 2.6 m in the spec table, so rendering into the PiP viewport
 * does not stretch the house rings horizontally. One uniform
 * pixels-per-metre scale then serves both axes, and the projection
 * helpers below line up exactly with the rendered PiP underneath the
 * tactical overlay.
 */
export const HOUSE_CAM_HALF_HEIGHT_M = 2.6;
export const HOUSE_CAM_HALF_WIDTH_M = HOUSE_CAM_HALF_HEIGHT_M * (HOUSE_PIP_RECT.w / HOUSE_PIP_RECT.h);

/** Button position in sheet coordinates: x along the sheet, y across it (world Z). */
export const BUTTON = Object.freeze({ x: SHEET.teeX, y: 0 });

const TEAM_COLOURS = { hong: PALETTE.cinnabar, bach: PALETTE.jade };

/** FIX4 item 0 plan-arrow colours: come-around/draw gold, takeout red, freeze jade. */
export const PLAN_ARROW_COLOURS = Object.freeze({
  come: '#E8A812', 'come-around': '#E8A812', draw: '#E8A812',
  takeout: '#E83A1E', double: '#E83A1E', freeze: '#0E9C7A',
});

// The renderer calls drawHouseCamOverlay(hudCtx, stones) with no plan
// data, but the HUD (drawn just before the overlay) owns the real
// planOutcomes, so it hands them over here each frame. Options.plans
// on the overlay call wins when a caller supplies it directly.
let houseCamPlans = null;
let houseCamThrower = null;
function setHouseCamPlans(plans, thrower) {
  houseCamPlans = Array.isArray(plans) && plans.length ? plans.slice(0, 3) : null;
  houseCamThrower = thrower || null;
}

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

/** Sheet-space target of one plan arrow: its real simulated stop point,
 * except a takeout, whose arrow ends on the shot rock it removes (the
 * nearest live stone of the other team), and a freeze with no stop
 * point, which bites the front of that same stone. */
function planArrowTarget(plan, ranked, thrower) {
  const id = plan.id || plan.callId || '';
  const opp = thrower === 'bach' ? 'hong' : 'bach';
  const shotRock = ranked.find((entry) => entry.team === opp) || ranked[0] || null;
  if ((id === 'takeout' || id === 'double') && shotRock) {
    return { x: shotRock.x, y: shotRock.y };
  }
  if (Number.isFinite(plan.stopX) && Number.isFinite(plan.stopY)) {
    return { x: plan.stopX, y: plan.stopY };
  }
  if (id === 'freeze' && shotRock) {
    return { x: shotRock.x - SHEET.stoneR * 1.7, y: shotRock.y };
  }
  return { x: BUTTON.x, y: BUTTON.y };
}

/**
 * Draw the FIX4 tactical House Cam on a 2D canvas context: a clean
 * top-down house (pale ice, blue/white/red rings, tee and centre
 * lines) painted over the WebGL PiP, every live stone as a
 * team-coloured disc with a dark outline, the three counting stones
 * numbered 1/2/3 on the disc, measure lines from the button to the
 * two nearest, the three plan paths as curved arrows (come-around
 * gold, takeout red, freeze jade) ending at their real stop/target
 * with the plan win % in a pill at the tip, the HOUSE CAM title and
 * the cm summary pill (shot rock, #2 and #3). Plans come from
 * options.plans or setHouseCamPlans (the HUD hands over the real
 * planOutcomes each frame; the renderer passes only stones).
 * Returns layout data for the sidecar: rect, summary, per-stone
 * measures (nearest two, the cm gate contract) and tactical
 * { stones: ranked discs with numbers, arrows: plan arrows drawn }.
 */
function drawHouseCamOverlay(g, stones, options = {}) {
  const rect = options.rect || HOUSE_PIP_RECT;
  const title = options.title == null ? 'HOUSE CAM' : String(options.title);
  const ranked = measureHouseStones(stones);
  const nearest = ranked.slice(0, 2);
  const summary = ranked.length
    ? ranked.slice(0, 3).map(measureLabel).join(' · ')
    : 'NO MEASURE';
  const buttonPx = projectHousePip(BUTTON.x, BUTTON.y, rect);
  const stoneRPx = housePipStoneRadiusPx(rect);
  const scale = housePipPxPerMetre(rect);
  const plans = (Array.isArray(options.plans) && options.plans.length
    ? options.plans : houseCamPlans) || [];
  const thrower = options.thrower || houseCamThrower || 'hong';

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
  const tacticalStones = ranked.map((entry) => {
    const at = projectHousePip(entry.x, entry.y, rect);
    return {
      rank: entry.rank, id: entry.id, team: entry.team, cm: entry.cm,
      inHouse: entry.inHouse,
      number: entry.rank <= 3 && entry.inHouse ? entry.rank : null,
      x: at.x, y: at.y, r: stoneRPx,
    };
  });
  const arrows = plans.slice(0, 3).map((plan, i) => {
    const id = plan.id || plan.callId || '';
    const target = planArrowTarget(plan, ranked, thrower);
    const tip = projectHousePip(target.x, target.y, rect);
    // Entry at the front (bottom) edge of the tactical view, spread by
    // the plan's real aim line so the three paths stay separate.
    const aimY = Number.isFinite(plan.aimY) ? plan.aimY : (i - 1) * 0.8;
    const from = projectHousePip(BUTTON.x - HOUSE_CAM_HALF_HEIGHT_M + 0.12,
      clamp(aimY * 0.55, -1.6, 1.6), rect);
    const win = plan.win != null ? plan.win
      : plan.winPct != null ? plan.winPct : null;
    return {
      id,
      color: PLAN_ARROW_COLOURS[id] || PALETTE.gold,
      win: win == null ? null : Math.round(win),
      selected: !!plan.selected,
      stopCm: plan.stopCm == null ? null : plan.stopCm,
      from, tip,
      spin: Number.isFinite(plan.spin) ? plan.spin : (i === 0 ? -1 : 1),
    };
  });
  const tactical = { w: rect.w, h: rect.h, stones: tacticalStones, arrows };

  if (!g) return { rect: { ...rect }, title, summary, button: buttonPx, measures, tactical };

  g.save();
  // Clean top-down ice + rings, clipped to the PiP interior. This
  // covers the WebGL PiP with the readable tactical drawing.
  g.save();
  roundedRectPath(g, rect.x + 3, rect.y + 3, rect.w - 6, rect.h - 6, 10);
  g.clip();
  const iceGrad = g.createLinearGradient
    ? g.createLinearGradient(rect.x, rect.y, rect.x, rect.y + rect.h) : null;
  if (iceGrad && iceGrad.addColorStop) {
    iceGrad.addColorStop(0, '#F7FBFF');
    iceGrad.addColorStop(1, '#DCEBF5');
    g.fillStyle = iceGrad;
  } else {
    g.fillStyle = PALETTE.ice;
  }
  g.fillRect(rect.x, rect.y, rect.w, rect.h);
  // Sheet lines: centre line (vertical, sheet +X is up), tee line and
  // back line (horizontal).
  g.strokeStyle = 'rgba(31,95,191,0.35)';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(buttonPx.x, rect.y);
  g.lineTo(buttonPx.x, rect.y + rect.h);
  g.moveTo(rect.x, buttonPx.y);
  g.lineTo(rect.x + rect.w, buttonPx.y);
  const backY = projectHousePip(SHEET.backX, 0, rect).y;
  g.moveTo(rect.x, backY);
  g.lineTo(rect.x + rect.w, backY);
  g.stroke();
  // House rings, outside in: blue 12-ft, white 8-ft, red 4-ft, button.
  const ring = (radiusM, colour) => {
    g.beginPath();
    g.arc(buttonPx.x, buttonPx.y, radiusM * scale, 0, Math.PI * 2);
    g.fillStyle = colour;
    g.fill();
  };
  ring(SHEET.houseR, PALETTE.houseBlue);
  ring(SHEET.ring8, PALETTE.houseWhite);
  ring(SHEET.ring4, PALETTE.houseRed);
  ring(SHEET.buttonR, PALETTE.houseWhite);
  g.beginPath();
  g.arc(buttonPx.x, buttonPx.y, SHEET.houseR * scale, 0, Math.PI * 2);
  g.lineWidth = 2;
  g.strokeStyle = PALETTE.houseLine;
  g.stroke();

  // Plan arrows under the stones: curved path from the front edge to
  // the real stop/target, curling with the plan's spin, arrowhead at
  // the tip. Selected plan drawn thicker with a white under-stroke.
  for (const arrow of arrows) {
    const bend = 26 * (arrow.spin >= 0 ? 1 : -1);
    const cx = (arrow.from.x + arrow.tip.x) / 2 + bend;
    const cy = (arrow.from.y + arrow.tip.y) / 2;
    const path = () => {
      g.beginPath();
      g.moveTo(arrow.from.x, arrow.from.y);
      g.quadraticCurveTo(cx, cy, arrow.tip.x, arrow.tip.y);
    };
    g.lineCap = 'round';
    if (arrow.selected) {
      path();
      g.strokeStyle = 'rgba(255,255,255,0.9)';
      g.lineWidth = 8;
      g.stroke();
    }
    path();
    g.strokeStyle = arrow.color;
    g.lineWidth = arrow.selected ? 5 : 4;
    g.stroke();
    const ang = Math.atan2(arrow.tip.y - cy, arrow.tip.x - cx);
    g.beginPath();
    g.moveTo(arrow.tip.x, arrow.tip.y);
    g.lineTo(arrow.tip.x - 13 * Math.cos(ang - 0.42), arrow.tip.y - 13 * Math.sin(ang - 0.42));
    g.lineTo(arrow.tip.x - 13 * Math.cos(ang + 0.42), arrow.tip.y - 13 * Math.sin(ang + 0.42));
    g.closePath();
    g.fillStyle = arrow.color;
    g.fill();
    g.lineWidth = 1.5;
    g.strokeStyle = 'rgba(43,27,18,0.65)';
    g.stroke();
  }

  // Measure lines button -> two nearest, under the discs.
  for (const m of measures) {
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(255,255,255,0.85)';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(m.from.x, m.from.y);
    g.lineTo(m.to.x, m.to.y);
    g.stroke();
    g.strokeStyle = TEAM_COLOURS[m.team] || PALETTE.gold;
    g.lineWidth = 2.5;
    g.stroke();
  }

  // Stones: team-coloured discs, dark outline, white inner ring,
  // counting stones numbered 1/2/3 on the disc.
  for (const stone of tacticalStones) {
    if (stone.x < rect.x - stone.r || stone.x > rect.x + rect.w + stone.r
      || stone.y < rect.y - stone.r || stone.y > rect.y + rect.h + stone.r) continue;
    g.beginPath();
    g.arc(stone.x, stone.y, stone.r, 0, Math.PI * 2);
    g.fillStyle = TEAM_COLOURS[stone.team] || PALETTE.stone;
    g.fill();
    g.lineWidth = 2.5;
    g.strokeStyle = '#2B1B12';
    g.stroke();
    g.beginPath();
    g.arc(stone.x, stone.y, stone.r * 0.62, 0, Math.PI * 2);
    g.lineWidth = 2;
    g.strokeStyle = 'rgba(255,248,236,0.9)';
    g.stroke();
    if (stone.number != null) {
      g.font = 'bold 17px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = '#FFFFFF';
      g.fillText(String(stone.number), stone.x, stone.y + 1);
    }
  }
  // Button marker.
  g.beginPath();
  g.arc(buttonPx.x, buttonPx.y, 4, 0, Math.PI * 2);
  g.fillStyle = PALETTE.goldBright;
  g.fill();
  g.lineWidth = 1.5;
  g.strokeStyle = PALETTE.deep;
  g.stroke();
  g.restore();

  // Win % pill at each arrow tip, clear of the title/summary pills.
  for (const arrow of arrows) {
    if (arrow.win == null) continue;
    const label = `${arrow.win}%`;
    g.font = 'bold 15px system-ui, sans-serif';
    const w = g.measureText(label).width + 14;
    const cx = clamp(arrow.tip.x + (arrow.tip.x < rect.x + rect.w / 2 ? -w / 2 - 8 : w / 2 + 8),
      rect.x + w / 2 + 5, rect.x + rect.w - w / 2 - 5);
    const cy = clamp(arrow.tip.y - 16, rect.y + 48, rect.y + rect.h - 48);
    roundedRectPath(g, cx - w / 2, cy - 11, w, 22, 11);
    g.fillStyle = arrow.color;
    g.fill();
    g.lineWidth = 1.5;
    g.strokeStyle = 'rgba(43,27,18,0.7)';
    g.stroke();
    g.fillStyle = arrow.id === 'come' || arrow.id === 'draw' ? '#2B1B12' : '#FFFFFF';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(label, cx, cy + 1);
  }

  // Title pill, top-left inside the frame.
  if (title) {
    fitFont(g, title, 17, rect.w - 40);
    const w = g.measureText(title).width + 24;
    roundedRectPath(g, rect.x + 8, rect.y + 8, w, 26, 13);
    g.fillStyle = 'rgba(122,23,18,0.92)';
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = PALETTE.gold;
    g.stroke();
    g.fillStyle = PALETTE.goldBright;
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText(title, rect.x + 20, rect.y + 22);
  }

  // Cm summary pill along the bottom inside the frame; the whole
  // measure line always fits by shrinking, never by truncating.
  fitFont(g, summary, 17, rect.w - 36);
  roundedRectPath(g, rect.x + 8, rect.y + rect.h - 34, rect.w - 16, 26, 13);
  g.fillStyle = 'rgba(122,23,18,0.92)';
  g.fill();
  g.lineWidth = 2;
  g.strokeStyle = PALETTE.gold;
  g.stroke();
  g.fillStyle = '#FFFFFF';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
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
  return { rect: { ...rect }, title, summary, button: buttonPx, measures, tactical };
}
