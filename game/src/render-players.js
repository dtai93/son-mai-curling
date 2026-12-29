/** Crowd, sweepers, and the skip behind the house. */

import { PALETTE } from './config.js';
import { SANS, roundRect, text } from './theme.js';

export function paintCrowd(ctx, rect) {
  ctx.fillStyle = '#8C3A22';
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  const n = 42;
  for (let i = 0; i < n; i++) {
    const x = rect.x + 16 + ((rect.w - 32) * i) / (n - 1);
    const raised = i % 3 === 0;
    const tone = i % 2 === 0 ? '#C46A45' : '#E2B07A';
    ctx.fillStyle = tone;
    ctx.beginPath();
    ctx.arc(x, rect.y + (raised ? 14 : 18), 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(x - 5, rect.y + (raised ? 18 : 22), 10, raised ? 16 : 14);
    if (raised) {
      ctx.strokeStyle = tone;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x - 4, rect.y + 20);
      ctx.lineTo(x - 8, rect.y + 8);
      ctx.moveTo(x + 4, rect.y + 20);
      ctx.lineTo(x + 8, rect.y + 8);
      ctx.stroke();
    }
    if (i % 7 === 2) flag(ctx, x + 8, rect.y + 8, '#D7263D');
    if (i % 7 === 5) flag(ctx, x + 8, rect.y + 8, '#1FA88B');
  }
  for (let i = 0; i < 8; i++) lantern(ctx, rect.x + 70 + i * ((rect.w - 140) / 7), rect.y + 4);
}

function flag(ctx, x, y, color) {
  ctx.strokeStyle = '#F2D16B';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y + 16);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + 12, y + 4);
  ctx.lineTo(x, y + 8);
  ctx.fill();
}

function lantern(ctx, x, y) {
  ctx.fillStyle = x % 140 < 70 ? '#F2D16B' : '#D7263D';
  ctx.beginPath();
  ctx.ellipse(x, y + 10, 8, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#7A1712';
  ctx.fillRect(x - 2, y, 4, 4);
}

function sweeperSpots(cam, state) {
  const stone = state.delivery;
  if (!stone || !stone.alive || !state.sweeping) return null;
  const [sx, sy] = cam.toScreen(stone.x, stone.y);
  return {
    upper: [sx + 12, sy - 58],
    lower: [sx - 54, sy + 96],
  };
}

export function reserveSweepers(cam, state, boxes) {
  const spots = sweeperSpots(cam, state);
  if (!spots || !boxes) return;
  boxes.push({ l: spots.upper[0] - 52, t: spots.upper[1] - 30, r: spots.upper[0] + 64, b: spots.upper[1] + 30 });
  boxes.push({ l: spots.lower[0] - 52, t: spots.lower[1] - 30, r: spots.lower[0] + 64, b: spots.lower[1] + 30 });
  boxes.push({ l: spots.upper[0] - 20, t: spots.upper[1] - 112, r: spots.upper[0] + 230, b: spots.upper[1] - 32 });
}

export function paintSweepers(ctx, cam, state, boxes) {
  const spots = sweeperSpots(cam, state);
  if (!spots) return;
  const bounds = { x: cam.rect.x + 6, y: cam.rect.y + 58, w: cam.rect.w - 12, h: cam.rect.h - 76 };
  const phase = state.broomPhase || 0;
  sweeper(ctx, spots.upper[0], spots.upper[1], phase, 1);
  sweeper(ctx, spots.lower[0], spots.lower[1], phase + 1.2, -1);
  const fig = { w: 108, h: 58 };
  if (boxes) {
    boxes.push({ l: spots.upper[0] - 52, t: spots.upper[1] - 30, r: spots.upper[0] + 64, b: spots.upper[1] + 30 });
    boxes.push({ l: spots.lower[0] - 52, t: spots.lower[1] - 30, r: spots.lower[0] + 64, b: spots.lower[1] + 30 });
  }
  ctx.font = `700 30px ${SANS}`;
  const label = 'HURRY HARD!';
  const w = ctx.measureText(label).width + 22;
  const h = 46;
  let hx = spots.upper[0] - w * 0.15;
  let hy = spots.upper[1] - fig.h / 2 - h - 4;
  hx = Math.max(bounds.x, Math.min(hx, bounds.x + bounds.w - w));
  hy = Math.max(bounds.y, Math.min(hy, spots.upper[1] - h - 2));
  shout(ctx, hx, hy, label);
  if (boxes) boxes.push({ l: hx, t: hy, r: hx + w, b: hy + h });
}

function overlapArea(x, y, w, h, boxes) {
  const list = boxes || [];
  let area = 0;
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    const iw = Math.min(x + w, b.r) - Math.max(x, b.l);
    const ih = Math.min(y + h, b.b) - Math.max(y, b.t);
    if (iw > 0 && ih > 0) area += iw * ih;
  }
  return area;
}

function sweeper(ctx, x, y, phase, side) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, side);
  const blur = Math.sin(phase) * 6;
  ctx.fillStyle = 'rgba(43, 27, 18, 0.28)';
  ctx.beginPath();
  ctx.ellipse(0, 16, 42, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#3a2418';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-18, 6);
  ctx.lineTo(-34, 18);
  ctx.lineTo(-50, 10);
  ctx.moveTo(-6, 8);
  ctx.lineTo(8, 20);
  ctx.lineTo(22, 12);
  ctx.stroke();
  ctx.fillStyle = '#3a2418';
  ctx.beginPath();
  ctx.arc(-34, 18, 4.5, 0, Math.PI * 2);
  ctx.arc(8, 20, 4.5, 0, Math.PI * 2);
  ctx.fill();
  roundRect(ctx, -28, -14, 36, 26, 8);
  ctx.fillStyle = PALETTE.lacquer;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = PALETTE.gold;
  ctx.stroke();
  ctx.fillStyle = PALETTE.goldBright;
  ctx.beginPath();
  ctx.arc(-10, -1, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.lacquer;
  ctx.fillRect(-13, -4, 6, 5);
  ctx.fillStyle = '#F4D2B0';
  ctx.beginPath();
  ctx.arc(-40, -2, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = PALETTE.ink;
  ctx.stroke();
  ctx.strokeStyle = '#F4D2B0';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(4, -6);
  ctx.lineTo(24, -1);
  ctx.moveTo(4, 6);
  ctx.lineTo(26, 3);
  ctx.stroke();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(40, 2);
  ctx.stroke();
  for (let i = 3; i >= 0; i--) {
    ctx.globalAlpha = i === 0 ? 1 : 0.3;
    ctx.fillStyle = '#FFFFFF';
    roundRect(ctx, 36 + i * 4 + blur * 0.25, -7, 18, 14, 3);
    ctx.fill();
    if (i === 0) {
      ctx.lineWidth = 2;
      ctx.strokeStyle = PALETTE.ink;
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 16; i++) {
    const ang = -1.2 + (i / 15) * 2.4;
    const dist = 12 + (i % 5) * 4.5;
    const px = 52 + Math.cos(ang) * dist;
    const py = 1 + Math.sin(ang) * dist * 0.7;
    ctx.beginPath();
    ctx.fillStyle = '#FFFFFF';
    ctx.arc(px, py, i % 3 === 0 ? 2.8 : 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(60, 90, 110, 0.9)';
    ctx.stroke();
  }
  ctx.restore();
}

function shout(ctx, x, y, label) {
  ctx.font = `700 30px ${SANS}`;
  const w = ctx.measureText(label).width + 22;
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = PALETTE.lacquer;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x + 8, y);
  ctx.lineTo(x + w - 6, y + 4);
  ctx.lineTo(x + w, y + 16);
  ctx.lineTo(x + w - 8, y + 42);
  ctx.lineTo(x + 10, y + 40);
  ctx.lineTo(x, y + 18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.strokeStyle = PALETTE.lacquer;
  ctx.strokeText(label, x + 12, y + 6);
  text(ctx, label, x + 12, y + 6, 30, '#FFFFFF', 'left');
}

export function paintSkip(ctx, cam, boxes) {
  const bounds = { x: cam.rect.x + 6, y: cam.rect.y + 58, w: cam.rect.w - 12, h: cam.rect.h - 76 };
  const x = Math.min(cam.rect.x + cam.rect.w - 36, cam.rect.x + cam.rect.w - 70);
  const y = cam.rect.y + cam.rect.h - 150;
  skipFigure(ctx, x, y);
  if (boxes) boxes.push({ l: x - 78, t: y - 52, r: x + 28, b: y + 48 });
  const bubble = 'Mai: SWEEP! Around the guard!';
  ctx.font = `700 20px ${SANS}`;
  const w = ctx.measureText(bubble).width + 16;
  const h = 32;
  const slots = [
    [x - w - 10, y - 108],
    [x - w + 36, y - 132],
    [bounds.x + bounds.w - w - 4, y - 150],
    [x - w - 10, y - 36],
  ];
  let bx = slots[0][0];
  let by = slots[0][1];
  let best = 1e9;
  for (let i = 0; i < slots.length; i++) {
    const px = Math.max(bounds.x, Math.min(slots[i][0], bounds.x + bounds.w - w));
    const py = Math.max(bounds.y, Math.min(slots[i][1], bounds.y + bounds.h - h));
    const hit = overlapArea(px, py, w, h, boxes);
    if (hit < best) {
      best = hit;
      bx = px;
      by = py;
    }
    if (hit === 0) break;
  }
  roundRect(ctx, bx, by, w, h, 8);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = PALETTE.lacquer;
  ctx.stroke();
  text(ctx, bubble, bx + 8, by + 5, 20, PALETTE.ink, 'left');
  if (boxes) boxes.push({ l: bx, t: by, r: bx + w, b: by + h });
}

function skipFigure(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(43, 27, 18, 0.28)';
  ctx.beginPath();
  ctx.ellipse(4, 44, 24, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#3a2418';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-7, 10);
  ctx.lineTo(-12, 40);
  ctx.moveTo(8, 10);
  ctx.lineTo(14, 40);
  ctx.stroke();
  roundRect(ctx, -18, -24, 36, 38, 8);
  ctx.fillStyle = PALETTE.lacquer;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = PALETTE.gold;
  ctx.stroke();
  ctx.fillStyle = PALETTE.goldBright;
  ctx.beginPath();
  ctx.arc(0, -8, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#F4D2B0';
  ctx.beginPath();
  ctx.arc(0, -38, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = PALETTE.ink;
  ctx.stroke();
  ctx.strokeStyle = '#F4D2B0';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-14, -6);
  ctx.lineTo(-68, -18);
  ctx.stroke();
  ctx.fillStyle = '#F4D2B0';
  ctx.beginPath();
  ctx.arc(-72, -20, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.lacquer;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-78, -20);
  ctx.lineTo(-92, -28);
  ctx.moveTo(-78, -20);
  ctx.lineTo(-92, -12);
  ctx.stroke();
  ctx.strokeStyle = '#F4D2B0';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(14, -2);
  ctx.lineTo(24, 14);
  ctx.stroke();
  ctx.restore();
}

export function paintAimLine(ctx, cam, paths) {
  const points = paths.wet.length ? paths.wet : paths.dry;
  if (points.length < 2) return;
  ctx.save();
  ctx.setLineDash([7, 7]);
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < points.length; i += 2) {
    const [sx, sy] = cam.toScreen(points[i].x, points[i].y);
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  }
  ctx.stroke();
  ctx.restore();
  const end = points[points.length - 1];
  const [sx, sy] = cam.toScreen(end.x, end.y);
  ctx.strokeStyle = PALETTE.lacquer;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(sx, sy, 14, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(sx, sy, 4, 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.gold;
  ctx.fill();
}
