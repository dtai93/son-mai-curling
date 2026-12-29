/** Crowd, sweepers, and the skip behind the house. */

import { PALETTE } from './config.js';
import { SANS, avoidRect, roundRect, text } from './theme.js';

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

export function paintSweepers(ctx, cam, state, boxes) {
  const stone = state.delivery;
  if (!stone || !stone.alive || !state.sweeping) return;
  const [sx, sy] = cam.toScreen(stone.x, stone.y);
  const bounds = { x: cam.rect.x + 6, y: cam.rect.y + 58, w: cam.rect.w - 12, h: cam.rect.h - 76 };
  const spots = [[110, -58], [100, 86], [150, 8], [40, 100], [-70, 64], [160, -36]];
  const placed = [];
  const phase = state.broomPhase || 0;
  for (let i = 0; i < 2; i++) {
    const spot = pickSpot(sx, sy, spots, boxes, bounds, placed);
    placed.push(spot);
    sweeper(ctx, spot[0], spot[1], phase + i * 1.4, i === 0 ? -1 : 1);
    if (boxes) boxes.push({ l: spot[0] - 42, t: spot[1] - 50, r: spot[0] + 54, b: spot[1] + 46 });
  }
  ctx.font = `700 30px ${SANS}`;
  const label = 'HURRY HARD!';
  const w = ctx.measureText(label).width + 22;
  const h = 46;
  const slots = [
    [bounds.x + 8, bounds.y + bounds.h - h - 78],
    [bounds.x + 8, sy - 10],
    [sx - w - 16, sy - h - 12],
  ];
  let hx = slots[0][0];
  let hy = slots[0][1];
  for (let i = 0; i < slots.length; i++) {
    const px = Math.max(bounds.x, Math.min(slots[i][0], bounds.x + bounds.w - w));
    const py = Math.max(bounds.y, Math.min(slots[i][1], bounds.y + bounds.h - h));
    if (!overlaps(px, py, w, h, boxes)) {
      hx = px;
      hy = py;
      break;
    }
  }
  shout(ctx, hx, hy, label);
  if (boxes) boxes.push({ l: hx, t: hy, r: hx + w, b: hy + h });
}

function pickSpot(sx, sy, spots, boxes, bounds, placed) {
  const w = 96;
  const h = 100;
  for (let i = 0; i < spots.length; i++) {
    const cx = sx + spots[i][0];
    const cy = sy + spots[i][1];
    const x = cx - 42;
    const y = cy - 50;
    if (x < bounds.x || y < bounds.y || x + w > bounds.x + bounds.w || y + h > bounds.y + bounds.h) continue;
    if (overlaps(x, y, w, h, boxes)) continue;
    let close = false;
    for (let p = 0; p < placed.length; p++) {
      if (Math.hypot(placed[p][0] - cx, placed[p][1] - cy) < 86) close = true;
    }
    if (close) continue;
    return [cx, cy];
  }
  return [sx + 108, sy + (placed.length ? 80 : -50)];
}

function overlaps(x, y, w, h, boxes) {
  const list = boxes || [];
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    if (x < b.r && x + w > b.l && y < b.b && y + h > b.t) return true;
  }
  return false;
}

function sweeper(ctx, x, y, phase, flip) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flip * 1.2, 1.2);
  const reach = Math.sin(phase) * 8;
  ctx.fillStyle = 'rgba(43, 27, 18, 0.28)';
  ctx.beginPath();
  ctx.ellipse(6, 36, 22, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#F4D2B0';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-6, 10);
  ctx.lineTo(-16, 28);
  ctx.moveTo(6, 10);
  ctx.lineTo(14, 28);
  ctx.stroke();
  ctx.fillStyle = PALETTE.lacquer;
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 3;
  roundRect(ctx, -16, -22, 32, 36, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PALETTE.gold;
  ctx.fillRect(-4, -16, 8, 10);
  ctx.fillStyle = '#F4D2B0';
  ctx.beginPath();
  ctx.arc(0, -32, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.goldBright;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(8, 0);
  ctx.lineTo(34 + reach, 18);
  ctx.stroke();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(28 + reach, 12);
  ctx.lineTo(46 + reach, 20);
  ctx.stroke();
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
  const bw = 64;
  const bh = 64;
  const slots = [];
  for (let y = cam.rect.y + 64; y <= cam.rect.y + 280; y += 28) slots.push([cam.rect.x + cam.rect.w - bw - 6, y]);
  let px = slots[0][0];
  let py = slots[0][1];
  for (let i = 0; i < slots.length; i++) {
    const x = Math.max(bounds.x, Math.min(slots[i][0], bounds.x + bounds.w - bw));
    const y = Math.max(bounds.y, Math.min(slots[i][1], bounds.y + bounds.h - bh));
    if (!overlaps(x, y, bw, bh, boxes)) {
      px = x;
      py = y;
      break;
    }
  }
  const x = px + bw - 22;
  const y = py + 8;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#F4D2B0';
  ctx.beginPath();
  ctx.arc(0, 0, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.lacquer;
  ctx.fillRect(-14, 14, 28, 36);
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 2;
  ctx.strokeRect(-14, 14, 28, 36);
  ctx.strokeStyle = '#F4D2B0';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(10, 18);
  ctx.lineTo(20, 2);
  ctx.stroke();
  ctx.restore();
  if (boxes) boxes.push({ l: px, t: py, r: px + bw, b: py + bh });
  const bubble = 'Mai: SWEEP! Around the guard!';
  ctx.font = `700 20px ${SANS}`;
  const w = ctx.measureText(bubble).width + 16;
  const h = 32;
  const [bx, by] = avoidRect(bounds.x + 4, bounds.y + bounds.h - h - 4, w, h, boxes, bounds);
  roundRect(ctx, bx, by, w, h, 8);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = PALETTE.lacquer;
  ctx.stroke();
  text(ctx, bubble, bx + 8, by + 5, 20, PALETTE.ink, 'left');
  if (boxes) boxes.push({ l: bx, t: by, r: bx + w, b: by + h });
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
