/** Slim overhead lacquer curlers (v6.6), drawn in canvas only,
 * matching the approved reference sprite proportions: bun head,
 * long tapered red/jade jacket (torso TALLER than wide, sloped
 * shoulders, narrow waist, slightly flared hem) with a gold collar
 * arc and 3 gold swirl curls, gold hem, slim legs with a visible
 * gap peeking under the jacket. No image assets, ever.
 *
 * SIZE RULE: S = shoulder width = 1.60 x stone diameter D (cover:
 * 99.2 px for 62 px stones). Local sprite space faces +x and is
 * designed at stoneD = 62 px, so 1 local unit = 1 cover px and every
 * other screen scales by u = stoneD / 62. The anchor (x, y) is the
 * centre of the jacket back. Proportions (S = 99.2):
 *   jacket width S at the shoulders (tips x = +0.28 S), waist
 *     0.75 S at x = -0.30 S, hem flared to 0.82 S at x = -0.65 S,
 *     torso length front (+0.50 S) to hem = 1.15 S
 *   head r 0.20 S centred x = +0.34 S, bun r 0.07 S, no face
 *   total body length head top to shoe tips ~1.31 S (never flat)
 *   arm sleeves 0.13 S wide, hands r 0.055 S
 *   sweeper broom handle diagonal, brush 0.5 S x 0.2 S on the ice
 *     ahead of the stone, oscillating with phase; the grip tail
 *     ends 0.32 S past the far hand (v6.6: the old fixed 2.2 S
 *     handle shot a long stray tail down-left past the lower
 *     cover sweeper whenever the brush sat close to the body)
 *   legs 0.22 S wide each with a ~0.10 S gap, small shoes;
 *     thrower trailing shoe tip <= 0.68 S behind the anchor
 *     (spec C5: <= 0.7 S)
 *   skip pointing arm points screen-LEFT (toward the hack) by
 *     default, or screen-DOWN with opts.pointDir = 'down'; it never
 *     points right/up over a board or panel (spec C4)
 *   thrower NEVER has a broom (spec C5), whatever opts.broom says;
 *     the front hand sits on the stone handle: opts.stoneAt (alias
 *     stoneHandleAt) = [x, y] absolute stone-handle centre puts the
 *     front hand exactly there, otherwise it reaches 0.84 S ahead
 *
 * BOX CONTRACT (spec C2/C3/D): draw* and playerBox return the BODY
 * box { l, t, r, b, kind: 'figure-<role>', stoneD, shoulderW,
 * torsoLength, waist, ... }. Every figure box (body, part boxes,
 * broom head, shoulder line) carries the v6.6 measurement fields
 * stoneD (D), shoulderW (S = 1.6 D), torsoLength (1.15 S) and
 * waist (0.75 S) in screen px, so the layout sidecar gates can
 * check S/D, torsoLength/S >= 1.0 and waist/S <= 0.8 from the
 * recorded boxes (layout-log noteBox must preserve torsoLength /
 * waist alongside shoulderW / stoneD for them to reach the
 * sidecar; the fields are set here on every noted box).
 * The body box is the snapped head-to-shoe measurement box (long
 * side = body length); it is NOT a tight pixel AABB at diagonal
 * facings. The tight, gateable pixel coverage is box.partBoxes:
 *   'figure-<role>-torso'        3 slabs along the jacket
 *   'figure-<role>-head'         1 (hair disc incl. bun)
 *   'figure-<role>-leg'          2 (capsule + shoe each)
 *   'figure-<role>-arm'          segment boxes along each arm curve
 *                                (3-6 per arm, incl. shoulder cap)
 *   'figure-<role>-hand'         2 (incl. pointing finger / flat hand)
 *   'figure-<role>-broom-handle' segment boxes covering the WHOLE
 *                                handle, grip end to brush centre
 *                                (sweeper/skip only; thrower: none)
 *   'figure-<role>-broom-head'   1 (brush + bristles; = box.broomBox)
 * Every part box is a tight AABB of the drawn pixels it covers
 * (stroke widths included), so gates can test partBoxes directly
 * against stone boxes + 6 px, the visible-ice rect and board/panel
 * rects. Segment boxes carry from/to (screen endpoints), part and
 * index fields in the returned objects; layout-log keeps l/t/r/b,
 * kind, stoneD and shoulderW in the sidecar. draw* noteBox every
 * partBox plus box.shoulderBox ('figure-<role>-shoulder', long
 * side = S) themselves; callers note the body box. Aliases on the
 * returned box: armBoxes, handBoxes, handleBoxes (=
 * broomHandleBoxes = broomHandleSegments), torsoBoxes, legBoxes,
 * headBox, gateBoxes (= [body, ...partBoxes]), frontHand /
 * stoneHandle (thrower hand point or null), pointingHand /
 * pointDir (skip), trailingLegTip (thrower). Convenience exports
 * playerPartBoxes / playerArmBoxes / playerHandBoxes /
 * playerBroomHandleBoxes return the same arrays without drawing.
 * Sprite API:
 *   drawSweeper(ctx, x, y, opts)      both hands on the shaft
 *   drawSkip(ctx, x, y, opts)         broom planted, free arm points
 *                                     left (default) or down
 *   drawThrower(ctx, x, y, opts)      low slide, NO broom, front
 *                                     hand on the stone handle
 *   drawSkipPortrait(ctx, x, y, opts) big bust for cup cards
 *   playerBox(kind, x, y, opts)       same boxes without drawing
 * opts: { team: 'hong'|'bach', stoneD (px; or scale = multiplier on
 * a 62 px stone), angle (facing, rad, 0 = toward house), phase
 * (sweep animation), side (+1/-1), broomAt: [x, y] absolute
 * broom-head centre (skip alias: target), broomAngle, broom: false
 * to omit (sweeper/skip), pointDir: 'left'|'down' (skip),
 * stoneAt / stoneHandleAt: [x, y] (thrower), cap (portrait),
 * width (portrait) }.
 * Hong Hac: red lacquer #B3122A jacket + gold #E7B53C.
 * Bach Ngoc: jade #1E8E7E jacket + gold. Black pants both.
 *
 * Scene painters (existing signatures kept): paintSweepers,
 * paintSkip (draws the HURRY HARD! speech bubble from the skip),
 * paintThrower, reserveSweepers, paintAimLine, paintCrowd.
 */

import { PALETTE, SHEET } from './config.js';
import { noteBox, noteLabel, notePath } from './layout-log.js';
import { drawnRadius, fullPoly, paintGhost } from './render-stones.js';
import { SANS, labelWidth, roundRect, text } from './theme.js';

export const PLAYER_SHOULDER_RATIO = 1.60; // S = 1.6 x stone diameter (v6.6 slim)
export const PLAYER_TORSO_RATIO = 1.15; // torso length / shoulder width (v6.6: taller than wide)
export const PLAYER_BROOM_RATIO = 1.45; // max handle length (brush to grip tail) / S
export const PLAYER_CAP_RATIO = 0.40; // head diameter / shoulder width
export const PLAYER_BODY_RATIO = 1.31; // head top to shoe tips / S
export const PLAYER_JACKET_CORNER_RATIO = 0.25; // jacket hem corner radius / S
export const PLAYER_JACKET_WAIST_RATIO = 0.75; // jacket waist width / shoulder width (v6.6)
export const PLAYER_THROWER_TRAILING_RATIO = 0.68; // trailing shoe tip behind anchor / S (spec C5: <= 0.7)
const SHOULDER_W = PLAYER_SHOULDER_RATIO * 62; // 99.2 local units
const BROOM_HANDLE = PLAYER_BROOM_RATIO * SHOULDER_W; // 143.8 local units, grip tail capped
const BROOM_HEAD = { w: 0.5 * SHOULDER_W, h: 0.2 * SHOULDER_W }; // brush head

/** v6.6 measurement fields (screen px) stamped on every figure box:
 * shoulder S, stone D, torso length 1.15 S, waist 0.75 S. */
function figureMetrics(D) {
  const S = PLAYER_SHOULDER_RATIO * D;
  return {
    stoneD: D,
    shoulderW: S,
    torsoLength: PLAYER_TORSO_RATIO * S,
    waist: PLAYER_JACKET_WAIST_RATIO * S,
  };
}

/** Sweeper beside the stone: compact overhead figure, both hands on
 * the diagonal shaft, brush working the ice ahead of the stone. */
export function drawSweeper(ctx, x, y, opts) {
  return drawPlayer(ctx, 'sweeper', x, y, opts);
}

/** Skip behind/beside the house, broom head planted on the target,
 * free arm pointing screen-left (default) or screen-down. */
export function drawSkip(ctx, x, y, opts) {
  return drawPlayer(ctx, 'skip', x, y, opts);
}

/** Thrower in the low slide (aim shot only): arm extended forward
 * holding the stone, other hand on the ice, short trailing leg. */
export function drawThrower(ctx, x, y, opts) {
  return drawPlayer(ctx, 'thrower', x, y, opts);
}

/** Big readable bust for cup portrait cards: halo disc, jacket, cap or
 * headband, broom across the corner. opts.width sets the card width. */
export function drawSkipPortrait(ctx, x, y, opts) {
  const o = normOpts(opts, 'portrait');
  const w = o.width;
  const h = w * 1.12;
  const box = playerBox('portrait', x, y, opts);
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
    ctx.translate(w * 0.30, h * 0.06);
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

/** Boxes a sprite will occupy, without drawing (layout gates,
 * reserving). Returns the snapped body measurement box with the
 * tight gateable partBoxes attached (see the box contract in the
 * file header): torso slabs, head, legs, arm segment boxes, hand
 * boxes and whole-handle segment boxes plus the broom head, so
 * stone + 6 px / visible-ice / board checks cover every drawn
 * pixel. The thrower has no broom: broomBox is null and there are
 * no broom-handle/broom-head part boxes. Pure: records nothing. */
export function playerBox(kind, x, y, opts) {
  const o = normOpts(opts, kind);
  if (kind === 'portrait') {
    const w = o.width;
    const h = w * 1.12;
    const box = { l: x - w / 2, t: y - h / 2, r: x + w / 2, b: y + h / 2, kind: 'figure-portrait', stoneD: o.D, shoulderW: w * 0.86 };
    box.body = { ...box };
    box.broomBox = null;
    box.shoulderBox = null;
    box.broomHead = null;
    box.armBoxes = [];
    box.handBoxes = [];
    box.handleBoxes = [];
    box.broomHandleBoxes = box.handleBoxes;
    box.broomHandleSegments = box.handleBoxes;
    box.torsoBoxes = [];
    box.legBoxes = [];
    box.headBox = null;
    box.partBoxes = [{ ...box }];
    box.gateBoxes = box.partBoxes;
    box.frontHand = null;
    box.stoneHandle = null;
    box.pointingHand = null;
    box.pointDir = null;
    box.trailingLegTip = null;
    return box;
  }
  const ext = poseExtents(kind, o);
  // Snap the footprint AABB to the dominant facing axis (like
  // shoulderBox): a tight rotated AABB would inflate the long side
  // past the body length at diagonal facings, which is exactly what
  // the body-length gate measures. Long side = head-to-shoe length,
  // short side = across-shoulders width. Tight pixel coverage for
  // the stone/ice/board gates lives in partBoxes below.
  const lenPx = (ext.x1 - ext.x0) * o.u;
  const widPx = (ext.y1 - ext.y0) * o.u;
  const [bcx, bcy] = localToScreen(x, y, o.angle, o.u, (ext.x0 + ext.x1) / 2, 0);
  const horiz = Math.abs(Math.cos(o.angle)) >= Math.abs(Math.sin(o.angle));
  let box = horiz
    ? { l: bcx - lenPx / 2, t: bcy - widPx / 2, r: bcx + lenPx / 2, b: bcy + widPx / 2 }
    : { l: bcx - widPx / 2, t: bcy - lenPx / 2, r: bcx + widPx / 2, b: bcy + lenPx / 2 };
  const broom = resolveBroom(x, y, kind, o);
  let broomBox = null;
  let broomHead = null;
  if (broom) {
    // Brush rect plus bristle fringe (0.055 S past both long edges),
    // gold stroke and the offset head shadow: extents in local units.
    broomBox = rotatedRectBox(broom.bx, broom.by, broom.angle,
      { x0: -0.27 * SW, x1: 0.30 * SW, y0: -0.17 * SW, y1: 0.17 * SW }, o.u);
    broomBox.kind = `figure-${kind}-broom-head`;
    broomBox.part = 'broom-head';
    Object.assign(broomBox, figureMetrics(o.D));
    broomHead = { x: broom.bx, y: broom.by, angle: broom.angle };
  }
  box = padBox(box, 1 * o.u);
  box.kind = `figure-${kind}`;
  Object.assign(box, figureMetrics(o.D));
  box.body = { l: box.l, t: box.t, r: box.r, b: box.b, kind: box.kind, ...figureMetrics(o.D) };
  box.broomBox = broomBox;
  box.shoulderBox = shoulderBox(kind, x, y, o);
  box.broomHead = broomHead;
  const parts = partBoxesFor(kind, x, y, o, broom, broomBox);
  box.torsoBoxes = parts.torsoBoxes;
  box.headBox = parts.headBox;
  box.legBoxes = parts.legBoxes;
  box.armBoxes = parts.armBoxes;
  box.handBoxes = parts.handBoxes;
  box.handleBoxes = parts.handleBoxes;
  box.broomHandleBoxes = parts.handleBoxes;
  box.broomHandleSegments = parts.handleBoxes;
  box.partBoxes = parts.partBoxes;
  box.gateBoxes = [box.body, ...parts.partBoxes];
  box.frontHand = parts.frontHand;
  box.stoneHandle = parts.frontHand;
  box.pointingHand = parts.pointingHand;
  box.pointDir = kind === 'skip' ? skipPointDir(o) : null;
  box.trailingLegTip = parts.trailingLegTip;
  return box;
}

/** Tight gateable part boxes only (torso/head/legs/arm segments/
 * hands/whole-handle segments/broom head), without drawing. */
export function playerPartBoxes(kind, x, y, opts) {
  return playerBox(kind, x, y, opts).partBoxes;
}

/** Arm segment boxes only (kind 'figure-<role>-arm'). */
export function playerArmBoxes(kind, x, y, opts) {
  return playerBox(kind, x, y, opts).armBoxes;
}

/** Hand boxes only (kind 'figure-<role>-hand', finger included). */
export function playerHandBoxes(kind, x, y, opts) {
  return playerBox(kind, x, y, opts).handBoxes;
}

/** Whole broom-handle segment boxes only (kind
 * 'figure-<role>-broom-handle', grip end to brush centre;
 * empty for the thrower, who never has a broom). */
export function playerBroomHandleBoxes(kind, x, y, opts) {
  return playerBox(kind, x, y, opts).handleBoxes;
}

/** Both sweepers bracket the moving stone, bodies outside a corridor
 * of +-1.2 stone diameters around the path (body half-width is 52
 * local units, so the back centre sits >= 126 local units off the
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
  // capped handle) and the shaft may not cross a stone disc.
  const phaseBase = opts && opts.phase != null ? opts.phase : state.broomPhase || 0;
  const pick = (sign, phase) => {
    let best = null;
    for (const along of [-120, -142, -100, -164, -82]) {
      for (const off of [150, 162, 142, 176, 192]) {
        const x = sx + (ax * along + px * off * sign) * u;
        const y = sy + (ay * along + py * off * sign) * u;
        for (const balong of [64, 54, 76, 44]) {
          for (const blat of [30, 40, 22, 48]) {
            const broom = [sx + (ax * balong + px * blat * sign) * u, sy + (ay * balong + py * blat * sign) * u];
            const spot = { x, y, angle, side: sign, u, D, pose: 'sweeper', broom, broomAngle: angle + sign * 0.7, phase };
            const broomLocal = screenToLocal(x, y, angle, u, broom[0], broom[1]);
            const reach = Math.hypot(broomLocal[0] - 30, broomLocal[1] + sign * 42);
            const box = spotBox(spot);
            const score =
              discOverlap(spot, discs) * 60 +
              boundsViolation(box, bounds) * 14 +
              houseCornerPenalty(box, hx, hy, hr) * 24 +
              Math.max(0, reach - 238) * 5 +
              Math.max(0, 133 - reach) * 2 +
              Math.hypot(along + 122, off - 152) * 0.5 +
              Math.hypot(balong - 62, blat - 32) * 0.45;
            if (!best || score < best.score) best = { spot, score };
          }
        }
      }
    }
    return best.spot;
  };
  return { upper: pick(-1, phaseBase), lower: pick(1, phaseBase + 1.2), sx, sy, r, D };
}

export function sweeperFigureBox(spot) {
  return spotBox(spot);
}

/** Reserve the sweeper body + every part box so labels/pills route
 * around the players. */
export function reserveSweepers(cam, state, boxes) {
  const spots = sweeperSpots(cam, state);
  if (!spots || !boxes) return;
  for (const spot of [spots.upper, spots.lower]) {
    const box = spotBodyBox(spot);
    boxes.push(box, ...box.partBoxes);
    if (box.shoulderBox) boxes.push(box.shoulderBox);
  }
}

/** Draw both sweepers. Returns [upperBodyBox, lowerBodyBox] (each with
 * .partBoxes attached; part boxes are noted by drawSweeper, body
 * boxes noted here). The shout lives on the skip (paintSkip). */
function spotPhase(spot, fallback) {
  return spot && spot.phase != null ? spot.phase : fallback;
}

export function paintSweepers(ctx, cam, state, boxes, opts) {
  const spots = (opts && opts.spots) || sweeperSpots(cam, state, opts);
  if (!spots) return null;
  const team = (opts && opts.team) || state.thrower || (state.delivery && state.delivery.team) || 'hong';
  const phase = opts && opts.phase != null ? opts.phase : state.broomPhase || 0;
  const out = [];
  for (const [spot, ph] of [[spots.upper, spotPhase(spots.upper, phase)], [spots.lower, spotPhase(spots.lower, phase + 1.2)]]) {
    const box = drawSweeper(ctx, spot.x, spot.y, {
      team, stoneD: spot.D, angle: spot.angle, side: spot.side, phase: ph,
      broomAt: spot.broom, broomAngle: spot.broomAngle,
    });
    out.push(box);
    if (boxes) { boxes.push(box, ...box.partBoxes); if (box.shoulderBox) boxes.push(box.shoulderBox); }
    noteBox('main', box);
  }
  return out;
}

/** Skip beside/behind the house, broom head planted on a target spot
 * (the target broom), HURRY HARD! speech bubble from the skip. The
 * search keeps the whole compact body outside the 12-ft ring where
 * the sheet allows. opts: { x, y, angle, team, stoneD, target: [x, y],
 * shout: bool, pointDir: 'left'|'down' }. Returns the skip body
 * box (part boxes noted by drawSkip, bubble recorded as a label).
 * Pointing arm goes screen-left, or down near the left ice edge. */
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
    const pointDir = o.pointDir === 'down' || o.pointDir === 'left'
      ? o.pointDir
      : x - 1.05 * PLAYER_SHOULDER_RATIO * D < bounds.x ? 'down' : 'left';
    const spot = { x, y, angle, side, u, D, pose: 'skip', broom: bestTarget.target, broomAngle: angle + Math.PI / 2, pointDir };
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
  // Pointing arm toward the hack (screen-left), or down when left
  // would leave the visible ice; never right/up over a board (C4).
  const pointDir = spot.pointDir;
  const box = drawSkip(ctx, spot.x, spot.y, {
    team, stoneD: D, angle: spot.angle, side: spot.side, pointDir,
    broomAt: spot.broom, broomAngle: spot.broomAngle, phase: state.broomPhase || 0,
  });
  if (boxes) { boxes.push(box, ...box.partBoxes); if (box.shoulderBox) boxes.push(box.shoulderBox); }
  noteBox('main', box);
  if (shoutOn) paintShout(ctx, cam, state, boxes, spot, box);
  return box;
}

/** Thrower at the hack: low slide, aim shot only.
 * opts: { x, y, angle, team, stoneD, pose, stoneAt }. No broom
 * (spec C5); stoneAt is the absolute stone-handle centre the front
 * hand holds. Default placement (v6.6 QA fix): stone centre at
 * the hack on the aim line, body anchor behind-and-below it
 * (0.61 D back, 1.45 D to the side) so the stone disc clears
 * the head and torso entirely and the body sits inside the ice,
 * front hand ON the stone handle reaching from the near
 * shoulder (side -1), trailing shoe tip 0.68 S behind the
 * anchor. Returns the box. */
export function paintThrower(ctx, cam, state, boxes, opts) {
  const o = opts || {};
  const team = o.team || state.thrower || 'hong';
  const D = o.stoneD || 2 * drawnRadius(cam, { r: SHEET.stoneR });
  const u = D / 62;
  const pose = o.pose || (state.phase === 'aim' || state.shotName === 'aim' ? 'setup' : 'slide');
  const [hackSx, hackSy] = cam.toScreen(SHEET.hackX, 0);
  let x = o.x != null ? o.x : hackSx - 0.61 * D;
  let y = o.y != null ? o.y : hackSy + 1.45 * D;
  const angle = o.angle != null ? o.angle : 0;
  // Keep the whole figure inside the ice when the hack allows it.
  const stoneAt = o.stoneAt || o.stoneHandleAt || [hackSx, hackSy];
  let box = playerBox('thrower', x, y, { team, stoneD: D, angle, pose, broom: false, stoneAt });
  const bounds = { x: cam.rect.x + 4, y: cam.rect.y + 4, w: cam.rect.w - 8, h: cam.rect.h - 8 };
  const extent = box.partBoxes.reduce((acc, part) => unionBox(acc, part), box.body);
  if (o.x == null) {
    if (extent.l < bounds.x) x += bounds.x - extent.l;
    if (extent.r > bounds.x + bounds.w) x -= extent.r - (bounds.x + bounds.w);
  }
  if (o.y == null) {
    if (extent.t < bounds.y) y += bounds.y - extent.t;
    if (extent.b > bounds.y + bounds.h) y -= extent.b - (bounds.y + bounds.h);
  }
  box = drawThrower(ctx, x, y, {
    team, stoneD: D, angle, pose, broom: false, stoneAt,
    phase: state.broomPhase || 0, side: o.side || -1,
  });
  if (boxes) { boxes.push(box, ...box.partBoxes); if (box.shoulderBox) boxes.push(box.shoulderBox); }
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
  const head = localToScreen(spot.x, spot.y, spot.angle, spot.u, 0.34 * SW, 0);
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
/* Sprite core (v6.6 slim). Local space: facing +x, designed at        */
/* stoneD = 62 px. S = shoulder width = 1.6 x stoneD = 99.2 local      */
/* units. The anchor (x, y) is the centre of the jacket back. Slim     */
/* overhead figure matching the approved reference: torso 1.15 S       */
/* long, waist 0.75 S, head top to shoe tips ~1.31 S, never lying      */
/* flat, slim legs with a gap peeking under the flared hem.            */
/* ------------------------------------------------------------------ */

const SW = SHOULDER_W; // 99.2 local units
const GOLD = '#E7B53C';
const HAIR = '#141010';
const SKIN = '#E9B98F';
const PANTS = '#17130F';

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
    broom: kind === 'thrower' ? false : o.broom !== false, // C5: thrower never has a broom
    broomAt: o.broomAt || o.target || null,
    broomAngle: o.broomAngle,
    cap: o.cap || (team === 'hong' ? 'nonla' : 'headband'),
    variant: o.variant != null ? o.variant : (o.phase || 0),
    width: o.width || o.w || Math.max(150, 3.4 * D),
    pointDir: o.pointDir === 'down' ? 'down' : o.pointDir === 'left' ? 'left' : null,
    stoneAt: o.stoneAt || o.stoneHandleAt || null,
  };
}

function teamColors(team) {
  return team === 'bach'
    ? { light: '#27A892', mid: '#1E8E7E', dark: '#145C51', stripe: GOLD }
    : { light: '#C81E38', mid: '#B3122A', dark: '#7E0C1E', stripe: GOLD };
}

/** Body extents in local units (jacket, head, leg peek; arms, hands
 * and broom excluded - those are tight partBoxes). Length ~1.29 S
 * head-top (0.54 S) to shoe-tips (-0.75 S), across 1.04 S (jacket S
 * plus stroke), so the body box stays under the 1.35 S compact
 * gate even though the torso alone is 1.15 S. Thrower trailing
 * shoe tip is 0.68 S behind the anchor. */
function poseExtents(kind, o) {
  if (kind === 'thrower') return { x0: -0.70 * SW, x1: 0.55 * SW, y0: -0.52 * SW, y1: 0.52 * SW };
  return { x0: -0.75 * SW, x1: 0.55 * SW, y0: -0.52 * SW, y1: 0.52 * SW };
}

function defaultBroomLocal(kind, o) {
  const s = o.side;
  if (kind === 'sweeper') return [1.52 * SW, -s * 0.75 * SW];
  if (kind === 'skip') return [1.50 * SW, -s * 0.35 * SW];
  return [1.52 * SW, -s * 0.75 * SW]; // thrower: unused, no broom (C5)
}

/** Broom-head centre (screen) + head angle, with the sweep stroke
 * applied: the brush oscillates perpendicular to the facing (arms
 * follow, they grip the shaft). Amplitude is 0.27 stone diameters:
 * render.js pre-offsets broomAt by the same 0.27 D with the opposite
 * sign (its +-0.15 S at the old S = 1.8 D), so the drawn head lands
 * exactly on the scored head centre. Sweeper heads are clamped to
 * 35-45 deg across the facing/path, whatever angle the caller asked
 * for, so the brush always reads diagonal like the reference. */
function resolveBroom(x, y, kind, o) {
  if (!o.broom || kind === 'thrower') return null;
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
    const swing = Math.sin(o.phase) * 0.27 * 62 * o.u; // 0.27 D, see above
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

/** Shaft line for a broom head at broomLocal: hands on the shaft at
 * fixed distances back from the brush, grip tail ending a short
 * 0.32 S past the far hand along the line toward a hip anchor. The
 * sweeper anchor sits on the far hip so the handle crosses in front
 * of the head with both hands up on it, like the reference.
 * v6.6 stray-handle fix: the old fixed 2.2 S handle put the far
 * hand only 1.14 S back from the brush, so ~1.06 S of bare tail
 * shot past the body (down-left from the lower cover sweeper)
 * whenever placement put the brush close to the stone. Capping the
 * tail at 0.32 S past the far hand removes that stray handle; the
 * drawn shaft, arm targets and handle segment boxes all read this
 * one geometry, so they stay in agreement. */
function shaftGeometry(kind, o, broomLocal) {
  const s = o.side;
  const anchor = kind === 'sweeper' ? [-0.25 * SW, s * 0.30 * SW]
    : kind === 'skip' ? [-0.35 * SW, -s * 0.30 * SW]
      : [-0.10 * SW, -s * 0.30 * SW]; // thrower: unused, no broom (C5)
  const dx = broomLocal[0] - anchor[0];
  const dy = broomLocal[1] - anchor[1];
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const at = (back) => [broomLocal[0] - ux * back, broomLocal[1] - uy * back];
  // Hand distances back from the brush, in S. Sweeper: both hands up
  // on the diagonal; skip: one hand on the upright broom beside the
  // body (brush at the feet, grip at hand height, ref sprite 3).
  // The thrower has no broom at all (C5), so no thrower handle is
  // ever resolved.
  const handBacks = kind === 'sweeper' ? [0.62 * SW, 1.08 * SW] : [1.05 * SW];
  const handle = Math.min(BROOM_HANDLE, handBacks[handBacks.length - 1] + 0.32 * SW);
  return { gripEnd: at(handle), hands: handBacks.map((back) => at(back)) };
}

/** Head centre (local units); hair disc r 0.20 S, top at 0.54 S,
 * just past the jacket front (0.50 S) like the reference bun. */
function headCenter(kind) {
  return [0.34 * SW, 0];
}

/** Legs (local units), shared by drawing and leg boxes. Slim 0.22 S
 * legs with a visible gap between them, small shoes. Thrower: one
 * leg tucked, one trailing with shoe tip 0.68 S behind the anchor
 * (spec C5: <= 0.7 S). Others: two slim shapes peeking under the
 * flared hem. shuffle is the sweeper step offset. */
function legGeometry(kind, o) {
  const s = o.side;
  const shuffle = kind === 'sweeper' ? Math.sin(o.phase) * 0.02 * SW : 0;
  if (kind === 'thrower') {
    return [
      { from: [-0.15 * SW, s * 0.20 * SW], to: [0.10 * SW, s * 0.34 * SW], shoe: [0.15 * SW, s * 0.36 * SW], w: 0.22 * SW },
      { from: [-0.35 * SW, -s * 0.13 * SW], to: [-0.56 * SW, -s * 0.22 * SW], shoe: [-0.615 * SW, -s * 0.24 * SW], w: 0.22 * SW, trailing: true },
    ];
  }
  return [
    { from: [-0.40 * SW, 0.17 * SW], to: [-0.64 * SW, 0.18 * SW + shuffle], shoe: [-0.68 * SW, 0.18 * SW + shuffle], w: 0.22 * SW },
    { from: [-0.40 * SW, -0.17 * SW], to: [-0.64 * SW, -0.18 * SW - shuffle], shoe: [-0.68 * SW, -0.18 * SW - shuffle], w: 0.22 * SW },
  ];
}

/** Skip pointing direction (spec C4): screen-left toward the hack
 * by default, screen-down when asked or when the skip faces right
 * (a left point would cross the body); never right or up. */
function skipPointDir(o) {
  if (o.pointDir) return o.pointDir;
  return Math.cos(o.angle) > 0.35 ? 'down' : 'left';
}

/** Arm geometry (local units), shared by drawing and arm/hand
 * boxes so the boxes cover exactly what is drawn. Each arm:
 * { from, control, to, flat?, point?, pointTip?, front? } where
 * from/control/to is the quadratic sleeve curve and `to` is the
 * hand centre. anchor is the sprite anchor in screen px, needed
 * only to place the thrower front hand on opts.stoneAt. */
function armGeometry(kind, o, broomLocal, anchor) {
  const s = o.side;
  const shaft = broomLocal ? shaftGeometry(kind, o, broomLocal) : null;
  const raw = [];
  if (kind === 'sweeper' && shaft) {
    raw.push({ from: [0.30 * SW, -s * 0.42 * SW], to: shaft.hands[0] });
    raw.push({ from: [0.30 * SW, s * 0.42 * SW], to: shaft.hands[1] });
  } else if (kind === 'skip') {
    if (shaft) raw.push({ from: [0.30 * SW, -s * 0.42 * SW], to: shaft.hands[0] });
    else raw.push({ from: [0.30 * SW, -s * 0.42 * SW], to: [-0.05 * SW, -s * 0.52 * SW] });
    // Pointing arm: straight, hand 0.62 S screen-left or screen-down
    // from the shoulder, finger 0.12 S further the same way (C4).
    const dir = skipPointDir(o) === 'down' ? [0, 1] : [-1, 0];
    const from = [0.30 * SW, s * 0.42 * SW];
    const cos = Math.cos(o.angle);
    const sin = Math.sin(o.angle);
    // Shoulder in screen-relative units, step in screen space, back
    // to local: translation cancels, so no anchor is needed.
    const shScreen = [from[0] * cos - from[1] * sin, from[0] * sin + from[1] * cos];
    const handScreen = [shScreen[0] + dir[0] * 0.62 * SW, shScreen[1] + dir[1] * 0.62 * SW];
    const tipScreen = [handScreen[0] + dir[0] * 0.12 * SW, handScreen[1] + dir[1] * 0.12 * SW];
    const toLocal = ([px, py]) => [px * cos + py * sin, -px * sin + py * cos];
    raw.push({ from, to: toLocal(handScreen), point: true, pointTip: toLocal(tipScreen), straight: true });
  } else if (kind === 'thrower') {
    // Front hand on the stone handle (C5): exactly opts.stoneAt when
    // given, else reaching 0.84 S ahead near the centreline. The
    // other hand is flat on the ice beside the stone. No broom.
    let front = [0.84 * SW, s * 0.06 * SW];
    if (o.stoneAt && anchor) {
      front = screenToLocal(anchor[0], anchor[1], o.angle, o.u, o.stoneAt[0], o.stoneAt[1]);
    }
    raw.push({ from: [0.30 * SW, s * 0.40 * SW], to: front, front: true, straight: true });
    raw.push({ from: [0.30 * SW, -s * 0.40 * SW], to: [0.60 * SW, -s * 0.52 * SW], flat: true });
  } else {
    raw.push({ from: [0.30 * SW, s * 0.42 * SW], to: [0.55 * SW, s * 0.52 * SW] });
    raw.push({ from: [0.30 * SW, -s * 0.42 * SW], to: [0.55 * SW, -s * 0.52 * SW] });
  }
  return raw.map((arm) => {
    const dx = arm.to[0] - arm.from[0];
    const dy = arm.to[1] - arm.from[1];
    const len = Math.hypot(dx, dy) || 1;
    const bow = arm.straight ? 0 : Math.min(0.10 * SW, len * 0.16);
    const sideSign = arm.from[1] >= 0 ? 1 : -1;
    const control = [
      (arm.from[0] + arm.to[0]) / 2 - (dy / len) * bow * sideSign,
      (arm.from[1] + arm.to[1]) / 2 + (dx / len) * bow * sideSign,
    ];
    return { ...arm, control };
  });
}

function quadPoint(from, control, to, t) {
  const a = (1 - t) * (1 - t);
  const b = 2 * (1 - t) * t;
  const c = t * t;
  return [a * from[0] + b * control[0] + c * to[0], a * from[1] + b * control[1] + c * to[1]];
}

/** Tight AABB (screen px) of a capsule segment a->b (local units)
 * with the given radius (local units), stroke included by caller. */
function segmentBox(kind, x, y, o, a, b, radius, part, index) {
  const [ax, ay] = localToScreen(x, y, o.angle, o.u, a[0], a[1]);
  const [bx, by] = localToScreen(x, y, o.angle, o.u, b[0], b[1]);
  const pad = radius * o.u;
  return {
    l: Math.min(ax, bx) - pad, t: Math.min(ay, by) - pad,
    r: Math.max(ax, bx) + pad, b: Math.max(ay, by) + pad,
    kind: `figure-${kind}-${part}`, part, index,
    from: [ax, ay], to: [bx, by],
    ...figureMetrics(o.D),
  };
}

/** Tight gateable part boxes for one figure: jacket torso slabs,
 * head, legs, arm curve segments, hands, whole-handle segments
 * and the broom head. Every drawn pixel of the sprite (shadow
 * included, it sits inside the torso slabs) is inside one of
 * these boxes; segmenting keeps diagonal AABBs tight enough for
 * the stone + 6 px gate. */
function partBoxesFor(kind, x, y, o, broom, broomBox) {
  const broomLocal = broom ? screenToLocal(x, y, o.angle, o.u, broom.bx, broom.by) : null;
  // Jacket in 3 slabs along the facing: front/shoulders (S wide),
  // mid tapering to the 0.75 S waist, flared hem (0.82 S), stroke
  // pad included. Slab span front-to-hem is the 1.15 S torso.
  const torsoBoxes = [
    { x0: 0.08 * SW, x1: 0.52 * SW, y0: -0.52 * SW, y1: 0.52 * SW },
    { x0: -0.32 * SW, x1: 0.10 * SW, y0: -0.50 * SW, y1: 0.50 * SW },
    { x0: -0.67 * SW, x1: -0.30 * SW, y0: -0.43 * SW, y1: 0.43 * SW },
  ].map((ext, i) => {
    const box = rotatedRectBox(x, y, o.angle, ext, o.u);
    box.kind = `figure-${kind}-torso`;
    box.part = 'torso';
    box.index = i;
    Object.assign(box, figureMetrics(o.D));
    return box;
  });
  const [hx, hy] = headCenter(kind);
  const [hcx, hcy] = localToScreen(x, y, o.angle, o.u, hx, hy);
  const hrPx = 0.215 * SW * o.u; // hair r 0.20 S + stroke
  const headBox = {
    l: hcx - hrPx, t: hcy - hrPx, r: hcx + hrPx, b: hcy + hrPx,
    kind: `figure-${kind}-head`, part: 'head', index: 0,
    ...figureMetrics(o.D),
  };
  // Legs in 3 segment boxes each (like arms/handle): one AABB for the
  // whole diagonal leg claims empty corners the stone+6 gate would
  // charge as covering a stone the shoe never touches.
  const legBoxes = [];
  legGeometry(kind, o).forEach((leg, i) => {
    for (let seg = 0; seg < 3; seg++) {
      const a = [leg.from[0] + (leg.shoe[0] - leg.from[0]) * (seg / 3),
        leg.from[1] + (leg.shoe[1] - leg.from[1]) * (seg / 3)];
      const b = [leg.from[0] + (leg.shoe[0] - leg.from[0]) * ((seg + 1) / 3),
        leg.from[1] + (leg.shoe[1] - leg.from[1]) * ((seg + 1) / 3)];
      const box = segmentBox(kind, x, y, o, a, b, 0.125 * SW, 'leg', i); // 0.22 S leg + outline
      box.segment = seg;
      legBoxes.push(box);
    }
  });
  const arms = armGeometry(kind, o, broomLocal, [x, y]);
  const armBoxes = [];
  const handBoxes = [];
  let frontHand = null;
  let pointingHand = null;
  arms.forEach((arm, ai) => {
    const len = Math.hypot(arm.to[0] - arm.from[0], arm.to[1] - arm.from[1]);
    const segs = Math.max(4, Math.min(18, Math.ceil(len / (0.06 * SW))));
    for (let i = 0; i < segs; i++) {
      const a = quadPoint(arm.from, arm.control, arm.to, i / segs);
      const b = quadPoint(arm.from, arm.control, arm.to, (i + 1) / segs);
      // Sleeve half-width 0.065 S (0.13 S sleeve); first segment
      // also covers the shoulder cap (r 0.085 S + stroke).
      const box = segmentBox(kind, x, y, o, a, b, (i === 0 ? 0.095 : 0.082) * SW, 'arm', ai);
      box.segment = i;
      armBoxes.push(box);
    }
    const [handX, handY] = localToScreen(x, y, o.angle, o.u, arm.to[0], arm.to[1]);
    let handBox;
    if (arm.flat) {
      const ext = { x0: -0.085 * SW, x1: 0.085 * SW, y0: -0.07 * SW, y1: 0.07 * SW };
      handBox = rotatedRectBox(handX, handY, o.angle + Math.atan2(arm.to[1] - arm.from[1], arm.to[0] - arm.from[0]), ext, o.u);
    } else {
      const rPx = 0.07 * SW * o.u; // hand r 0.055 S + stroke
      handBox = { l: handX - rPx, t: handY - rPx, r: handX + rPx, b: handY + rPx };
    }
    if (arm.point && arm.pointTip) {
      const finger = segmentBox(kind, x, y, o, arm.to, arm.pointTip, 0.032 * SW, 'hand', ai);
      handBox = unionBox(handBox, finger);
    }
    handBox.kind = `figure-${kind}-hand`;
    handBox.part = 'hand';
    handBox.index = ai;
    handBox.from = [handX, handY];
    handBox.to = arm.pointTip
      ? localToScreen(x, y, o.angle, o.u, arm.pointTip[0], arm.pointTip[1])
      : [handX, handY];
    Object.assign(handBox, figureMetrics(o.D));
    handBoxes.push(handBox);
    if (arm.front) frontHand = { x: handX, y: handY, r: 0.055 * SW * o.u };
    if (arm.point) pointingHand = { x: handX, y: handY, r: 0.055 * SW * o.u };
  });
  // Whole handle, grip end to brush centre, in tight segments.
  const handleBoxes = [];
  if (broom && broomLocal) {
    const { gripEnd } = shaftGeometry(kind, o, broomLocal);
    const len = Math.hypot(broomLocal[0] - gripEnd[0], broomLocal[1] - gripEnd[1]);
    const segs = Math.max(4, Math.ceil(len / (0.07 * SW)));
    for (let i = 0; i < segs; i++) {
      const a = [gripEnd[0] + (broomLocal[0] - gripEnd[0]) * (i / segs),
        gripEnd[1] + (broomLocal[1] - gripEnd[1]) * (i / segs)];
      const b = [gripEnd[0] + (broomLocal[0] - gripEnd[0]) * ((i + 1) / segs),
        gripEnd[1] + (broomLocal[1] - gripEnd[1]) * ((i + 1) / segs)];
      const box = segmentBox(kind, x, y, o, a, b, 0.04 * SW, 'broom-handle', i);
      box.segment = i;
      handleBoxes.push(box);
    }
  }
  let trailingLegTip = null;
  if (kind === 'thrower') {
    const leg = legGeometry(kind, o).find((l) => l.trailing);
    const tipLocal = [leg.shoe[0] - 0.065 * SW, leg.shoe[1]]; // shoe ellipse back edge
    const [tx, ty] = localToScreen(x, y, o.angle, o.u, tipLocal[0], tipLocal[1]);
    trailingLegTip = { x: tx, y: ty, ratio: Math.abs(tipLocal[0]) / SW };
  }
  const partBoxes = [
    ...torsoBoxes, headBox, ...legBoxes, ...armBoxes, ...handBoxes,
    ...handleBoxes, ...(broomBox ? [broomBox] : []),
  ];
  return { torsoBoxes, headBox, legBoxes, armBoxes, handBoxes, handleBoxes, partBoxes, frontHand, pointingHand, trailingLegTip };
}

/** Shoulder-line box: centred on the shoulder line (local x = 0.28 S,
 * back width S across), long side exactly the shoulder width
 * 1.60 x stoneD, thickness one arm capsule (0.15 S). The long side
 * is snapped to the dominant screen axis of the facing: a tight AABB
 * of the rotated segment would shrink its long side below the
 * shoulder width at diagonal facings, which is exactly what the
 * shoulder-ratio gate measures. */
function shoulderBox(kind, x, y, o) {
  const S = PLAYER_SHOULDER_RATIO * o.D;
  const thick = 0.15 * SW * o.u;
  const [cx, cy] = localToScreen(x, y, o.angle, o.u, 0.28 * SW, 0);
  const facingHorizontal = Math.abs(Math.cos(o.angle)) >= Math.abs(Math.sin(o.angle));
  const w = facingHorizontal ? thick : S;
  const h = facingHorizontal ? S : thick;
  return {
    l: cx - w / 2, t: cy - h / 2, r: cx + w / 2, b: cy + h / 2,
    kind: `figure-${kind}-shoulder`, ...figureMetrics(o.D),
  };
}

function drawPlayer(ctx, kind, x, y, opts) {
  const o = normOpts(opts, kind);
  const box = playerBox(kind, x, y, opts);
  const broom = resolveBroom(x, y, kind, o);
  const broomLocal = broom ? screenToLocal(x, y, o.angle, o.u, broom.bx, broom.by) : null;
  const broomAngleLocal = broom ? broom.angle - o.angle : 0;
  const c = teamColors(o.team);
  // No bob/lean: the recorded part boxes must cover the drawn
  // pixels exactly; sweep motion comes from the brush stroke.
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(o.angle);
  ctx.scale(o.u, o.u);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Soft shadow under the jacket, kept inside the torso slabs so
  // the part boxes cover it too.
  ctx.fillStyle = 'rgba(43,27,18,0.18)';
  ctx.beginPath();
  ctx.ellipse(-0.06 * SW, 0.01 * SW, 0.52 * SW, 0.44 * SW, 0, 0, Math.PI * 2);
  ctx.fill();

  drawLegs(ctx, kind, o, c);
  if (broomLocal) drawBroom(ctx, kind, o, c, broomLocal, broomAngleLocal);
  drawBack(ctx, kind, o, c);
  drawArms(ctx, kind, o, c, broomLocal, [x, y]);
  drawHead(ctx, kind, o, c);
  ctx.restore();

  // Every tight part box (torso/head/legs/arm segments/hands/
  // whole-handle segments/broom head) plus the shoulder line is
  // recorded here; callers note the body box. One set per figure.
  for (const partBox of box.partBoxes) noteBox('main', partBox);
  if (box.shoulderBox) noteBox('main', box.shoulderBox);
  return box;
}

/** Legs: sweepers and the skip show two slim black legs (0.22 S
 * each, visible gap between) peeking from under the flared hem
 * plus small shoes. The thrower tucks one leg under and trails
 * the other with its shoe tip 0.68 S behind the anchor (spec C5:
 * <= 0.7 S). */
function drawLegs(ctx, kind, o, c) {
  for (const leg of legGeometry(kind, o)) {
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = leg.w + 0.02 * SW;
    ctx.beginPath();
    ctx.moveTo(leg.from[0], leg.from[1]);
    ctx.lineTo(leg.to[0], leg.to[1]);
    ctx.stroke();
    ctx.strokeStyle = PANTS;
    ctx.lineWidth = leg.w;
    ctx.beginPath();
    ctx.moveTo(leg.from[0], leg.from[1]);
    ctx.lineTo(leg.to[0], leg.to[1]);
    ctx.stroke();
    // Shoe: small black ellipse, gold sole tick at the heel edge.
    ctx.save();
    ctx.translate(leg.shoe[0], leg.shoe[1]);
    ctx.fillStyle = '#0D0B09';
    ctx.beginPath();
    ctx.ellipse(0, 0, 0.065 * SW, 0.055 * SW, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 0.022 * SW;
    ctx.beginPath();
    ctx.moveTo(-0.05 * SW, -0.04 * SW);
    ctx.lineTo(-0.05 * SW, 0.04 * SW);
    ctx.stroke();
    ctx.restore();
  }
}

/** Back/jacket (v6.6 slim, reference sprites 1-3): long tapered
 * shape, NOT a box. Torso length 1.15 S (front centre x = +0.50 S
 * to hem x = -0.65 S) so the back is taller than the S shoulder
 * width; shoulders slope down/out from the neck to the tips at
 * x = +0.28 S, sides taper to a 0.75 S waist at x = -0.30 S, then
 * the hem flares slightly to 0.82 S with rounded corners. Gold
 * collar arc around the head base, gold hem line following the
 * flare, and 3 gold swirl curls on the back, like the reference. */
function drawBack(ctx, kind, o, c) {
  const front = 0.50 * SW;
  const shoulderX = 0.28 * SW; // shoulder tips, S across (widest)
  const waistX = -0.30 * SW; // waist half-width 0.375 S = 0.75 S waist
  const hem = -0.65 * SW; // hem half-width 0.41 S = 0.82 S, flared
  const jacketPath = () => {
    ctx.beginPath();
    ctx.moveTo(front, 0);
    // Sloped shoulder: neck -> shoulder tip (widest, S across).
    ctx.bezierCurveTo(0.48 * SW, 0.28 * SW, 0.40 * SW, 0.46 * SW, shoulderX, 0.50 * SW);
    // Tapered side: shoulder -> waist (0.75 S across).
    ctx.bezierCurveTo(0.02 * SW, 0.47 * SW, -0.14 * SW, 0.40 * SW, waistX, 0.375 * SW);
    // Slight hem flare: waist -> hem corner (0.82 S across).
    ctx.bezierCurveTo(-0.45 * SW, 0.36 * SW, -0.55 * SW, 0.38 * SW, -0.62 * SW, 0.41 * SW);
    // Rounded hem corner into the back edge.
    ctx.quadraticCurveTo(hem, 0.41 * SW, hem, 0.16 * SW);
    ctx.quadraticCurveTo(hem - 0.03 * SW, 0, hem, -0.16 * SW);
    ctx.quadraticCurveTo(hem, -0.41 * SW, -0.62 * SW, -0.41 * SW);
    ctx.bezierCurveTo(-0.55 * SW, -0.38 * SW, -0.45 * SW, -0.36 * SW, waistX, -0.375 * SW);
    ctx.bezierCurveTo(-0.14 * SW, -0.40 * SW, 0.02 * SW, -0.47 * SW, shoulderX, -0.50 * SW);
    ctx.bezierCurveTo(0.40 * SW, -0.46 * SW, 0.48 * SW, -0.28 * SW, front, 0);
    ctx.closePath();
  };
  const grad = ctx.createLinearGradient(front, -0.5 * SW, hem, 0.5 * SW);
  grad.addColorStop(0, c.light);
  grad.addColorStop(0.55, c.mid);
  grad.addColorStop(1, c.dark);
  jacketPath();
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.save();
  jacketPath();
  ctx.clip();
  // Gold collar arc around the head base (head drawn over centre).
  const [hx] = headCenter(kind);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 0.045 * SW;
  ctx.beginPath();
  ctx.arc(hx, 0, 0.26 * SW, Math.PI * 0.42, Math.PI * 1.58);
  ctx.stroke();
  ctx.lineWidth = 0.016 * SW;
  ctx.beginPath();
  ctx.arc(hx, 0, 0.32 * SW, Math.PI * 0.40, Math.PI * 1.60);
  ctx.stroke();
  // Gold hem line following the flare and rounded corners.
  ctx.lineWidth = 0.032 * SW;
  ctx.beginPath();
  ctx.moveTo(-0.34 * SW, 0.335 * SW);
  ctx.quadraticCurveTo(-0.60 * SW, 0.36 * SW, -0.60 * SW, 0.15 * SW);
  ctx.quadraticCurveTo(-0.625 * SW, 0, -0.60 * SW, -0.15 * SW);
  ctx.quadraticCurveTo(-0.60 * SW, -0.36 * SW, -0.34 * SW, -0.335 * SW);
  ctx.stroke();
  // 3 gold swirl curls: shoulder blades + lower back centre.
  swirl(ctx, 0.05 * SW, 0.22 * SW, 0.075 * SW, 1);
  swirl(ctx, 0.05 * SW, -0.22 * SW, 0.075 * SW, -1);
  swirl(ctx, -0.38 * SW, 0, 0.07 * SW, 1);
  ctx.restore();
  jacketPath();
  ctx.lineWidth = 0.026 * SW;
  ctx.strokeStyle = c.dark;
  ctx.stroke();
}

/** One gold bezier-spiral curl (son mai swirl) centred (cx, cy). */
function swirl(ctx, cx, cy, r, dir) {
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 0.028 * SW;
  ctx.beginPath();
  const turns = 4.4 * Math.PI;
  for (let i = 0; i <= 28; i++) {
    const t = i / 28;
    const a = dir * t * turns;
    const rr = r * (1 - t * 0.82);
    const px = cx + Math.cos(a) * rr;
    const py = cy + Math.sin(a) * rr * 0.82;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
  // Tail sweeping out of the curl.
  ctx.beginPath();
  ctx.moveTo(cx + r, cy);
  ctx.quadraticCurveTo(cx + r * 1.7, cy + dir * r * 0.5, cx + r * 2.1, cy + dir * r * 0.1);
  ctx.stroke();
}

/** Arms: slim capsules 0.13 S wide, team sleeves with gold cuffs,
 * small skin hands r 0.055 S, drawn from armGeometry so the arm/hand
 * part boxes cover them exactly. Sweeper: both hands gripping
 * the diagonal handle. Skip: one hand on the planted broom, the
 * other arm pointing screen-left or screen-down (C4). Thrower:
 * front hand on the stone handle, other hand flat on the ice,
 * no broom (C5). */
function drawArms(ctx, kind, o, c, broomLocal, anchor) {
  for (const arm of armGeometry(kind, o, broomLocal, anchor)) {
    const dx = arm.to[0] - arm.from[0];
    const dy = arm.to[1] - arm.from[1];
    const sideSign = arm.from[1] >= 0 ? 1 : -1;
    const [mx, my] = arm.control;
    // Shoulder cap so the sleeve grows out of the jacket corner.
    ctx.fillStyle = c.mid;
    ctx.beginPath();
    ctx.arc(arm.from[0], arm.from[1], 0.085 * SW, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 0.018 * SW;
    ctx.strokeStyle = c.dark;
    ctx.stroke();
    ctx.strokeStyle = c.dark;
    ctx.lineWidth = 0.145 * SW;
    ctx.beginPath();
    ctx.moveTo(arm.from[0], arm.from[1]);
    ctx.quadraticCurveTo(mx, my, arm.to[0], arm.to[1]);
    ctx.stroke();
    ctx.strokeStyle = c.mid;
    ctx.lineWidth = 0.13 * SW;
    ctx.beginPath();
    ctx.moveTo(arm.from[0], arm.from[1]);
    ctx.quadraticCurveTo(mx, my, arm.to[0], arm.to[1]);
    ctx.stroke();
    // Gold swirl tick on the sleeve, like the reference.
    const tick = quadPoint(arm.from, arm.control, arm.to, 0.42);
    swirl(ctx, tick[0], tick[1], 0.028 * SW, sideSign); // tail stays inside the arm box
    // Gold cuff just before the hand.
    const cuff = quadPoint(arm.from, arm.control, arm.to, 0.86);
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 0.125 * SW;
    ctx.beginPath();
    ctx.moveTo(cuff[0], cuff[1]);
    ctx.lineTo(arm.to[0], arm.to[1]);
    ctx.stroke();
    ctx.strokeStyle = c.mid;
    ctx.lineWidth = 0.09 * SW;
    ctx.beginPath();
    ctx.moveTo(cuff[0], cuff[1]);
    ctx.lineTo(arm.to[0], arm.to[1]);
    ctx.stroke();
    // Skin hand.
    ctx.fillStyle = SKIN;
    ctx.beginPath();
    if (arm.flat) ctx.ellipse(arm.to[0], arm.to[1], 0.075 * SW, 0.055 * SW, Math.atan2(dy, dx), 0, Math.PI * 2);
    else ctx.arc(arm.to[0], arm.to[1], 0.055 * SW, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 0.018 * SW;
    ctx.strokeStyle = '#2B1B12';
    ctx.stroke();
    if (arm.point && arm.pointTip) {
      ctx.strokeStyle = SKIN;
      ctx.lineWidth = 0.038 * SW;
      ctx.beginPath();
      ctx.moveTo(arm.to[0], arm.to[1]);
      ctx.lineTo(arm.pointTip[0], arm.pointTip[1]);
      ctx.stroke();
    }
  }
}

/** Broom: dark handle 0.055 S wide, grip tail capped 0.32 S past
 * the far hand (see shaftGeometry), brush head a black
 * rounded rect 0.5 S x 0.2 S with gold band and bristle lines,
 * lying on the ice ahead of the stone, never on it. */
function drawBroom(ctx, kind, o, c, broomLocal, broomAngleLocal) {
  const { gripEnd } = shaftGeometry(kind, o, broomLocal);
  ctx.strokeStyle = '#2A1A10';
  ctx.lineWidth = 0.055 * SW;
  ctx.beginPath();
  ctx.moveTo(gripEnd[0], gripEnd[1]);
  ctx.lineTo(broomLocal[0], broomLocal[1]);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(231,181,60,0.55)';
  ctx.lineWidth = 0.016 * SW;
  ctx.beginPath();
  ctx.moveTo(gripEnd[0], gripEnd[1]);
  ctx.lineTo(broomLocal[0], broomLocal[1]);
  ctx.stroke();
  ctx.fillStyle = '#2A1A10';
  ctx.beginPath();
  ctx.arc(gripEnd[0], gripEnd[1], 0.035 * SW, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(broomLocal[0], broomLocal[1]);
  ctx.rotate(broomAngleLocal);
  ctx.fillStyle = 'rgba(43,27,18,0.18)';
  ctx.beginPath();
  ctx.ellipse(3, 5, BROOM_HEAD.w * 0.52, BROOM_HEAD.h * 0.55, 0, 0, Math.PI * 2);
  ctx.fill();
  roundRect(ctx, -BROOM_HEAD.w / 2, -BROOM_HEAD.h / 2, BROOM_HEAD.w, BROOM_HEAD.h, 0.04 * SW);
  ctx.fillStyle = '#141010';
  ctx.fill();
  ctx.lineWidth = 0.02 * SW;
  ctx.strokeStyle = GOLD;
  ctx.stroke();
  ctx.fillStyle = GOLD;
  ctx.fillRect(-BROOM_HEAD.w / 2, -0.018 * SW, BROOM_HEAD.w, 0.036 * SW);
  // Bristles fanning off the front long edge.
  ctx.strokeStyle = '#C9A86A';
  ctx.lineWidth = 0.016 * SW;
  for (let i = 0; i < 7; i++) {
    const bx = -BROOM_HEAD.w / 2 + (i + 0.5) * (BROOM_HEAD.w / 7);
    ctx.beginPath();
    ctx.moveTo(bx, BROOM_HEAD.h / 2);
    ctx.lineTo(bx, BROOM_HEAD.h / 2 + 0.055 * SW);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(bx, -BROOM_HEAD.h / 2);
    ctx.lineTo(bx, -BROOM_HEAD.h / 2 - 0.055 * SW);
    ctx.stroke();
  }
  ctx.restore();
}

/** Head from above: black hair circle r 0.20 S centred on the front
 * edge of the back, small bun r 0.07 S with a red/gold ornament,
 * a sliver of skin at the front. No face, no cap. */
function drawHead(ctx, kind, o, c) {
  const [hx] = headCenter(kind);
  const hr = 0.20 * SW;
  // Hair mass overlapping the collar, centred on the shoulder line
  // like the reference bun head. No face, no skin sliver.
  ctx.fillStyle = HAIR;
  ctx.beginPath();
  ctx.arc(hx, 0, hr, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 0.02 * SW;
  ctx.strokeStyle = '#000000';
  ctx.stroke();
  // Hair parting arcs sweeping back from the bun.
  ctx.strokeStyle = 'rgba(255,248,236,0.20)';
  ctx.lineWidth = 0.022 * SW;
  for (const sgn of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(hx - 0.03 * SW, sgn * 0.05 * SW, hr * 0.72, sgn > 0 ? 0.3 : -2.2, sgn > 0 ? 2.2 : -0.3);
    ctx.stroke();
  }
  // Bun at the centre of the head with a small red/gold ornament arc.
  const bx = hx - 0.02 * SW;
  ctx.fillStyle = '#211818';
  ctx.beginPath();
  ctx.arc(bx, 0, 0.07 * SW, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#D7263D';
  ctx.lineWidth = 0.026 * SW;
  ctx.beginPath();
  ctx.arc(bx, 0, 0.042 * SW, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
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
    phase: spot.phase || 0, pointDir: spot.pointDir,
  });
}

/** Body union broom head, for bounds/house scoring only. */
function spotBox(spot) {
  // Union of every tight part box (arms/hands/whole handle/head),
  // so bounds and house scoring see the full drawn figure.
  const box = spotBodyBox(spot);
  return box.partBoxes.reduce((acc, part) => unionBox(acc, part), box.body);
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
    // Every part box (arm/hand/handle segments included) must stay
    // clear of stone + 6 px (spec C2), not just body and brush.
    for (const b of box.partBoxes) {
      const ox = Math.min(b.r, d.x + d.r + 6) - Math.max(b.l, d.x - d.r - 6);
      const oy = Math.min(b.b, d.y + d.r + 6) - Math.max(b.t, d.y - d.r - 6);
      if (ox > 0 && oy > 0) boxPenalty += Math.min(ox, oy);
    }
  }
  return bodyOverlap(spot, discs) + broomOverlap(spot, discs) + boxPenalty * 2;
}

function bodyOverlap(spot, discs) {
  const u = spot.u || 1;
  const s = spot.side === -1 ? -1 : 1;
  // Jacket outline approx (rx 0.58 S, ry 0.50 S) as a 12-gon.
  const torso = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    torso.push(localToScreen(spot.x, spot.y, spot.angle, u,
      Math.cos(a) * 0.58 * SW - 0.07 * SW, Math.sin(a) * 0.50 * SW));
  }
  const o = normOpts({ stoneD: spot.D || 62 * u, angle: spot.angle, side: s, phase: spot.phase || 0, pointDir: spot.pointDir }, spot.pose);
  const [hx, hy] = headCenter(spot.pose);
  const partDiscs = [
    [hx, hy, 0.22 * SW], // head + bun
    [0.30 * SW, 0.42 * SW, 0.11 * SW], [0.30 * SW, -0.42 * SW, 0.11 * SW], // shoulders
    ...legGeometry(spot.pose, o).map((leg) => [leg.shoe[0], leg.shoe[1], 0.09 * SW]),
  ];
  const discsLocal = partDiscs.map(([lx, ly, rr]) => {
    const [cx, cy] = localToScreen(spot.x, spot.y, spot.angle, u, lx, ly);
    return [cx, cy, rr * u];
  });
  let total = 0;
  for (const d of discs) {
    const p = [d.x, d.y];
    total += Math.max(0, d.r + 6 - polyDist(p, torso));
    for (const [cx, cy, rr] of discsLocal) {
      total += Math.max(0, d.r + rr + 6 - Math.hypot(p[0] - cx, p[1] - cy));
    }
  }
  return total;
}

function broomOverlap(spot, discs) {
  if (!spot.broom || spot.pose === 'thrower') return 0;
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
    total += Math.max(0, d.r + 6 - polyDist(p, head));
    // Whole handle incl. its half-width and the grip cap, + 6 px.
    total += Math.max(0, d.r + 6 + 0.04 * SW * u - segDist(p, grip, [broom.bx, broom.by]));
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
