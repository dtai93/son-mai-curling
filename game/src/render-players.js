/** Crowd, sweepers, and the skip behind the house. */

import { PALETTE, SHEET } from './config.js';
import { shotPaths } from './commentary.js';
import { drawnRadius, paintGhost } from './render-stones.js';
import { SANS, labelWidth, roundRect, text } from './theme.js';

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

export function sweeperSpots(cam, state) {
  const stone = state.delivery;
  if (!stone || !stone.alive || !state.sweeping) return null;
  const [sx, sy] = cam.toScreen(stone.x, stone.y);
  const r = drawnRadius(cam, stone);
  const speed = Math.hypot(stone.vx, stone.vy) || 1;
  let ax = stone.vx / speed;
  let ay = -stone.vy / speed;
  if (ax < 0.25) {
    ax = 1;
    ay = 0;
  }
  const len = Math.hypot(ax, ay) || 1;
  ax /= len;
  ay /= len;
  const px = -ay;
  const py = ax;
  const scale = 1.45;
  const broom = r + 30;
  const along = Math.max(24, r * 0.55);
  const off = r + 48;
  const face = ax >= 0 ? 1 : -1;
  const upper = {
    x: sx + ax * along - px * off,
    y: sy + ay * along - py * off,
    face,
    side: 1,
    scale,
    broom: [sx + ax * broom - px * 14, sy + ay * broom - py * 14],
  };
  const lower = {
    x: sx + ax * along + px * off,
    y: sy + ay * along + py * off,
    face,
    side: 1,
    scale,
    broom: [sx + ax * broom + px * 14, sy + ay * broom + py * 14],
  };
  return { upper, lower, sx, sy, r };
}

export function sweeperFigureBox(spot) {
  return figureBox(spot);
}

function figureBox(spot) {
  const s = spot.scale || 1;
  const face = spot.face || 1;
  const side = spot.side || 1;
  const xs = [-48 * s, 56 * s].map((v) => spot.x + v * face);
  const ys = [-22 * s, 30 * s].map((v) => spot.y + v * side);
  const box = { l: Math.min(xs[0], xs[1]), r: Math.max(xs[0], xs[1]), t: Math.min(ys[0], ys[1]), b: Math.max(ys[0], ys[1]) };
  if (spot.broom) {
    box.l = Math.min(box.l, spot.broom[0] - 12);
    box.r = Math.max(box.r, spot.broom[0] + 12);
    box.t = Math.min(box.t, spot.broom[1] - 12);
    box.b = Math.max(box.b, spot.broom[1] + 12);
  }
  return box;
}

export function reserveSweepers(cam, state, boxes) {
  const spots = sweeperSpots(cam, state);
  if (!spots || !boxes) return;
  boxes.push(figureBox(spots.upper));
  boxes.push(figureBox(spots.lower));
}

export function paintSweepers(ctx, cam, state, boxes) {
  const spots = sweeperSpots(cam, state);
  if (!spots) return;
  const bounds = { x: cam.rect.x + 8, y: cam.rect.y + 8, w: cam.rect.w - 16, h: cam.rect.h - 16 };
  const phase = state.broomPhase || 0;
  sweeper(ctx, spots.upper, phase);
  sweeper(ctx, spots.lower, phase + 1.2);
  broomTo(ctx, spots.upper);
  broomTo(ctx, spots.lower);
  broomSpray(ctx, spots.upper.broom[0], spots.upper.broom[1], phase);
  broomSpray(ctx, spots.lower.broom[0], spots.lower.broom[1], phase + 1.2);
  const upper = figureBox(spots.upper);
  const lower = figureBox(spots.lower);
  if (boxes) {
    boxes.push(upper);
    boxes.push(lower);
  }
  ctx.font = `700 26px ${SANS}`;
  const label = 'HURRY HARD!';
  const w = labelWidth(26, label) + 20;
  const h = 44;
  const hyPrefer = upper.t - h - 8;
  const slots = [
    [spots.upper.x + 24, hyPrefer],
    [upper.r + 8, hyPrefer],
    [bounds.x + 8, hyPrefer],
  ];
  let hx = slots[0][0];
  let hy = slots[0][1];
  const list = boxes || [];
  for (let s = 0; s < slots.length; s++) {
    const px = Math.max(bounds.x, Math.min(slots[s][0], bounds.x + bounds.w - w));
    const py = Math.max(bounds.y, Math.min(slots[s][1], bounds.y + bounds.h - h));
    let hit = false;
    for (let i = 0; i < list.length; i++) {
      const box = list[i];
      if (px < box.r && px + w > box.l && py < box.b && py + h > box.t) hit = true;
    }
    if (!hit) {
      hx = px;
      hy = py;
      break;
    }
  }
  shout(ctx, hx, hy, label);
  if (boxes) boxes.push({ l: hx, t: hy, r: hx + w, b: hy + h });
}

function sweeper(ctx, spot, phase) {
  ctx.save();
  ctx.translate(spot.x, spot.y);
  const mag = spot.scale || 1;
  ctx.scale((spot.face || 1) * mag, (spot.side || 1) * mag);
  const blur = Math.sin(phase) * 4;
  ctx.fillStyle = 'rgba(43, 27, 18, 0.3)';
  ctx.beginPath();
  ctx.ellipse(4, 20, 36, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#3a2418';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-4, 8);
  ctx.lineTo(-16, 20);
  ctx.lineTo(-30, 13);
  ctx.moveTo(8, 10);
  ctx.lineTo(18, 22);
  ctx.lineTo(30, 14);
  ctx.stroke();
  ctx.fillStyle = '#3a2418';
  ctx.beginPath();
  ctx.arc(-16, 20, 5, 0, Math.PI * 2);
  ctx.arc(18, 22, 5, 0, Math.PI * 2);
  ctx.fill();
  roundRect(ctx, -10, -16, 36, 30, 8);
  ctx.fillStyle = PALETTE.lacquer;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = PALETTE.gold;
  ctx.stroke();
  ctx.fillStyle = PALETTE.goldBright;
  ctx.beginPath();
  ctx.arc(8, -2, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.lacquer;
  ctx.fillRect(5, -5, 7, 6);
  ctx.fillStyle = '#F4D2B0';
  ctx.beginPath();
  ctx.arc(-32, -3, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = PALETTE.ink;
  ctx.stroke();
  ctx.fillStyle = '#2B1B12';
  ctx.beginPath();
  ctx.arc(-32, -7, 13, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.ink;
  ctx.beginPath();
  ctx.arc(-36, -3, 1.7, 0, Math.PI * 2);
  ctx.arc(-28, -3, 1.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#F4D2B0';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(18, -8);
  ctx.lineTo(36, -2);
  ctx.moveTo(18, 8);
  ctx.lineTo(36, 3);
  ctx.stroke();
  if (!spot.broom) {
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(30, 0);
    ctx.lineTo(44, 1);
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    roundRect(ctx, 40 + blur * 0.15, -8, 14, 16, 3);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = PALETTE.ink;
    ctx.stroke();
    for (let i = 0; i < 12; i++) {
      const ang = -1.05 + (i / 11) * 2.1;
      const dist = 3 + (i % 4) * 2.2;
      const px = 49 + Math.cos(ang) * dist * 0.4;
      const py = 1 + Math.sin(ang) * dist * 0.55;
      ctx.beginPath();
      ctx.fillStyle = '#FFFFFF';
      ctx.arc(px, py, i % 3 === 0 ? 2.5 : 1.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(60, 90, 110, 0.85)';
      ctx.stroke();
    }
  }
  ctx.restore();
}

function broomTo(ctx, spot) {
  if (!spot.broom) return;
  const face = spot.face || 1;
  const scale = spot.scale || 1;
  const handX = spot.x + face * 30 * scale;
  const handY = spot.y;
  const bx = spot.broom[0];
  const by = spot.broom[1];
  ctx.strokeStyle = '#C9A227';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(handX, handY);
  ctx.lineTo(bx, by);
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2;
  ctx.beginPath();
  roundRect(ctx, bx - 9, by - 7, 18, 14, 3);
  ctx.fill();
  ctx.stroke();
}

function broomSpray(ctx, x, y, phase) {
  const shift = Math.sin(phase) * 1.4;
  for (let i = 0; i < 16; i++) {
    const ang = -2.5 + (i / 15) * 5;
    const dist = 14 + (i % 5) * 3.6;
    const px = x + Math.cos(ang) * dist + 8;
    const py = y + Math.sin(ang) * dist * 0.62 + shift;
    ctx.beginPath();
    ctx.fillStyle = i % 2 === 0 ? '#FFFFFF' : '#D5E9F4';
    ctx.arc(px, py, i % 3 === 0 ? 3.6 : 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(70, 120, 150, 0.65)';
    ctx.stroke();
  }
}

function shout(ctx, x, y, label) {
  ctx.font = `700 26px ${SANS}`;
  const w = labelWidth(26, label) + 20;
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
  ctx.strokeText(label, x + 12, y + 8);
  text(ctx, label, x + 12, y + 8, 26, '#FFFFFF', 'left');
}

export function paintSkip(ctx, cam, state, boxes) {
  const bounds = { x: cam.rect.x + 6, y: cam.rect.y + 52, w: cam.rect.w - 12, h: cam.rect.h - 118 };
  const x = Math.min(cam.rect.x + cam.rect.w - 36, cam.rect.x + cam.rect.w - 70);
  const y = cam.rect.y + cam.rect.h - 150;
  skipFigure(ctx, x, y);
  const bubble = 'Mai: SWEEP! Around the guard!';
  ctx.font = `700 20px ${SANS}`;
  const w = labelWidth(20, bubble) + 12;
  const h = 34;
  const discs = stoneDiscs(cam, state);
  const mai = { l: x - 90, t: y - 56, r: x + 30, b: y + 52 };
  const pocket = [cam.rect.x + 8, cam.rect.y + cam.rect.h - 92];
  const pocketClear = !coversDisc(pocket[0], pocket[1], w, h, discs) && !hitsLabel(pocket[0], pocket[1], w, h, boxes);
  const spot = pocketClear ? pocket : freeBubble(w, h, bounds, discs, mai, x - 4, y - 36, boxes);
  const bx = spot[0];
  const by = spot[1];
  roundRect(ctx, bx, by, w, h, 8);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = PALETTE.lacquer;
  ctx.stroke();
  text(ctx, bubble, bx + 9, by + 6, 20, PALETTE.ink, 'left');
  bubbleTail(ctx, bx, by, w, h, x - 4, y - 36);
  if (boxes) boxes.push({ l: bx, t: by, r: bx + w, b: by + h });
}

function stoneDiscs(cam, state) {
  const discs = [];
  const list = (state && state.stones) || [];
  for (let i = 0; i < list.length; i++) {
    const stone = list[i];
    if (!stone.alive) continue;
    const [sx, sy] = cam.toScreen(stone.x, stone.y);
    discs.push({ x: sx, y: sy, r: drawnRadius(cam, stone) + 8 });
  }
  const live = state && state.delivery;
  if (live && live.alive) {
    const [sx, sy] = cam.toScreen(live.x, live.y);
    discs.push({ x: sx, y: sy, r: drawnRadius(cam, live) + 8 });
  }
  const end = shotPaths(state).wet;
  const last = end[end.length - 1];
  if (last) {
    const [sx, sy] = cam.toScreen(last.x, last.y);
    discs.push({ x: sx, y: sy, r: drawnRadius(cam, { r: SHEET.stoneR }) + 8 });
  }
  const spots = sweeperSpots(cam, state);
  if (spots) {
    discs.push({ x: spots.upper.x - 20, y: spots.upper.y, r: 78 });
    discs.push({ x: spots.lower.x - 20, y: spots.lower.y, r: 78 });
  }
  return discs;
}

function coversDisc(x, y, w, h, discs) {
  for (let i = 0; i < discs.length; i++) {
    const d = discs[i];
    const cx = Math.max(x, Math.min(d.x, x + w));
    const cy = Math.max(y, Math.min(d.y, y + h));
    if ((cx - d.x) * (cx - d.x) + (cy - d.y) * (cy - d.y) < d.r * d.r) return true;
  }
  return false;
}

function hitsLabel(x, y, w, h, boxes) {
  const list = boxes || [];
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    if (x < b.r && x + w > b.l && y < b.b && y + h > b.t) return true;
  }
  return false;
}

function freeBubble(w, h, bounds, discs, mai, tx, ty, boxes) {
  let best = [bounds.x, bounds.y];
  let bestD = 1e9;
  const maxX = bounds.x + bounds.w - w;
  const maxY = bounds.y + bounds.h - h;
  for (let y = bounds.y; y <= maxY; y += 4) {
    for (let x = bounds.x; x <= maxX; x += 6) {
      if (x < mai.r && x + w > mai.l && y < mai.b && y + h > mai.t) continue;
      if (coversDisc(x, y, w, h, discs)) continue;
      if (hitsLabel(x, y, w, h, boxes)) continue;
      if (!tailClear(x, y, w, h, tx, ty, discs)) continue;
      const d = Math.hypot(x + w - tx, y + h / 2 - ty);
      if (d < bestD) {
        bestD = d;
        best = [x, y];
      }
    }
  }
  return best;
}

function tailClear(x, y, w, h, tx, ty, discs) {
  const ex = tx >= x + w / 2 ? x + w : x;
  const ey = y + h / 2;
  for (let i = 1; i <= 4; i++) {
    const px = ex + ((tx - ex) * i) / 8;
    const py = ey + ((ty - ey) * i) / 8;
    for (let d = 0; d < discs.length; d++) {
      const stone = discs[d];
      if ((px - stone.x) * (px - stone.x) + (py - stone.y) * (py - stone.y) < stone.r * stone.r) return false;
    }
  }
  return true;
}

function bubbleTail(ctx, bx, by, w, h, tx, ty) {
  const ey = by + h / 2;
  const ex = tx >= bx + w / 2 ? bx + w : bx;
  const ang = Math.atan2(ty - ey, tx - ex);
  const dx = Math.cos(ang);
  const dy = Math.sin(ang);
  const tipx = ex + dx * 14;
  const tipy = ey + dy * 14;
  ctx.beginPath();
  ctx.moveTo(ex - dy * 7, ey + dx * 7);
  ctx.lineTo(tipx, tipy);
  ctx.lineTo(ex + dy * 7, ey - dx * 7);
  ctx.closePath();
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = PALETTE.lacquer;
  ctx.lineWidth = 2;
  ctx.stroke();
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

function rotationArrow(ctx, x, y, spin) {
  const dir = spin >= 0 ? 1 : -1;
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#D7263D';
  ctx.fillStyle = '#D7263D';
  ctx.lineWidth = 3;
  ctx.beginPath();
  const a0 = dir > 0 ? -0.6 : Math.PI + 0.6;
  const a1 = dir > 0 ? 2.3 : Math.PI - 2.3;
  ctx.arc(0, 0, 16, a0, a1, dir < 0);
  ctx.stroke();
  const tip = dir > 0 ? a1 : a1;
  const tx = Math.cos(tip) * 16;
  const ty = Math.sin(tip) * 16;
  const tangent = tip + (dir > 0 ? Math.PI / 2 : -Math.PI / 2);
  ctx.beginPath();
  ctx.moveTo(tx, ty);
  ctx.lineTo(tx - Math.cos(tangent) * 8 + Math.cos(tip) * 4, ty - Math.sin(tangent) * 8 + Math.sin(tip) * 4);
  ctx.lineTo(tx - Math.cos(tangent) * 2 - Math.cos(tip) * 7, ty - Math.sin(tangent) * 2 - Math.sin(tip) * 7);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function paintAimLine(ctx, cam, paths, state, boxes) {
  const points = paths.wet.length ? paths.wet : paths.dry;
  if (points.length < 2) return;
  const team = (state && state.thrower) || 'bach';
  ctx.save();
  ctx.beginPath();
  ctx.rect(cam.rect.x, cam.rect.y, cam.rect.w, cam.rect.h);
  ctx.clip();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  let moved = false;
  for (let i = 0; i < points.length; i++) {
    const [sx, sy] = cam.toScreen(points[i].x, points[i].y);
    if (!moved) {
      ctx.moveTo(sx, sy);
      moved = true;
    } else ctx.lineTo(sx, sy);
  }
  ctx.setLineDash([12, 8]);
  ctx.strokeStyle = team === 'bach' ? '#1FA88B' : '#D7263D';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();
  const end = points[points.length - 1];
  const ghost = paintGhost(ctx, cam, end.x, end.y, team, boxes);
  rotationArrow(ctx, ghost.sx - ghost.r - 22, ghost.sy - ghost.r + 6, state.spin || 1);
  const label = 'STOPS HERE';
  ctx.font = `700 20px ${SANS}`;
  const w = labelWidth(20, label) + 16;
  const h = 30;
  const bounds = { x: cam.rect.x + 8, y: cam.rect.y + 8, w: cam.rect.w - 16, h: cam.rect.h - 16 };
  const slots = [
    [ghost.sx + ghost.r + 18, ghost.sy - h / 2],
    [ghost.sx - w / 2, ghost.sy + ghost.r + 14],
    [ghost.sx - w - ghost.r - 18, ghost.sy - h / 2],
    [ghost.sx - w / 2, ghost.sy - ghost.r - h - 14],
  ];
  let lx = slots[0][0];
  let ly = slots[0][1];
  const list = boxes || [];
  for (let s = 0; s < slots.length; s++) {
    const px = Math.max(bounds.x, Math.min(slots[s][0], bounds.x + bounds.w - w));
    const py = Math.max(bounds.y, Math.min(slots[s][1], bounds.y + bounds.h - h));
    let hit = false;
    for (let i = 0; i < list.length; i++) {
      const box = list[i];
      if (px < box.r && px + w > box.l && py < box.b && py + h > box.t) hit = true;
    }
    if (!hit) {
      lx = px;
      ly = py;
      break;
    }
  }
  roundRect(ctx, lx, ly, w, h, 8);
  ctx.fillStyle = 'rgba(255,255,255,0.94)';
  ctx.fill();
  text(ctx, label, lx + 8, ly + 4, 20, PALETTE.ink, 'left');
  if (boxes) boxes.push({ l: lx, t: ly, r: lx + w, b: ly + h });
}
