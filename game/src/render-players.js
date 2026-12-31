/** Broadcast-style lacquer players: slim elongated people seen from an
 * overhead TV camera with a slight 3/4 tilt, no assets.
 *
 * SIZE RULE (v6.3 P1, fix2): shoulder width = 1.60 x stone diameter
 * (the spec minimum; cover: 99 px for 62 px stones). Local sprite
 * space faces +x and is designed at stoneD = 62 px, so 1 local unit
 * = 1 cover px and every other screen scales by u = stoneD / 62.
 * Proportions in local units (S = shoulder = 99.2):
 *   torso shoulder-line to hips 159 = 1.60 S (elongated, not a disc)
 *   head diameter 34 = 0.34 S; nón-lá cap 68 across = 0.69 S (<= 0.9 S)
 *   legs bent in a compact stride (front leg segment sum ~142,
 *     approaching torso length); projected sweeper body ~250 long,
 *     standing skip ~176 (legs foreshortened under the hips, the
 *     only footprint that is upright-vertical beside the house yet
 *     fully inside the ice with its centre outside the ring)
 *   broom handle grip-end to head centre 218 = 2.2 S, rectangular
 *     54 x 18 head; sweeper head angled 40 deg across the path
 *     (resolveBroom clamps any caller angle into 35-45 deg).
 *
 * Sprite API (draw* return the BODY box { l, t, r, b, kind, stoneD,
 * shoulderW, body, broomBox, shoulderBox, broomHead }; kind is
 * 'figure-sweeper' |
 * 'figure-skip' | 'figure-thrower' | 'figure-portrait'):
 *   drawSweeper(ctx, x, y, opts)      both hands on the shaft, stride
 *   drawSkip(ctx, x, y, opts)         broom head on the target spot,
 *                                     free arm pointing the line
 *   drawThrower(ctx, x, y, opts)      slide pose (opts.pose 'setup'
 *                                     for the hack crouch)
 *   drawSkipPortrait(ctx, x, y, opts) big bust for cup cards
 *   playerBox(kind, x, y, opts)       same body box without drawing
 * The anchor (x, y) is the torso centre; a sweeper body extends
 * roughly 172 local units behind it (trailing foot) and 78 ahead
 * (head/cap), +-54 across (shoulders and stride knees); the standing
 * skip extends 128 behind and 48 ahead, +-50 across. The broom head is NOT
 * folded into the body box: it travels separately as box.broomBox
 * with kind 'figure-<role>-broom-head', and the shoulder line as
 * box.shoulderBox with kind 'figure-<role>-shoulder' (long side =
 * shoulder width = 1.60 x stoneD). draw* record the broom-head and
 * shoulder boxes through layout-log noteBox themselves (callers /
 * painters note the body box), so cover/aim/replay all log body,
 * broom head and shoulder as separate boxes, one of each per
 * figure: the v6.3 recording contract tools/shots-check.mjs gates.
 * layout-log noteBox also preserves numeric shoulderW / stoneD on
 * every recorded box.
 * opts: { team: 'hong'|'bach', stoneD (px; or scale = multiplier on a
 * 62 px stone), angle (facing, rad, 0 = toward house), phase (sweep
 * animation), side (+1/-1, which side of the stone), broomAt: [x, y]
 * absolute broom-head centre (skip alias: target), broomAngle, broom:
 * false to omit, cap: 'nonla'|'headband'|'none', width (portrait) }.
 * Hồng Hạc: red-lacquer jacket, gold trim, small nón-lá cap.
 * Bạch Ngọc: jade jacket, gold trim, headband. Black pants both.
 * Flat two-tone shading, one soft drop shadow, no outline blobs.
 *
 * Scene painters (existing signatures kept): paintSweepers, paintSkip
 * (draws the HURRY HARD! speech bubble from the skip), paintThrower,
 * reserveSweepers, paintAimLine, paintCrowd.
 */

import { PALETTE, SHEET } from './config.js';
import { noteBox, noteLabel, notePath } from './layout-log.js';
import { drawnRadius, fullPoly, paintGhost } from './render-stones.js';
import { SANS, labelWidth, roundRect, text } from './theme.js';

export const PLAYER_SHOULDER_RATIO = 1.60; // spec minimum, fix2
export const PLAYER_TORSO_RATIO = 1.60; // torso length / shoulder width
export const PLAYER_BROOM_RATIO = 2.2; // handle length / shoulder width
export const PLAYER_CAP_RATIO = 0.69; // nón-lá diameter / shoulder width
const SHOULDER_W = PLAYER_SHOULDER_RATIO * 62; // 99.2 local units
const BROOM_HANDLE = PLAYER_BROOM_RATIO * SHOULDER_W; // 218 local units
const BROOM_HEAD = { w: 54, h: 18 }; // rectangular brush head, local units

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

/** Body box a sprite will occupy, without drawing (layout gates,
 * reserving). The broom head is reported separately as box.broomBox
 * (kind 'figure-<role>-broom-head') and the shoulder line as
 * box.shoulderBox (kind 'figure-<role>-shoulder', long side =
 * shoulder width) instead of being unioned in, so gates
 * can test body and broom head against stones/path independently.
 * The body box covers torso, legs, head and the free/throwing arm;
 * hands gripping the shaft ride with the broom assembly (growing the
 * AABB by them would claim empty ice toward the stones). Pure:
 * records nothing. */
export function playerBox(kind, x, y, opts) {
  const o = normOpts(opts, kind);
  if (kind === 'portrait') {
    const w = o.width;
    const h = w * 1.12;
    return { l: x - w / 2, t: y - h / 2, r: x + w / 2, b: y + h / 2, kind: 'figure-portrait', stoneD: o.D, shoulderW: w * 0.86, body: null, broomBox: null, shoulderBox: null, broomHead: null };
  }
  const ext = poseExtents(kind, o);
  let box = rotatedRectBox(x, y, o.angle, ext, o.u);
  const broom = resolveBroom(x, y, kind, o);
  let broomBox = null;
  let broomHead = null;
  if (broom) {
    broomBox = padBox(
      rotatedRectBox(broom.bx, broom.by, broom.angle,
        { x0: -BROOM_HEAD.w / 2, x1: BROOM_HEAD.w / 2, y0: -BROOM_HEAD.h / 2, y1: BROOM_HEAD.h / 2 }, o.u),
      2 * o.u);
    broomBox.kind = `figure-${kind}-broom-head`;
    broomBox.stoneD = o.D;
    broomBox.shoulderW = PLAYER_SHOULDER_RATIO * o.D;
    broomHead = { x: broom.bx, y: broom.by, angle: broom.angle };
  }
  box = padBox(box, 1 * o.u);
  box.kind = `figure-${kind}`;
  box.stoneD = o.D;
  box.shoulderW = PLAYER_SHOULDER_RATIO * o.D;
  box.body = { l: box.l, t: box.t, r: box.r, b: box.b, kind: box.kind, stoneD: o.D, shoulderW: box.shoulderW };
  box.broomBox = broomBox;
  box.shoulderBox = shoulderBox(kind, x, y, o);
  box.broomHead = broomHead;
  return box;
}

/** Both sweepers bracket the moving stone, bodies outside a corridor
 * of +-1.2 stone diameters around the path (body half-width is 54
 * local units, so the torso centre sits >= 124 local units off the
 * path line), broom heads on the ice 0.7-1.5 stone diameters ahead of
 * the stone centre and inside the corridor. Placement is a scored
 * search: no body part, shaft or broom head may cover a stone disc,
 * bodies stay inside the ice and clear of the house ring. */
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

  // Joint search over body spot and broom-head spot: the head must stay
  // within a believable reach of the shoulders (both hands land on the
  // 2.2-shoulder handle) and the shaft may not cross a stone disc.
  const pick = (sign) => {
    let best = null;
    for (const along of [-138, -158, -116, -178, -98]) {
      for (const off of [132, 144, 124, 158, 174]) {
        const x = sx + (ax * along + px * off * sign) * u;
        const y = sy + (ay * along + py * off * sign) * u;
        for (const balong of [64, 54, 76, 44]) {
          for (const blat of [30, 40, 22, 48]) {
            const broom = [sx + (ax * balong + px * blat * sign) * u, sy + (ay * balong + py * blat * sign) * u];
            const spot = { x, y, angle, side: sign, u, D, pose: 'sweeper', broom, broomAngle: angle + sign * 0.7 };
            const broomLocal = screenToLocal(x, y, angle, u, broom[0], broom[1]);
            const reach = Math.hypot(broomLocal[0] - 36, broomLocal[1] + sign * 36);
            const box = spotBox(spot);
            const score =
              discOverlap(spot, discs) * 60 +
              boundsViolation(box, bounds) * 14 +
              houseCornerPenalty(box, hx, hy, hr) * 24 +
              Math.max(0, reach - 262) * 5 +
              Math.max(0, 148 - reach) * 2 +
              Math.hypot(along + 140, off - 134) * 0.5 +
              Math.hypot(balong - 62, blat - 32) * 0.45;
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

/** Reserve the sweeper body + broom-head boxes so labels/pills route
 * around the players. */
export function reserveSweepers(cam, state, boxes) {
  const spots = sweeperSpots(cam, state);
  if (!spots || !boxes) return;
  for (const spot of [spots.upper, spots.lower]) {
    const box = spotBodyBox(spot);
    boxes.push(box);
    if (box.broomBox) boxes.push(box.broomBox);
    if (box.shoulderBox) boxes.push(box.shoulderBox);
  }
}

/** Draw both sweepers. Returns [upperBodyBox, lowerBodyBox] (each with
 * .broomBox attached; broom-head boxes are noted by drawSweeper, body
 * boxes noted here). The shout lives on the skip (paintSkip). */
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
    if (boxes) { boxes.push(box); if (box.broomBox) boxes.push(box.broomBox); if (box.shoulderBox) boxes.push(box.shoulderBox); }
    noteBox('main', box);
  }
  return out;
}

/** Skip beside/behind the house, broom head planted on a target spot
 * (the target broom), HURRY HARD! speech bubble from the skip. The
 * search keeps the whole elongated body outside the 12-ft ring where
 * the sheet allows. opts: { x, y, angle, team, stoneD, target: [x, y],
 * shout: bool }. Returns the skip body box (broom head noted by
 * drawSkip, bubble recorded as a label). */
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
          [x + Math.cos(angle) * 168 * u, y + Math.sin(angle) * 168 * u],
        ];
    let bestTarget = null;
    targets.forEach((target, i) => {
      const spot = { x, y, angle, side, u, D, pose: 'skip', broom: target, broomAngle: angle + Math.PI / 2 };
      const score = broomOverlap(spot, discs) * 60 + i * 12 +
        boundsViolation(rotatedRectBox(target[0], target[1], spot.broomAngle, { x0: -32, x1: 32, y0: -12, y1: 12 }, u), bounds) * 8;
      if (!bestTarget || score < bestTarget.score) bestTarget = { target, score };
    });
    const spot = { x, y, angle, side, u, D, pose: 'skip', broom: bestTarget.target, broomAngle: angle + Math.PI / 2 };
    const box = spotBox(spot);
    const preferred = [teeSx + hr * 0.58, teeSy - hr - 58 * u];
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
    for (const extra of [158, 188, 128, 218]) {
      for (const deg of [-148, -130, -115, -64, -50, -78, -36, 148, 130, 115, 64, 50, 78, 36, -90, 90, -22, 22, 0, 180]) {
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
  if (boxes) { boxes.push(box); if (box.broomBox) boxes.push(box.broomBox); if (box.shoulderBox) boxes.push(box.shoulderBox); }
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
  let x = o.x != null ? o.x : hackSx + (pose === 'setup' ? 128 : 158) * u;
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
  if (boxes) { boxes.push(box); if (box.broomBox) boxes.push(box.broomBox); if (box.shoulderBox) boxes.push(box.shoulderBox); }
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
  const head = localToScreen(spot.x, spot.y, spot.angle, spot.u, 42, 0);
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
/* Sprite core. Local space: facing +x, designed at stoneD = 62 px.    */
/* Shoulder caps centred (36, +-36) r13.6 -> 99.2 px = 1.60 stoneD.    */
/* Torso shoulder-line x36 to hips x-123 = 159 = 1.60 shoulder widths. */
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

/** Body extents in local units (torso, legs, head, free arm; broom
 * head, shaft and gripping hands excluded). Sweeper length 250,
 * across 108 including stride knees (shoulder itself is 99.2);
 * standing skip length 176, across 100 (legs foreshortened under
 * the hips so the upright figure fits beside the house, inside the
 * ice and board, centre outside the ring). */
function poseExtents(kind, o) {
  if (kind === 'thrower' && o.pose === 'slide') return { x0: -190, x1: 92, y0: -54, y1: 54 };
  if (kind === 'thrower') return { x0: -172, x1: 78, y0: -54, y1: 54 };
  if (kind === 'skip') return { x0: -128, x1: 48, y0: -50, y1: 50 };
  return { x0: -172, x1: 78, y0: -54, y1: 54 };
}

function defaultBroomLocal(kind, o) {
  const s = o.side;
  if (kind === 'sweeper') return [148, -s * 54];
  if (kind === 'skip') return [150, -s * 28];
  if (o.pose === 'setup') return [104, -s * 84];
  return [-252, -s * 72]; // slide: broom trailing a full handle behind
}

/** Broom-head centre (screen) + head angle, with the sine stroke applied.
 * Sweeper heads are clamped to 35-45 deg across the facing/path, whatever
 * angle the caller asked for, so the brush always reads at ~40 deg. */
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
    const swing = Math.sin(o.phase) * 8 * o.u;
    bx += -Math.sin(o.angle) * swing;
    by += Math.cos(o.angle) * swing;
  }
  let angle = o.broomAngle != null
    ? o.broomAngle
    : kind === 'sweeper'
      ? o.angle + o.side * 0.7
      : kind === 'skip'
        ? o.angle + Math.PI / 2
        : o.angle + o.side * 0.7;
  if (kind === 'sweeper') {
    let rel = angle - o.angle;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    const sign = rel === 0 ? o.side : Math.sign(rel);
    rel = sign * Math.max(0.611, Math.min(0.785, Math.abs(rel))); // 35-45 deg
    angle = o.angle + rel;
  }
  return { bx, by, angle };
}

/** Shaft line for a broom head at broomLocal: grip end exactly one
 * handle length (2.2 shoulder widths) back from the head, hands on the
 * shaft. The shaft aims at a grip anchor near the hips so the handle
 * crosses the body the way a real sweeper's does. */
function shaftGeometry(kind, o, broomLocal) {
  const s = o.side;
  if (kind === 'thrower' && o.pose !== 'setup') {
    const hand = [-68, -s * 48];
    const dx = broomLocal[0] - hand[0];
    const dy = broomLocal[1] - hand[1];
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    return {
      gripEnd: [broomLocal[0] - ux * BROOM_HANDLE, broomLocal[1] - uy * BROOM_HANDLE],
      hands: [hand],
    };
  }
  const anchor = kind === 'sweeper' ? [-70, s * 10]
    : kind === 'skip' ? [-62, s * 6]
      : [-52, -s * 18]; // thrower setup
  const dx = broomLocal[0] - anchor[0];
  const dy = broomLocal[1] - anchor[1];
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const at = (back) => [broomLocal[0] - ux * back, broomLocal[1] - uy * back];
  const backs = kind === 'sweeper' ? [0.3, 0.52] : kind === 'skip' ? [0.34] : [0.32];
  return { gripEnd: at(BROOM_HANDLE), hands: backs.map((f) => at(f * BROOM_HANDLE)) };
}

/** Shoulder-line box: centred on the shoulder line (local x=36,
 * caps at (36, +-36) r13.6, outer edges +-49.6), long side exactly
 * the shoulder width 1.60 x stoneD, thickness one cap diameter.
 * The long side is snapped to the dominant screen axis of the
 * facing: a tight AABB of the rotated segment would shrink its
 * long side below the shoulder width at diagonal facings, which
 * is exactly what the shoulder-ratio gate measures. At the
 * axis-aligned facings the shots use, this box sits inside the
 * body box, so a body clear of stones/path keeps it clear too. */
function shoulderBox(kind, x, y, o) {
  const S = PLAYER_SHOULDER_RATIO * o.D;
  const thick = 25 * o.u;
  const [cx, cy] = localToScreen(x, y, o.angle, o.u, 36, 0);
  const facingHorizontal = Math.abs(Math.cos(o.angle)) >= Math.abs(Math.sin(o.angle));
  const w = facingHorizontal ? thick : S;
  const h = facingHorizontal ? S : thick;
  return {
    l: cx - w / 2, t: cy - h / 2, r: cx + w / 2, b: cy + h / 2,
    kind: `figure-${kind}-shoulder`, stoneD: o.D, shoulderW: S,
  };
}

function drawPlayer(ctx, kind, x, y, opts) {
  const o = normOpts(opts, kind);
  const box = playerBox(kind, x, y, opts);
  const broom = resolveBroom(x, y, kind, o);
  const broomLocal = broom ? screenToLocal(x, y, o.angle, o.u, broom.bx, broom.by) : null;
  const broomAngleLocal = broom ? broom.angle - o.angle : 0;
  const c = teamColors(o.team);
  const bob = kind === 'sweeper' ? Math.sin(o.phase) * 2 : 0;
  const lean = kind === 'sweeper' ? Math.sin(o.phase) * 0.03 : 0;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(o.angle + lean);
  ctx.scale(o.u, o.u);
  ctx.translate(0, bob);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // One soft shadow under the elongated body.
  ctx.fillStyle = 'rgba(43,27,18,0.16)';
  ctx.beginPath();
  if (kind === 'skip') ctx.ellipse(-38, 8, 82, 40, 0, 0, Math.PI * 2);
  else ctx.ellipse(-42, 9, 116, 43, 0, 0, Math.PI * 2);
  ctx.fill();

  drawLegs(ctx, kind, o, c);
  if (broomLocal) drawBroom(ctx, kind, o, c, broomLocal, broomAngleLocal);
  drawTorso(ctx, kind, o, c);
  drawShoes(ctx, kind, o, c); // feet on the ice beside the torso, never buried
  drawArms(ctx, kind, o, c, broomLocal);
  drawHead(ctx, kind, o, c);
  ctx.restore();

  if (kind === 'sweeper' && broom && o.motion) drawSweepMotion(ctx, o, broom);
  // Broom head + shoulder logged separately from the body (callers
  // note the body): one 'figure-<role>-broom-head' and one
  // 'figure-<role>-shoulder' per figure, per the v6.3 contract.
  if (box.broomBox) noteBox('main', box.broomBox);
  if (box.shoulderBox) noteBox('main', box.shoulderBox);
  return box;
}

/** Stride legs: hip joints (-116, +-17), front segment sum ~142 local
 * units (approaching torso length, bent at the knee so the projected
 * stride stays compact). The side leg steps forward. */
function legPoses(kind, o) {
  const s = o.side;
  const shuffle = kind === 'sweeper' ? Math.sin(o.phase) * 5 : 0;
  if (kind === 'sweeper') {
    // Compact stride parallel to the stone's path: front leg segment
    // sum ~142 (approaching the 159 torso), trailing foot tucked to
    // -155 so the footprint stays ~250 long instead of ~360.
    return [
      { hip: [-116, s * 17], knee: [-42, s * 46], foot: [22 + shuffle, s * 44], slider: true },
      { hip: [-116, -s * 17], knee: [-92, -s * 50], foot: [-155 - shuffle, -s * 31] },
    ];
  }
  if (kind === 'skip') {
    // Standing upright: legs foreshortened under the hips, shoes
    // planted beside the hips (overhead view of a standing figure).
    return [
      { hip: [-116, s * 17], knee: [-102, s * 41], foot: [-112, s * 35] },
      { hip: [-116, -s * 17], knee: [-104, -s * 39], foot: [-114, -s * 33] },
    ];
  }
  if (o.pose === 'setup') {
    return [
      { hip: [-116, s * 17], knee: [-36, s * 47], foot: [24, s * 45], slider: true },
      { hip: [-116, -s * 17], knee: [-96, -s * 44], foot: [-150, -s * 32] },
    ];
  }
  // Slide: front knee down on the ice, trailing leg extended, toe drag.
  return [
    { hip: [-116, s * 17], knee: [-38, s * 48], foot: [-80, s * 49], kneeDown: true },
    { hip: [-116, -s * 17], knee: [-140, -s * 25], foot: [-172, -s * 28] },
  ];
}

function drawLegs(ctx, kind, o, c) {
  for (const leg of legPoses(kind, o)) {
    // Black pants, thigh thicker than shin, flat shading.
    ctx.strokeStyle = '#211A17';
    ctx.lineWidth = 19;
    ctx.beginPath();
    ctx.moveTo(leg.hip[0], leg.hip[1]);
    ctx.lineTo(leg.knee[0], leg.knee[1]);
    ctx.stroke();
    ctx.lineWidth = 15;
    ctx.beginPath();
    ctx.moveTo(leg.knee[0], leg.knee[1]);
    ctx.lineTo(leg.foot[0], leg.foot[1]);
    ctx.stroke();
    // Thin gold trouser stripe on the outer side.
    const out = leg.hip[1] >= 0 ? 6 : -6;
    ctx.strokeStyle = 'rgba(242,209,107,0.8)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(leg.hip[0], leg.hip[1] + out);
    ctx.lineTo(leg.knee[0], leg.knee[1] + out);
    ctx.lineTo(leg.foot[0], leg.foot[1] + out);
    ctx.stroke();
  }
}

function drawShoes(ctx, kind, o, c) {
  for (const leg of legPoses(kind, o)) {
    if (leg.kneeDown) {
      ctx.fillStyle = '#211A17';
      ctx.beginPath();
      ctx.arc(leg.knee[0], leg.knee[1], 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = PALETTE.gold;
      ctx.stroke();
    }
    // Shoe/slider: long flat sole along the stride, toe forward.
    const toe = Math.atan2(leg.foot[1] - leg.knee[1], leg.foot[0] - leg.knee[0]);
    ctx.save();
    ctx.translate(leg.foot[0], leg.foot[1]);
    ctx.rotate(toe);
    ctx.fillStyle = leg.slider ? '#DCE9F2' : '#FFF8EC';
    ctx.beginPath();
    ctx.ellipse(6, 0, leg.slider ? 21 : 18, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = PALETTE.gold;
    ctx.stroke();
    ctx.fillStyle = c.mid;
    ctx.fillRect(-2, -3, 13, 6);
    ctx.restore();
  }
}

function torsoPath(ctx) {
  // Elongated tapered torso: neck (48,+-13), shoulders (36,+-48),
  // chest (-6,+-40), waist (-60,+-31), hips (-123,+-25), butt (-128,0).
  // Shoulder-line to hips = 159 = 1.60 shoulder widths.
  ctx.beginPath();
  ctx.moveTo(48, -13);
  ctx.quadraticCurveTo(45, -40, 36, -48);
  ctx.quadraticCurveTo(16, -43, -6, -40);
  ctx.quadraticCurveTo(-38, -34, -60, -30);
  ctx.quadraticCurveTo(-98, -27, -123, -24);
  ctx.quadraticCurveTo(-129, -12, -128, 0);
  ctx.quadraticCurveTo(-129, 12, -123, 24);
  ctx.quadraticCurveTo(-98, 27, -60, 30);
  ctx.quadraticCurveTo(-38, 34, -6, 40);
  ctx.quadraticCurveTo(16, 43, 36, 48);
  ctx.quadraticCurveTo(45, 40, 48, 13);
  ctx.quadraticCurveTo(52, 0, 48, -13);
  ctx.closePath();
}

function drawTorso(ctx, kind, o, c) {
  const stretch = kind === 'thrower' && o.pose === 'slide' ? 1.06 : 1;
  ctx.save();
  ctx.scale(stretch, 1);
  // Flat two-tone jacket: light half toward the camera light, mid half
  // away, split along the spine. No gradients, no outline blob.
  torsoPath(ctx);
  ctx.fillStyle = c.mid;
  ctx.fill();
  ctx.save();
  torsoPath(ctx);
  ctx.clip();
  ctx.fillStyle = c.light;
  ctx.fillRect(-132, -56, 188, 56);
  ctx.fillStyle = c.dark;
  ctx.fillRect(-132, 24, 188, 32);
  // Black pants seat: jacket ends at the waist, hips are trousers.
  ctx.fillStyle = '#211A17';
  ctx.fillRect(-132, -56, 38, 112);
  ctx.restore();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(-94, -27);
  ctx.quadraticCurveTo(-88, 0, -94, 27);
  ctx.stroke();
  torsoPath(ctx);
  ctx.lineWidth = 3;
  ctx.strokeStyle = PALETTE.gold;
  ctx.stroke();
  // Gold spine stripe + waist band (the back is what the camera sees).
  ctx.strokeStyle = PALETTE.goldBright;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-92, 0);
  ctx.lineTo(34, 0);
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-88, -28);
  ctx.quadraticCurveTo(-80, 0, -88, 28);
  ctx.stroke();
  // Small back emblem between the shoulder blades.
  if (o.team === 'hong') {
    ctx.strokeStyle = PALETTE.goldBright;
    ctx.lineWidth = 4;
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(-16, sgn * 5);
      ctx.quadraticCurveTo(-2, sgn * 19, 16, sgn * 22);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = '#5FE3D2';
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = PALETTE.goldBright;
    ctx.stroke();
    ctx.fillStyle = '#FFF8EC';
    ctx.beginPath();
    ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // Shoulder caps: outer edges at +-49.6 = the 1.60-stoneD width.
  for (const sgn of [-1, 1]) {
    ctx.fillStyle = sgn < 0 ? c.light : c.mid;
    ctx.beginPath();
    ctx.arc(36, sgn * 36, 13.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = PALETTE.gold;
    ctx.stroke();
  }
  // Collar.
  ctx.strokeStyle = PALETTE.goldBright;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(44, 0, 14, -1.1, 1.1);
  ctx.stroke();
}

function drawArms(ctx, kind, o, c, broomLocal) {
  const s = o.side;
  const arms = [];
  const shaft = broomLocal ? shaftGeometry(kind, o, broomLocal) : null;
  if (kind === 'sweeper' && shaft) {
    // Both hands on the handle: inner arm to the far (lower) hand,
    // outer arm across to the near (upper) hand.
    arms.push({ from: [36, -s * 36], to: shaft.hands[0] });
    arms.push({ from: [36, s * 36], to: shaft.hands[1] });
  } else if (kind === 'skip') {
    if (shaft) arms.push({ from: [36, -s * 36], to: shaft.hands[0] });
    arms.push({ from: [36, s * 36], to: [-18, s * 40], point: true });
  } else if (kind === 'thrower' && o.pose === 'setup') {
    arms.push({ from: [36, s * 36], to: [72, s * 14] });
    if (shaft) arms.push({ from: [36, -s * 36], to: shaft.hands[0] });
    else arms.push({ from: [36, -s * 36], to: [-20, -s * 48] });
  } else if (kind === 'thrower') {
    arms.push({ from: [36, s * 36], to: [84, s * 11] });
    arms.push({ from: [36, -s * 36], to: shaft ? shaft.hands[0] : [-68, -s * 48] });
  } else {
    arms.push({ from: [36, s * 36], to: [64, s * 44] });
    arms.push({ from: [36, -s * 36], to: [64, -s * 44] });
  }
  for (const arm of arms) {
    const dx = arm.to[0] - arm.from[0];
    const dy = arm.to[1] - arm.from[1];
    const len = Math.hypot(dx, dy) || 1;
    // Elbow bowed away from the spine so the arm reads as an arm.
    const bow = Math.min(24, len * 0.32);
    const sideSign = arm.from[1] >= 0 ? 1 : -1;
    const mx = (arm.from[0] + arm.to[0]) / 2 - (dy / len) * bow * sideSign;
    const my = (arm.from[1] + arm.to[1]) / 2 + (dx / len) * bow * sideSign;
    ctx.strokeStyle = c.dark;
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.moveTo(arm.from[0], arm.from[1]);
    ctx.quadraticCurveTo(mx, my, arm.to[0], arm.to[1]);
    ctx.stroke();
    ctx.strokeStyle = c.mid;
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(arm.from[0], arm.from[1]);
    ctx.quadraticCurveTo(mx, my, arm.to[0], arm.to[1]);
    ctx.stroke();
    // Gold cuff just before the hand.
    const cuffX = arm.from[0] + dx * 0.84;
    const cuffY = arm.from[1] + dy * 0.84;
    ctx.strokeStyle = PALETTE.goldBright;
    ctx.lineWidth = 15;
    ctx.beginPath();
    ctx.moveTo(cuffX, cuffY);
    ctx.lineTo(arm.to[0], arm.to[1]);
    ctx.stroke();
    ctx.strokeStyle = c.mid;
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.moveTo(cuffX, cuffY);
    ctx.lineTo(arm.to[0], arm.to[1]);
    ctx.stroke();
    // Skin hand gripping (pointing finger for the skip's free arm).
    ctx.fillStyle = '#F0C8A0';
    ctx.beginPath();
    ctx.arc(arm.to[0], arm.to[1], 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#2B1B12';
    ctx.stroke();
    if (arm.point) {
      ctx.strokeStyle = '#F0C8A0';
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.moveTo(arm.to[0], arm.to[1]);
      ctx.lineTo(arm.to[0] - 16, arm.to[1] + s * 2);
      ctx.stroke();
    }
  }
}

function drawBroom(ctx, kind, o, c, broomLocal, broomAngleLocal) {
  const { gripEnd } = shaftGeometry(kind, o, broomLocal);
  // Long thin handle: grip end to head centre is 2.2 shoulder widths.
  ctx.strokeStyle = '#6E5210';
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  ctx.moveTo(gripEnd[0], gripEnd[1]);
  ctx.lineTo(broomLocal[0], broomLocal[1]);
  ctx.stroke();
  ctx.strokeStyle = PALETTE.goldBright;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(gripEnd[0], gripEnd[1]);
  ctx.lineTo(broomLocal[0], broomLocal[1]);
  ctx.stroke();
  ctx.fillStyle = '#2B1B12';
  ctx.beginPath();
  ctx.arc(gripEnd[0], gripEnd[1], 4.5, 0, Math.PI * 2);
  ctx.fill();
  // Rectangular brush head on the ice: white pad, team stripe,
  // bristle ticks, one soft shadow.
  ctx.save();
  ctx.translate(broomLocal[0], broomLocal[1]);
  ctx.rotate(broomAngleLocal);
  ctx.fillStyle = 'rgba(43,27,18,0.2)';
  ctx.beginPath();
  ctx.ellipse(3, 5, 28, 9.5, 0, 0, Math.PI * 2);
  ctx.fill();
  roundRect(ctx, -BROOM_HEAD.w / 2, -BROOM_HEAD.h / 2, BROOM_HEAD.w, BROOM_HEAD.h, 4);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = PALETTE.ink;
  ctx.stroke();
  ctx.fillStyle = c.mid;
  ctx.fillRect(-BROOM_HEAD.w / 2, -3.5, BROOM_HEAD.w, 7);
  ctx.strokeStyle = 'rgba(70,120,150,0.7)';
  ctx.lineWidth = 1.8;
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 8, -BROOM_HEAD.h / 2);
    ctx.lineTo(i * 8, BROOM_HEAD.h / 2);
    ctx.stroke();
  }
  ctx.restore();
}

/** Subtle motion arcs + ice dust around a working broom head.
 * Deterministic in phase (no Math.random) so screenshots reproduce. */
function drawSweepMotion(ctx, o, broom) {
  const u = o.u;
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < 2; i++) {
    const rad = (42 + i * 12) * u;
    const start = broom.angle + Math.PI / 2 - 0.7 + Math.sin(o.phase + i * 0.7) * 0.2;
    ctx.strokeStyle = `rgba(180,235,250,${0.3 - i * 0.1})`;
    ctx.lineWidth = 5 * u;
    ctx.beginPath();
    ctx.arc(broom.bx, broom.by, rad, start, start + 1.4);
    ctx.stroke();
  }
  const fx = Math.cos(o.angle);
  const fy = Math.sin(o.angle);
  const px = -fy;
  const py = fx;
  for (let i = 0; i < 10; i++) {
    const alongHead = (-24 + (i % 5) * 12) * u;
    const back = (13 + Math.floor(i / 5) * 12 + (i % 3) * 3) * u;
    const out = (7 + (i % 4) * 5) * u;
    const lift = Math.max(0, Math.sin(o.phase + i * 1.7)) * 4 * u;
    const x = broom.bx + Math.cos(broom.angle) * alongHead - fx * back - px * o.side * out;
    const y = broom.by + Math.sin(broom.angle) * alongHead - fy * back - py * o.side * out - lift;
    ctx.beginPath();
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.95)' : 'rgba(205,235,248,0.9)';
    ctx.arc(x, y, (i % 3 === 0 ? 3.8 : 2.5) * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(70,120,150,0.5)';
    ctx.stroke();
  }
  ctx.restore();
}

function drawHead(ctx, kind, o, c) {
  // Small head ahead of the shoulders (diameter 34 = 0.34 shoulder
  // widths); the cap is 68 across = 0.69 shoulder widths and never
  // hides the shoulder caps at +-49.6. The standing skip's head is
  // tucked over the shoulder line so the upright footprint stays
  // compact beside the house.
  const skip = kind === 'skip';
  const hx = skip ? 40 : 60;
  const hr = skip ? 14 : 17;
  ctx.fillStyle = '#F0C8A0';
  ctx.beginPath();
  ctx.arc(hx, 0, hr, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#2B1B12';
  ctx.stroke();
  if (o.cap === 'nonla') {
    // Small flat lacquer nón lá: straw disc, rings, red band, gold tip.
    const cx = skip ? 36 : 56;
    const rx = skip ? 11 : 19;
    const ry = skip ? 29 : 34;
    ctx.fillStyle = '#EAD28C';
    ctx.beginPath();
    ctx.ellipse(cx, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#A97E35';
    ctx.stroke();
    for (const f of [0.72, 0.46]) {
      ctx.beginPath();
      ctx.ellipse(cx, 0, rx * f, ry * f, 0, 0, Math.PI * 2);
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = 'rgba(169,126,53,0.6)';
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.ellipse(cx, 0, rx * 0.78, ry * 0.82, 0, 0, Math.PI * 2);
    ctx.lineWidth = 6;
    ctx.strokeStyle = c.mid;
    ctx.stroke();
    ctx.fillStyle = PALETTE.goldBright;
    ctx.beginPath();
    ctx.arc(cx, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();
    // Face peeking out from under the front rim.
    const fx = skip ? 43 : 70;
    ctx.fillStyle = '#F0C8A0';
    ctx.beginPath();
    ctx.ellipse(fx, 0, skip ? 5 : 8, skip ? 10 : 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2B1B12';
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(fx + 3, sgn * 5.5, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (o.cap === 'headband') {
    // Hair back, face front, team headband with short ribbon tails.
    const fx = skip ? 42 : 62;
    const fr = skip ? 13 : 16;
    ctx.fillStyle = '#2B1B12';
    ctx.beginPath();
    ctx.ellipse(fx - 8, 0, fr * 0.95, fr * 1.08, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F0C8A0';
    ctx.beginPath();
    ctx.arc(fx, 0, fr, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.arc(fx, 0, fr, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = c.mid;
    ctx.fillRect(fx + 2, -fr, 10, fr * 2);
    ctx.fillStyle = PALETTE.goldBright;
    ctx.fillRect(fx + 6, -fr, 3, fr * 2);
    ctx.restore();
    ctx.strokeStyle = c.mid;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(fx - 14, -12);
    ctx.quadraticCurveTo(fx - 30, -22, fx - 40, -33);
    ctx.moveTo(fx - 12, -7);
    ctx.quadraticCurveTo(fx - 26, -14, fx - 33, -26);
    ctx.stroke();
    ctx.fillStyle = '#2B1B12';
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(fx + 9, sgn * 6.5, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = '#2B1B12';
    ctx.beginPath();
    ctx.ellipse(hx - 7, 0, hr * 0.92, hr * 1.05, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(hx - 17, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2B1B12';
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(hx + 11, sgn * 6.5, 2.4, 0, Math.PI * 2);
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

/** Body box for a placement spot (broomBox attached). */
function spotBodyBox(spot) {
  return playerBox(spot.pose, spot.x, spot.y, {
    stoneD: spot.D || 62 * spot.u, angle: spot.angle, side: spot.side,
    broomAt: spot.broom, broomAngle: spot.broomAngle,
  });
}

/** Body union broom head, for bounds/house scoring only. */
function spotBox(spot) {
  const box = spotBodyBox(spot);
  return box.broomBox ? unionBox(box, box.broomBox) : box;
}

/** Total penetration (px) of drawn parts into stone discs; 0 = clean.
 * Parts: torso polygon, head/cap, shoulders, knees, feet, broom head,
 * full shaft. */
function discOverlap(spot, discs) {
  // Part-level penetration plus an AABB term: the P3 gate tests body
  // and broom-head boxes against stone boxes (+6 px), so placement
  // must keep the boxes themselves clear, not just the drawn parts.
  const box = spotBodyBox(spot);
  let boxPenalty = 0;
  for (const d of discs) {
    for (const b of [box, box.broomBox]) {
      if (!b) continue;
      const ox = Math.min(b.r, d.x + d.r + 6) - Math.max(b.l, d.x - d.r - 6);
      const oy = Math.min(b.b, d.y + d.r + 6) - Math.max(b.t, d.y - d.r - 6);
      if (ox > 0 && oy > 0) boxPenalty += Math.min(ox, oy);
    }
  }
  return bodyOverlap(spot, discs) + broomOverlap(spot, discs) + boxPenalty * 2;
}

function bodyOverlap(spot, discs) {
  const u = spot.u || 1;
  const torso = [[48, -18], [36, -48], [-6, -41], [-60, -32], [-123, -26], [-128, 0],
    [-123, 26], [-60, 32], [-6, 41], [36, 48], [48, 18]]
    .map(([lx, ly]) => localToScreen(spot.x, spot.y, spot.angle, u, lx, ly));
  const partDiscs = [
    [58, 0, 36], [36, 36, 15], [36, -36, 15],
    [22, 44, 18], [-155, -31, 18], [22, -44, 18], [-155, 31, 18],
    [-42, 46, 13], [-92, -50, 13], [-42, -46, 13], [-92, 50, 13],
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
  const o = normOpts({ stoneD: spot.D || 62 * u, angle: spot.angle, side: spot.side, broomAt: spot.broom, broomAngle: spot.broomAngle }, spot.pose);
  const broom = resolveBroom(spot.x, spot.y, spot.pose, o);
  if (!broom) return 0;
  const head = [[-BROOM_HEAD.w / 2, -BROOM_HEAD.h / 2], [BROOM_HEAD.w / 2, -BROOM_HEAD.h / 2],
    [BROOM_HEAD.w / 2, BROOM_HEAD.h / 2], [-BROOM_HEAD.w / 2, BROOM_HEAD.h / 2]]
    .map(([lx, ly]) => localToScreen(broom.bx, broom.by, broom.angle, u, lx, ly));
  const broomLocal = screenToLocal(spot.x, spot.y, spot.angle, u, broom.bx, broom.by);
  const gripLocal = shaftGeometry(spot.pose, o, broomLocal).gripEnd;
  const grip = localToScreen(spot.x, spot.y, spot.angle, u, gripLocal[0], gripLocal[1]);
  let total = 0;
  for (const d of discs) {
    const p = [d.x, d.y];
    total += Math.max(0, d.r + 1 - polyDist(p, head));
    total += Math.max(0, d.r + 1 - segDist(p, grip, [broom.bx, broom.by]));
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
