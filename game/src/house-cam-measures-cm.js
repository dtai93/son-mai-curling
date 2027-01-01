/** HOUSE CAM: broadcast PiP that measures the button in centimetres.
 *
 * A rounded lacquer picture-in-picture (~260x170) for the top-right of
 * the ice on the cover and the replay: zoomed top view of the house
 * drawn from the real stone positions, a measuring line from the
 * button to the two nearest stones, and the label
 * "SHOT ROCK 12 cm · #2 38 cm".
 *
 * Centimetre convention (the measure-stick number): cm is the gap
 * between the tee and the nearest EDGE of the stone,
 *   cm = round(max(0, centreDistanceToTee - stone.r) * 100)
 * where stone.r is the physics radius (SHEET.stoneR = 0.292 m unless
 * the stone carries its own r). A stone covering the button reads
 * 0 cm. centreCm keeps the centre-to-tee distance for QA cross-checks
 * against physics (centreCm - r*100 ~= cm, before rounding/clamping).
 * "In the house" mirrors rules.js measureButtonDistances:
 * centreDistance <= SHEET.houseR + stone.r * 0.92.
 */

import { PALETTE, SHEET, TEAMS } from './config.js';
import { noteBox, noteLabel } from './layout-log.js';
import { SANS, labelWidth, roundRect, text } from './theme.js';

/** Canonical PiP size; paintHouseCam scales its insides to any rect. */
export const HOUSE_CAM = { w: 260, h: 170 };

/**
 * Every live stone measured to the button, nearest first.
 * Accepts the match state or a bare stones array (replay afterStones).
 * Returns [{ id, team, cm, centreCm, inHouse }] sorted by cm.
 */
export function houseCamMeasurements(state) {
  const stones = Array.isArray(state) ? state : (state && state.stones) || [];
  const out = [];
  for (let i = 0; i < stones.length; i++) {
    const stone = stones[i];
    if (!stone || stone.alive === false) continue;
    if (!Number.isFinite(stone.x) || !Number.isFinite(stone.y)) continue;
    const r = Number.isFinite(stone.r) && stone.r > 0 ? stone.r : SHEET.stoneR;
    const centre = Math.hypot(stone.x - SHEET.teeX, stone.y);
    out.push({
      id: stone.id,
      team: stone.team === 'bach' ? 'bach' : 'hong',
      cm: Math.round(Math.max(0, centre - r) * 100),
      centreCm: Math.round(centre * 100),
      inHouse: centre <= SHEET.houseR + r * 0.92,
      // Kept for the painter (line endpoints); harmless for QA readers.
      x: stone.x,
      y: stone.y,
      r,
      handle: stone.handle || 0,
    });
  }
  out.sort((a, b) => a.cm - b.cm || a.centreCm - b.centreCm);
  return out;
}

/** The footer measure label, e.g. "SHOT ROCK 12 cm · #2 38 cm". */
export function houseCamLabel(state) {
  const measured = houseCamMeasurements(state);
  return labelOf(measured);
}

function labelOf(measured) {
  const shot = measured.find((m) => m.inHouse) || null;
  if (!shot) {
    return measured.length
      ? `NEAREST ${measured[0].cm} cm · NO SHOT ROCK`
      : 'NO STONE IN HOUSE';
  }
  const second = measured.find((m) => m !== shot) || null;
  return second
    ? `SHOT ROCK ${shot.cm} cm · #2 ${second.cm} cm`
    : `SHOT ROCK ${shot.cm} cm`;
}

/** Top-right PiP rect inside an ice rect ({x,y,w,h} or {l,t,r,b}). */
export function houseCamRect(bounds, margin) {
  const b = normRect(bounds, { x: 0, y: 0, w: 1280, h: 800 });
  const m = Number.isFinite(margin) ? margin : 10;
  return {
    x: b.x + b.w - HOUSE_CAM.w - m,
    y: b.y + m,
    w: HOUSE_CAM.w,
    h: HOUSE_CAM.h,
  };
}

/**
 * Paint the HOUSE CAM PiP into rect ({x,y,w,h}; defaults 260x170).
 * Records a 'house-cam' layout box (plus the footer label box) via
 * layout-log, and returns the normalized rect actually painted.
 * Stones in the PiP are deliberately NOT noteStone'd: they are a
 * second view of stones the main painter already recorded.
 */
export function paintHouseCam(ctx, state, rect) {
  const box = normRect(rect, { x: 0, y: 0, w: HOUSE_CAM.w, h: HOUSE_CAM.h });
  if (!ctx) return box;
  const measured = houseCamMeasurements(state);
  const shot = measured.find((m) => m.inHouse) || null;
  const second = shot ? measured.find((m) => m !== shot) || null : measured[1] || null;
  const nearest = shot || measured[0] || null;

  const { x, y, w, h } = box;
  const headerH = Math.max(20, Math.round(h * 0.13));
  const footerH = Math.max(26, Math.round(h * 0.165));
  const viewH = h - headerH - footerH;
  const diameter = Math.min(viewH - 6, w * 0.46);
  const ppm = diameter / (SHEET.houseR * 2);
  const cx = x + 12 + diameter / 2;
  // Ice panel only under the house; the readout column sits on the
  // lacquer frame to its right, so ivory text never lands on ice.
  const colX = cx + diameter / 2 + 12;
  const view = { x: x + 5, y: y + headerH, w: colX - 6 - (x + 5), h: viewH };
  const cy = view.y + view.h / 2;
  const stoneR = Math.max(4, SHEET.stoneR * ppm);
  const toCam = (m) => [cx + (m.x - SHEET.teeX) * ppm, cy - m.y * ppm];

  noteBox('main', { l: x, t: y, r: x + w, b: y + h, kind: 'house-cam' });
  noteBox('main', {
    l: cx - diameter / 2, t: cy - diameter / 2,
    r: cx + diameter / 2, b: cy + diameter / 2, kind: 'house-cam-house',
  });

  ctx.save();
  // Drop shadow, then the rounded lacquer frame.
  roundRect(ctx, x + 3, y + 5, w, h, 14);
  ctx.fillStyle = 'rgba(20, 8, 4, 0.35)';
  ctx.fill();
  roundRect(ctx, x, y, w, h, 14);
  const frame = ctx.createLinearGradient(x, y, x, y + h);
  frame.addColorStop(0, '#8D1F16');
  frame.addColorStop(0.5, PALETTE.deep);
  frame.addColorStop(1, '#4A0E0A');
  ctx.fillStyle = frame;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = PALETTE.gold;
  ctx.stroke();
  roundRect(ctx, x + 4, y + 4, w - 8, h - 8, 11);
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(242, 209, 107, 0.55)';
  ctx.stroke();

  paintHeader(ctx, box, headerH);
  paintView(ctx, view, cx, cy, ppm, diameter);
  ctx.save();
  roundRect(ctx, view.x, view.y, view.w, view.h, 8);
  ctx.clip();
  paintMeasureLines(ctx, measured, shot, second, cx, cy, ppm, stoneR, toCam);
  paintCamStones(ctx, measured, shot, stoneR, toCam);
  paintRankBadges(ctx, shot, second, stoneR, toCam);
  ctx.restore();
  paintReadout(ctx, box, view, colX, nearest, shot, second, measured);
  paintFooter(ctx, box, footerH, labelOf(measured), shot);
  ctx.restore();
  return box;
}

function paintHeader(ctx, box, headerH) {
  const y = box.y + Math.max(3, (headerH - 14) / 2);
  ctx.save();
  ctx.beginPath();
  ctx.arc(box.x + 16, y + 7, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#FF3B30';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255, 248, 236, 0.9)';
  ctx.stroke();
  text(ctx, 'HOUSE CAM', box.x + 27, y, 14, PALETTE.ivory, 'left');
  text(ctx, 'MEASURE', box.x + box.w - 12, y + 2, 11, PALETTE.goldBright, 'right');
  ctx.restore();
}

/** Zoomed top view: ice, centre/tee lines, the four house rings. */
function paintView(ctx, view, cx, cy, ppm, diameter) {
  ctx.save();
  roundRect(ctx, view.x, view.y, view.w, view.h, 8);
  ctx.clip();
  const ice = ctx.createLinearGradient(view.x, view.y, view.x, view.y + view.h);
  ice.addColorStop(0, '#FFFFFF');
  ice.addColorStop(1, '#D9E7F2');
  ctx.fillStyle = ice;
  ctx.fillRect(view.x, view.y, view.w, view.h);
  // Centre line (along the sheet) and tee line, same axes as the
  // analysis mini-house: +x toward the back board, +y up-screen.
  ctx.strokeStyle = 'rgba(15, 47, 102, 0.4)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(view.x, cy);
  ctx.lineTo(view.x + view.w, cy);
  ctx.moveTo(cx, view.y);
  ctx.lineTo(cx, view.y + view.h);
  ctx.stroke();
  const rings = [
    [SHEET.houseR, PALETTE.houseBlue],
    [SHEET.ring8, PALETTE.houseWhite],
    [SHEET.ring4, PALETTE.houseRed],
    [SHEET.buttonR, PALETTE.white],
  ];
  for (let i = 0; i < rings.length; i++) {
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(2, rings[i][0] * ppm), 0, Math.PI * 2);
    ctx.fillStyle = rings[i][1];
    ctx.fill();
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = PALETTE.houseLine;
    ctx.stroke();
  }
  ctx.restore();
  roundRect(ctx, view.x, view.y, view.w, view.h, 8);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(201, 162, 39, 0.8)';
  ctx.stroke();
}

/** Gold line button -> shot rock, ivory dashed line button -> #2. */
function paintMeasureLines(ctx, measured, shot, second, cx, cy, ppm, stoneR, toCam) {
  const lines = [
    { m: shot || measured[0], color: PALETTE.goldBright, width: 3, dash: [] },
    { m: second, color: '#FFFFFF', width: 2, dash: [5, 4] },
  ];
  ctx.save();
  ctx.lineCap = 'round';
  for (const line of lines) {
    if (!line.m) continue;
    // A far guard would draw a line out of the cam; the footer still
    // reports its cm, the line is only for stones in/near the house.
    if (Math.hypot(line.m.x - SHEET.teeX, line.m.y) > SHEET.houseR + 0.45) continue;
    const [sx, sy] = toCam(line.m);
    const dx = sx - cx;
    const dy = sy - cy;
    const len = Math.hypot(dx, dy);
    const ex = len > stoneR ? sx - (dx / len) * stoneR : sx;
    const ey = len > stoneR ? sy - (dy / len) * stoneR : sy;
    for (const pass of [0, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(ex, ey);
      ctx.setLineDash(pass === 0 ? [] : line.dash);
      ctx.strokeStyle = pass === 0 ? 'rgba(43, 27, 18, 0.65)' : line.color;
      ctx.lineWidth = pass === 0 ? line.width + 2.5 : line.width;
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(ex, ey, 3, 0, Math.PI * 2);
    ctx.fillStyle = line.color;
    ctx.fill();
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = PALETTE.ink;
    ctx.stroke();
  }
  // Button pin the lines hang from.
  ctx.beginPath();
  ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.goldBright;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = PALETTE.ink;
  ctx.stroke();
  ctx.restore();
}

/** Compact granite stone for the PiP (was render-stones drawStone;
 * local since the dead 2D renderer was removed in FIX6 part 1). */
function drawStone(ctx, x, y, r, team, handle) {
  if (!(r > 0)) return;
  const hong = team !== 'bach';
  ctx.save();
  ctx.fillStyle = 'rgba(18, 20, 24, 0.38)';
  ctx.beginPath(); ctx.ellipse(x + r * 0.16, y + r * 0.30, r * 1.05, r * 0.62, 0, 0, Math.PI * 2); ctx.fill();
  const body = ctx.createRadialGradient(x - r * 0.38, y - r * 0.42, r * 0.08, x, y, r);
  body.addColorStop(0, '#8B9096'); body.addColorStop(0.55, '#3C4146'); body.addColorStop(1, '#15171A');
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = Math.max(1.5, r * 0.18); ctx.strokeStyle = '#07080A'; ctx.stroke();
  const top = ctx.createRadialGradient(x - r * 0.24, y - r * 0.28, r * 0.04, x, y, r * 0.72);
  if (hong) { top.addColorStop(0, '#FF6A45'); top.addColorStop(0.55, '#D7263D'); top.addColorStop(1, '#8D140E'); }
  else { top.addColorStop(0, '#5FE3D2'); top.addColorStop(0.55, '#1FA88B'); top.addColorStop(1, '#0B6B5C'); }
  ctx.fillStyle = top;
  ctx.beginPath(); ctx.arc(x, y, r * 0.72, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = Math.max(1.25, r * 0.10); ctx.strokeStyle = '#F5C542'; ctx.stroke();
  ctx.save(); ctx.translate(x, y); ctx.rotate(handle || 0);
  ctx.fillStyle = hong ? '#6E100C' : '#084E44';
  const barW = r * 0.5, barH = Math.max(2, r * 0.11);
  roundRect(ctx, -barW / 2, -r * 0.5, barW, barH, barH / 2); ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.beginPath(); ctx.ellipse(x - r * 0.28, y - r * 0.34, r * 0.15, r * 0.08, -0.7, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function paintCamStones(ctx, measured, shot, stoneR, toCam) {
  // Farthest first so the shot rock paints on top; clip keeps guards
  // outside the zoom window from spilling over the frame/readout.
  const ordered = measured.slice().reverse();
  for (const m of ordered) {
    const [sx, sy] = toCam(m);
    drawStone(ctx, sx, sy, Math.max(4, m.r * (stoneR / SHEET.stoneR)), m.team, m.handle, 1);
    if (shot && m === shot) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(sx, sy, stoneR + 3, 0, Math.PI * 2);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = PALETTE.goldBright;
      ctx.stroke();
      ctx.restore();
    }
  }
}

/** Small 1 / 2 badges tying each measured stone to the readout. */
function paintRankBadges(ctx, shot, second, stoneR, toCam) {
  const badges = [
    { m: shot, n: '1' },
    { m: second && Math.hypot(second.x - SHEET.teeX, second.y) <= SHEET.houseR + 0.45 ? second : null, n: '2' },
  ];
  ctx.save();
  for (const badge of badges) {
    if (!badge.m) continue;
    const [sx, sy] = toCam(badge.m);
    const bx = sx + stoneR * 0.85;
    const by = sy - stoneR * 0.85;
    ctx.beginPath();
    ctx.arc(bx, by, 8, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.goldBright;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = PALETTE.ink;
    ctx.stroke();
    text(ctx, badge.n, bx, by - 5.5, 11, PALETTE.ink, 'center');
  }
  ctx.restore();
}

/** Right column: SHOT ROCK, the big cm, team, then #2 / #3 rows. */
function paintReadout(ctx, box, view, colX, nearest, shot, second, measured) {
  const colW = box.x + box.w - 12 - colX;
  if (colW < 52) return;
  let y = view.y + 2;
  text(ctx, shot ? 'SHOT ROCK' : 'NEAREST', colX, y, 12, PALETTE.goldBright, 'left');
  y += 15;
  const big = nearest ? `${nearest.cm} cm` : '—';
  fitText(ctx, big, colX, y, 34, PALETTE.ivory, colW);
  y += 36;
  if (nearest) {
    const team = TEAMS[nearest.team];
    ctx.save();
    ctx.beginPath();
    ctx.arc(colX + 6, y + 7, 6, 0, Math.PI * 2);
    ctx.fillStyle = team.lacquer;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = PALETTE.ivory;
    ctx.stroke();
    ctx.restore();
    fitText(ctx, team.name, colX + 17, y, 13, PALETTE.ivory, colW - 17);
  } else {
    fitText(ctx, 'HOUSE EMPTY', colX, y, 13, PALETTE.ivory, colW);
  }
  y += 19;
  ctx.save();
  ctx.strokeStyle = 'rgba(242, 209, 107, 0.5)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(colX, y);
  ctx.lineTo(colX + colW, y);
  ctx.stroke();
  ctx.restore();
  y += 5;
  const rows = [];
  if (second) rows.push(`#2 ${TEAMS[second.team].short} ${second.cm} cm`);
  const third = measured.find((m) => m !== nearest && m !== second && m.inHouse);
  if (third) rows.push(`#3 ${TEAMS[third.team].short} ${third.cm} cm`);
  for (const row of rows) {
    if (y + 16 > view.y + view.h) break;
    fitText(ctx, row, colX, y, 14, PALETTE.ivory, colW);
    y += 18;
  }
}

function paintFooter(ctx, box, footerH, label, shot) {
  const y = box.y + box.h - footerH;
  ctx.save();
  ctx.strokeStyle = 'rgba(242, 209, 107, 0.5)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(box.x + 12, y + 1);
  ctx.lineTo(box.x + box.w - 12, y + 1);
  ctx.stroke();
  if (shot) {
    ctx.beginPath();
    ctx.arc(box.x + 18, y + footerH / 2 + 1, 6, 0, Math.PI * 2);
    ctx.fillStyle = TEAMS[shot.team].lacquer;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = PALETTE.ivory;
    ctx.stroke();
  }
  const labelX = box.x + (shot ? 30 : 12);
  fitText(ctx, label, labelX, y + (footerH - 16) / 2 + 1, 16, PALETTE.ivory, box.x + box.w - 12 - labelX);
  ctx.restore();
  noteLabel('main', { l: labelX, t: y + 3, r: box.x + box.w - 12, b: box.y + box.h - 3 });
}

/** One line, shrunk (never wrapped) to fit maxW, floor 10px. */
function fitText(ctx, value, x, y, size, color, maxW) {
  let s = size;
  while (s > 10 && labelWidth(s, value) > maxW) s -= 0.5;
  ctx.font = `700 ${s}px ${SANS}`;
  text(ctx, value, x, y, s, color, 'left');
  return s;
}

function normRect(rect, fallback) {
  if (!rect || typeof rect !== 'object') return { ...fallback };
  let { x, y, w, h } = rect;
  if (![x, y, w, h].every(Number.isFinite)) {
    if ([rect.l, rect.t, rect.r, rect.b].every(Number.isFinite)) {
      x = rect.l; y = rect.t; w = rect.r - rect.l; h = rect.b - rect.t;
    } else {
      x = Number.isFinite(x) ? x : fallback.x;
      y = Number.isFinite(y) ? y : fallback.y;
      w = Number.isFinite(w) && w > 0 ? w : fallback.w;
      h = Number.isFinite(h) && h > 0 ? h : fallback.h;
    }
  }
  return { x, y, w: Math.max(80, w), h: Math.max(60, h) };
}
