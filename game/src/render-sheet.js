/** Sheet cameras and the ice bed. 88 px/m on the house view. */

import { PALETTE, SHEET } from './config.js';
import { paintPebble } from './ice-texture.js';
import { SANS, roundRect } from './theme.js';

export function houseCamera(rect, focusX, drop) {
  const ppm = 88;
  const xStart = SHEET.hogX - 1.2;
  const xEnd = SHEET.backX;
  const used = (xEnd - xStart) * ppm;
  const anchor = focusX == null ? (xStart + xEnd) / 2 : focusX;
  const x0 = focusX == null
    ? rect.x + (rect.w - used) / 2
    : rect.x + rect.w / 2 - (anchor - xStart) * ppm;
  const midY = rect.y + rect.h / 2 + (drop || 0);
  return makeCam(ppm, x0, midY, xStart, xEnd, rect);
}

export function fullCamera(rect) {
  const xStart = SHEET.hackX - 0.55;
  const xEnd = SHEET.backX + 0.25;
  const span = xEnd - xStart;
  const ppm = Math.min((rect.w - 28) / span, (rect.h - 28) / (SHEET.halfWidth * 2));
  const used = span * ppm;
  const x0 = rect.x + (rect.w - used) / 2;
  const midY = rect.y + rect.h * 0.58;
  return makeCam(ppm, x0, midY, xStart, xEnd, rect);
}

export function stripCamera(rect) {
  const xStart = 0.2;
  const xEnd = SHEET.backBoard;
  const span = xEnd - xStart;
  const ppm = Math.min((rect.w - 12) / span, (rect.h - 26) / (SHEET.halfWidth * 2));
  const used = span * ppm;
  const x0 = rect.x + (rect.w - used) / 2;
  const midY = rect.y + rect.h * 0.62;
  return makeCam(ppm, x0, midY, xStart, xEnd, rect);
}

function makeCam(ppm, x0, midY, xStart, xEnd, rect) {
  return {
    ppm,
    x0,
    midY,
    xStart,
    xEnd,
    rect,
    toScreen(x, y) {
      return [x0 + (x - xStart) * ppm, midY - y * ppm];
    },
    toWorld(sx, sy) {
      return [xStart + (sx - x0) / ppm, (midY - sy) / ppm];
    },
  };
}

export function paintStrip(ctx, state, rect) {
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 10);
  ctx.fillStyle = PALETTE.panel;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = PALETTE.lacquer;
  ctx.stroke();
  const cam = stripCamera(rect);
  paintBed(ctx, cam, state, false);
  ctx.font = `700 14px ${SANS}`;
  ctx.fillStyle = PALETTE.ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('FULL SHEET', rect.x + 10, rect.y + 6);
  const tags = [
    ['HACK', SHEET.hackX],
    ['HOG', SHEET.nearHogX],
    ['HOG', SHEET.hogX],
    ['HOUSE', SHEET.teeX],
  ];
  ctx.textAlign = 'center';
  for (let i = 0; i < tags.length; i++) {
    const [sx] = cam.toScreen(tags[i][1], 0);
    ctx.fillText(tags[i][0], sx, rect.y + 6);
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
  ctx.fillStyle = PALETTE.ivory;
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  paintBed(ctx, cam, state, detailed);
  ctx.restore();
}

function paintBed(ctx, cam, state, detailed) {
  const top = cam.toScreen(0, SHEET.halfWidth);
  const bot = cam.toScreen(0, -SHEET.halfWidth);
  const left = cam.toScreen(cam.xStart, 0)[0];
  const right = cam.toScreen(cam.xEnd, 0)[0];
  const y = top[1];
  const h = bot[1] - top[1];
  ctx.fillStyle = PALETTE.ice;
  ctx.fillRect(left, y, right - left, h);
  if (detailed) paintPebble(ctx, left, y, right - left, h, (state.seed || 1) + 3);
  ctx.fillStyle = PALETTE.lacquer;
  ctx.fillRect(left, y - 6, right - left, 6);
  ctx.fillRect(left, y + h, right - left, 6);
  ctx.fillStyle = PALETTE.gold;
  const dots = 14;
  for (let i = 0; i < dots; i++) {
    const x = left + ((right - left) * (i + 0.5)) / dots;
    ctx.beginPath();
    ctx.arc(x, y - 3, 1.4, 0, Math.PI * 2);
    ctx.arc(x, y + h + 3, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  if (detailed) {
    ctx.fillStyle = 'rgba(201, 162, 39, 0.16)';
    const a = cam.toScreen(SHEET.hogX, SHEET.sideLine);
    const b = cam.toScreen(SHEET.teeX, -SHEET.sideLine);
    ctx.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
  }
  paintRings(ctx, cam);
  paintRules(ctx, cam);
}

function paintRings(ctx, cam) {
  const [cx, cy] = cam.toScreen(SHEET.teeX, 0);
  const rings = [
    [SHEET.houseR, PALETTE.houseBlue],
    [SHEET.ring8, PALETTE.houseWhite],
    [SHEET.ring4, PALETTE.houseRed],
    [SHEET.buttonR, PALETTE.white],
  ];
  for (let i = 0; i < rings.length; i++) {
    ctx.beginPath();
    ctx.arc(cx, cy, rings[i][0] * cam.ppm, 0, Math.PI * 2);
    ctx.fillStyle = rings[i][1];
    ctx.fill();
    ctx.lineWidth = Math.max(1, cam.ppm * 0.015);
    ctx.strokeStyle = PALETTE.houseLine;
    ctx.stroke();
  }
}

function paintRules(ctx, cam) {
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
