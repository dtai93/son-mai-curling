/** True-scale granite, the called lines, and the moving-stone marks. */

import { PALETTE, SHEET } from './config.js';
import { SANS, avoidRect } from './theme.js';

export function drawStone(ctx, x, y, r, team, handle, alpha) {
  ctx.save();
  ctx.globalAlpha = (alpha == null ? 1 : alpha) * 0.35;
  ctx.fillStyle = '#2B1B12';
  ctx.filter = 'blur(6px)';
  ctx.beginPath();
  ctx.arc(x + 3, y + 4, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.filter = 'none';
  ctx.restore();
  ctx.save();
  ctx.globalAlpha = alpha == null ? 1 : alpha;
  const grad = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
  grad.addColorStop(0, '#d5d8dc');
  grad.addColorStop(1, PALETTE.stone);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.beginPath();
  ctx.ellipse(x - r * 0.28, y - r * 0.32, r * 0.26, r * 0.16, -0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.translate(x, y);
  ctx.rotate(handle || 0);
  ctx.strokeStyle = team === 'bach' ? '#1FA88B' : '#D7263D';
  ctx.lineWidth = Math.max(2.5, r * 0.2);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.42, 0.35, Math.PI - 0.35);
  ctx.stroke();
  ctx.restore();
}

export function stoneScreenBoxes(cam, state) {
  const boxes = [];
  const pad = 8;
  const list = state.stones || [];
  for (let i = 0; i < list.length; i++) {
    const stone = list[i];
    if (!stone.alive) continue;
    const [sx, sy] = cam.toScreen(stone.x, stone.y);
    const r = stone.r * cam.ppm + pad;
    boxes.push({ l: sx - r, t: sy - r, r: sx + r, b: sy + r });
  }
  return boxes;
}

export function paintStones(ctx, cam, state) {
  const list = [];
  for (let i = 0; i < state.stones.length; i++) if (state.stones[i].alive && state.stones[i] !== state.delivery) list.push(state.stones[i]);
  for (let i = 0; i < list.length; i++) {
    const stone = list[i];
    const [sx, sy] = cam.toScreen(stone.x, stone.y);
    drawStone(ctx, sx, sy, stone.r * cam.ppm, stone.team, stone.handle, 1);
  }
  const live = state.delivery;
  if (live && live.alive) {
    const [sx, sy] = cam.toScreen(live.x, live.y);
    drawStone(ctx, sx, sy, live.r * cam.ppm, live.team, live.handle, 1);
  }
}

export function paintPaths(ctx, cam, state, paths, boxes) {
  const guard = findGuard(state);
  strokeWorld(ctx, cam, paths.dry, 'rgba(255,255,255,0.8)', 2, [10, 8], guard);
  const wet = paths.wet;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  trace(ctx, cam, wet, null);
  ctx.strokeStyle = 'rgba(242, 209, 107, 0.4)';
  ctx.lineWidth = 14;
  ctx.stroke();
  ctx.strokeStyle = PALETTE.goldBright;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();
  const end = wet[wet.length - 1];
  if (end) {
    const [sx, sy] = cam.toScreen(end.x, end.y);
    const r = SHEET.stoneR * cam.ppm;
    ctx.save();
    ctx.globalAlpha = 0.45;
    ctx.setLineDash([6, 5]);
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    drawStone(ctx, sx, sy, r, state.thrower || 'hong', 0.4, 0.45);
    const dist = Math.hypot(end.x - SHEET.teeX, end.y);
    const where = dist <= SHEET.ring4 ? 'STOPS: BUTTON' : dist <= SHEET.houseR ? 'STOPS: HOUSE' : 'STOPS SHORT';
    if (boxes) boxes.push({ l: sx - r, t: sy - r, r: sx + r, b: sy + r });
    placeTag(ctx, where, [
      [sx - 78, sy - r - 34],
      [sx + r + 8, sy - 18],
      [sx - 170, sy - 8],
      [cam.rect.x + 180, cam.rect.y + 64],
    ], 16, boxes, cam.rect);
  }
  if (guard) {
    const [gx, gy] = cam.toScreen(guard.x, guard.y);
    placeTag(ctx, 'UNSWEPT → hits guard', [
      [gx - 210, gy - 18],
      [cam.rect.x + 8, gy - 18],
      [cam.rect.x + 8, cam.rect.y + 150],
    ], 15, boxes, cam.rect);
  }
}

export function paintMotion(ctx, cam, state) {
  for (let s = 0; s < state.stones.length; s++) {
    const rock = state.stones[s];
    if (!rock.alive || !rock.moving) continue;
    streak(ctx, cam, rock);
  }
  const stone = state.delivery;
  if (!stone || !stone.alive || !stone.moving) return;
  const [sx, sy] = cam.toScreen(stone.x, stone.y);
  const dir = stone.spin >= 0 ? 1 : -1;
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(sx, sy, stone.r * cam.ppm + 10, -0.4, dir * 2.2);
  ctx.stroke();
  const ang = dir > 0 ? 2.2 : -0.4;
  const ax = sx + Math.cos(ang) * (stone.r * cam.ppm + 10);
  const ay = sy + Math.sin(ang) * (stone.r * cam.ppm + 10);
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(ax - 8, ay - 4 * dir);
  ctx.lineTo(ax + 4, ay - 8 * dir);
  ctx.fillStyle = PALETTE.gold;
  ctx.fill();
}

export function paintReadout(ctx, cam, state, readout, boxes) {
  const stone = state.delivery;
  if (!stone || !stone.alive) return;
  const [sx, sy] = cam.toScreen(stone.x, stone.y);
  const label = `${readout.speed.toFixed(2)} m/s · ${readout.seconds.toFixed(1)} s`;
  ctx.font = `700 18px ${SANS}`;
  const w = ctx.measureText(label).width + 16;
  const h = 28;
  const bounds = iceBounds(cam.rect);
  const [x, y] = avoidRect(sx - w / 2, sy - stone.r * cam.ppm - 40, w, h, boxes, bounds);
  roundBox(ctx, x, y, w, h);
  ctx.fillStyle = PALETTE.ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(label, x + 8, y + 4);
  if (boxes) boxes.push({ l: x, t: y, r: x + w, b: y + h });
}

export function paintStarbursts(ctx, cam, marks, state) {
  const list = marks || [];
  for (let i = 0; i < list.length && i < 2; i++) {
    let [sx, sy] = cam.toScreen(list[i].x, list[i].y);
    let nearest = 1e9;
    let nx = 0;
    let ny = -1;
    const stones = (state && state.stones) || [];
    for (let s = 0; s < stones.length; s++) {
      const stone = stones[s];
      if (!stone.alive) continue;
      const [px, py] = cam.toScreen(stone.x, stone.y);
      const dist = Math.hypot(px - sx, py - sy) || 1;
      if (dist < nearest) {
        nearest = dist;
        nx = (sx - px) / dist;
        ny = (sy - py) / dist;
      }
    }
    if (nearest < 40) {
      sx += nx * 24;
      sy += ny * 24;
    }
    ctx.save();
    ctx.translate(sx, sy);
    ctx.fillStyle = '#F2D16B';
    ctx.strokeStyle = '#B3261E';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let k = 0; k < 10; k++) {
      const ang = (k / 10) * Math.PI * 2 - Math.PI / 2;
      const rad = k % 2 === 0 ? 16 : 7;
      const px = Math.cos(ang) * rad;
      const py = Math.sin(ang) * rad;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PALETTE.ink;
    ctx.font = `700 16px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(i + 1), 0, 1);
    ctx.restore();
  }
}

function streak(ctx, cam, stone) {
  const speed = Math.hypot(stone.vx, stone.vy);
  if (speed < 0.05) return;
  const [sx, sy] = cam.toScreen(stone.x, stone.y);
  const ux = stone.vx / speed;
  const uy = -stone.vy / speed;
  ctx.save();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const off = (i - 1) * 5;
    ctx.lineWidth = 3 - i * 0.6;
    ctx.globalAlpha = 0.85 - i * 0.15;
    ctx.beginPath();
    ctx.moveTo(sx - ux * 16 + uy * off, sy - uy * 16 - ux * off);
    ctx.lineTo(sx - ux * 76 + uy * off, sy - uy * 76 - ux * off);
    ctx.stroke();
  }
  ctx.restore();
}

function findGuard(state) {
  let guard = null;
  for (let i = 0; i < state.stones.length; i++) {
    const stone = state.stones[i];
    if (!stone.alive || stone.moving) continue;
    if (stone.x < SHEET.hogX || stone.x > SHEET.teeX - SHEET.houseR) continue;
    if (!guard || stone.y < guard.y) guard = stone;
  }
  return guard;
}

function strokeWorld(ctx, cam, points, color, width, dash, stop) {
  if (!points || points.length < 2) return;
  ctx.save();
  ctx.beginPath();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.setLineDash(dash || []);
  let started = false;
  for (let i = 0; i < points.length; i++) {
    if (stop && points[i].x > stop.x + 0.05) break;
    const [sx, sy] = cam.toScreen(points[i].x, points[i].y);
    if (!started) {
      ctx.moveTo(sx, sy);
      started = true;
    } else ctx.lineTo(sx, sy);
  }
  ctx.stroke();
  ctx.restore();
}

function trace(ctx, cam, points, stop) {
  ctx.beginPath();
  let started = false;
  for (let i = 0; i < points.length; i++) {
    if (stop && points[i].x > stop.x) break;
    const [sx, sy] = cam.toScreen(points[i].x, points[i].y);
    if (!started) {
      ctx.moveTo(sx, sy);
      started = true;
    } else ctx.lineTo(sx, sy);
  }
}

function iceBounds(rect) {
  return { x: rect.x + 6, y: rect.y + 58, w: rect.w - 12, h: rect.h - 76 };
}

function placeTag(ctx, label, slots, size, boxes, rect) {
  ctx.font = `700 ${size}px ${SANS}`;
  const w = ctx.measureText(label).width + 12;
  const h = size + 8;
  const bounds = iceBounds(rect);
  let chosen = null;
  for (let i = 0; i < slots.length; i++) {
    const px = Math.max(bounds.x, Math.min(slots[i][0], bounds.x + bounds.w - w));
    const py = Math.max(bounds.y, Math.min(slots[i][1], bounds.y + bounds.h - h));
    let blocked = false;
    const list = boxes || [];
    for (let b = 0; b < list.length; b++) {
      const box = list[b];
      if (px < box.r - 0.5 && px + w > box.l + 0.5 && py < box.b - 0.5 && py + h > box.t + 0.5) blocked = true;
    }
    if (!blocked) {
      chosen = [px, py];
      break;
    }
  }
  if (!chosen) chosen = avoidRect(slots[0][0], slots[0][1], w, h, boxes, bounds);
  tag(ctx, label, chosen[0], chosen[1], size);
  if (boxes) boxes.push({ l: chosen[0], t: chosen[1], r: chosen[0] + w, b: chosen[1] + h });
}

function tag(ctx, label, x, y, size) {
  ctx.font = `700 ${size}px ${SANS}`;
  const w = ctx.measureText(label).width + 12;
  roundBox(ctx, x, y, w, size + 8);
  ctx.fillStyle = PALETTE.ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(label, x + 6, y + 3);
}

function roundBox(ctx, x, y, w, h) {
  ctx.beginPath();
  const r = 8;
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fill();
}
