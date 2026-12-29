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
  const stone = state.delivery;
  const wet = fromHere(paths.wet, stone, null);
  const dry = fromHere(paths.dry, stone, guard);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  trace(ctx, cam, wet, null);
  ctx.setLineDash([]);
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
    if (boxes) boxes.push({ l: sx - r, t: sy - r, r: sx + r, b: sy + r });
  }
}

/** Dashed unswept line, drawn after the sweepers so it stays readable. */
export function paintDryDash(ctx, cam, state, paths) {
  const guard = findGuard(state);
  const stone = state.delivery;
  const dry = fromHere(paths.dry, stone, guard);
  ctx.save();
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';
  if (stone && stone.alive) {
    const [sx, sy] = cam.toScreen(stone.x, stone.y);
    const r = stone.r * cam.ppm + 2;
    ctx.beginPath();
    ctx.rect(0, 0, 1280, 800);
    ctx.arc(sx, sy, r, 0, Math.PI * 2, true);
    ctx.clip('evenodd');
  }
  strokeWorld(ctx, cam, dry, 'rgba(43, 27, 18, 0.9)', 5, [10, 8], guard);
  strokeWorld(ctx, cam, dry, 'rgba(255,255,255,0.9)', 3, [10, 8], guard);
  ctx.restore();
}

export function paintPathTags(ctx, cam, state, paths, boxes) {
  const guard = findGuard(state);
  const wet = fromHere(paths.wet, state.delivery, null);
  const end = wet[wet.length - 1];
  if (end) {
    const [sx, sy] = cam.toScreen(end.x, end.y);
    const r = SHEET.stoneR * cam.ppm;
    const dist = Math.hypot(end.x - SHEET.teeX, end.y);
    const where = dist <= SHEET.ring4 ? 'STOPS: BUTTON' : dist <= SHEET.houseR ? 'STOPS: HOUSE' : 'STOPS SHORT';
    placeTag(ctx, where, [
      [sx - 78, sy - r - 34],
      [sx + r + 8, sy - 18],
      [sx - 170, sy - 8],
    ], 16, boxes, cam.rect);
  }
  if (guard) {
    const [gx, gy] = cam.toScreen(guard.x, guard.y);
    placeTag(ctx, 'UNSWEPT → hits guard', [
      [gx + 14, gy - 58],
      [gx - 210, gy - 52],
      [gx + 14, gy + 22],
      [gx - 210, gy + 18],
    ], 15, boxes, cam.rect);
  }
}

/** Real unswept trace up to the stone, so the replay approach is not an empty strip. */
export function paintApproach(ctx, cam, points, stone) {
  if (!points || points.length < 2) return;
  const limit = stone && stone.alive ? stone.x : SHEET.teeX;
  ctx.save();
  ctx.beginPath();
  ctx.rect(cam.rect.x, cam.rect.y, cam.rect.w, cam.rect.h);
  ctx.clip();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.setLineDash([8, 6]);
  ctx.strokeStyle = 'rgba(43, 27, 18, 0.8)';
  ctx.lineWidth = 3;
  let started = false;
  ctx.beginPath();
  for (let i = 0; i < points.length; i++) {
    if (points[i].x > limit + 0.05) break;
    const [sx, sy] = cam.toScreen(points[i].x, points[i].y);
    if (!started) {
      ctx.moveTo(sx, sy);
      started = true;
    } else ctx.lineTo(sx, sy);
  }
  if (started) ctx.stroke();
  ctx.restore();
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
  const rad = stone.r * cam.ppm + 16;
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(sx, sy, rad, dir > 0 ? -0.2 : -2.4, dir > 0 ? 2.4 : 0.2);
  ctx.stroke();
  const ang = dir > 0 ? 2.4 : -2.4;
  const ax = sx + Math.cos(ang) * rad;
  const ay = sy + Math.sin(ang) * rad;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(ax - 11 * dir, ay - 6);
  ctx.lineTo(ax + 2, ay - 12 * dir);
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
  const r = stone.r * cam.ppm;
  let x = sx - w / 2;
  let y = sy - r - 8 - h;
  x = Math.max(bounds.x, Math.min(x, bounds.x + bounds.w - w));
  y = Math.max(bounds.y, Math.min(y, sy - r - 4 - h));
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
    if (nearest < 34) {
      sx += nx * 36;
      sy += ny * 36;
    }
    ctx.save();
    ctx.translate(sx, sy);
    ctx.fillStyle = '#F2D16B';
    ctx.strokeStyle = '#B3261E';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let k = 0; k < 12; k++) {
      const ang = (k / 12) * Math.PI * 2 - Math.PI / 2;
      const rad = k % 2 === 0 ? 28 : 12;
      const px = Math.cos(ang) * rad;
      const py = Math.sin(ang) * rad;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PALETTE.ink;
    ctx.font = `700 22px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(i + 1), 0, 1);
    ctx.restore();
  }
}

function streak(ctx, cam, stone) {
  const speed = Math.hypot(stone.vx, stone.vy);
  if (speed < 0.04) return;
  const [sx, sy] = cam.toScreen(stone.x, stone.y);
  const ux = stone.vx / speed;
  const uy = -stone.vy / speed;
  const start = stone.r * cam.ppm + 2;
  const end = start + 60;
  ctx.save();
  for (let i = 0; i < 3; i++) {
    const off = (i - 1) * 8;
    const x0 = sx - ux * start + uy * off;
    const y0 = sy - uy * start - ux * off;
    const x1 = sx - ux * end + uy * off;
    const y1 = sy - uy * end - ux * off;
    tapered(ctx, x0 + 1, y0 + 1, x1 + 1, y1 + 1, 5.5 - i, 0.6, 'rgba(43, 27, 18, 0.55)');
    tapered(ctx, x0, y0, x1, y1, 4.2 - i * 0.7, 0.4, 'rgba(255,255,255,0.95)');
  }
  ctx.restore();
}

function tapered(ctx, x0, y0, x1, y1, w0, w1, color) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const px = -dy / len;
  const py = dx / len;
  ctx.beginPath();
  ctx.moveTo(x0 + px * w0, y0 + py * w0);
  ctx.lineTo(x1 + px * w1, y1 + py * w1);
  ctx.lineTo(x1 - px * w1, y1 - py * w1);
  ctx.lineTo(x0 - px * w0, y0 - py * w0);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function fromHere(points, stone, guard) {
  const out = [];
  if (stone && stone.alive) out.push({ x: stone.x, y: stone.y });
  const limit = guard ? guard.x + 0.02 : Infinity;
  for (let i = 0; i < (points || []).length; i++) {
    const point = points[i];
    if (stone && stone.alive && point.x < stone.x - 0.02) continue;
    if (point.x > limit) break;
    out.push(point);
  }
  if (guard) out.push({ x: guard.x, y: guard.y });
  return out;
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
