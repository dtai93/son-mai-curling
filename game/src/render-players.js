/** Crowd, sweepers, and the skip behind the house. */

import { PALETTE, SHEET } from './config.js';
import { shotPaths } from './commentary.js';
import { noteBox, noteLabel, notePath } from './layout-log.js';
import { drawnRadius, fullPoly, paintGhost, visiblePoly } from './render-stones.js';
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

/** Both sweepers bracket the moving stone 42-56px from its centre,
 * brooms angled onto the ice ahead of the nose, frost spray flying. */
export function sweeperSpots(cam, state) {
  const stone = state.delivery;
  if (!stone || !stone.alive || !state.sweeping) return null;
  const [sx, sy] = cam.toScreen(stone.x, stone.y);
  const r = drawnRadius(cam, stone);
  const speed = Math.hypot(stone.vx, stone.vy) || 1;
  let ax = stone.vx / speed;
  let ay = -stone.vy / speed;
  if (ax < 0.25) { ax = 1; ay = 0; }
  const len = Math.hypot(ax, ay) || 1;
  ax /= len; ay /= len;
  const px = -ay;
  const py = ax;
  const angle = Math.atan2(ay, ax);
  // Every stone counts, the moving one included: a sweeper body, head,
  // shoulder, shoe, broom head or handle may not touch any stone disc.
  const discs = realStoneDiscs(cam, state);
  const bounds = { x: cam.rect.x + 4, y: cam.rect.y + 4, w: cam.rect.w - 8, h: cam.rect.h - 8 };
  // Centres 42-56 px from the stone, trailing beside it (along <= 0
  // first) so bodies stay off the guard and the house edge while the
  // brooms work the ice ahead of the nose.
  const offsets = [[-18, 44], [-24, 42], [-12, 48], [-28, 40], [-6, 50], [0, 52], [-20, 50], [8, 48], [16, 44], [24, 40]];
  const make = (sign, along, off) => ({
    x: sx + ax * along + px * off * sign,
    y: sy + ay * along + py * off * sign,
    angle, face: ax >= 0 ? 1 : -1, side: -sign, scale: 0.58,
    hands: [[10, -sign * 14], [34, -sign * 8]],
    broom: [sx + ax * (r + 15) + px * 17 * sign, sy + ay * (r + 15) + py * 17 * sign],
    broomAngle: angle + sign * 1.05, broomPad: 5, bodyPad: 2,
  });
  const pick = (sign) => {
    let relaxed = null;
    for (const [along, off] of offsets) {
      const spot = make(sign, along, off);
      const box = figureBox(spot);
      if (!boxInside(box, bounds)) continue;
      if (spotHitsDiscs(spot, discs)) continue;
      if (!relaxed) relaxed = spot;
      if (spotOutsideHouse(cam, spot)) return spot;
    }
    return relaxed || make(sign, -18, 44);
  };
  return { upper: pick(-1), lower: pick(1), sx, sy, r };
}

/** Drawn-part vs stone-disc test: torso and broom-head rectangles,
 * head/shoulder/shoe discs and the broom handle segment, all in screen
 * space. (The figure AABB always overlaps the stone it brackets, so a
 * box test can never pass; the parts themselves must clear.) */
function spotHitsDiscs(spot, discs) {
  const angle = spot.angle || 0;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const sc = spot.scale || 1;
  const loc = (lx, ly) => [
    spot.x + (lx * cos - ly * sin) * sc,
    spot.y + (lx * sin + ly * cos) * sc,
  ];
  const torso = [[-27, -20], [21, -20], [21, 20], [-27, 20]].map(([lx, ly]) => loc(lx, ly));
  const ba = spot.broomAngle == null ? angle : spot.broomAngle;
  const bc = Math.cos(ba);
  const bs = Math.sin(ba);
  const head = spot.broom
    ? [[-23, -7.5], [23, -7.5], [23, 7.5], [-23, 7.5]].map(([lx, ly]) => [
      spot.broom[0] + (lx * bc - ly * bs) * sc,
      spot.broom[1] + (lx * bs + ly * bc) * sc,
    ])
    : null;
  const partDiscs = [
    [loc(35, 0), 12 * sc],
    [loc(16, 18), 12 * sc],
    [loc(16, -18), 12 * sc],
    [loc(-40, 16), 8 * sc],
    [loc(-40, -16), 8 * sc],
  ];
  const hand = spot.hands && spot.hands[0] ? loc(spot.hands[0][0], spot.hands[0][1]) : null;
  for (const d of discs) {
    const p = [d.x, d.y];
    if (polyDist(p, torso) < d.r + 1) return true;
    if (head && polyDist(p, head) < d.r + 1) return true;
    for (const [c, rr] of partDiscs) {
      if (Math.hypot(p[0] - c[0], p[1] - c[1]) < d.r + rr + 1) return true;
    }
    if (hand && spot.broom && segDist(p, hand, spot.broom) < d.r + 1) return true;
  }
  return false;
}

function segDist(p, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = dx * dx + dy * dy;
  let t = len ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p[0] - (a[0] + dx * t), p[1] - (a[1] + dy * t));
}

function polyDist(p, poly) {
  let inside = true;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) < 0) inside = false;
  }
  if (inside) return 0;
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    best = Math.min(best, segDist(p, poly[i], poly[(i + 1) % poly.length]));
  }
  return best;
}

/** Figure body corners and broom-head corners all outside the house
 * circle (screen space; cam.ppm is the circle scale on the v6 sheet). */
function spotOutsideHouse(cam, spot) {
  const [hx, hy] = cam.toScreen(SHEET.teeX, 0);
  const hr = SHEET.houseR * cam.ppm;
  const angle = spot.angle || 0;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const sc = spot.scale || 1;
  for (const [lx, ly] of [[-48, -30], [47, -30], [47, 30], [-48, 30]]) {
    const wx = spot.x + (lx * cos - ly * sin) * sc;
    const wy = spot.y + (lx * sin + ly * cos) * sc;
    if (Math.hypot(wx - hx, wy - hy) < hr) return false;
  }
  if (spot.broom) {
    const ba = spot.broomAngle == null ? angle : spot.broomAngle;
    const bc = Math.cos(ba);
    const bs = Math.sin(ba);
    for (const [lx, ly] of [[-23, -7.5], [23, -7.5], [23, 7.5], [-23, 7.5]]) {
      const wx = spot.broom[0] + (lx * bc - ly * bs) * sc;
      const wy = spot.broom[1] + (lx * bs + ly * bc) * sc;
      if (Math.hypot(wx - hx, wy - hy) < hr) return false;
    }
  }
  return true;
}

export function sweeperFigureBox(spot) {
  return figureBox(spot);
}

/** Tight axis-aligned box over the drawn figure, handle and broom head. */
function figureBox(spot) {
  const angle = spot.angle || 0;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const bodyPad = spot.bodyPad == null ? 3 : spot.bodyPad;
  const sc = spot.scale || 1;
  const corners = [[-48, -30], [47, -30], [47, 30], [-48, 30]].map(([lx, ly]) => [lx * sc, ly * sc]);
  let box = null;
  for (const [lx, ly] of corners) {
    const wx = spot.x + lx * cos - ly * sin;
    const wy = spot.y + lx * sin + ly * cos;
    box = growBox(box, wx, wy);
  }
  box = padBox(box, bodyPad);
  if (spot.broom) {
    const ba = spot.broomAngle == null ? angle : spot.broomAngle;
    const bc = Math.cos(ba);
    const bs = Math.sin(ba);
    let head = null;
    for (const [lx, ly] of [[-23, -7.5], [23, -7.5], [23, 7.5], [-23, 7.5]]) {
      head = growBox(head, spot.broom[0] + (lx * bc - ly * bs) * sc, spot.broom[1] + (lx * bs + ly * bc) * sc);
    }
    box = unionBox(box, padBox(head, spot.broomPad == null ? 2 : spot.broomPad));
    if (spot.hands && spot.hands[0]) {
      const [hx, hy] = spot.hands[0];
      const wx = spot.x + (hx * cos - hy * sin) * sc;
      const wy = spot.y + (hx * sin + hy * cos) * sc;
      box = unionBox(box, padBox({ l: Math.min(wx, spot.broom[0]), t: Math.min(wy, spot.broom[1]), r: Math.max(wx, spot.broom[0]), b: Math.max(wy, spot.broom[1]) }, 4));
    }
  }
  return box;
}

function growBox(box, x, y) {
  if (!box) return { l: x, t: y, r: x, b: y };
  box.l = Math.min(box.l, x);
  box.t = Math.min(box.t, y);
  box.r = Math.max(box.r, x);
  box.b = Math.max(box.b, y);
  return box;
}

function padBox(box, pad) {
  return { l: box.l - pad, t: box.t - pad, r: box.r + pad, b: box.b + pad };
}

function unionBox(a, b) {
  return { l: Math.min(a.l, b.l), t: Math.min(a.t, b.t), r: Math.max(a.r, b.r), b: Math.max(a.b, b.b) };
}

function boxInside(box, bounds) {
  return box.l >= bounds.x && box.t >= bounds.y && box.r <= bounds.x + bounds.w && box.b <= bounds.y + bounds.h;
}

function boxHitsDiscs(box, discs, margin) {
  const m = margin || 0;
  for (const d of discs) {
    const cx = Math.max(box.l, Math.min(d.x, box.r));
    const cy = Math.max(box.t, Math.min(d.y, box.b));
    const rr = d.r + m;
    if ((cx - d.x) * (cx - d.x) + (cy - d.y) * (cy - d.y) < rr * rr) return true;
  }
  return false;
}

/** Alive stones plus the delivery stone, at drawn radius. */
function realStoneDiscs(cam, state) {
  const discs = [];
  const list = (state && state.stones) || [];
  for (const stone of list) {
    if (!stone.alive) continue;
    const [sx, sy] = cam.toScreen(stone.x, stone.y);
    discs.push({ x: sx, y: sy, r: drawnRadius(cam, stone) });
  }
  const live = state && state.delivery;
  if (live && live.alive && list.indexOf(live) < 0) {
    const [sx, sy] = cam.toScreen(live.x, live.y);
    discs.push({ x: sx, y: sy, r: drawnRadius(cam, live) });
  }
  return discs;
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
  const bounds = { x: cam.rect.x + 6, y: cam.rect.y + 6, w: cam.rect.w - 12, h: cam.rect.h - 12 };
  const phase = state.broomPhase || 0;
  drawFigure(ctx, spots.upper, phase);
  drawFigure(ctx, spots.lower, phase + 1.2);
  broomTo(ctx, spots.upper, phase);
  broomTo(ctx, spots.lower, phase + 1.2);
  broomSpray(ctx, spots.upper, phase);
  broomSpray(ctx, spots.lower, phase + 1.2);
  const upper = figureBox(spots.upper);
  const lower = figureBox(spots.lower);
  const label = 'HURRY HARD!';
  const w = labelWidth(20, label) + 18;
  const h = 36;
  // Directly above the upper sweeper; only shifts if that slot would hit a
  // stone, another label, or leave the ice.
  const cx = (upper.l + upper.r) / 2;
  const slots = [
    [cx - w / 2, upper.t - h - 8],
    [cx - w / 2 - 44, upper.t - h - 8],
    [cx - w / 2 + 44, upper.t - h - 8],
    [cx - w / 2, upper.t - h - 40],
    [cx - w / 2 - 88, upper.t - h - 8],
    [cx - w / 2 + 88, upper.t - h - 8],
    [upper.r + 10, upper.t],
    [upper.l - w - 10, upper.t],
  ];
  const discs = realStoneDiscs(cam, state);
  const found = findLabel(w, h, bounds, boxes, discs, slots, null, null, cam);
  const hx = found ? found[0] : Math.max(bounds.x, Math.min(slots[0][0], bounds.x + bounds.w - w));
  const hy = found ? found[1] : Math.max(bounds.y, slots[0][1]);
  shout(ctx, hx, hy, label);
  const hurry = { l: hx, t: hy, r: hx + w, b: hy + h };
  if (boxes) {
    boxes.push(hurry);
    boxes.push(upper);
    boxes.push(lower);
  }
  noteLabel('main', hurry);
  noteBox('main', { ...upper, kind: 'figure' });
  noteBox('main', { ...lower, kind: 'figure' });
}

/**
 * First slot (clamped inside bounds) that hits no label box and no stone
 * disc; then a grid search near the first slot, then over the whole bounds.
 * Returns [x, y] or null. `extra` is one more box to avoid, `tail` an
 * optional [x, y] the bubble tail must reach without crossing a disc.
 */
function findLabel(w, h, bounds, boxes, discs, slots, extra, tail, cam) {
  const maxX = bounds.x + bounds.w - w;
  const maxY = bounds.y + bounds.h - h;
  if (maxX < bounds.x || maxY < bounds.y) return null;
  const free = (x, y) => {
    if (x < bounds.x || y < bounds.y || x > maxX || y > maxY) return false;
    if (extra && x < extra.r && x + w > extra.l && y < extra.b && y + h > extra.t) return false;
    if (hitsLabel(x, y, w, h, boxes)) return false;
    if (cam) {
      const [hx, hy] = cam.toScreen(SHEET.teeX, 0);
      const hr = SHEET.houseR * cam.ppm;
      const cx = Math.max(x, Math.min(hx, x + w));
      const cy = Math.max(y, Math.min(hy, y + h));
      if (Math.hypot(cx - hx, cy - hy) < hr + 2) return false;
    }
    if (coversDisc(x, y, w, h, discs)) return false;
    return true;
  };
  for (const [sx, sy] of slots) {
    const x = Math.max(bounds.x, Math.min(sx, maxX));
    const y = Math.max(bounds.y, Math.min(sy, maxY));
    if (free(x, y)) return [x, y];
  }
  const [px, py] = slots[0];
  const grid = (x0, x1, y0, y1, step) => {
    const pts = [];
    for (let y = y0; y <= y1; y += step) {
      for (let x = x0; x <= x1; x += step) pts.push([x, y]);
    }
    pts.sort((a, b) => (a[0] - px) * (a[0] - px) + (a[1] - py) * (a[1] - py) - ((b[0] - px) * (b[0] - px) + (b[1] - py) * (b[1] - py)));
    for (const [x, y] of pts) if (free(x, y)) return [x, y];
    return null;
  };
  return (
    grid(Math.max(bounds.x, px - 340), Math.min(maxX, px + 340), Math.max(bounds.y, py - 240), Math.min(maxY, py + 240), 10) ||
    grid(bounds.x, maxX, bounds.y, maxY, 12)
  );
}

/** Top-down player, 95px nose-to-heels, facing local +x. No face features. */
function drawFigure(ctx, spot, phase) {
  const toward = spot.side || 1;
  const bob = phase == null ? 0 : Math.sin(phase) * 2;
  ctx.save();
  ctx.translate(spot.x, spot.y);
  ctx.rotate(spot.angle || 0);
  ctx.scale(spot.scale || 1, spot.scale || 1);
  ctx.translate(0, bob);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Soft shadow.
  ctx.fillStyle = 'rgba(43, 27, 18, 0.28)';
  ctx.beginPath();
  ctx.ellipse(-2, 6, 46, 24, 0, 0, Math.PI * 2);
  ctx.fill();
  // Legs trailing behind the torso, shoes at the tail (x -48).
  ctx.strokeStyle = '#3A221C';
  ctx.lineWidth = 10;
  for (const sgn of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(-18, sgn * 9);
    ctx.lineTo(-30, sgn * 14);
    ctx.lineTo(-38, sgn * 16);
    ctx.stroke();
    ctx.fillStyle = '#FFF8EC';
    ctx.strokeStyle = '#C9A227';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(-40, sgn * 16, 8, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#3A221C';
    ctx.lineWidth = 10;
  }
  // Torso: lacquer red with gold trim and a gold centre stripe.
  roundRect(ctx, -27, -20, 48, 40, 16);
  ctx.fillStyle = '#B3261E';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#C9A227';
  ctx.stroke();
  roundRect(ctx, -22, -15, 38, 30, 12);
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.strokeStyle = '#F2D16B';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-20, 0);
  ctx.lineTo(14, 0);
  ctx.stroke();
  // Shoulders.
  for (const sgn of [-1, 1]) {
    ctx.fillStyle = '#B3261E';
    ctx.beginPath();
    ctx.arc(16, sgn * 18, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#C9A227';
    ctx.stroke();
  }
  // Arms to the broom grips (and a free hand on the hip for the skip).
  const hands = spot.hands || [[14, toward * 20], [34, toward * 14]];
  ctx.strokeStyle = '#B3261E';
  ctx.lineWidth = 10;
  for (const [hx, hy] of hands) {
    ctx.beginPath();
    ctx.moveTo(16, (hy >= 0 ? 1 : -1) * 18);
    ctx.lineTo(hx, hy);
    ctx.stroke();
  }
  if (spot.freeHand) {
    ctx.beginPath();
    ctx.moveTo(16, (spot.freeHand[1] >= 0 ? 1 : -1) * 18);
    ctx.lineTo(spot.freeHand[0], spot.freeHand[1]);
    ctx.stroke();
  }
  ctx.fillStyle = '#F4D2B0';
  for (const [hx, hy] of hands) {
    ctx.beginPath();
    ctx.arc(hx, hy, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  if (spot.freeHand) {
    ctx.beginPath();
    ctx.arc(spot.freeHand[0], spot.freeHand[1], 6, 0, Math.PI * 2);
    ctx.fill();
  }
  // Head: skin circle, dark hair cap and bun, no facial features.
  ctx.fillStyle = '#2B1B12';
  ctx.beginPath();
  ctx.ellipse(27, 0, 11, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(19, 0, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#F4D2B0';
  ctx.beginPath();
  ctx.arc(35, 0, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#2B1B12';
  ctx.stroke();
  ctx.restore();
}

/** Broom centre with the sweeping oscillation applied (max 6px sideways). */
function broomCentre(spot, phase) {
  const swing = phase == null ? 0 : Math.sin(phase) * 6;
  const angle = spot.angle || 0;
  return [spot.broom[0] - Math.sin(angle) * swing, spot.broom[1] + Math.cos(angle) * swing];
}

function broomTo(ctx, spot, phase) {
  if (!spot.broom) return;
  const angle = spot.angle || 0;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const rear = (spot.hands && spot.hands[0]) || [14, (spot.side || 1) * 20];
  const sc = spot.scale || 1;
  const handX = spot.x + (rear[0] * cos - rear[1] * sin) * sc;
  const handY = spot.y + (rear[0] * sin + rear[1] * cos) * sc;
  const [bx, by] = broomCentre(spot, phase);
  ctx.strokeStyle = '#8A6A12';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(handX, handY);
  ctx.lineTo(bx, by);
  ctx.stroke();
  ctx.strokeStyle = '#C9A227';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(handX, handY);
  ctx.lineTo(bx, by);
  ctx.stroke();
  // Long broom head on the ice: 46px long, 15px wide.
  ctx.save();
  ctx.translate(bx, by);
  ctx.rotate(spot.broomAngle == null ? angle : spot.broomAngle);
  ctx.scale(sc, sc);
  roundRect(ctx, -23, -7.5, 46, 15, 4);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = PALETTE.ink;
  ctx.stroke();
  ctx.fillStyle = '#B3261E';
  ctx.fillRect(-23, -2.5, 46, 5);
  ctx.strokeStyle = 'rgba(70, 120, 150, 0.8)';
  ctx.lineWidth = 1.5;
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 6, -7.5);
    ctx.lineTo(i * 6, 7.5);
    ctx.stroke();
  }
  ctx.restore();
}

function broomSpray(ctx, spot, phase) {
  if (!spot.broom) return;
  const [bx, by] = broomCentre(spot, phase);
  const angle = spot.angle || 0;
  const fx = Math.cos(angle);
  const fy = Math.sin(angle);
  const px = -fy;
  const py = fx;
  const toward = spot.side || 1;
  const ba = spot.broomAngle == null ? angle : spot.broomAngle;
  const hx = Math.cos(ba);
  const hy = Math.sin(ba);
  // White frost kicked back and outward from the head, never over the stone.
  for (let i = 0; i < 18; i++) {
    const alongHead = -20 + (i % 6) * 8;
    const back = 10 + Math.floor(i / 6) * 9 + (i % 3) * 2;
    const out = 6 + (i % 4) * 4;
    const x = bx + hx * alongHead - fx * back - px * toward * out;
    const y = by + hy * alongHead - fy * back - py * toward * out;
    ctx.beginPath();
    ctx.fillStyle = i % 2 === 0 ? '#FFFFFF' : '#D5E9F4';
    ctx.arc(x, y, i % 3 === 0 ? 3.4 : 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(70, 120, 150, 0.55)';
    ctx.stroke();
  }
}

function shout(ctx, x, y, label) {
  ctx.font = `700 20px ${SANS}`;
  const w = labelWidth(20, label) + 18;
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = PALETTE.lacquer;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x + 8, y);
  ctx.lineTo(x + w - 6, y + 3);
  ctx.lineTo(x + w, y + 14);
  ctx.lineTo(x + w - 8, y + 34);
  ctx.lineTo(x + 10, y + 32);
  ctx.lineTo(x, y + 15);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.strokeStyle = PALETTE.lacquer;
  ctx.strokeText(label, x + 9, y + 6);
  text(ctx, label, x + 9, y + 6, 20, '#FFFFFF', 'left');
}

/** Skip Mai behind the house, broom held as the target. No speech
 * bubble anywhere near the ring: the shout badge carries the call. */
export function paintSkip(ctx, cam, state, boxes) {
  const bounds = { x: cam.rect.x + 6, y: cam.rect.y + 6, w: cam.rect.w - 12, h: cam.rect.h - 12 };
  const [teeSx, teeSy] = cam.toScreen(SHEET.teeX, 0);
  const real = realStoneDiscs(cam, state);
  // Behind/beside the house but fully in frame: centre 1188 keeps the
  // whole figure and broom left of the end board (x 1246) and clear of
  // the top crowd band, instead of cut by the top-right corner.
  const candidates = cam.v6
    ? [[1188, 196], [1188, 526], [1178, 160], [1178, 562], [1196, 361]]
    : [[38.3, 1.55], [38.3, -1.55], [38.55, 0.9], [38.55, -0.9]].map(([wx, wy]) => cam.toScreen(wx, wy));
  let chosen = null;
  for (const [x, y] of candidates) {
    const angle = Math.atan2(teeSy - y, teeSx - x);
    const spot = {
      x, y, angle, side: 1, scale: 0.85,
      hands: [[22, 14], [40, 7]], freeHand: [28, -20],
      broom: [x + Math.cos(angle) * 56, y + Math.sin(angle) * 56],
      broomAngle: angle + Math.PI / 2, broomPad: 2, bodyPad: 3,
    };
    const box = figureBox(spot);
    if (!boxInside(box, bounds)) continue;
    if (boxHitsDiscs(box, real, 3)) continue;
    if (!chosen) chosen = { spot, box };
    if (spotOutsideHouse(cam, spot)) { chosen = { spot, box }; break; }
  }
  if (!chosen) return;
  drawFigure(ctx, chosen.spot, null);
  broomTo(ctx, chosen.spot, null);
  if (boxes) boxes.push(chosen.box);
  noteBox('main', { ...chosen.box, kind: 'figure' });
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
  if (cam.v6) {
    // White casing under a thick red dash so the curled trace reads at once.
    const traceAim = () => {
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < points.length; i++) {
        const [px, py] = cam.toScreen(points[i].x, points[i].y);
        if (!started) { ctx.moveTo(px, py); started = true; }
        else ctx.lineTo(px, py);
      }
    };
    traceAim();
    ctx.setLineDash([15, 10]);
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 9;
    ctx.stroke();
    traceAim();
    ctx.strokeStyle = team === 'bach' ? '#1FA88B' : '#D7263D';
    ctx.lineWidth = 5.5;
    ctx.stroke();
    ctx.setLineDash([]);
  } else {
    ctx.setLineDash([12, 8]);
    ctx.strokeStyle = team === 'bach' ? '#1FA88B' : '#D7263D';
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  ctx.restore();
  notePath('aim', fullPoly(cam, points));
  const end = points[points.length - 1];
  const ghost = paintGhost(ctx, cam, end.x, end.y, team, boxes);
  rotationArrow(ctx, ghost.sx - ghost.r - 22, ghost.sy - ghost.r + 6, state.spin || 1);
  const cm = Math.round(Math.hypot(end.x - SHEET.teeX, end.y) * 100);
  const label = `STOPS HERE \u00b7 ${cm} cm`;
  ctx.font = `700 20px ${SANS}`;
  const w = labelWidth(20, label) + 16;
  const h = 30;
  const bounds = { x: cam.rect.x + 6, y: cam.rect.y + 6, w: cam.rect.w - 12, h: cam.rect.h - 12 };
  // Eight slots around the ghost, each clamped fully inside the ice and
  // tested against label boxes and stone discs; if every slot hits, a grid
  // search near the ghost (then the whole ice) finds the nearest free spot.
  const gap = ghost.r + 16;
  const slots = [
    [ghost.sx + gap, ghost.sy - h / 2],
    [ghost.sx + gap * 0.72, ghost.sy - gap * 0.72 - h],
    [ghost.sx + gap * 0.72, ghost.sy + gap * 0.72],
    [ghost.sx - w / 2, ghost.sy + gap],
    [ghost.sx - w / 2, ghost.sy - gap - h],
    [ghost.sx - gap - w, ghost.sy - h / 2],
    [ghost.sx - gap * 0.72 - w, ghost.sy - gap * 0.72 - h],
    [ghost.sx - gap * 0.72 - w, ghost.sy + gap * 0.72],
  ];
  const discs = realStoneDiscs(cam, state);
  discs.push({ x: ghost.sx, y: ghost.sy, r: ghost.r + 4 });
  const found = findLabel(w, h, bounds, boxes, discs, slots, null, null, cam);
  const lx = found ? found[0] : Math.max(bounds.x, Math.min(slots[0][0], bounds.x + bounds.w - w));
  const ly = found ? found[1] : Math.max(bounds.y, Math.min(slots[0][1], bounds.y + bounds.h - h));
  roundRect(ctx, lx, ly, w, h, 8);
  ctx.fillStyle = 'rgba(255,255,255,0.94)';
  ctx.fill();
  text(ctx, label, lx + 8, ly + 4, 20, PALETTE.ink, 'left');
  const stop = { l: lx, t: ly, r: lx + w, b: ly + h };
  if (boxes) boxes.push(stop);
  noteLabel('main', stop);
}
