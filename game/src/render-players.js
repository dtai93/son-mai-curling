/** Crowd, sweepers, and the skip behind the house. */

import { PALETTE, SHEET } from './config.js';
import { shotPaths } from './commentary.js';
import { noteLabel, notePath } from './layout-log.js';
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

export function sweeperSpots(cam, state) {
  const stone = state.delivery;
  if (!stone || !stone.alive || !state.sweeping) return null;
  const [sx, sy] = cam.toScreen(stone.x, stone.y);
  if (cam.v6) {
    // Staggered pair shifted back off the house: lead sweeper above the
    // line with broom ahead of the stone, second below the guard with
    // broom ahead of the stone too. Both figures and both broom heads
    // stay outside the house circle, so HURRY HARD above the lead figure
    // also clears the call card. Falls through to the search if either
    // box would hit a stone, leave the sheet, or touch the house (live
    // play, other stone positions).
    const r0 = drawnRadius(cam, stone);
    const custom = {
      upper: {
        x: sx - 6, y: sy - 128, angle: 0.05, face: 1, side: 1, scale: 1,
        hands: [[14, -20], [34, -14]],
        broom: [sx + 32, sy - 64], broomAngle: 1.0, broomPad: 7, bodyPad: 3,
      },
      lower: {
        x: sx - 42, y: sy + 152, angle: 0.08, face: 1, side: -1, scale: 1,
        hands: [[14, 20], [34, 14]],
        broom: [sx + 34, sy + 146], broomAngle: -1.0, broomPad: 7, bodyPad: 3,
      },
      sx, sy, r: r0,
    };
    const discs0 = realStoneDiscs(cam, state);
    const bounds0 = { x: cam.rect.x + 4, y: cam.rect.y + 4, w: cam.rect.w - 8, h: cam.rect.h - 8 };
    const upBox = figureBox(custom.upper);
    const loBox = figureBox(custom.lower);
    if (
      boxInside(upBox, bounds0) && boxInside(loBox, bounds0) &&
      !boxHitsDiscs(upBox, discs0, 3) && !boxHitsDiscs(loBox, discs0, 3) &&
      spotOutsideHouse(cam, custom.upper) && spotOutsideHouse(cam, custom.lower)
    ) return custom;
  }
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
  const angle = Math.atan2(ay, ax);
  // Figure is 95px long (local x -48..47) and 60px wide (local y -30..30).
  // Broom head centre sits r+32 downstream of the stone centre, i.e. 32px in
  // front of the stone's front edge, and r+30 to the side of the path, so the
  // whole figure+broom box stays clear of the stone disc. Candidates shift
  // the pair along/out until both boxes are inside the ice and clear of
  // every stone disc.
  const base = {
    along: Math.max(10, Math.min(18, r * 0.55)),
    off: r + 46,
    broomAhead: r + 32,
    broomOff: r + 30,
  };
  const discs = realStoneDiscs(cam, state);
  const bounds = { x: cam.rect.x + 4, y: cam.rect.y + 4, w: cam.rect.w - 8, h: cam.rect.h - 8 };
  const tries = [];
  for (const offD of [0, 12, 24, 36, 48, -8]) {
    for (const alongD of [0, 20, -20, 40, -40, 56, -64]) {
      for (const broomD of [0, 12, 24]) {
        for (const aheadD of [0, -12, 8]) {
          tries.push({
            offD, alongD, broomD, aheadD,
            score: Math.abs(offD) + Math.abs(alongD) * 0.6 + broomD * 1.5 + Math.abs(aheadD) * 1.5,
          });
        }
      }
    }
  }
  tries.sort((a, b) => a.score - b.score);
  const build = (t) => {
    const along = base.along + t.alongD;
    const off = base.off + t.offD;
    const broomOff = base.broomOff + t.broomD;
    const make = (sign) => ({
      x: sx + ax * along + px * off * sign,
      y: sy + ay * along + py * off * sign,
      angle,
      face: ax >= 0 ? 1 : -1,
      side: -sign,
      scale: 1,
      hands: [[14, -sign * 20], [34, -sign * 14]],
      broom: [sx + ax * (base.broomAhead + t.aheadD) + px * broomOff * sign, sy + ay * (base.broomAhead + t.aheadD) + py * broomOff * sign],
      broomAngle: angle - sign * 0.65,
      broomPad: 7,
      bodyPad: 3,
    });
    return { upper: make(-1), lower: make(1), sx, sy, r };
  };
  let relaxed = null;
  let insideHouse = null;
  for (const t of tries) {
    const spots = build(t);
    const up = figureBox(spots.upper);
    const lo = figureBox(spots.lower);
    const clear = !boxHitsDiscs(up, discs, 3) && !boxHitsDiscs(lo, discs, 3);
    if (!clear) continue;
    if (!relaxed) relaxed = spots;
    if (boxInside(up, bounds) && boxInside(lo, bounds)) {
      if (spotOutsideHouse(cam, spots.upper) && spotOutsideHouse(cam, spots.lower)) return spots;
      if (!insideHouse) insideHouse = spots;
    }
  }
  return insideHouse || relaxed || build(tries[0]);
}

/** Figure body corners and broom-head corners all outside the house
 * circle (screen space; cam.ppm is the circle scale on the v6 sheet). */
function spotOutsideHouse(cam, spot) {
  const [hx, hy] = cam.toScreen(SHEET.teeX, 0);
  const hr = SHEET.houseR * cam.ppm;
  const angle = spot.angle || 0;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  for (const [lx, ly] of [[-48, -30], [47, -30], [47, 30], [-48, 30]]) {
    const wx = spot.x + lx * cos - ly * sin;
    const wy = spot.y + lx * sin + ly * cos;
    if (Math.hypot(wx - hx, wy - hy) < hr) return false;
  }
  if (spot.broom) {
    const ba = spot.broomAngle == null ? angle : spot.broomAngle;
    const bc = Math.cos(ba);
    const bs = Math.sin(ba);
    for (const [lx, ly] of [[-23, -7.5], [23, -7.5], [23, 7.5], [-23, 7.5]]) {
      const wx = spot.broom[0] + lx * bc - ly * bs;
      const wy = spot.broom[1] + lx * bs + ly * bc;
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
  const corners = [[-48, -30], [47, -30], [47, 30], [-48, 30]];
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
      head = growBox(head, spot.broom[0] + lx * bc - ly * bs, spot.broom[1] + lx * bs + ly * bc);
    }
    box = unionBox(box, padBox(head, spot.broomPad == null ? 2 : spot.broomPad));
    if (spot.hands && spot.hands[0]) {
      const [hx, hy] = spot.hands[0];
      const wx = spot.x + hx * cos - hy * sin;
      const wy = spot.y + hx * sin + hy * cos;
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
  const w = labelWidth(26, label) + 20;
  const h = 44;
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
  const found = findLabel(w, h, bounds, boxes, discs, slots, null, null);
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
  noteLabel('main', upper);
  noteLabel('main', lower);
}

/**
 * First slot (clamped inside bounds) that hits no label box and no stone
 * disc; then a grid search near the first slot, then over the whole bounds.
 * Returns [x, y] or null. `extra` is one more box to avoid, `tail` an
 * optional [x, y] the bubble tail must reach without crossing a disc.
 */
function findLabel(w, h, bounds, boxes, discs, slots, extra, tail) {
  const maxX = bounds.x + bounds.w - w;
  const maxY = bounds.y + bounds.h - h;
  if (maxX < bounds.x || maxY < bounds.y) return null;
  const free = (x, y) => {
    if (x < bounds.x || y < bounds.y || x > maxX || y > maxY) return false;
    if (extra && x < extra.r && x + w > extra.l && y < extra.b && y + h > extra.t) return false;
    if (hitsLabel(x, y, w, h, boxes)) return false;
    if (coversDisc(x, y, w, h, discs)) return false;
    if (tail && !tailClear(x, y, w, h, tail[0], tail[1], discs)) return false;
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
  const handX = spot.x + rear[0] * cos - rear[1] * sin;
  const handY = spot.y + rear[0] * sin + rear[1] * cos;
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
  const bounds = { x: cam.rect.x + 6, y: cam.rect.y + 6, w: cam.rect.w - 12, h: cam.rect.h - 12 };
  const [teeSx, teeSy] = cam.toScreen(SHEET.teeX, 0);
  const bubble = 'Mai: SWEEP!';
  const w = labelWidth(20, bubble) + 12;
  const h = 34;
  const discs = stoneDiscs(cam, state);
  const real = realStoneDiscs(cam, state);
  // Mai stands just behind/beside the house, facing the tee with her broom
  // held out as the target. First candidate whose figure+broom box is inside
  // the ice, clear of every stone, and leaves room for a clear bubble wins.
  const worldSpots = [
    [38.3, 1.55],
    [38.3, -1.55],
    [38.55, 0.9],
    [38.55, -0.9],
    [37.7, 2.0],
    [37.7, -2.0],
    [36.02, 2.4],
    [36.02, -2.4],
    [38.7, 0],
  ];
  const candidates = cam.v6
    ? [[1210, 438], [1205, 540], [1210, 250], [1196, 357]]
    : worldSpots.map(([wx, wy]) => cam.toScreen(wx, wy));
  const ringR = SHEET.houseR * (cam.ppm || 60) + 88;
  for (const deg of cam.v6 ? [] : [-35, 35, -55, 55, -15, 15, -75, 75, 0, -95, 95, 180]) {
    const a = (deg * Math.PI) / 180;
    candidates.push([teeSx + Math.cos(a) * ringR, teeSy + Math.sin(a) * ringR]);
  }
  let chosen = null;
  for (const [x, y] of candidates) {
    const dx = teeSx - x;
    const dy = teeSy - y;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;
    const angle = Math.atan2(uy, ux);
    const spot = {
      x,
      y,
      angle,
      side: 1,
      scale: 1,
      hands: [[22, 14], [40, 7]],
      freeHand: [28, -20],
      broom: [x + ux * (cam.v6 ? 48 : 68), y + uy * (cam.v6 ? 48 : 68)],
      broomAngle: angle + Math.PI / 2,
      broomPad: 2,
      bodyPad: 3,
    };
    const box = figureBox(spot);
    if (!boxInside(box, bounds)) continue;
    if (boxHitsDiscs(box, real, 3)) continue;
    const head = [x + ux * 30, y + uy * 30];
    const cx = (box.l + box.r) / 2;
    const slots = [
      [cx - w / 2, box.t - h - 10],
      [box.r + 10, y - h / 2],
      [cx - w / 2, box.b + 10],
      [box.l - w - 10, y - h / 2],
      [box.r + 10, box.t - h - 10],
      [box.l - w - 10, box.t - h - 10],
      [box.r + 10, box.b + 10],
      [box.l - w - 10, box.b + 10],
    ];
    const at = findLabel(w, h, bounds, boxes, discs, slots, box, head);
    if (!at) continue;
    chosen = { spot, box, bx: at[0], by: at[1], head };
    break;
  }
  if (!chosen) {
    const [x, y] = candidates[0];
    const angle = Math.atan2(teeSy - y, teeSx - x);
    const spot = {
      x, y, angle, side: 1, scale: 1,
      hands: [[22, 14], [40, 7]], freeHand: [28, -20],
      broom: [x + Math.cos(angle) * 68, y + Math.sin(angle) * 68],
      broomAngle: angle + Math.PI / 2, broomPad: 2, bodyPad: 3,
    };
    chosen = {
      spot,
      box: figureBox(spot),
      bx: Math.max(bounds.x, Math.min(x - w / 2, bounds.x + bounds.w - w)),
      by: bounds.y,
      head: [x + Math.cos(angle) * 30, y + Math.sin(angle) * 30],
    };
  }
  drawFigure(ctx, chosen.spot, null);
  broomTo(ctx, chosen.spot, null);
  const { bx, by } = chosen;
  roundRect(ctx, bx, by, w, h, 8);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = PALETTE.lacquer;
  ctx.stroke();
  text(ctx, bubble, bx + 9, by + 6, 20, PALETTE.ink, 'left');
  bubbleTail(ctx, bx, by, w, h, chosen.head[0], chosen.head[1]);
  const bubbleBox = { l: bx, t: by, r: bx + w, b: by + h };
  if (boxes) {
    boxes.push(bubbleBox);
    boxes.push(chosen.box);
  }
  noteLabel('main', bubbleBox);
  noteLabel('main', chosen.box);
}


/** Discs a bubble must stay off: stones, predicted stop, and the sweepers. */
function stoneDiscs(cam, state) {
  const discs = [];
  const list = (state && state.stones) || [];
  for (const stone of list) {
    if (!stone.alive) continue;
    const [sx, sy] = cam.toScreen(stone.x, stone.y);
    discs.push({ x: sx, y: sy, r: drawnRadius(cam, stone) + 8 });
  }
  const live = state && state.delivery;
  if (live && live.alive && list.indexOf(live) < 0) {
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
    discs.push({ x: spots.upper.x, y: spots.upper.y, r: 58 });
    discs.push({ x: spots.lower.x, y: spots.lower.y, r: 58 });
    discs.push({ x: spots.upper.broom[0], y: spots.upper.broom[1], r: 32 });
    discs.push({ x: spots.lower.broom[0], y: spots.lower.broom[1], r: 32 });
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
  const label = 'STOPS HERE';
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
  const found = findLabel(w, h, bounds, boxes, discs, slots, null, null);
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
