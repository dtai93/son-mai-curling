/** Granite stones with a solid team-colour top. Physics radius stays SHEET.stoneR. */

import { PALETTE, SHEET } from './config.js';
import { SANS, avoidRect, roundRect } from './theme.js';

export function drawnRadius(cam, stone) {
  const base = stone && stone.r ? stone.r : SHEET.stoneR;
  const ppm = cam && cam.ppm ? cam.ppm : 1;
  const scale = cam && cam.stoneDraw ? cam.stoneDraw : 1;
  return base * ppm * scale;
}

export function drawStone(ctx, x, y, r, team, handle, alpha) {
  if (!(r > 0)) return;
  if (r < 12) {
    drawStoneSmall(ctx, x, y, r, team, alpha);
    return;
  }
  const a = alpha == null ? 1 : alpha;
  const hong = team !== 'bach';
  ctx.save();
  ctx.globalAlpha = a;
  ctx.fillStyle = 'rgba(18, 20, 24, 0.38)';
  ctx.beginPath();
  ctx.ellipse(x + r * 0.16, y + r * 0.30, r * 1.05, r * 0.62, 0, 0, Math.PI * 2);
  ctx.fill();
  const body = ctx.createRadialGradient(x - r * 0.38, y - r * 0.42, r * 0.08, x, y, r);
  body.addColorStop(0, '#8B9096');
  body.addColorStop(0.55, '#3C4146');
  body.addColorStop(1, '#15171A');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = Math.max(3, r * 0.18);
  ctx.strokeStyle = '#07080A';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, r * 0.9, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = Math.max(1.25, r * 0.045);
  ctx.stroke();
  const top = ctx.createRadialGradient(x - r * 0.24, y - r * 0.28, r * 0.04, x, y, r * 0.72);
  if (hong) {
    top.addColorStop(0, '#FF6A45');
    top.addColorStop(0.55, '#D7263D');
    top.addColorStop(1, '#8D140E');
  } else {
    top.addColorStop(0, '#5FE3D2');
    top.addColorStop(0.55, '#1FA88B');
    top.addColorStop(1, '#0B6B5C');
  }
  ctx.fillStyle = top;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.72, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = Math.max(2.5, r * 0.10);
  ctx.strokeStyle = hong ? '#F2D16B' : '#F5C542';
  ctx.stroke();
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(handle || 0);
  if (hong) {
    ctx.strokeStyle = 'rgba(255, 248, 236, 0.95)';
    ctx.lineWidth = Math.max(2, r * 0.075);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.2, r * 0.08);
    ctx.lineTo(0, -r * 0.14);
    ctx.lineTo(r * 0.2, r * 0.08);
    ctx.stroke();
  } else {
    ctx.fillStyle = 'rgba(255, 248, 236, 0.95)';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.11, 0, Math.PI * 2);
    ctx.fill();
  }
  const barW = r * 0.5;
  const barH = Math.max(3.5, r * 0.11);
  const barY = -r * 0.5;
  ctx.fillStyle = hong ? '#6E100C' : '#084E44';
  roundRect(ctx, -barW / 2, barY, barW, barH, barH / 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.beginPath();
  ctx.ellipse(x - r * 0.28, y - r * 0.34, r * 0.15, r * 0.08, -0.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawStoneSmall(ctx, x, y, r, team, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha == null ? 1 : alpha;
  ctx.fillStyle = 'rgba(18, 20, 24, 0.38)';
  ctx.beginPath();
  ctx.ellipse(x + 1.2, y + 2, r * 1.05, r * 0.62, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = team === 'bach' ? '#1FA88B' : '#D7263D';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#07080A';
  ctx.stroke();
  ctx.restore();
}

export function stoneScreenBoxes(cam, state) {
  const boxes = [];
  const list = state.stones || [];
  for (let i = 0; i < list.length; i++) {
    const stone = list[i];
    if (!stone.alive) continue;
    const [sx, sy] = cam.toScreen(stone.x, stone.y);
    const r = drawnRadius(cam, stone) + 8;
    boxes.push({ l: sx - r, t: sy - r, r: sx + r, b: sy + r });
  }
  return boxes;
}

export function paintStones(ctx, cam, state) {
  const list = [];
  for (let i = 0; i < state.stones.length; i++) if (state.stones[i].alive && state.stones[i] !== state.delivery) list.push(state.stones[i]);
  for (let i = 0; i < list.length; i++) paintOne(ctx, cam, list[i], 1);
  const live = state.delivery;
  if (live && live.alive) paintOne(ctx, cam, live, 1);
}

function paintOne(ctx, cam, stone, alpha) {
  const [sx, sy] = cam.toScreen(stone.x, stone.y);
  drawStone(ctx, sx, sy, drawnRadius(cam, stone), stone.team, stone.handle, alpha);
}

export function paintPaths(ctx, cam, state, paths, boxes) {
  const guard = findGuard(state);
  const stone = state.delivery;
  const wet = fromHere(paths.wet, stone, null);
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
  if (end) paintGhost(ctx, cam, end.x, end.y, state.thrower || 'hong', boxes);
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
    const r = drawnRadius(cam, stone) + 4;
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
    const r = drawnRadius(cam, { r: SHEET.stoneR });
    const dist = Math.hypot(end.x - SHEET.teeX, end.y);
    const where = dist <= SHEET.ring4 ? 'STOPS: BUTTON' : dist <= SHEET.houseR ? 'STOPS: HOUSE' : 'STOPS SHORT';
    placeTag(ctx, where, [
      [sx - 280, sy + 28],
      [sx - 240, sy - r - 36],
      [sx + r + 12, sy - r - 24],
      [sx - r - 160, sy + r + 10],
    ], 16, boxes, cam.rect);
  }
  if (guard) {
    const [gx, gy] = cam.toScreen(guard.x, guard.y);
    const gr = drawnRadius(cam, guard);
    placeTag(ctx, 'UNSWEPT → hits guard', [
      [gx + gr + 16, gy - 8],
      [gx - 210, gy - gr - 28],
      [gx + gr + 10, gy - gr - 6],
      [gx - 210, gy + gr + 8],
    ], 15, boxes, cam.rect);
  }
}

/** Thick team-coloured flight lines. A white core is not used: it left only a thin double edge. */
export function paintFlights(ctx, cam, flights) {
  const prepared = flightPolys(cam, flights);
  if (!prepared.length) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(cam.rect.x, cam.rect.y, cam.rect.w, cam.rect.h);
  ctx.clip();
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';
  for (let i = 0; i < prepared.length; i++) {
    const flight = prepared[i];
    traceScreen(ctx, flight.pts);
    ctx.strokeStyle = flight.color;
    ctx.lineWidth = 10;
    ctx.stroke();
  }
  ctx.restore();
}

/** Arrowheads and short-trace extensions sit above the rocks. */
export function paintFlightArrows(ctx, cam, flights) {
  const prepared = flightPolys(cam, flights);
  if (!prepared.length) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(cam.rect.x, cam.rect.y, cam.rect.w, cam.rect.h);
  ctx.clip();
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';
  for (let i = 0; i < prepared.length; i++) {
    const flight = prepared[i];
    if (flight.tail) {
      traceScreen(ctx, flight.tail);
      ctx.strokeStyle = flight.color;
      ctx.lineWidth = 10;
      ctx.stroke();
    }
    arrowHead(ctx, flight.tip[0], flight.tip[1], flight.ang, flight.color);
  }
  ctx.restore();
}

function flightPolys(cam, flights) {
  const list = flights || [];
  const out = [];
  const radius = drawnRadius(cam, { r: SHEET.stoneR });
  for (let i = 0; i < list.length; i++) {
    const flight = list[i];
    const points = flight.points || [];
    if (points.length < 2) continue;
    const pts = [];
    for (let p = 0; p < points.length; p++) pts.push(cam.toScreen(points[p].x, points[p].y));
    const dir = travelDir(pts);
    if (!dir) continue;
    let total = 0;
    for (let p = 1; p < pts.length; p++) {
      total += Math.hypot(pts[p][0] - pts[p - 1][0], pts[p][1] - pts[p - 1][1]);
    }
    const end = pts[pts.length - 1];
    const color = flight.team === 'bach' ? '#1FA88B' : '#D7263D';
    let tip;
    let ang;
    let tail = null;
    if (total < 120) {
      const reach = clampReach(cam, end[0], end[1], dir.ux, dir.uy, radius + 96);
      const startAt = Math.max(radius * 0.35, Math.min(radius + 2, reach - 40));
      tail = [
        [end[0] + dir.ux * startAt, end[1] + dir.uy * startAt],
        [end[0] + dir.ux * reach, end[1] + dir.uy * reach],
      ];
      tip = tail[1];
      ang = Math.atan2(dir.uy, dir.ux);
    } else {
      const spot = pointBack(pts, radius + 52);
      tip = [spot.x, spot.y];
      ang = spot.ang;
    }
    out.push({ pts, tail, tip, ang, color });
  }
  return out;
}

function travelDir(pts) {
  for (let i = pts.length - 1; i > 0; i--) {
    const ax = pts[i][0] - pts[i - 1][0];
    const ay = pts[i][1] - pts[i - 1][1];
    const len = Math.hypot(ax, ay);
    if (len >= 1) return { ux: ax / len, uy: ay / len };
  }
  return null;
}

/** Keep a short extension on the ice and under the line-name pills. */
function clampReach(cam, x, y, ux, uy, dist) {
  const rect = cam.rect;
  const minX = rect.x + 20;
  const maxX = rect.x + rect.w - 20;
  const minY = rect.y + 46;
  const maxY = rect.y + rect.h - 20;
  let limit = dist;
  if (ux > 0.02) limit = Math.min(limit, (maxX - x) / ux);
  if (ux < -0.02) limit = Math.min(limit, (minX - x) / ux);
  if (uy > 0.02) limit = Math.min(limit, (maxY - y) / uy);
  if (uy < -0.02) limit = Math.min(limit, (minY - y) / uy);
  return Math.max(36, limit);
}

function pointBack(pts, dist) {
  let remain = dist;
  for (let i = pts.length - 1; i > 0; i--) {
    const ax = pts[i][0];
    const ay = pts[i][1];
    const bx = pts[i - 1][0];
    const by = pts[i - 1][1];
    const seg = Math.hypot(ax - bx, ay - by);
    if (seg < 0.001) continue;
    if (seg >= remain) {
      const t = remain / seg;
      return {
        x: ax + (bx - ax) * t,
        y: ay + (by - ay) * t,
        ang: Math.atan2(ay - by, ax - bx),
      };
    }
    remain -= seg;
  }
  const a = pts[0];
  const b = pts[1];
  return { x: a[0], y: a[1], ang: Math.atan2(b[1] - a[1], b[0] - a[0]) };
}

function traceScreen(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
}

function arrowHead(ctx, x, y, ang, color) {
  const len = 42;
  const half = 18;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-len, half);
  ctx.lineTo(-len * 0.58, 0);
  ctx.lineTo(-len, -half);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#2A0E0A';
  ctx.stroke();
  ctx.restore();
}

export function paintGhost(ctx, cam, x, y, team, boxes) {
  const [sx, sy] = cam.toScreen(x, y);
  const r = drawnRadius(cam, { r: SHEET.stoneR });
  drawStone(ctx, sx, sy, r, team, 0.4, 0.5);
  ctx.save();
  ctx.setLineDash([8, 6]);
  ctx.strokeStyle = team === 'bach' ? '#5FE3D2' : '#FF6A45';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(sx, sy, r + 4, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  if (boxes) boxes.push({ l: sx - r - 4, t: sy - r - 4, r: sx + r + 4, b: sy + r + 4 });
  return { sx, sy, r };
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
  const rad = drawnRadius(cam, stone) + 14;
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
  const r = drawnRadius(cam, stone);
  const slots = [
    [sx - w / 2, sy - r - 14 - h],
    [sx + r + 12, sy - h / 2],
    [bounds.x + 4, sy + r + 12],
    [bounds.x + 4, bounds.y + bounds.h - h - 8],
  ];
  let x = Math.max(bounds.x, Math.min(slots[0][0], bounds.x + bounds.w - w));
  let y = Math.max(bounds.y, Math.min(slots[0][1], bounds.y + bounds.h - h));
  const list = boxes || [];
  const blocked = (px, py) => {
    for (let i = 0; i < list.length; i++) {
      const box = list[i];
      if (px < box.r && px + w > box.l && py < box.b && py + h > box.t) return true;
    }
    return false;
  };
  for (let s = 0; s < slots.length; s++) {
    const px = Math.max(bounds.x, Math.min(slots[s][0], bounds.x + bounds.w - w));
    const py = Math.max(bounds.y, Math.min(slots[s][1], bounds.y + bounds.h - h));
    if (!blocked(px, py)) {
      x = px;
      y = py;
      break;
    }
  }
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
    let clear = 36;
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
        clear = drawnRadius(cam, stone) + 16;
      }
    }
    if (nearest < clear) {
      sx += nx * (clear - nearest + 8);
      sy += ny * (clear - nearest + 8);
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
  const start = drawnRadius(cam, stone) + 4;
  const end = start + 70;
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
  return { x: rect.x + 8, y: rect.y + 10, w: rect.w - 16, h: rect.h - 20 };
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
  roundRect(ctx, x, y, w, h, 8);
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fill();
}
