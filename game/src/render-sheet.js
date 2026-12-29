/** Sheet cameras and the ice bed. House views are close; stoneDraw is visual only. */

import { PALETTE, SHEET } from './config.js';
import { paintPebble } from './ice-texture.js';
import { paintCrowd } from './render-players.js';
import { drawStone } from './render-stones.js';
import { SANS, roundRect } from './theme.js';

export function houseCamera(rect, focusX, drop) {
  const xLeft = SHEET.hogX - 0.55;
  const xRight = SHEET.backX;
  const padL = 18;
  const padR = 58;
  const span = xRight - xLeft;
  const ppm = (rect.w - padL - padR) / span;
  let x0 = rect.x + padL;
  if (focusX != null) x0 = rect.x + rect.w / 2 - (focusX - xLeft) * ppm;
  const midY = rect.y + rect.h / 2 + (drop || 0);
  const cam = makeCam(ppm, x0, midY, xLeft, xRight, rect);
  cam.fillIce = true;
  cam.stoneDraw = 46 / (SHEET.stoneR * ppm);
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

/** House close-up, tee centred, one warm ice. Diameter is the 12-ft circle. */
export function replayCamera(rect) {
  const diameter = 400;
  const ppm = diameter / (SHEET.houseR * 2);
  const xStart = SHEET.teeX - (rect.w / 2) / ppm;
  const xEnd = xStart + rect.w / ppm;
  const cam = makeCam(ppm, rect.x, rect.y + rect.h / 2, xStart, xEnd, rect);
  cam.fillIce = true;
  cam.warmAll = true;
  cam.stoneDraw = 44 / (SHEET.stoneR * ppm);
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
  ctx.fillStyle = PALETTE.ice;
  ctx.fillRect(left, y, right - left, h);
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
  if (detailed) {
    ctx.fillStyle = 'rgba(201, 162, 39, 0.16)';
    if (cam.warmAll) {
      ctx.fillRect(left, y + board, right - left, Math.max(0, h - board * 2));
    } else {
      const a = cam.toScreen(SHEET.hogX, SHEET.sideLine);
      const b = cam.toScreen(SHEET.teeX, -SHEET.sideLine);
      const top = Math.max(y + board, Math.min(a[1], b[1]));
      const bot = Math.min(y + h - board, Math.max(a[1], b[1]));
      ctx.fillRect(a[0], top, b[0] - a[0], Math.max(0, bot - top));
    }
  }
  paintRings(ctx, cam);
  paintRules(ctx, cam);
}

function paintStripStones(ctx, cam, state) {
  const list = (state && state.stones) || [];
  const drawn = [];
  ctx.save();
  ctx.beginPath();
  ctx.rect(cam.rect.x + 4, cam.rect.y + 4, cam.rect.w - 8, cam.rect.h - 8);
  ctx.clip();
  for (let i = 0; i < list.length; i++) {
    const stone = list[i];
    if (!stone.alive) continue;
    const [sx, sy] = cam.toScreen(stone.x, stone.y);
    let blob = false;
    for (let j = 0; j < drawn.length; j++) {
      if (Math.hypot(sx - drawn[j][0], sy - drawn[j][1]) < 13) blob = true;
    }
    if (blob) continue;
    drawn.push([sx, sy]);
    drawStone(ctx, sx, sy, 7, stone.team, stone.handle, 1);
  }
  ctx.restore();
}

function stripTag(ctx, label, x, y) {
  const tw = ctx.measureText(label).width + 6;
  ctx.fillStyle = 'rgba(255,248,236,0.92)';
  ctx.fillRect(x - 2, y, tw, 16);
  ctx.fillStyle = PALETTE.ink;
  ctx.fillText(label, x, y + 1);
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
  }
}
