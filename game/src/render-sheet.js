/** Sheet cameras and the ice bed. Cover/aim use one unified full-width
 * hack-to-house sheet (v6); replay keeps its close house camera. */

import { PALETTE, SHEET } from './config.js';
import { paintPebble } from './ice-texture.js';
import { noteBox, noteLabel, noteSheet, noteStone } from './layout-log.js';
import { paintCrowd } from './render-players.js';
import { drawStone } from './render-stones.js';
import { SANS, roundRect } from './theme.js';

/** V6 unified sheet: hack to back board across the full 1280 width.
 * Gentle horizontal compression only: world x maps through piecewise-linear
 * knots (mid-sheet compressed, house end opened up), while world y uses a
 * single scale (96 px/m) so the house and stones draw as true circles in
 * screen space: house diameter 2*1.829*96 = 351px, stone radius ~27px.
 * cam.ppm is the y (circle) scale; cam.ppmX is the mean x scale. */
const V6_KNOTS = [
  [0.4, 14], [1.22, 54], [7.55, 258], [16, 470], [24, 650],
  [29.62, 792], [32.4, 884], [34.19, 950], [36.02, 1052],
  [37.85, 1154], [38.62, 1197], [39.4, 1240],
];
export const V6_PPM_Y = 96;

export function fullSheetCamera(rect) {
  const midY = rect.y + rect.h / 2;
  const cam = {
    ppm: V6_PPM_Y,
    ppmX: 33,
    ppmY: V6_PPM_Y,
    x0: V6_KNOTS[0][1],
    midY,
    xStart: V6_KNOTS[0][0],
    xEnd: V6_KNOTS[V6_KNOTS.length - 1][0],
    rect,
    v6: true,
    fillIce: true,
    stoneDraw: 0.95,
    toScreen(x, y) {
      return [v6ScreenX(x), midY - y * V6_PPM_Y];
    },
    toWorld(sx, sy) {
      return [v6WorldX(sx), (midY - sy) / V6_PPM_Y];
    },
  };
  return cam;
}

function v6ScreenX(x) {
  const knots = V6_KNOTS;
  if (x <= knots[0][0]) {
    const slope = (knots[1][1] - knots[0][1]) / (knots[1][0] - knots[0][0]);
    return knots[0][1] + (x - knots[0][0]) * slope;
  }
  for (let i = 1; i < knots.length; i++) {
    if (x <= knots[i][0]) {
      const a = knots[i - 1];
      const b = knots[i];
      return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
    }
  }
  const a = knots[knots.length - 2];
  const b = knots[knots.length - 1];
  return b[1] + ((b[1] - a[1]) / (b[0] - a[0])) * (x - b[0]);
}

function v6WorldX(sx) {
  const knots = V6_KNOTS;
  if (sx <= knots[0][1]) {
    const slope = (knots[1][0] - knots[0][0]) / (knots[1][1] - knots[0][1]);
    return knots[0][0] + (sx - knots[0][1]) * slope;
  }
  for (let i = 1; i < knots.length; i++) {
    if (sx <= knots[i][1]) {
      const a = knots[i - 1];
      const b = knots[i];
      return a[0] + ((b[0] - a[0]) * (sx - a[1])) / (b[1] - a[1]);
    }
  }
  const a = knots[knots.length - 2];
  const b = knots[knots.length - 1];
  return b[0] + ((b[0] - a[0]) / (b[1] - a[1])) * (sx - b[1]);
}

/** Compact crowd strip (~26px): heads, shoulders, flags, lanterns. */
export function paintCrowdBand(ctx, rect) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(rect.x, rect.y, rect.w, rect.h);
  ctx.clip();
  ctx.fillStyle = '#8C3A22';
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  ctx.fillStyle = '#5A1410';
  ctx.fillRect(rect.x, rect.y + rect.h - 4, rect.w, 4);
  const n = 64;
  for (let i = 0; i < n; i++) {
    const x = rect.x + 12 + ((rect.w - 24) * i) / (n - 1);
    const raised = i % 3 === 0;
    const tone = i % 2 === 0 ? '#C46A45' : '#E2B07A';
    const hy = rect.y + (raised ? 9 : 12);
    ctx.fillStyle = tone;
    ctx.beginPath();
    ctx.arc(x, hy, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(x - 5, hy + 4, 10, rect.h - (hy - rect.y) - 2);
    if (raised) {
      ctx.strokeStyle = tone;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x - 4, hy + 6);
      ctx.lineTo(x - 8, hy - 5);
      ctx.moveTo(x + 4, hy + 6);
      ctx.lineTo(x + 8, hy - 5);
      ctx.stroke();
    }
    if (i % 8 === 2) {
      ctx.fillStyle = '#D7263D';
      ctx.fillRect(x + 6, rect.y + 2, 11, 6);
    }
    if (i % 8 === 6) {
      ctx.fillStyle = '#1FA88B';
      ctx.fillRect(x + 6, rect.y + 2, 11, 6);
    }
  }
  for (let i = 0; i < 10; i++) {
    const x = rect.x + 64 + i * ((rect.w - 128) / 9);
    ctx.fillStyle = i % 2 === 0 ? '#F2D16B' : '#D7263D';
    ctx.beginPath();
    ctx.ellipse(x, rect.y + 7, 6, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#C9A227';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();
}

export function houseCamera(rect, focusX, drop) {
  // Far enough back that the real curled trace, not only its straight tail, is on screen.
  const xLeft = 27.9;
  const xRight = SHEET.backX + 1.8;
  const padL = 12;
  const padR = 28;
  const span = xRight - xLeft;
  const ppm = (rect.w - padL - padR) / span;
  let x0 = rect.x + padL;
  if (focusX != null) x0 = rect.x + rect.w / 2 - (focusX - xLeft) * ppm;
  const midY = rect.y + rect.h / 2 + (drop || 0);
  const cam = makeCam(ppm, x0, midY, xLeft, xRight, rect);
  cam.fillIce = true;
  cam.stoneDraw = 1.15;
  return cam;
}

/** Hack through the back line, isotropic, top of the sheet just under the aim ribbon. */
export function fullCamera(rect) {
  const inset = 6;
  const xStart = SHEET.hackX - 0.35;
  const xEnd = SHEET.backX + 0.15;
  const ppm = (rect.w - inset * 2) / (xEnd - xStart);
  const sheetTop = rect.y + 56;
  const midY = sheetTop + SHEET.halfWidth * ppm;
  const cam = makeCam(ppm, rect.x + inset, midY, xStart, xEnd, rect);
  cam.fillIce = false;
  return cam;
}

/** House through the end board. Ice stops 1.8 m behind the back line. */
export function replayCamera(rect) {
  const board = 22;
  const xStart = 33.0;
  const xEnd = SHEET.backX + 1.8;
  const ppm = (rect.w - board - 8) / (xEnd - xStart);
  const cam = makeCam(ppm, rect.x + 4, rect.y + rect.h / 2, xStart, xEnd, rect);
  cam.fillIce = true;
  cam.board = board;
  cam.stoneDraw = 1;
  return cam;
}

export function stripCamera(rect) {
  const xStart = SHEET.hackX - 0.35;
  const xEnd = SHEET.backBoard + 0.15;
  const span = xEnd - xStart;
  const ppmX = (rect.w - 16) / span;
  const ppmY = (rect.h - 28) / (SHEET.halfWidth * 2);
  const cam = makeCam(ppmX, rect.x + 8, rect.y + 18 + (rect.h - 28) / 2, xStart, xEnd, rect, ppmY);
  cam.strip = true;
  return cam;
}

function makeCam(ppmX, x0, midY, xStart, xEnd, rect, ppmY) {
  const py = ppmY || ppmX;
  return {
    ppm: py,
    ppmX,
    ppmY: py,
    x0,
    midY,
    xStart,
    xEnd,
    rect,
    toScreen(x, y) {
      return [x0 + (x - xStart) * ppmX, midY - y * py];
    },
    toWorld(sx, sy) {
      return [xStart + (sx - x0) / ppmX, (midY - sy) / py];
    },
  };
}

export function paintStrip(ctx, state, rect) {
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 10);
  ctx.fillStyle = '#5A1410';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#C9A227';
  ctx.stroke();
  const cam = stripCamera(rect);
  paintBed(ctx, cam, state, false);
  paintStripStones(ctx, cam, state);
  ctx.font = `700 14px ${SANS}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const topTags = [
    ['HOG', SHEET.nearHogX],
    ['HOG', SHEET.hogX],
    ['HOUSE', SHEET.teeX],
  ];
  stripTag(ctx, 'FULL SHEET', rect.x + 8, rect.y + 4);
  const hackX = cam.toScreen(SHEET.hackX, 0)[0] - 8;
  stripTag(ctx, 'HACK', Math.max(rect.x + 8, hackX), rect.y + rect.h - 18);
  for (let i = 0; i < topTags.length; i++) {
    const sx = cam.toScreen(topTags[i][1], 0)[0] - 16;
    stripTag(ctx, topTags[i][0], sx, rect.y + 4);
  }
  const trail = (state.activeTrail && state.activeTrail.points) || [];
  if (trail.length > 1) {
    ctx.beginPath();
    ctx.strokeStyle = PALETTE.goldBright;
    ctx.lineWidth = 2;
    for (let i = 0; i < trail.length; i++) {
      const [sx, sy] = cam.toScreen(trail[i].x, trail[i].y);
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.stroke();
  }
  return cam;
}

export function paintIceBed(ctx, cam, state, detailed) {
  if (cam.v6) {
    paintV6Bed(ctx, cam, state);
    return;
  }
  const rect = cam.rect;
  ctx.save();
  ctx.beginPath();
  ctx.rect(rect.x, rect.y, rect.w, rect.h);
  ctx.clip();
  if (cam.fillIce) {
    ctx.fillStyle = PALETTE.ivory;
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  } else {
    paintLetterbox(ctx, cam, rect);
  }
  paintBed(ctx, cam, state, detailed);
  ctx.restore();
}

/** Cover crowd band in the space the isotropic sheet does not reach. */
function paintLetterbox(ctx, cam, rect) {
  const top = cam.toScreen(0, SHEET.halfWidth)[1];
  const bot = cam.toScreen(0, -SHEET.halfWidth)[1];
  if (top > rect.y) paintCrowdRows(ctx, rect.x, rect.y, rect.w, top - rect.y);
  if (bot < rect.y + rect.h) paintCrowdRows(ctx, rect.x, bot, rect.w, rect.y + rect.h - bot);
}

function paintCrowdRows(ctx, x, y, w, h) {
  const row = 40;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  for (let yy = y; yy < y + h; yy += row) paintCrowd(ctx, { x, y: yy, w, h: row });
  ctx.restore();
}

function paintBed(ctx, cam, state, detailed) {
  const rect = cam.rect;
  let left;
  let right;
  let y;
  let h;
  if (cam.fillIce) {
    left = rect.x;
    right = rect.x + rect.w;
    y = rect.y;
    h = rect.h;
  } else {
    const top = cam.toScreen(0, SHEET.halfWidth);
    const bot = cam.toScreen(0, -SHEET.halfWidth);
    left = cam.toScreen(cam.xStart, 0)[0];
    right = cam.toScreen(cam.xEnd, 0)[0];
    y = top[1];
    h = bot[1] - top[1];
  }
  if (cam.fillIce) {
    const sheetTop = cam.toScreen(0, SHEET.halfWidth)[1];
    const sheetBot = cam.toScreen(0, -SHEET.halfWidth)[1];
    if (sheetTop - y >= 30) paintCrowdRows(ctx, left, y, right - left, sheetTop - y);
    if (y + h - sheetBot >= 30) paintCrowdRows(ctx, left, sheetBot, right - left, y + h - sheetBot);
    const grad = ctx.createLinearGradient(left, 0, right, 0);
    grad.addColorStop(0, '#EEF4F8');
    grad.addColorStop(1, '#F7FAFC');
    ctx.fillStyle = grad;
    ctx.fillRect(left, Math.max(y, sheetTop), right - left, Math.min(y + h, sheetBot) - Math.max(y, sheetTop));
  } else {
    ctx.fillStyle = '#F3F8FB';
    ctx.fillRect(left, y, right - left, h);
  }
  if (detailed) paintPebble(ctx, left, y, right - left, h, (state.seed || 1) + 3);
  const board = 6;
  ctx.fillStyle = PALETTE.lacquer;
  ctx.fillRect(left, y, right - left, board);
  ctx.fillRect(left, y + h - board, right - left, board);
  ctx.fillStyle = PALETTE.gold;
  const dots = Math.max(10, Math.round((right - left) / 80));
  for (let i = 0; i < dots; i++) {
    const x = left + ((right - left) * (i + 0.5)) / dots;
    ctx.beginPath();
    ctx.arc(x, y + board / 2, 1.5, 0, Math.PI * 2);
    ctx.arc(x, y + h - board / 2, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
  if (detailed && !cam.board) {
    // Free Guard Zone: faint label only, no filled selection box.
    const hog = cam.toScreen(SHEET.hogX, 0);
    ctx.font = `700 13px ${SANS}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = 'rgba(31, 95, 191, 0.45)';
    const label = 'FREE GUARD ZONE';
    const lx = hog[0] + 240;
    const ly = cam.toScreen(0, -SHEET.halfWidth)[1] - board - 22;
    ctx.fillText(label, lx, ly);
    noteLabel('main', { l: lx, t: ly, r: lx + ctx.measureText(label).width, b: ly + 16 });
  }
  if (cam.board) {
    const woodX = rect.x + rect.w - cam.board;
    const wood = ctx.createLinearGradient(woodX, y, woodX + cam.board, y);
    wood.addColorStop(0, '#5A3A28');
    wood.addColorStop(0.45, '#3A2418');
    wood.addColorStop(1, '#1C100C');
    ctx.fillStyle = wood;
    ctx.fillRect(woodX, y, cam.board, h);
    ctx.fillStyle = '#C9A227';
    ctx.fillRect(woodX, y, 3, h);
  }
  if (detailed && cam.fillIce) {
    const sheetTop = cam.toScreen(0, SHEET.halfWidth)[1];
    const sheetBot = cam.toScreen(0, -SHEET.halfWidth)[1];
    noteSheet({ l: left, t: Math.max(y, sheetTop), r: Math.min(right, cam.toScreen(SHEET.backBoard, 0)[0]), b: Math.min(y + h, sheetBot) });
    const [hx, hy] = cam.toScreen(SHEET.teeX, 0);
    const hr = SHEET.houseR * cam.ppm;
    noteBox('main', { l: hx - hr, t: hy - hr, r: hx + hr, b: hy + hr });
  }
  paintRings(ctx, cam);
  paintRules(ctx, cam);
}

/** V6 ice: one pale sheet the full width, no ruled lines, no FGZ fill.
 * Only the real markings: hack, hog lines, FGZ ticks, tee, back, end board. */
function paintV6Bed(ctx, cam, state) {
  const rect = cam.rect;
  const top = cam.toScreen(0, SHEET.halfWidth)[1];
  const bot = cam.toScreen(0, -SHEET.halfWidth)[1];
  ctx.save();
  ctx.beginPath();
  ctx.rect(rect.x, rect.y, rect.w, rect.h);
  ctx.clip();
  const grad = ctx.createLinearGradient(rect.x, 0, rect.x + rect.w, 0);
  grad.addColorStop(0, '#EEF5FA');
  grad.addColorStop(1, '#F9FCFE');
  ctx.fillStyle = grad;
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  paintPebble(ctx, rect.x, rect.y, rect.w, rect.h, (state.seed || 1) + 3);
  // Side boards at the playing width, lacquer with gold studs.
  for (const edgeY of [top, bot]) {
    ctx.fillStyle = PALETTE.lacquer;
    ctx.fillRect(rect.x, edgeY - 4, rect.w, 8);
    ctx.fillStyle = PALETTE.gold;
    for (let i = 0; i < 16; i++) {
      ctx.beginPath();
      ctx.arc(rect.x + ((rect.w * (i + 0.5)) / 16), edgeY, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  paintRings(ctx, cam);
  paintV6Rules(ctx, cam, top, bot);
  // Hack: two footholds on the centre line.
  const [hackX, hackY] = cam.toScreen(SHEET.hackX, 0);
  ctx.fillStyle = '#3A2418';
  for (const sgn of [-1, 1]) {
    roundRect(ctx, hackX - 5, hackY + sgn * 16 - 11, 10, 22, 3);
    ctx.fill();
  }
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(hackX - 5, hackY - 27, 10, 22);
  ctx.strokeRect(hackX - 5, hackY + 5, 10, 22);
  noteBox('main', { l: hackX - 7, t: hackY - 29, r: hackX + 7, b: hackY + 29, kind: 'hack' });
  // End board behind the house, screen-space at the right edge.
  const boardX = rect.x + rect.w - 34;
  const wood = ctx.createLinearGradient(boardX, 0, boardX + 22, 0);
  wood.addColorStop(0, '#5A3A28');
  wood.addColorStop(0.45, '#3A2418');
  wood.addColorStop(1, '#1C100C');
  ctx.fillStyle = wood;
  ctx.fillRect(boardX, top - 4, 22, bot - top + 8);
  ctx.fillStyle = '#C9A227';
  ctx.fillRect(boardX, top - 4, 3, bot - top + 8);
  noteBox('main', { l: boardX, t: top - 4, r: boardX + 22, b: bot + 4, kind: 'board' });
  ctx.restore();
  noteSheet({ l: rect.x, t: rect.y, r: rect.x + rect.w, b: rect.y + rect.h });
  const [hx, hy] = cam.toScreen(SHEET.teeX, 0);
  const hr = SHEET.houseR * cam.ppmY;
  noteBox('main', { l: hx - hr, t: hy - hr, r: hx + hr, b: hy + hr, kind: 'house' });
}

function paintV6Rules(ctx, cam, top, bot) {
  const sideTop = cam.toScreen(0, SHEET.sideLine)[1];
  const sideBot = cam.toScreen(0, -SHEET.sideLine)[1];
  const midY = cam.midY;
  // Centre line, faint and dashed so the ice stays clean.
  ctx.save();
  ctx.setLineDash([16, 12]);
  ctx.strokeStyle = 'rgba(15, 47, 102, 0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cam.rect.x + 6, midY);
  ctx.lineTo(cam.toScreen(SHEET.backX, 0)[0], midY);
  ctx.stroke();
  ctx.setLineDash([]);
  // Side lines.
  ctx.strokeStyle = 'rgba(15, 47, 102, 0.4)';
  ctx.lineWidth = 2;
  for (const y of [sideTop, sideBot]) {
    ctx.beginPath();
    ctx.moveTo(cam.rect.x + 6, y);
    ctx.lineTo(cam.toScreen(SHEET.backX, 0)[0], y);
    ctx.stroke();
  }
  // Hog lines (near + far), tee line, back line: real markings only.
  const marks = [
    [SHEET.nearHogX, PALETTE.lacquer, 4],
    [SHEET.hogX, PALETTE.lacquer, 4],
    [SHEET.teeX, 'rgba(15, 47, 102, 0.55)', 2.5],
    [SHEET.backX, PALETTE.ink, 3.5],
  ];
  for (const [wx, color, width] of marks) {
    const x = cam.toScreen(wx, 0)[0];
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x, sideTop);
    ctx.lineTo(x, sideBot);
    ctx.stroke();
  }
  // FGZ corner ticks between far hog and house front; no filled zone.
  const fgzL = cam.toScreen(SHEET.hogX, 0)[0];
  const fgzR = cam.toScreen(SHEET.teeX - SHEET.houseR, 0)[0];
  ctx.strokeStyle = 'rgba(31, 95, 191, 0.65)';
  ctx.lineWidth = 3;
  for (const [x, dir] of [[fgzL, 1], [fgzR, -1]]) {
    for (const y of [sideTop, sideBot]) {
      ctx.beginPath();
      ctx.moveTo(x, y + (y === sideTop ? 18 : -18));
      ctx.lineTo(x, y);
      ctx.lineTo(x + dir * 22, y);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Every alive stone, including the one in motion. Radius shrinks so the strip cannot merge two. */
export function stripDraw(cam, state) {
  const stones = [];
  const list = (state && state.stones) || [];
  for (let i = 0; i < list.length; i++) if (list[i].alive) stones.push(list[i]);
  const pts = [];
  for (let i = 0; i < stones.length; i++) pts.push(cam.toScreen(stones[i].x, stones[i].y));
  let min = Infinity;
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      const dist = Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]);
      if (dist < min) min = dist;
    }
  }
  const radius = min < Infinity ? Math.min(6, (min - 3) / 2) : 6;
  return { stones, pts, radius: radius > 0.8 ? radius : 0.8 };
}

function paintStripStones(ctx, cam, state) {
  const drawn = stripDraw(cam, state);
  ctx.save();
  ctx.beginPath();
  ctx.rect(cam.rect.x + 4, cam.rect.y + 4, cam.rect.w - 8, cam.rect.h - 8);
  ctx.clip();
  const delivery = state && state.delivery;
  for (let i = 0; i < drawn.stones.length; i++) {
    const stone = drawn.stones[i];
    const team = stone === delivery ? (state.thrower || stone.team) : stone.team;
    drawStone(ctx, drawn.pts[i][0], drawn.pts[i][1], drawn.radius, team, stone.handle, 1);
    noteStone('strip', {
      team,
      x: drawn.pts[i][0],
      y: drawn.pts[i][1],
      r: drawn.radius,
      moving: !!stone.moving,
      delivered: stone === delivery,
    });
  }
  ctx.restore();
}

function stripTag(ctx, label, x, y) {
  const tw = ctx.measureText(label).width + 6;
  ctx.fillStyle = 'rgba(255,248,236,0.92)';
  ctx.fillRect(x - 2, y, tw, 16);
  ctx.fillStyle = PALETTE.ink;
  ctx.fillText(label, x, y + 1);
  noteLabel('strip', { l: x - 2, t: y, r: x - 2 + tw, b: y + 16 });
}

function paintRings(ctx, cam) {
  paintHouse(ctx, cam, SHEET.teeX);
  if (cam.strip) {
    const mid = (SHEET.hackX + SHEET.backBoard) / 2;
    paintHouse(ctx, cam, mid - (SHEET.teeX - mid));
  }
}

function paintHouse(ctx, cam, teeX) {
  const [cx, cy] = cam.toScreen(teeX, 0);
  const rings = [
    [SHEET.houseR, PALETTE.houseBlue],
    [SHEET.ring8, PALETTE.houseWhite],
    [SHEET.ring4, PALETTE.houseRed],
    [SHEET.buttonR, PALETTE.white],
  ];
  const scale = cam.strip ? Math.min(cam.ppmX, cam.ppmY) : cam.ppm;
  for (let i = 0; i < rings.length; i++) {
    ctx.beginPath();
    ctx.arc(cx, cy, rings[i][0] * scale, 0, Math.PI * 2);
    ctx.fillStyle = rings[i][1];
    ctx.fill();
    ctx.lineWidth = Math.max(1, scale * 0.015);
    ctx.strokeStyle = PALETTE.houseLine;
    ctx.stroke();
  }
}

function paintRules(ctx, cam) {
  ctx.strokeStyle = 'rgba(15, 47, 102, 0.45)';
  ctx.lineWidth = Math.max(1.5, cam.ppm * 0.018);
  const x0 = cam.xStart;
  const x1 = Math.min(cam.xEnd, SHEET.backX);
  along(ctx, cam, x0, x1, 0);
  along(ctx, cam, x0, x1, SHEET.sideLine);
  along(ctx, cam, x0, x1, -SHEET.sideLine);
  ctx.strokeStyle = PALETTE.lacquer;
  ctx.lineWidth = Math.max(1.5, cam.ppm * 0.02);
  rule(ctx, cam, SHEET.nearHogX);
  rule(ctx, cam, SHEET.hogX);
  ctx.strokeStyle = PALETTE.ink;
  rule(ctx, cam, SHEET.teeX);
  rule(ctx, cam, SHEET.backX);
  const [bx, by] = cam.toScreen(SHEET.teeX, 0);
  ctx.strokeStyle = PALETTE.houseLine;
  ctx.beginPath();
  ctx.moveTo(bx - 8, by);
  ctx.lineTo(bx + 8, by);
  ctx.moveTo(bx, by - 8);
  ctx.lineTo(bx, by + 8);
  ctx.stroke();
}

function along(ctx, cam, x0, x1, y) {
  const a = cam.toScreen(x0, y);
  const b = cam.toScreen(x1, y);
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.lineTo(b[0], b[1]);
  ctx.stroke();
}

function rule(ctx, cam, x) {
  const a = cam.toScreen(x, SHEET.sideLine);
  const b = cam.toScreen(x, -SHEET.sideLine);
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.lineTo(b[0], b[1]);
  ctx.stroke();
}

export function paintLanes(ctx, cam, state, boxes, overlays) {
  const lanes = state.lanes || [];
  const panels = (overlays || []).filter(Boolean);
  for (let i = 0; i < lanes.length; i++) {
    const points = lanes[i].points || [];
    if (points.length < 2) continue;
    const screen = points.map((point) => cam.toScreen(point.x, point.y));
    ctx.save();
    // Ice rect minus every overlay panel (even-odd), so a lane can never
    // paint over the shot selector, call card or pill, FREEZE included.
    ctx.beginPath();
    ctx.rect(cam.rect.x, cam.rect.y, cam.rect.w, cam.rect.h);
    for (const panel of panels) {
      ctx.rect(panel.l - 3, panel.t - 3, panel.r - panel.l + 6, panel.b - panel.t + 6);
    }
    ctx.clip('evenodd');
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (cam.v6) {
      // Thin soft gold lane (7px body) with a faint glow: clearly a lane
      // polished into the ice, not the thick cyan sweep ribbon.
      traceScreenPts(ctx, screen);
      ctx.strokeStyle = 'rgba(230, 184, 58, 0.16)';
      ctx.lineWidth = 12;
      ctx.stroke();
      traceScreenPts(ctx, screen);
      ctx.strokeStyle = 'rgba(214, 164, 40, 0.55)';
      ctx.lineWidth = 7;
      ctx.stroke();
      traceScreenPts(ctx, screen);
      ctx.strokeStyle = 'rgba(255, 216, 107, 0.6)';
      ctx.lineWidth = 3;
      ctx.stroke();
      traceScreenPts(ctx, screen);
      ctx.strokeStyle = 'rgba(255, 248, 220, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    } else {
      traceScreenPts(ctx, screen);
      ctx.strokeStyle = 'rgba(201, 162, 39, 0.35)';
      ctx.lineWidth = 10;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(242, 209, 107, 0.45)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
    // Record only the runs actually drawn: subdivided at panel edges, so
    // no recorded lane box claims ice hidden under an overlay.
    const pad = cam.v6 ? 7 : 6;
    for (const run of visibleRuns(screen, panels, pad)) {
      noteBox('main', { l: run.l - pad, t: run.t - pad, r: run.r + pad, b: run.b + pad, kind: 'lane' });
    }
  }
  if (cam.v6 && lanes.length) paintLaneTag(ctx, cam, boxes);
}

/** Bounding boxes of the polyline runs outside every overlay panel. */
function visibleRuns(screen, panels, pad) {
  const runs = [];
  let run = null;
  const insidePanel = (x, y) => panels.some(
    (panel) => x > panel.l - pad && x < panel.r + pad && y > panel.t - pad && y < panel.b + pad,
  );
  for (let i = 1; i < screen.length; i++) {
    const [ax, ay] = screen[i - 1];
    const [bx, by] = screen[i];
    const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 6));
    for (let k = 0; k < steps; k++) {
      const x0 = ax + ((bx - ax) * k) / steps;
      const y0 = ay + ((by - ay) * k) / steps;
      const x1 = ax + ((bx - ax) * (k + 1)) / steps;
      const y1 = ay + ((by - ay) * (k + 1)) / steps;
      if (insidePanel((x0 + x1) / 2, (y0 + y1) / 2)) {
        run = null;
        continue;
      }
      if (!run) {
        run = { l: x0, t: y0, r: x0, b: y0 };
        runs.push(run);
      }
      run.l = Math.min(run.l, x0, x1);
      run.t = Math.min(run.t, y0, y1);
      run.r = Math.max(run.r, x0, x1);
      run.b = Math.max(run.b, y0, y1);
    }
  }
  return runs.filter((box) => box.r - box.l >= 1 || box.b - box.t >= 1);
}

function traceScreenPts(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
}

/** Tag on open ice above the top lane, clear of stones and other labels. */
function paintLaneTag(ctx, cam, boxes) {
  const label = 'LACQUER LANE \u00b7 +15% CURL';
  const size = 15;
  ctx.font = `700 ${size}px ${SANS}`;
  const w = Math.ceil(ctx.measureText(label).width) + 22;
  const h = 28;
  const slots = [[408, 520], [408, 196], [300, 520], [150, 196], [560, 196], [408, 150]];
  let chosen = null;
  for (const [x, y] of slots) {
    let hit = false;
    for (const box of boxes || []) {
      if (x < box.r && x + w > box.l && y < box.b && y + h > box.t) hit = true;
    }
    if (!hit) { chosen = [x, y]; break; }
  }
  if (!chosen) return;
  const [x, y] = chosen;
  roundRect(ctx, x, y, w, h, 8);
  ctx.fillStyle = 'rgba(43, 27, 18, 0.88)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#E6B83A';
  ctx.stroke();
  ctx.fillStyle = '#FFD86B';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(label, x + 11, y + 5);
  const box = { l: x, t: y, r: x + w, b: y + h };
  if (boxes) boxes.push(box);
  noteLabel('main', box);
}
