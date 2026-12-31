/** Human-scale lacquer players: 3/4 top-down canvas sprites, no assets.
 *
 * SIZE RULE (v6.2 F1): shoulder width = 2.0 x stone diameter, so on the
 * cover (62 px stones) shoulders span 124 px and the whole sweeper box
 * short side is >= 2.1 stone diameters. Same world scale every screen:
 * pass the screen stone diameter and the figure follows.
 *
 * Sprite API (all return the drawn box { l, t, r, b, kind, stoneD,
 * shoulderW }; kind is 'figure-sweeper' | 'figure-skip' |
 * 'figure-thrower' | 'figure-portrait'):
 *   drawSweeper(ctx, x, y, opts)      broom on the ice ahead, sine stroke,
 *                                     motion arcs + ice dust
 *   drawSkip(ctx, x, y, opts)         broom head on the target spot,
 *                                     free arm pointing the line
 *   drawThrower(ctx, x, y, opts)      slide pose (opts.pose 'setup' for
 *                                     the hack crouch), arm extended
 *   drawSkipPortrait(ctx, x, y, opts) big bust for cup cards
 *   playerBox(kind, x, y, opts)       same box without drawing
 * opts: { team: 'hong'|'bach', stoneD (px; or scale = multiplier on a
 * 62 px stone), angle (facing, rad, 0 = toward house), phase (sweep
 * animation), side (+1/-1, which side of the stone), broomAt: [x, y]
 * absolute broom-head centre (skip alias: target), broomAngle, broom:
 * false to omit, cap: 'nonla'|'headband'|'none', width (portrait) }.
 * Hồng Hạc: red-lacquer jacket, gold trim, nón-lá cap with red band.
 * Bạch Ngọc: jade/teal jacket, gold trim, headband with ribbon tails.
 *
 * Scene painters (existing signatures kept): paintSweepers, paintSkip
 * (draws the HURRY HARD! speech bubble from the skip), paintThrower,
 * reserveSweepers, paintAimLine, paintCrowd. Painters record player
 * boxes through layout-log noteBox with the kinds above.
 */

import { PALETTE, SHEET } from './config.js';
import { noteBox, noteLabel, notePath } from './layout-log.js';
import { drawnRadius, fullPoly, paintGhost } from './render-stones.js';
import { SANS, labelWidth, roundRect, text } from './theme.js';

export const PLAYER_SHOULDER_RATIO = 2.0;

/** Sweeper beside the stone: stride stance, both hands on the shaft,
 * broom head working the ice ahead with motion arcs and ice dust. */
export function drawSweeper(ctx, x, y, opts) {
  return drawPlayer(ctx, 'sweeper', x, y, opts);
}

/** Skip behind/beside the house, broom head planted on the target. */
export function drawSkip(ctx, x, y, opts) {
  return drawPlayer(ctx, 'skip', x, y, opts);
}

/** Thrower in the slide (one knee down, throwing arm extended), or
 * opts.pose 'setup' for the crouch at the hack before delivery. */
export function drawThrower(ctx, x, y, opts) {
  return drawPlayer(ctx, 'thrower', x, y, opts);
}

/** Big readable bust for cup portrait cards: halo disc, jacket, cap or
 * headband, broom across the corner. opts.width sets the card width. */
export function drawSkipPortrait(ctx, x, y, opts) {
  const o = normOpts(opts, 'portrait');
  const w = o.width;
  const h = w * 1.12;
  const box = { l: x - w / 2, t: y - h / 2, r: x + w / 2, b: y + h / 2, kind: 'figure-portrait', stoneD: o.D, shoulderW: w * 0.86 };
  const c = teamColors(o.team);
  const variant = Math.abs(Math.round(o.variant || 0)) % 3;
  const capKind = variant === 1 ? (o.cap === 'nonla' ? 'headband' : 'nonla') : o.cap;
  const skin = ['#F0C8A0', '#E3B58C', '#F6D7B8'][variant];
  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Lacquer halo behind the head.
  const halo = ctx.createRadialGradient(0, -h * 0.16, w * 0.05, 0, -h * 0.16, w * 0.46);
  halo.addColorStop(0, c.light);
  halo.addColorStop(0.72, c.mid);
  halo.addColorStop(1, c.dark);
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, -h * 0.16, w * 0.44, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = w * 0.022;
  ctx.strokeStyle = PALETTE.gold;
  ctx.stroke();
  ctx.lineWidth = w * 0.01;
  ctx.strokeStyle = 'rgba(242,209,107,0.65)';
  ctx.beginPath();
  ctx.arc(0, -h * 0.16, w * 0.385, 0, Math.PI * 2);
  ctx.stroke();
  // Shoulders / jacket bust.
  const jacket = ctx.createLinearGradient(-w / 2, 0, w / 2, h / 2);
  jacket.addColorStop(0, c.light);
  jacket.addColorStop(0.55, c.mid);
  jacket.addColorStop(1, c.dark);
  ctx.fillStyle = jacket;
  ctx.beginPath();
  ctx.moveTo(-w * 0.43, h / 2);
  ctx.quadraticCurveTo(-w * 0.45, h * 0.08, -w * 0.2, -h * 0.02);
  ctx.lineTo(w * 0.2, -h * 0.02);
  ctx.quadraticCurveTo(w * 0.45, h * 0.08, w * 0.43, h / 2);
  ctx.closePath();
  ctx.fill();
  ctx.lineWidth = w * 0.018;
  ctx.strokeStyle = PALETTE.gold;
  ctx.stroke();
  // Gold collar V and centre stripe.
  ctx.strokeStyle = PALETTE.goldBright;
  ctx.lineWidth = w * 0.03;
  ctx.beginPath();
  ctx.moveTo(-w * 0.13, -h * 0.01);
  ctx.lineTo(0, h * 0.17);
  ctx.lineTo(w * 0.13, -h * 0.01);
  ctx.stroke();
  ctx.lineWidth = w * 0.016;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.17);
  ctx.lineTo(0, h / 2);
  ctx.stroke();
  // Neck and head.
  ctx.fillStyle = '#E3B58C';
  ctx.fillRect(-w * 0.055, -h * 0.14, w * 0.11, h * 0.14);
  const hy = -h * 0.24;
  const hr = w * 0.205;
  ctx.fillStyle = '#2B1B12';
  ctx.beginPath();
  ctx.arc(0, hy - hr * 0.12, hr * 1.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(0, hy, hr, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = w * 0.01;
  ctx.strokeStyle = '#2B1B12';
  ctx.stroke();
  if (capKind === 'nonla') {
    // Wide straw cone with rings and a team band.
    const cy = hy - hr * 0.52;
    const straw = ctx.createRadialGradient(0, cy, 2, 0, cy, w * 0.34);
    straw.addColorStop(0, '#F4DE9E');
    straw.addColorStop(1, '#D9AE5E');
    ctx.fillStyle = straw;
    ctx.beginPath();
    ctx.ellipse(0, cy, w * 0.335, hr * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = w * 0.012;
    ctx.strokeStyle = '#A97E35';
    ctx.stroke();
    for (const f of [0.78, 0.56, 0.34]) {
      ctx.beginPath();
      ctx.ellipse(0, cy, w * 0.335 * f, hr * 0.62 * f, 0, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(169,126,53,0.55)';
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.ellipse(0, cy, w * 0.27, hr * 0.5, 0, 0, Math.PI * 2);
    ctx.lineWidth = w * 0.032;
    ctx.strokeStyle = c.mid;
    ctx.stroke();
    ctx.fillStyle = PALETTE.goldBright;
    ctx.beginPath();
    ctx.arc(0, cy, w * 0.028, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Headband with gold stripe and ribbon tails.
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, hy, hr, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = c.mid;
    ctx.fillRect(-hr, hy - hr * 0.78, hr * 2, hr * 0.42);
    ctx.fillStyle = PALETTE.goldBright;
    ctx.fillRect(-hr, hy - hr * 0.6, hr * 2, hr * 0.13);
    ctx.restore();
    ctx.strokeStyle = c.mid;
    ctx.lineWidth = w * 0.035;
    ctx.beginPath();
    ctx.moveTo(hr * 0.92, hy - hr * 0.55);
    ctx.quadraticCurveTo(hr * 1.5, hy - hr * 0.1, hr * 1.34, hy + hr * 0.72);
    ctx.moveTo(hr * 0.98, hy - hr * 0.4);
    ctx.quadraticCurveTo(hr * 1.72, hy + hr * 0.25, hr * 1.58, hy + hr * 0.95);
    ctx.stroke();
  }
  // Simple readable face.
  ctx.fillStyle = '#2B1B12';
  for (const sgn of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(sgn * hr * 0.36, hy + hr * 0.02, w * 0.016, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2B1B12';
    ctx.lineWidth = w * 0.013;
    ctx.beginPath();
    ctx.arc(sgn * hr * 0.36, hy - hr * 0.16, hr * 0.2, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  }
  ctx.strokeStyle = '#8D4A2F';
  ctx.lineWidth = w * 0.015;
  ctx.beginPath();
  ctx.arc(0, hy + hr * 0.3, hr * 0.34, Math.PI * 0.18, Math.PI * 0.82);
  ctx.stroke();
  ctx.fillStyle = 'rgba(215,38,61,0.28)';
  for (const sgn of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(sgn * hr * 0.62, hy + hr * 0.34, hr * 0.2, hr * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Broom diagonal across the lower corner.
  if (o.broom) {
    ctx.strokeStyle = '#8A6A12';
    ctx.lineWidth = w * 0.028;
    ctx.beginPath();
    ctx.moveTo(-w * 0.46, h * 0.5);
    ctx.lineTo(w * 0.3, h * 0.1);
    ctx.stroke();
    ctx.strokeStyle = PALETTE.goldBright;
    ctx.lineWidth = w * 0.01;
    ctx.beginPath();
    ctx.moveTo(-w * 0.46, h * 0.5);
    ctx.lineTo(w * 0.3, h * 0.1);
    ctx.stroke();
    ctx.save();
    ctx.translate(w * 0.36, h * 0.06);
    ctx.rotate(-0.5);
    roundRect(ctx, -w * 0.16, -w * 0.045, w * 0.32, w * 0.09, w * 0.03);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = w * 0.012;
    ctx.strokeStyle = PALETTE.ink;
    ctx.stroke();
    ctx.fillStyle = c.mid;
    ctx.fillRect(-w * 0.16, -w * 0.014, w * 0.32, w * 0.028);
    ctx.restore();
  }
  ctx.restore();
  return box;
}

/** Box a sprite will occupy, without drawing (layout gates, reserving). */
export function playerBox(kind, x, y, opts) {
  const o = normOpts(opts, kind);
  if (kind === 'portrait') {
    const w = o.width;
    const h = w * 1.12;
    return { l: x - w / 2, t: y - h / 2, r: x + w / 2, b: y + h / 2, kind: 'figure-portrait', stoneD: o.D, shoulderW: w * 0.86 };
  }
  const ext = poseExtents(kind, o);
  let box = rotatedRectBox(x, y, o.angle, ext, o.u);
  const broom = resolveBroom(x, y, kind, o);
  if (broom) {
    // Body + broom head only: unioning the diagonal shaft bbox would
    // claim two empty corners and block every label on the sheet.
    box = unionBox(box, rotatedRectBox(broom.bx, broom.by, broom.angle, { x0: -34, x1: 34, y0: -16, y1: 16 }, o.u));
  }
  box = padBox(box, 4 * o.u);
  box.kind = `figure-${kind}`;
  box.stoneD = o.D;
  box.shoulderW = PLAYER_SHOULDER_RATIO * o.D;
  return box;
}

/** Both sweepers bracket the moving stone at human scale, brooms on the
 * ice ahead of the nose. Placement is a scored search: no body part or
 * broom head may cover a stone disc, bodies stay inside the ice and as
 * clear of the house ring as the sheet allows. */
export function sweeperSpots(cam, state, opts) {
  const stone = state.delivery;
  if (!stone || !stone.alive || (!state.sweeping && !(opts && opts.force))) return null;
  const [sx, sy] = cam.toScreen(stone.x, stone.y);
  const r = drawnRadius(cam, stone);
  const D = 2 * r;
  const u = D / 62;
  const speed = Math.hypot(stone.vx, stone.vy) || 1;
  let ax = stone.vx / speed;
  let ay = -stone.vy / speed;
  if (ax < 0.25) { ax = 1; ay = 0; }
  const len = Math.hypot(ax, ay) || 1;
  ax /= len; ay /= len;
  const px = -ay;
  const py = ax;
  const angle = Math.atan2(ay, ax);
  const discs = realStoneDiscs(cam, state);
  const bounds = { x: cam.rect.x + 4, y: cam.rect.y + 4, w: cam.rect.w - 8, h: cam.rect.h - 8 };
  const [hx, hy] = cam.toScreen(SHEET.teeX, 0);
  const hr = SHEET.houseR * cam.ppm;

  // Joint search over body spot and broom-head spot: the broom must stay
  // within a believable arm reach of the inner shoulder and its shaft
  // may not cross a stone disc (the guard sits in the lower sweeper's
  // ice on the cover, so body and broom have to solve together).
  const pick = (sign) => {
    let best = null;
    for (const along of [-30, -48, -66, -14, -86]) {
      for (const off of [108, 118, 100, 130, 144]) {
        const x = sx + (ax * along + px * off * sign) * u;
        const y = sy + (ay * along + py * off * sign) * u;
        for (const balong of [58, 68, 48, 78]) {
          for (const blat of [38, 46, 54, 30]) {
            const broom = [sx + (ax * balong + px * blat * sign) * u, sy + (ay * balong + py * blat * sign) * u];
            const spot = { x, y, angle, side: sign, u, D, pose: 'sweeper', broom, broomAngle: angle + sign * 1.05 };
            const broomLocal = screenToLocal(x, y, angle, u, broom[0], broom[1]);
            const reach = Math.hypot(broomLocal[0] - 16, broomLocal[1] + sign * 38);
            const box = spotBox(spot);
            const score =
              discOverlap(spot, discs) * 60 +
              boundsViolation(box, bounds) * 14 +
              houseCornerPenalty(box, hx, hy, hr) * 24 +
              Math.max(0, reach - 110) * 5 +
              Math.max(0, 58 - reach) * 2 +
              Math.hypot(along + 34, off - 112) * 0.5 +
              Math.hypot(balong - 60, blat - 40) * 0.45 +
              (blat < 34 ? 12 : 0);
            if (!best || score < best.score) best = { spot, score };
          }
        }
      }
    }
    return best.spot;
  };
  return { upper: pick(-1), lower: pick(1), sx, sy, r, D };
}

export function sweeperFigureBox(spot) {
  return spotBox(spot);
}

/** Reserve the sweeper boxes so labels/pills route around the players. */
export function reserveSweepers(cam, state, boxes) {
  const spots = sweeperSpots(cam, state);
  if (!spots || !boxes) return;
  boxes.push(spotBox(spots.upper));
  boxes.push(spotBox(spots.lower));
}

/** Draw both sweepers. Returns [upperBox, lowerBox]. The shout lives on
 * the skip now (paintSkip), per v6.2 F2. */
export function paintSweepers(ctx, cam, state, boxes, opts) {
  const spots = (opts && opts.spots) || sweeperSpots(cam, state, opts);
  if (!spots) return null;
  const team = (opts && opts.team) || state.thrower || (state.delivery && state.delivery.team) || 'hong';
  const phase = opts && opts.phase != null ? opts.phase : state.broomPhase || 0;
  const out = [];
  for (const [spot, ph] of [[spots.upper, phase], [spots.lower, phase + 1.2]]) {
    const box = drawSweeper(ctx, spot.x, spot.y, {
      team, stoneD: spot.D, angle: spot.angle, side: spot.side, phase: ph,
      broomAt: spot.broom, broomAngle: spot.broomAngle,
    });
    out.push(box);
    if (boxes) boxes.push(box);
    noteBox('main', box);
  }
  return out;
}

/** Skip beside/behind the house at human scale, broom head on a target
 * spot at the ring edge, HURRY HARD! speech bubble from the skip.
 * opts: { x, y, angle, team, stoneD, target: [x, y], shout: bool }.
 * Returns the skip box (bubble recorded as a label). */
export function paintSkip(ctx, cam, state, boxes, opts) {
  const o = opts || {};
  const team = o.team || state.thrower || 'hong';
  const D = o.stoneD || 2 * drawnRadius(cam, { r: SHEET.stoneR });
  const u = D / 62;
  const bounds = { x: cam.rect.x + 6, y: cam.rect.y + 6, w: cam.rect.w - 12, h: cam.rect.h - 12 };
  const [teeSx, teeSy] = cam.toScreen(SHEET.teeX, 0);
  const hr = SHEET.houseR * cam.ppm;
  const [hackSx, hackSy] = cam.toScreen(SHEET.hackX, 0);
  const discs = realStoneDiscs(cam, state);
  const shoutOn = o.shout != null ? o.shout : !!(state.lastStone || state.shotName === 'cover' || state.shotName === 'sweep');

  const evaluate = (x, y) => {
    const angle = o.angle != null ? o.angle : Math.atan2(hackSy - y, hackSx - x);
    const side = y <= teeSy ? 1 : -1;
    const dx = x - teeSx;
    const dy = y - teeSy;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;
    const targets = o.target
      ? [o.target]
      : [
          [teeSx + ux * (hr - 36), teeSy + uy * (hr - 36)],
          [teeSx + ux * (hr + 18), teeSy + uy * (hr + 18)],
          [teeSx + ux * (hr - 82), teeSy + uy * (hr - 82)],
          [x + Math.cos(angle) * 122 * u, y + Math.sin(angle) * 122 * u],
        ];
    let bestTarget = null;
    targets.forEach((target, i) => {
      const spot = { x, y, angle, side, u, D, pose: 'skip', broom: target, broomAngle: angle + Math.PI / 2 };
      const score = broomOverlap(spot, discs) * 60 + i * 12 +
        boundsViolation(rotatedRectBox(target[0], target[1], spot.broomAngle, { x0: -40, x1: 40, y0: -22, y1: 22 }, u), bounds) * 8;
      if (!bestTarget || score < bestTarget.score) bestTarget = { target, score };
    });
    const spot = { x, y, angle, side, u, D, pose: 'skip', broom: bestTarget.target, broomAngle: angle + Math.PI / 2 };
    const box = spotBox(spot);
    const preferred = [teeSx + hr * 0.58, teeSy - hr - 64 * u];
    const score =
      discOverlap(spot, discs) * 60 +
      boundsViolation(box, bounds) * 22 +
      houseCornerPenalty(box, teeSx, teeSy, hr) * 22 +
      bestTarget.score +
      Math.hypot(x - preferred[0], y - preferred[1]) * 0.16 +
      (x < teeSx ? 90 : 0) +
      (shoutOn && y > teeSy ? 34 : 0);
    return { spot, box, score };
  };

  let chosen = null;
  if (o.x != null && o.y != null) {
    chosen = evaluate(o.x, o.y);
  } else {
    for (const extra of [62, 88, 116, 44]) {
      for (const deg of [-64, -50, -78, -36, 64, 50, 78, 36, -90, 90, -22, 22, 0]) {
        const a = (deg * Math.PI) / 180;
        const cand = evaluate(teeSx + Math.cos(a) * (hr + extra * u), teeSy + Math.sin(a) * (hr + extra * u));
        if (!chosen || cand.score < chosen.score) chosen = cand;
      }
    }
  }
  const { spot } = chosen;
  const box = drawSkip(ctx, spot.x, spot.y, {
    team, stoneD: D, angle: spot.angle, side: spot.side,
    broomAt: spot.broom, broomAngle: spot.broomAngle, phase: state.broomPhase || 0,
  });
  if (boxes) boxes.push(box);
  noteBox('main', box);
  if (shoutOn) paintShout(ctx, cam, state, boxes, spot, box);
  return box;
}

/** Thrower at the hack: slide pose on cover, setup crouch on aim.
 * opts: { x, y, angle, team, stoneD, pose, broom }. Returns the box. */
export function paintThrower(ctx, cam, state, boxes, opts) {
  const o = opts || {};
  const team = o.team || state.thrower || 'hong';
  const D = o.stoneD || 2 * drawnRadius(cam, { r: SHEET.stoneR });
  const u = D / 62;
  const pose = o.pose || (state.phase === 'aim' || state.shotName === 'aim' ? 'setup' : 'slide');
  const [hackSx, hackSy] = cam.toScreen(SHEET.hackX, 0);
  let x = o.x != null ? o.x : hackSx + (pose === 'setup' ? 86 : 118) * u;
  let y = o.y != null ? o.y : hackSy;
  const angle = o.angle != null ? o.angle : 0;
  // Keep the whole figure inside the ice when the hack allows it.
  let box = playerBox('thrower', x, y, { team, stoneD: D, angle, pose, broom: o.broom });
  const bounds = { x: cam.rect.x + 4, y: cam.rect.y + 4, w: cam.rect.w - 8, h: cam.rect.h - 8 };
  if (o.x == null) {
    if (box.l < bounds.x) x += bounds.x - box.l;
    if (box.r > bounds.x + bounds.w) x -= box.r - (bounds.x + bounds.w);
  }
  if (o.y == null) {
    if (box.t < bounds.y) y += bounds.y - box.t;
    if (box.b > bounds.y + bounds.h) y -= box.b - (bounds.y + bounds.h);
  }
  box = drawThrower(ctx, x, y, {
    team, stoneD: D, angle, pose, broom: o.broom,
    phase: state.broomPhase || 0, side: o.side || 1,
  });
  if (boxes) boxes.push(box);
  noteBox('main', box);
  return box;
}

/** HURRY HARD! as a speech bubble from the skip, tail to the skip head,
 * routed clear of stones, labels and the house ring. */
function paintShout(ctx, cam, state, boxes, spot, skipBox) {
  const label = 'HURRY HARD!';
  const w = labelWidth(20, label) + 18;
  const h = 36;
  const bounds = { x: cam.rect.x + 6, y: cam.rect.y + 6, w: cam.rect.w - 12, h: cam.rect.h - 12 };
  const head = localToScreen(spot.x, spot.y, spot.angle, spot.u, 52, 0);
  const slots = [
    [head[0] - w - 26, head[1] - h - 30],
    [head[0] - w / 2, head[1] - h - 44],
    [head[0] + 30, head[1] - h - 30],
    [skipBox.l - w - 14, skipBox.t],
    [head[0] - w - 40, head[1] + 6],
    [head[0] - w / 2, skipBox.t - h - 12],
  ];
  const discs = realStoneDiscs(cam, state);
  const found = findLabel(w, h, bounds, boxes, discs, slots, skipBox, head, cam);
  const hx = found ? found[0] : Math.max(bounds.x, Math.min(slots[0][0], bounds.x + bounds.w - w));
  const hy = found ? found[1] : Math.max(bounds.y, slots[0][1]);
  // Bubble tail toward the skip head.
  ctx.save();
  ctx.strokeStyle = PALETTE.lacquer;
  ctx.fillStyle = '#FFFFFF';
  ctx.lineWidth = 3;
  const tx = Math.max(hx + 14, Math.min(head[0], hx + w - 14));
  const ty = head[1] > hy + h ? hy + h : hy;
  ctx.beginPath();
  ctx.moveTo(tx - 10, ty);
  ctx.lineTo(head[0], head[1]);
  ctx.lineTo(tx + 12, ty);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  shout(ctx, hx, hy, label);
  const bubble = { l: hx, t: hy, r: hx + w, b: hy + h };
  if (boxes) boxes.push(bubble);
  noteLabel('main', bubble);
  return bubble;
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

/* ------------------------------------------------------------------ */
/* Sprite core. Local space: facing +x, designed at stoneD = 62 px,    */
/* shoulder discs centred (16, +-38) r24 -> 124 px = 2.0 stoneD wide.  */
/* ------------------------------------------------------------------ */

function normOpts(opts, kind) {
  const o = opts || {};
  const D = o.stoneD != null ? o.stoneD : o.scale != null ? 62 * o.scale : 62;
  const team = o.team === 'bach' ? 'bach' : 'hong';
  return {
    team,
    D,
    u: D / 62,
    angle: o.angle || 0,
    phase: o.phase || 0,
    side: o.side === -1 ? -1 : 1,
    pose: o.pose || (kind === 'thrower' ? 'slide' : kind),
    broom: o.broom !== false,
    broomAt: o.broomAt || o.target || null,
    broomAngle: o.broomAngle,
    cap: o.cap || (team === 'hong' ? 'nonla' : 'headband'),
    variant: o.variant != null ? o.variant : (o.phase || 0),
    motion: o.motion !== false,
    width: o.width || o.w || Math.max(150, 3.4 * D),
  };
}

function teamColors(team) {
  return team === 'bach'
    ? { light: '#1FA88B', mid: '#0F766E', dark: '#07493D', stripe: '#5FE3D2' }
    : { light: '#D7263D', mid: '#B3261E', dark: '#7A1712', stripe: '#FF6A45' };
}

function poseExtents(kind, o) {
  if (kind === 'thrower' && o.pose === 'slide') return { x0: -120, x1: 124, y0: -66, y1: 66 };
  if (kind === 'thrower') return { x0: -76, x1: 96, y0: -64, y1: 64 };
  if (kind === 'skip') return { x0: -66, x1: 96, y0: -64, y1: 64 };
  return { x0: -98, x1: 82, y0: -64, y1: 64 };
}

function defaultBroomLocal(kind, o) {
  const s = o.side;
  if (kind === 'sweeper') return [92, -s * 52];
  if (kind === 'skip') return [110, -s * 24];
  if (o.pose === 'setup') return [0, -s * 78];
  return [-120, -s * 74];
}

/** Broom-head centre (screen) + head angle, with the sine stroke applied. */
function resolveBroom(x, y, kind, o) {
  if (!o.broom) return null;
  let bx;
  let by;
  if (o.broomAt) {
    bx = o.broomAt[0];
    by = o.broomAt[1];
  } else {
    const local = defaultBroomLocal(kind, o);
    [bx, by] = localToScreen(x, y, o.angle, o.u, local[0], local[1]);
  }
  if (kind === 'sweeper') {
    const swing = Math.sin(o.phase) * 10 * o.u;
    bx += -Math.sin(o.angle) * swing;
    by += Math.cos(o.angle) * swing;
  }
  const angle = o.broomAngle != null
    ? o.broomAngle
    : kind === 'sweeper'
      ? o.angle + o.side * 1.05
      : kind === 'skip'
        ? o.angle + Math.PI / 2
        : o.angle + o.side * 0.7;
  return { bx, by, angle };
}

function drawPlayer(ctx, kind, x, y, opts) {
  const o = normOpts(opts, kind);
  const box = playerBox(kind, x, y, opts);
  const broom = resolveBroom(x, y, kind, o);
  const broomLocal = broom ? screenToLocal(x, y, o.angle, o.u, broom.bx, broom.by) : null;
  const broomAngleLocal = broom ? broom.angle - o.angle : 0;
  const c = teamColors(o.team);
  const s = o.side;
  const bob = kind === 'sweeper' ? Math.sin(o.phase) * 2.5 : 0;
  const lean = kind === 'sweeper' ? Math.sin(o.phase) * 0.035 : 0;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(o.angle + lean);
  ctx.scale(o.u, o.u);
  ctx.translate(0, bob);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Soft shadow under the whole figure.
  ctx.fillStyle = 'rgba(43,27,18,0.17)';
  ctx.beginPath();
  ctx.ellipse(-2, 12, 76, 48, 0, 0, Math.PI * 2);
  ctx.fill();

  drawLegs(ctx, kind, o, c);
  if (broomLocal) drawBroom(ctx, kind, o, c, broomLocal, broomAngleLocal);
  drawTorso(ctx, kind, o, c);
  drawArms(ctx, kind, o, c, broomLocal);
  drawHead(ctx, o, c);
  ctx.restore();

  if (kind === 'sweeper' && broom && o.motion) drawSweepMotion(ctx, o, broom);
  return box;
}

function legPoses(kind, o) {
  const s = o.side;
  const shuffle = kind === 'sweeper' ? Math.sin(o.phase) * 7 : 0;
  if (kind === 'sweeper') {
    return [
      { hip: [-24, s * 20], knee: [2, s * 48], foot: [24 + shuffle, s * 56] },
      { hip: [-24, -s * 20], knee: [-56, -s * 36], foot: [-80 - shuffle, -s * 44] },
    ];
  }
  if (kind === 'skip') {
    return [
      { hip: [-22, s * 20], knee: [-4, s * 34], foot: [12, s * 40] },
      { hip: [-22, -s * 20], knee: [-34, -s * 30], foot: [-48, -s * 38] },
    ];
  }
  if (o.pose === 'setup') {
    return [
      { hip: [-22, s * 20], knee: [6, s * 42], foot: [18, s * 50] },
      { hip: [-22, -s * 20], knee: [-40, -s * 34], foot: [-58, -s * 42] },
    ];
  }
  // Slide: front knee down on the ice, trailing leg extended, toe drag.
  return [
    { hip: [-24, s * 18], knee: [-2, s * 48], foot: [-42, s * 56], kneeDown: true },
    { hip: [-24, -s * 18], knee: [-68, -s * 26], foot: [-110, -s * 30] },
  ];
}

function drawLegs(ctx, kind, o, c) {
  for (const leg of legPoses(kind, o)) {
    ctx.strokeStyle = '#33241E';
    ctx.lineWidth = 21;
    ctx.beginPath();
    ctx.moveTo(leg.hip[0], leg.hip[1]);
    ctx.lineTo(leg.knee[0], leg.knee[1]);
    ctx.lineTo(leg.foot[0], leg.foot[1]);
    ctx.stroke();
    // Gold trouser stripe.
    ctx.strokeStyle = 'rgba(242,209,107,0.75)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(leg.hip[0], leg.hip[1] + (leg.hip[1] >= 0 ? 7 : -7));
    ctx.lineTo(leg.knee[0], leg.knee[1] + (leg.knee[1] >= 0 ? 7 : -7));
    ctx.lineTo(leg.foot[0], leg.foot[1] + (leg.foot[1] >= 0 ? 6 : -6));
    ctx.stroke();
    if (leg.kneeDown) {
      ctx.fillStyle = '#33241E';
      ctx.beginPath();
      ctx.arc(leg.knee[0], leg.knee[1], 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = PALETTE.gold;
      ctx.stroke();
    }
    // Shoe: white with gold sole, toe pointing along the stride.
    const toe = Math.atan2(leg.foot[1] - leg.knee[1], leg.foot[0] - leg.knee[0]);
    ctx.save();
    ctx.translate(leg.foot[0], leg.foot[1]);
    ctx.rotate(toe);
    ctx.fillStyle = '#FFF8EC';
    ctx.beginPath();
    ctx.ellipse(4, 0, 17, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = PALETTE.gold;
    ctx.stroke();
    ctx.fillStyle = c.mid;
    ctx.fillRect(-4, -3, 14, 6);
    ctx.restore();
  }
}

function drawTorso(ctx, kind, o, c) {
  const stretch = kind === 'thrower' && o.pose === 'slide' ? 1.14 : 1;
  ctx.save();
  ctx.scale(stretch, 1);
  const jacket = ctx.createLinearGradient(-42, -54, 36, 54);
  jacket.addColorStop(0, c.light);
  jacket.addColorStop(0.55, c.mid);
  jacket.addColorStop(1, c.dark);
  ctx.fillStyle = jacket;
  ctx.beginPath();
  ctx.moveTo(38, 0);
  ctx.quadraticCurveTo(34, -50, 4, -54);
  ctx.quadraticCurveTo(-34, -50, -42, -30);
  ctx.quadraticCurveTo(-50, 0, -42, 30);
  ctx.quadraticCurveTo(-34, 50, 4, 54);
  ctx.quadraticCurveTo(34, 50, 38, 0);
  ctx.closePath();
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = PALETTE.gold;
  ctx.stroke();
  // Inset back panel + spine stripe (the back is what the camera sees).
  ctx.beginPath();
  ctx.moveTo(30, 0);
  ctx.quadraticCurveTo(27, -41, 2, -45);
  ctx.quadraticCurveTo(-28, -41, -35, -24);
  ctx.quadraticCurveTo(-42, 0, -35, 24);
  ctx.quadraticCurveTo(-28, 41, 2, 45);
  ctx.quadraticCurveTo(27, 41, 30, 0);
  ctx.closePath();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(242,209,107,0.6)';
  ctx.stroke();
  ctx.strokeStyle = PALETTE.goldBright;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-36, 0);
  ctx.lineTo(24, 0);
  ctx.stroke();
  // Back emblem: gold crane chevrons (Hồng) / jade-gold disc (Bạch).
  if (o.team === 'hong') {
    ctx.strokeStyle = PALETTE.goldBright;
    ctx.lineWidth = 5;
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(-16, sgn * 6);
      ctx.quadraticCurveTo(-2, sgn * 26, 16, sgn * 30);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-20, sgn * 16);
      ctx.quadraticCurveTo(-6, sgn * 34, 10, sgn * 38);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = '#5FE3D2';
    ctx.beginPath();
    ctx.arc(-4, 0, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = PALETTE.goldBright;
    ctx.stroke();
    ctx.fillStyle = '#FFF8EC';
    ctx.beginPath();
    ctx.arc(-4, 0, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // Shoulders: the 2.0-stoneD width lives here.
  for (const sgn of [-1, 1]) {
    ctx.fillStyle = c.mid;
    ctx.beginPath();
    ctx.arc(16, sgn * 38, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = PALETTE.gold;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,248,236,0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(16, sgn * 38, 16, sgn > 0 ? 0.3 : -2.6, sgn > 0 ? 2.2 : -0.7);
    ctx.stroke();
  }
  // Collar.
  ctx.strokeStyle = PALETTE.goldBright;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(34, 0, 17, -1.15, 1.15);
  ctx.stroke();
}

function drawArms(ctx, kind, o, c, broomLocal) {
  const s = o.side;
  const arms = [];
  if (kind === 'sweeper' && broomLocal) {
    const hands = shaftHands(broomLocal, [34, 72]);
    arms.push({ from: [16, -s * 38], to: hands[0] });
    arms.push({ from: [16, s * 38], to: hands[1] });
  } else if (kind === 'skip') {
    if (broomLocal) arms.push({ from: [16, -s * 38], to: shaftHands(broomLocal, [44])[0] });
    arms.push({ from: [16, s * 38], to: [72, s * 46], point: true });
  } else if (kind === 'thrower' && o.pose === 'setup') {
    arms.push({ from: [16, s * 38], to: [84, s * 18] });
    if (broomLocal) arms.push({ from: [16, -s * 38], to: shaftHands(broomLocal, [40])[0] });
    else arms.push({ from: [16, -s * 38], to: [-30, -s * 56] });
  } else if (kind === 'thrower') {
    arms.push({ from: [16, s * 38], to: [114, s * 14] });
    arms.push({ from: [16, -s * 38], to: [-66, -s * 56] });
  } else {
    arms.push({ from: [16, s * 38], to: [52, s * 52] });
    arms.push({ from: [16, -s * 38], to: [52, -s * 52] });
  }
  for (const arm of arms) {
    const mx = (arm.from[0] + arm.to[0]) / 2;
    const my = (arm.from[1] + arm.to[1]) / 2 + (arm.to[1] >= arm.from[1] ? 13 : -13);
    ctx.strokeStyle = c.dark;
    ctx.lineWidth = 24;
    ctx.beginPath();
    ctx.moveTo(arm.from[0], arm.from[1]);
    ctx.quadraticCurveTo(mx, my, arm.to[0], arm.to[1]);
    ctx.stroke();
    ctx.strokeStyle = c.mid;
    ctx.lineWidth = 19;
    ctx.beginPath();
    ctx.moveTo(arm.from[0], arm.from[1]);
    ctx.quadraticCurveTo(mx, my, arm.to[0], arm.to[1]);
    ctx.stroke();
    // Gold cuff near the hand.
    const cuffX = arm.from[0] + (arm.to[0] - arm.from[0]) * 0.82;
    const cuffY = arm.from[1] + (arm.to[1] - arm.from[1]) * 0.82;
    ctx.strokeStyle = PALETTE.goldBright;
    ctx.lineWidth = 21;
    ctx.beginPath();
    ctx.moveTo(cuffX, cuffY);
    ctx.lineTo(arm.to[0], arm.to[1]);
    ctx.stroke();
    ctx.strokeStyle = c.mid;
    ctx.lineWidth = 17;
    ctx.beginPath();
    ctx.moveTo(cuffX, cuffY);
    ctx.lineTo(arm.to[0], arm.to[1]);
    ctx.stroke();
    // Hand (pointing finger for the skip's free arm).
    ctx.fillStyle = '#F0C8A0';
    ctx.beginPath();
    ctx.arc(arm.to[0], arm.to[1], 10.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#2B1B12';
    ctx.stroke();
    if (arm.point) {
      ctx.strokeStyle = '#F0C8A0';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(arm.to[0], arm.to[1]);
      ctx.lineTo(arm.to[0] + 18, arm.to[1] + s * 4);
      ctx.stroke();
    }
  }
}

/** Hand positions back along the shaft from the broom head. */
function shaftHands(broomLocal, backs) {
  const dx = broomLocal[0] - 16;
  const dy = broomLocal[1];
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  return backs.map((back) => [broomLocal[0] - ux * back, broomLocal[1] - uy * back]);
}

function drawBroom(ctx, kind, o, c, broomLocal, broomAngleLocal) {
  const s = o.side;
  // Shaft from the grip end (past the far hand) to the head.
  let grip;
  if (kind === 'thrower' && o.pose !== 'setup') grip = [-66, -s * 56];
  else grip = shaftHands(broomLocal, [kind === 'sweeper' ? 92 : 66])[0];
  ctx.strokeStyle = '#8A6A12';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(grip[0], grip[1]);
  ctx.lineTo(broomLocal[0], broomLocal[1]);
  ctx.stroke();
  ctx.strokeStyle = PALETTE.goldBright;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(grip[0], grip[1]);
  ctx.lineTo(broomLocal[0], broomLocal[1]);
  ctx.stroke();
  // Head pad on the ice: white, team stripe, bristle ticks, soft shadow.
  ctx.save();
  ctx.translate(broomLocal[0], broomLocal[1]);
  ctx.rotate(broomAngleLocal);
  ctx.fillStyle = 'rgba(43,27,18,0.22)';
  ctx.beginPath();
  ctx.ellipse(3, 6, 30, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  roundRect(ctx, -28, -10, 56, 20, 7);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = PALETTE.ink;
  ctx.stroke();
  ctx.fillStyle = c.mid;
  ctx.fillRect(-28, -4, 56, 8);
  ctx.strokeStyle = 'rgba(70,120,150,0.75)';
  ctx.lineWidth = 2;
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 7.5, -10);
    ctx.lineTo(i * 7.5, 10);
    ctx.stroke();
  }
  ctx.restore();
}

/** Motion-blur arcs + ice dust around a working broom head. Deterministic
 * in phase (no Math.random) so screenshots are reproducible. */
function drawSweepMotion(ctx, o, broom) {
  const u = o.u;
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const rad = (46 + i * 13) * u;
    const start = broom.angle + Math.PI / 2 - 0.75 + Math.sin(o.phase + i * 0.7) * 0.22;
    ctx.strokeStyle = `rgba(180,235,250,${0.34 - i * 0.09})`;
    ctx.lineWidth = 5.5 * u;
    ctx.beginPath();
    ctx.arc(broom.bx, broom.by, rad, start, start + 1.5);
    ctx.stroke();
  }
  const fx = Math.cos(o.angle);
  const fy = Math.sin(o.angle);
  const px = -fy;
  const py = fx;
  for (let i = 0; i < 18; i++) {
    const alongHead = (-30 + (i % 6) * 12) * u;
    const back = (14 + Math.floor(i / 6) * 13 + (i % 3) * 3) * u;
    const out = (8 + (i % 4) * 6) * u;
    const lift = Math.max(0, Math.sin(o.phase + i * 1.7)) * 5 * u;
    const x = broom.bx + Math.cos(broom.angle) * alongHead - fx * back - px * o.side * out;
    const y = broom.by + Math.sin(broom.angle) * alongHead - fy * back - py * o.side * out - lift;
    ctx.beginPath();
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.95)' : 'rgba(205,235,248,0.9)';
    ctx.arc(x, y, (i % 3 === 0 ? 4.2 : 2.8) * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(70,120,150,0.5)';
    ctx.stroke();
  }
  ctx.restore();
}

function drawHead(ctx, o, c) {
  // Bun + hair behind, face crescent ahead (3/4 top-down).
  ctx.fillStyle = '#2B1B12';
  ctx.beginPath();
  ctx.arc(28, 0, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.goldBright;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(22, -8);
  ctx.lineTo(34, 8);
  ctx.stroke();
  ctx.fillStyle = '#F0C8A0';
  ctx.beginPath();
  ctx.arc(50, 0, 21, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#2B1B12';
  ctx.stroke();
  if (o.cap === 'nonla') {
    const straw = ctx.createRadialGradient(40, 0, 3, 40, 0, 40);
    straw.addColorStop(0, '#F4DE9E');
    straw.addColorStop(1, '#D9AE5E');
    ctx.fillStyle = straw;
    ctx.beginPath();
    ctx.ellipse(40, 0, 36, 40, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#A97E35';
    ctx.stroke();
    for (const f of [0.76, 0.52, 0.3]) {
      ctx.beginPath();
      ctx.ellipse(40, 0, 36 * f, 40 * f, 0, 0, Math.PI * 2);
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = 'rgba(169,126,53,0.6)';
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(169,126,53,0.45)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(40, 0);
      ctx.lineTo(40 + Math.cos(a) * 36, Math.sin(a) * 40);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.ellipse(40, 0, 29, 33, 0, 0, Math.PI * 2);
    ctx.lineWidth = 7;
    ctx.strokeStyle = c.mid;
    ctx.stroke();
    ctx.fillStyle = PALETTE.goldBright;
    ctx.beginPath();
    ctx.arc(40, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    // Face peeking out from under the cone front.
    ctx.fillStyle = '#F0C8A0';
    ctx.beginPath();
    ctx.ellipse(68, 0, 11, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2B1B12';
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(71, sgn * 7, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (o.cap === 'headband') {
    ctx.fillStyle = '#2B1B12';
    ctx.beginPath();
    ctx.ellipse(42, 0, 20, 21, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F0C8A0';
    ctx.beginPath();
    ctx.arc(52, 0, 19, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.arc(52, 0, 19, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = c.mid;
    ctx.fillRect(54, -21, 13, 42);
    ctx.fillStyle = PALETTE.goldBright;
    ctx.fillRect(59, -21, 4, 42);
    ctx.restore();
    ctx.strokeStyle = c.mid;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(36, -16);
    ctx.quadraticCurveTo(14, -30, 4, -44);
    ctx.moveTo(38, -10);
    ctx.quadraticCurveTo(20, -18, 12, -34);
    ctx.stroke();
    ctx.fillStyle = '#2B1B12';
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(65, sgn * 8, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = '#2B1B12';
    ctx.beginPath();
    ctx.ellipse(42, 0, 19, 21, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2B1B12';
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(63, sgn * 8, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/* ------------------------------------------------------------------ */
/* Geometry / placement helpers                                        */
/* ------------------------------------------------------------------ */

function localToScreen(x, y, angle, u, lx, ly) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return [x + (lx * cos - ly * sin) * u, y + (lx * sin + ly * cos) * u];
}

function screenToLocal(x, y, angle, u, sx, sy) {
  const dx = (sx - x) / u;
  const dy = (sy - y) / u;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return [dx * cos + dy * sin, -dx * sin + dy * cos];
}

function rotatedRectBox(x, y, angle, ext, u) {
  let box = null;
  for (const [lx, ly] of [[ext.x0, ext.y0], [ext.x1, ext.y0], [ext.x1, ext.y1], [ext.x0, ext.y1]]) {
    const [wx, wy] = localToScreen(x, y, angle, u, lx, ly);
    box = growBox(box, wx, wy);
  }
  return box;
}

function spotBox(spot) {
  return playerBox(spot.pose, spot.x, spot.y, {
    stoneD: spot.D || 62 * spot.u, angle: spot.angle, side: spot.side,
    broomAt: spot.broom, broomAngle: spot.broomAngle,
  });
}

/** Total penetration (px) of drawn parts into stone discs; 0 = clean.
 * Parts: torso rect, head/cap, shoulders, feet, broom head, shaft. */
function discOverlap(spot, discs) {
  return bodyOverlap(spot, discs) + broomOverlap(spot, discs);
}

function bodyOverlap(spot, discs) {
  const u = spot.u || 1;
  const torso = [[-46, -55], [40, -55], [40, 55], [-46, 55]]
    .map(([lx, ly]) => localToScreen(spot.x, spot.y, spot.angle, u, lx, ly));
  const partDiscs = [
    [48, 0, 31], [16, 38, 25], [16, -38, 25],
    [24, 52, 17], [-80, -44, 17], [24, -52, 17], [-80, 44, 17],
  ].map(([lx, ly, rr]) => {
    const [cx, cy] = localToScreen(spot.x, spot.y, spot.angle, u, lx, ly);
    return [cx, cy, rr * u];
  });
  let total = 0;
  for (const d of discs) {
    const p = [d.x, d.y];
    total += Math.max(0, d.r + 1 - polyDist(p, torso));
    for (const [cx, cy, rr] of partDiscs) {
      total += Math.max(0, d.r + rr + 1 - Math.hypot(p[0] - cx, p[1] - cy));
    }
  }
  return total;
}

function broomOverlap(spot, discs) {
  if (!spot.broom) return 0;
  const u = spot.u || 1;
  const ba = spot.broomAngle == null ? spot.angle : spot.broomAngle;
  const head = [[-30, -12], [30, -12], [30, 12], [-30, 12]]
    .map(([lx, ly]) => localToScreen(spot.broom[0], spot.broom[1], ba, u, lx, ly));
  const gripBack = spot.pose === 'sweeper' ? 92 : 66;
  const handLocal = shaftHands(screenToLocal(spot.x, spot.y, spot.angle, u, spot.broom[0], spot.broom[1]), [gripBack])[0];
  const hand = localToScreen(spot.x, spot.y, spot.angle, u, handLocal[0], handLocal[1]);
  let total = 0;
  for (const d of discs) {
    const p = [d.x, d.y];
    total += Math.max(0, d.r + 1 - polyDist(p, head));
    total += Math.max(0, d.r + 1 - segDist(p, hand, spot.broom));
  }
  return total;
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

function houseCornerPenalty(box, hx, hy, hr) {
  let n = 0;
  for (const [x, y] of [[box.l, box.t], [box.r, box.t], [box.r, box.b], [box.l, box.b]]) {
    if (Math.hypot(x - hx, y - hy) < hr) n++;
  }
  return n;
}

function boundsViolation(box, bounds) {
  return Math.max(0, bounds.x - box.l) + Math.max(0, bounds.y - box.t) +
    Math.max(0, box.r - (bounds.x + bounds.w)) + Math.max(0, box.b - (bounds.y + bounds.h));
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
    if (tail && discs.some((d) => segDist([d.x, d.y], [x + w / 2, y + h / 2], tail) < d.r + 2)) return false;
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
  const tip = a1;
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

/** Crowd strip used by the sheet bed (heads, flags, lanterns). */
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
