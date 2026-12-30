/** Sheet cameras and the ice bed. House views are close; stoneDraw is visual only. */

import { PALETTE, SHEET } from './config.js';
import { paintPebble } from './ice-texture.js';
import { noteBox, noteLabel, noteSheet, noteStone } from './layout-log.js';
import { paintCrowd } from './render-players.js';
import { drawStone } from './render-stones.js';
import { SANS, roundRect } from './theme.js';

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

export function paintLanes(ctx, cam, state) {
  const lanes = state.lanes || [];
  for (let i = 0; i < lanes.length; i++) {
    const points = lanes[i].points || [];
    if (points.length < 2) continue;
    ctx.beginPath();
    for (let p = 0; p < points.length; p++) {
      const [sx, sy] = cam.toScreen(points[p].x, points[p].y);
      if (p === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.strokeStyle = 'rgba(201, 162, 39, 0.35)';
    ctx.lineWidth = 10;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(242, 209, 107, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();
    let l = 1e9; let t = 1e9; let r = -1e9; let b = -1e9;
    for (let p = 0; p < points.length; p++) {
      const [sx, sy] = cam.toScreen(points[p].x, points[p].y);
      l = Math.min(l, sx); r = Math.max(r, sx); t = Math.min(t, sy); b = Math.max(b, sy);
    }
    noteBox('main', { l: l - 6, t: t - 6, r: r + 6, b: b + 6 });
  }
}
