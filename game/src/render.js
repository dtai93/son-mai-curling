/** Broadcast frame: cover, aim deck, replay and the playable match.
 * v6.3 placement (Worker B), v6.4 compact figures: this file owns
 * WHERE every figure stands; render-players.js owns how a figure
 * looks (shoulder S = 1.8x stoneD nominal, gate 1.7-1.9, body
 * length head-top-to-shoe-tips <= 1.35S).
 * Placement never hard-codes the sprite size: every candidate is scored
 * with the actual figure box from players.playerBox() (the same box
 * logged to the layout sidecar as figure-<role>, broom head logged
 * separately as figure-<role>-broom-head and the shoulder line as
 * figure-<role>-shoulder), so a sprite rescale re-solves the
 * placement instead of silently covering stones.
 * Rules enforced by the search below (spec P2/P4):
 *  - sweeper bodies outside a +-1.2 stone-diameter corridor around the
 *    predicted path, one each side (compact body S wide, so the
 *    anchor sits >= ~2.1 diameters off the line); brush heads
 *    0.5-1.2 diameters in front of the moving stone, angled across
 *    its path, oscillating +-0.15S perpendicular to it;
 *  - skip centre outside the 12-ft ring (+ stone radius), beside/behind
 *    the house, target broom head planted at the ring edge pointing at
 *    the tee, on cover AND aim;
 *  - NO thrower on cover (hack stays clean), exactly one on aim;
 *  - no body or broom head overlaps a stone (+6px), the dashed path,
 *    a memory-ribbon knot, a tag, or HUD. Figure boxes are reserved in
 *    `boxes` BEFORE any label painter runs, so the knot whisper, speed
 *    pill, STOPS HERE tag and HURRY HARD! bubble route around people.
 * Cover clutter budget: stones + 3 figures + 3 tags + ribbons. */

import { pathBend, shotPaths, travelReadout } from './commentary.js';
import { SHEET } from './config.js';
import { paintCup } from './cup.js';
import { paintAimPlanDeck, paintHud, paintNextCard, paintReplayBar, paintTitle, paintTop } from './hud.js';
import { paintAnalysis } from './analysis.js';
import * as players from './render-players.js';
import { fullSheetCamera, paintCrowdBand, paintIceBed, paintLanes, paintSpray, paintVignette, replayCamera } from './render-sheet.js';
import { paintBeforeGhosts, paintFlightArrows, paintFlights, paintMotion, paintPaths, paintReadout, paintStarbursts, paintStones, stoneScreenBoxes } from './render-stones.js';
import { SANS, labelWidth, ribbon, roundRect, text } from './theme.js';
import { beginLayout, finishLayout, noteBox, noteGame, noteLabel, notePath, noteThrower } from './layout-log.js';

export function renderFrame(ctx, state) {
  const kind = sceneKind(state);
  beginLayout(kind);
  noteThrower(state && state.thrower);
  ctx.clearRect(0, 0, 1280, 800);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (kind === 'title') {
    state.ui = { buttons: [], view: { sheet: null }, cam: null };
    paintTitle(ctx, state);
    state.layout = finishLayout();
    return;
  }
  if (kind === 'cup') {
    state.ui = { buttons: [], view: { sheet: null }, cam: null };
    paintCup(ctx, state);
    state.layout = finishLayout();
    return;
  }
  const replay = kind === 'replay';
  const aim = kind === 'aim';
  const iceRect = replay ? REPLAY_ICE : aim ? AIM_ICE : ICE;
  const cam = replay ? replayCamera(REPLAY_ICE) : fullSheetCamera(iceRect);
  noteGame(iceRect.y, replay ? 792 : 800);
  state.ui = { buttons: [], view: { sheet: iceRect }, cam };
  const boxes = stoneScreenBoxes(cam, state);
  ctx.fillStyle = '#2A0E0A';
  ctx.fillRect(0, 0, 1280, 800);
  paintTop(ctx, state);
  if (!replay) {
    paintCrowdBand(ctx, { x: 0, y: 56, w: 1280, h: 26 });
    paintCrowdBand(ctx, aim ? { x: 0, y: 620, w: 1280, h: 26 } : { x: 0, y: 640, w: 1280, h: 26 });
  }
  const markingBoxes = paintIceBed(ctx, cam, state, true) || [];
  // Tag marking labels so placement reserves them (kind-less boxes
  // are filtered out of `reserved` in placePlayers, which let the
  // replay skip stand on the BACK label).
  for (const box of markingBoxes) boxes.push({ ...box, kind: 'label-marking' });
  // Reserve the side-board strip so every label painter flips inside
  // the sheet instead of crossing the board (F4 STOPS HERE).
  if (cam.v6) boxes.push({ l: 1246, t: iceRect.y, r: 1280, b: iceRect.y + iceRect.h, kind: 'board-reserve' });
  const paths = shotPaths(state);
  // v6.3: placement reserves figure body + broom-head boxes before
  // lanes/labels paint, so every tag routes around people.
  const cast = placePlayers(cam, state, kind, paths, boxes);
  if (!replay) paintLanes(ctx, cam, state, boxes, []);
  if (aim) {
    paintDryLine(ctx, cam, state, paths, false);
    // Thrower + skip first: their boxes make STOPS HERE flip inside.
    drawCast(ctx, cam, state, kind, cast, boxes);
    if (typeof players.paintAimLine === 'function') players.paintAimLine(ctx, cam, paths, state, boxes);
    paintDryTag(ctx, cam, state, paths, boxes);
  } else if (!replay) {
    // F2: cover keeps the dry curve but NOT its tag (max 3 on-ice tags:
    // HURRY HARD bubble, speed/bend pill, knot label). paintDryDash in
    // render-stones always draws the tag, so the curve is drawn here
    // until it honours state.suppressDryTag.
    state.suppressDryTag = true;
    paintDryLine(ctx, cam, state, paths, true);
    paintPaths(ctx, cam, state, paths, boxes);
  }
  if (replay) paintBeforeGhosts(ctx, cam, state);
  if (replay) {
    // F3: flightPolys clips arrows to cam.rect inset 10px; handing it a
    // rect inset 2px more makes every arrow tip/path sit >= 12px inside
    // the ice, arrowhead included (head trails behind the tip).
    const arrowCam = { ...cam, rect: { x: iceRect.x + 2, y: iceRect.y + 2, w: iceRect.w - 4, h: iceRect.h - 4 } };
    paintFlights(ctx, arrowCam, state.flights, state);
    paintStones(ctx, cam, state);
    paintMotion(ctx, cam, state);
    paintFlightArrows(ctx, arrowCam, state.flights, state);
    paintStarbursts(ctx, cam, state.marks, state);
  } else {
    paintStones(ctx, cam, state);
    paintMotion(ctx, cam, state);
  }
  paintSpray(ctx, cam, state);
  if (!aim) drawCast(ctx, cam, state, kind, cast, boxes);
  if (!aim && !replay) {
    // Cover tags, exactly 3: knot whisper (lanes), HURRY HARD! bubble
    // from the skip, speed/bend pill last so it routes around both.
    if (state.sweeping || state.lastStone) paintHurryBubble(ctx, cam, state, cast, boxes, paths);
    const readout = travelReadout(state);
    readout.bend = pathBend(paths.wet, paths.dry);
    paintReadout(ctx, cam, state, readout, boxes);
  }
  if (replay) {
    paintVignette(ctx, iceRect.x, iceRect.y, iceRect.w, iceRect.h);
    const head = headline(state);
    ctx.font = `700 18px ${SANS}`;
    const tw = Math.min(ctx.measureText(head).width + 28, REPLAY_ICE.w - 8);
    const hx = REPLAY_ICE.x + REPLAY_ICE.w / 2 - tw / 2;
    const banner = { l: hx, t: 62, r: hx + tw, b: 94 };
    boxes.push(banner);
    noteLabel('main', banner);
    ribbon(ctx, REPLAY_ICE.x + REPLAY_ICE.w / 2, 62, head, 18);
    paintAnalysis(ctx, state, REPLAY_PANEL);
    paintReplayBar(ctx, state);
  } else if (aim) paintAimPlanDeck(ctx, state);
  else paintHud(ctx, state);
  if (state.phase === 'summary' && !state.shotName) paintNextCard(ctx, state);
  state.layout = finishLayout();
}

// v6.1 broadcast geometry. Cover: top bar 0..56, crowd 56..82,
// ice 82..640, crowd 640..666, HUD 666..800. Aim: ice 82..620,
// crowd 620..646, plan deck 646..800. Replay: ribbon 62..94,
// ice 100..716, panel 66..716, scrubber 724..792.
const ICE = { x: 0, y: 82, w: 1280, h: 558 };
const AIM_ICE = { x: 0, y: 82, w: 1280, h: 538 };
const REPLAY_ICE = { x: 10, y: 100, w: 800, h: 616 };
const REPLAY_PANEL = { x: 822, y: 66, w: 448, h: 650 };

export const SCENE = {
  ice: ICE,
  aimIce: AIM_ICE,
  replayIce: REPLAY_ICE,
  replayPanel: REPLAY_PANEL,
  hud: { x: 0, y: 666, w: 1280, h: 134 },
  aimDeck: { x: 0, y: 646, w: 1280, h: 154 },
};

function sceneKind(state) {
  const name = state.shotName;
  if (name === 'cover' || name === 'sweep') return 'cover';
  if (name === 'aim') return 'aim';
  if (name === 'replay' || name === 'takeout') return 'replay';
  if (name === 'cup' || name === 'summary') return 'cup';
  if (state.phase === 'title') return 'title';
  if (state.phase === 'over' || state.matchFinal) return 'cup';
  if (state.phase === 'replay') return 'replay';
  if (state.phase === 'aim') return 'aim';
  return 'cover';
}

function headline(state) {
  const speed = state.hitSpeed || 0;
  return `TRIAL 5/12 · DOUBLE TROUBLE · ${speed.toFixed(2)} m/s`;
}

// ---------------------------------------------------------------------
// v6.3 player placement. Candidate search scored with the REAL figure
// boxes from render-players playerBox(): body box (arms included, so
// it depends on the broom-head spot) and box.broomBox separately, the
// same boxes logged to the layout sidecar. A sprite rescale therefore
// re-solves placement instead of silently covering stones.
// Hard rules (huge penalty): clear of every stone disc +6px, clear of
// reserved boxes (marking labels, knot, HUD/top bar/board/panel, other
// figures), body outside the path corridor, and body + broom-head
// boxes FULLY inside the ice rect (fix2: ice overflow is a hard
// penalty on par with covering a stone, never a soft trade-off; the
// compact fix2 sprite fits inside on cover, aim and replay).
// ---------------------------------------------------------------------

// Fallback sprite extents only, used if render-players has no
// playerBox: v6.4 compact body, length 1.25S and shoulder width
// S = 1.80 stoneD, so length 2.25 stoneD.
const PLAYER_L = 2.25;
const PLAYER_W = 1.80;

function stoneDiameter(cam) {
  return 2 * SHEET.stoneR * cam.ppm * (cam.stoneDraw || 1);
}

function rotatedBox(cx, cy, angle, halfL, halfW) {
  const cos = Math.abs(Math.cos(angle));
  const sin = Math.abs(Math.sin(angle));
  const hw = halfL * cos + halfW * sin;
  const hh = halfL * sin + halfW * cos;
  return { l: cx - hw, t: cy - hh, r: cx + hw, b: cy + hh };
}

function stripBox(box, kind) {
  const out = { l: box.l, t: box.t, r: box.r, b: box.b, kind: kind || box.kind };
  // Keep the v6.3 measurement fields so the recorded body box also
  // carries shoulderW (layout-log preserves them into the sidecar).
  if (Number.isFinite(box.shoulderW) && box.shoulderW > 0) out.shoulderW = box.shoulderW;
  if (Number.isFinite(box.stoneD) && box.stoneD > 0) out.stoneD = box.stoneD;
  return out;
}

/** Approx body box for prefiltering (no broom, arms not grown). */
function figureBodyBox(kind, x, y, opts) {
  if (typeof players.playerBox === 'function') {
    const box = players.playerBox(kind, x, y, { ...opts, broom: false });
    if (box && [box.l, box.t, box.r, box.b].every(Number.isFinite)) {
      return stripBox(box, `figure-${kind}`);
    }
  }
  const D = opts.stoneD || 62;
  return stripBox(rotatedBox(x, y, opts.angle || 0, PLAYER_L * D / 2, PLAYER_W * D / 2),
    `figure-${kind}`);
}

/** Exact body + broom-head boxes for a chosen head spot, as drawn. */
function figureBoxesExact(kind, x, y, opts, head, broomAngle) {
  if (typeof players.playerBox === 'function') {
    // The renderer adds the +-0.15S sweep stroke to broomAt; pass the
    // same pre-offset makeSpot/drawPlayers use so the scored and
    // recorded broom-head box is the head as drawn at this phase,
    // not the stroke-shifted box a raw head would produce.
    let broomAt = head;
    if (kind === 'sweeper') {
      const swing = Math.sin(opts.phase || 0) * 0.15 * 1.8 * (opts.stoneD || 62);
      const angle = opts.angle || 0;
      broomAt = [head[0] + Math.sin(angle) * swing, head[1] - Math.cos(angle) * swing];
    }
    const box = players.playerBox(kind, x, y, { ...opts, broomAt, broomAngle });
    if (box && [box.l, box.t, box.r, box.b].every(Number.isFinite)) {
      return {
        bodyBox: stripBox(box, `figure-${kind}`),
        broomBox: box.broomBox
          ? stripBox(box.broomBox, `figure-${kind}-broom-head`)
          : broomHeadBox(head, broomAngle, opts.stoneD || 62, kind),
        shoulderBox: box.shoulderBox
          ? stripBox(box.shoulderBox, `figure-${kind}-shoulder`)
          : shoulderLineBox(kind, x, y, opts),
        shoulderW: Number.isFinite(box.shoulderW) && box.shoulderW > 0
          ? box.shoulderW : PLAYER_W * (opts.stoneD || 62),
      };
    }
  }
  const D = opts.stoneD || 62;
  return {
    bodyBox: figureBodyBox(kind, x, y, opts),
    broomBox: broomHeadBox(head, broomAngle, D, kind),
    shoulderBox: shoulderLineBox(kind, x, y, opts),
    shoulderW: PLAYER_W * D,
  };
}

/** Approx brush-head box for prefiltering: 1.0 x 0.4 stone diameters. */
function broomHeadBox(head, angle, D, kind) {
  return stripBox(rotatedBox(head[0], head[1], angle, 0.5 * D, 0.2 * D),
    `figure-${kind}-broom-head`);
}

/** Fallback shoulder-line box (only if render-players has no
 * shoulderBox): long side = fallback shoulder span, centred on the
 * fallback sprite's shoulder line, snapped to the facing's
 * dominant screen axis like render-players shoulderBox. */
function shoulderLineBox(kind, x, y, opts) {
  const D = opts.stoneD || 62;
  const angle = opts.angle || 0;
  const S = PLAYER_W * D;
  const thick = 0.39 * D;
  const cx = x + Math.cos(angle) * 0.36 * D;
  const cy = y + Math.sin(angle) * 0.36 * D;
  const facingHorizontal = Math.abs(Math.cos(angle)) >= Math.abs(Math.sin(angle));
  const w = facingHorizontal ? thick : S;
  const h = facingHorizontal ? S : thick;
  return {
    l: cx - w / 2, t: cy - h / 2, r: cx + w / 2, b: cy + h / 2,
    kind: `figure-${kind}-shoulder`, stoneD: D, shoulderW: S,
  };
}

function stoneDiscs(cam, state) {
  const discs = [];
  const list = (state && state.stones) || [];
  const r = SHEET.stoneR * cam.ppm * (cam.stoneDraw || 1);
  for (const stone of list) {
    if (!stone.alive) continue;
    const [sx, sy] = cam.toScreen(stone.x, stone.y);
    discs.push({ x: sx, y: sy, r });
  }
  const live = state && state.delivery;
  if (live && live.alive && list.indexOf(live) < 0) {
    const [sx, sy] = cam.toScreen(live.x, live.y);
    discs.push({ x: sx, y: sy, r });
  }
  // BEFORE ghosts on replay are stones too: never stand on them.
  for (const ghost of (state && state.analysis && state.analysis.beforeGhosts) || []) {
    const [sx, sy] = cam.toScreen(ghost.x, ghost.y);
    discs.push({ x: sx, y: sy, r: r + 3 });
  }
  return discs;
}

/** Gap from box to disc edge; negative when they overlap. */
function boxDiscGap(box, disc) {
  const cx = Math.max(box.l, Math.min(disc.x, box.r));
  const cy = Math.max(box.t, Math.min(disc.y, box.b));
  return Math.hypot(cx - disc.x, cy - disc.y) - disc.r;
}

function boxesOverlap(a, b) {
  return a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
}

/** Gap from box to a sampled polyline (0 when a point is inside). */
function boxPathGap(box, pts) {
  let best = Infinity;
  for (const pt of pts) {
    const dx = Math.max(box.l - pt[0], 0, pt[0] - box.r);
    const dy = Math.max(box.t - pt[1], 0, pt[1] - box.b);
    const gap = Math.hypot(dx, dy);
    if (gap < best) best = gap;
    if (best === 0) break;
  }
  return best;
}

function samplePts(pts, max) {
  if (pts.length <= max) return pts;
  const out = [];
  const step = (pts.length - 1) / (max - 1);
  for (let i = 0; i < max; i++) out.push(pts[Math.round(i * step)]);
  return out;
}

/** Hard-rule penalty for one box. corridor=null exempts the path test
 * (broom heads work the ice in front of the stone, on the line). */
function scoreBox(box, P, corridor) {
  let penalty = 0;
  const b = P.bounds;
  // Fix2: outside-ice is HARD, on par with covering a stone. The
  // v6.2 player-outside-ice gate must never be traded away for a
  // label/HUD/ring preference, so overflow outranks those penalties.
  // 0.6px tolerance matches the gate slack, so an exact ice-edge
  // anchor (float dust past the edge) is not charged as overflow.
  if (box.l < b.l - 0.6) penalty += 100000 + (b.l - box.l) * 6000;
  if (box.t < b.t - 0.6) penalty += 100000 + (b.t - box.t) * 6000;
  if (box.r > b.r + 0.6) penalty += 100000 + (box.r - b.r) * 6000;
  if (box.b > b.b + 0.6) penalty += 100000 + (box.b - b.b) * 6000;
  for (const disc of P.discs) {
    const gap = boxDiscGap(box, disc);
    // Stone/path are hard gates: they outrank label (42000) and
    // HUD/top-bar/scrubber (20000) reserved overlaps below, so the
    // search never trades a stone or path cover for a label cover.
    // The gate tests the stone's square box + 6px, which is
    // stricter at the corners than the disc gap, so test both.
    const ox = Math.min(box.r, disc.x + disc.r + 6) - Math.max(box.l, disc.x - disc.r - 6);
    const oy = Math.min(box.b, disc.y + disc.r + 6) - Math.max(box.t, disc.y - disc.r - 6);
    if (ox > 0 && oy > 0) penalty += 100000 + Math.min(ox, oy) * 6000;
    else if (gap < 6) penalty += 100000 + (6 - gap) * 6000; // stone + 6px gate
    else if (gap < 9) penalty += (9 - gap) * 700; // breathing room
  }
  for (const other of P.reserved) {
    if (boxesOverlap(box, other)) {
      const ox = Math.min(box.r, other.r) - Math.max(box.l, other.l);
      const oy = Math.min(box.b, other.b) - Math.max(box.t, other.t);
      // Hierarchy: stone/ice (100k) and corridor (80k) outrank
      // label/HUD/knot covers (70k, gated), which outrank figure-on-
      // figure overlap (60k, visual: two bodies must not merge into
      // one blob, but never at the cost of a gated cover).
      const kind = String(other.kind || '');
      const base = kind.startsWith('figure-') ? 60000 : 70000;
      penalty += base + ox * oy * 0.5;
    }
  }
  if (corridor != null && P.pathPts.length) {
    const gap = boxPathGap(box, P.pathPts);
    if (gap < corridor) penalty += 80000 + (corridor - gap) * 300;
  }
  return penalty;
}

function reachPenalty(dist, maxReach, D) {
  let penalty = 0;
  if (dist > maxReach) penalty += (dist - maxReach) * 25;
  if (dist < 1.05 * D) penalty += (1.05 * D - dist) * 10;
  return penalty;
}

function makeSpot(kind, x, y, angle, side, pose, head, broomAngle, exact, P, phase) {
  // Sweeper sprites add a sine stroke (+-0.15S) perpendicular to
  // facing; offset broomAt so the drawn head lands on the scored
  // head centre (render-players must use the same amplitude/sign).
  let broomAt = head;
  if (kind === 'sweeper') {
    const swing = Math.sin(phase || 0) * 0.15 * 1.8 * P.D; // +-0.15S, S = 1.8D
    broomAt = [head[0] + Math.sin(angle) * swing, head[1] - Math.cos(angle) * swing];
  }
  const { bodyBox, broomBox, shoulderBox } = exact;
  return {
    kind, x, y, angle, side, pose, phase: phase || 0,
    team: P.team, stoneD: P.D, head, broomAt, broomAngle, bodyBox, broomBox, shoulderBox,
    box: {
      l: Math.min(bodyBox.l, broomBox.l), t: Math.min(bodyBox.t, broomBox.t),
      r: Math.max(bodyBox.r, broomBox.r), b: Math.max(bodyBox.b, broomBox.b),
    },
  };
}

/** Joint exact rescore of prefiltered body x broom candidates. Each
 * body: {x,y,angle,side,opts,soft}; each broomFor(body) returns
 * [{head,broomAngle,soft}]. Corridor applies to the body only. */
function pickJoint(P, kind, bodies, broomFor, corridor, pose, phase) {
  let best = null;
  for (const body of bodies) {
    for (const broom of broomFor(body)) {
      const exact = figureBoxesExact(kind, body.x, body.y, body.opts, broom.head, broom.broomAngle);
      // Skip target broom may plant up to ~4.4D from the anchor
      // (grip-end geometry); sweepers/thrower stay within handle reach.
      const maxReach = kind === 'skip' ? 2.6 * P.D : 2.2 * exact.shoulderW + 0.6 * P.D;
      const reach = Math.hypot(broom.head[0] - body.x, broom.head[1] - body.y);
      // Score the sweeper brush with its +-0.15S stroke envelope
      // (perpendicular to facing) so the oscillating head never
      // reaches a stone at either end of the stroke; the recorded
      // box stays the head as drawn.
      let broomScoreBox = exact.broomBox;
      if (kind === 'sweeper') {
        const amp = 0.15 * exact.shoulderW;
        const ex = amp * Math.abs(Math.sin(body.angle));
        const ey = amp * Math.abs(Math.cos(body.angle));
        broomScoreBox = {
          l: exact.broomBox.l - ex, t: exact.broomBox.t - ey,
          r: exact.broomBox.r + ex, b: exact.broomBox.b + ey,
          kind: exact.broomBox.kind,
        };
      }
      let total = body.soft + broom.soft
        + scoreBox(exact.bodyBox, P, corridor)
        + scoreBox(broomScoreBox, P, null)
        + reachPenalty(reach, maxReach, P.D)
        + gripPenalty(P, kind, body, broom.head, exact.shoulderW);
      for (const other of P.reserved) {
        if (String(other.kind || '').endsWith('-broom-head') && boxesOverlap(exact.broomBox, other)) {
          total += 6000;
        }
      }
      if (body.extra) total += body.extra(exact.bodyBox);
      if (!best || total < best.total) best = { body, broom, exact, total };
    }
  }
  const { body, broom, exact } = best;
  return makeSpot(kind, body.x, body.y, body.angle, body.side, pose,
    broom.head, broom.broomAngle, exact, P, phase);
}

/** Broom grip-end penalty: the drawn shaft is one handle length
 * (2.2 shoulder widths) back from the head toward the hip anchor
 * (render-players shaftGeometry). A head planted too close to the
 * body shoots the grip end off the ice / into the panel, so charge
 * for a grip end outside the ice bounds. Hip anchors in local
 * units at stoneD 62, scaled by D/62. */
function gripPenalty(P, kind, body, head, shoulderW) {
  const u = P.D / 62;
  const side = body.side || 1;
  // Hip anchors mirror render-players shaftGeometry (local units at
  // stoneD 62, S = 111.6): sweeper far hip, skip/thrower broom-side hip.
  const local = kind === 'sweeper' ? [-20, side * 36]
    : kind === 'skip' ? [-17, -side * 33]
      : [-11, -side * 33];
  const cos = Math.cos(body.angle);
  const sin = Math.sin(body.angle);
  const hip = [
    body.x + (local[0] * cos - local[1] * sin) * u,
    body.y + (local[0] * sin + local[1] * cos) * u,
  ];
  const dx = head[0] - hip[0];
  const dy = head[1] - hip[1];
  const len = Math.hypot(dx, dy) || 1;
  const handle = (kind === 'sweeper' ? 2.2 : kind === 'skip' ? 1.35 : 1.55) * shoulderW;
  const gx = head[0] - (dx / len) * handle;
  const gy = head[1] - (dy / len) * handle;
  const b = P.bounds;
  const out = Math.max(0, b.l - gx) + Math.max(0, gx - b.r)
    + Math.max(0, b.t - gy) + Math.max(0, gy - b.b);
  return out > 0 ? 20000 + out * 500 : 0;
}

function topBy(list, n) {
  return list.sort((a, b) => a.approx - b.approx).slice(0, n);
}

/** One sweeper: body outside the +-1.2D path corridor on its side,
 * brush head 0.58-1.13D ahead of the stone (v6.4 spec 0.5-1.2D,
 * centre projected on the travel direction), angled ~43 degrees
 * across the path, within broom-handle reach. The stone+6px box
 * gate pushes the chosen brush toward the upper end of that range
 * and/or sideways clear of the guard, never onto a stone. */
function pickSweeper(P, stone, sign, phase) {
  const D = P.D;
  const [sx, sy] = P.cam.toScreen(stone.x, stone.y);
  const speed = Math.hypot(stone.vx || 0, stone.vy || 0);
  let ax = speed > 0.05 ? stone.vx / speed : 1;
  let ay = speed > 0.05 ? -stone.vy / speed : 0;
  if (ax < 0.25) { ax = 1; ay = 0; }
  const len = Math.hypot(ax, ay) || 1;
  ax /= len; ay /= len;
  const px = -ay;
  const py = ax;
  const angle = Math.atan2(ay, ax);
  const opts = { team: P.team, stoneD: D, angle, side: sign, phase, pose: 'sweep' };

  const bodies = [];
  // Along range extends past the stone: on replay the stone sits
  // near the left ice edge, so the anchor may need to sit ahead of
  // the stone's x for the body to fit inside. Soft target is the
  // compact reference pose: anchor beside/slightly behind the stone
  // (along -0.75D) with the S-wide body just outside the +-1.2D
  // corridor (lat 2.2D, inner edge ~1.3D off the line). Hard
  // stone/path/ice penalties still decide every candidate.
  for (let along = -3.4; along <= 1.21; along += P.fast ? 0.44 : 0.22) {
    for (let lat = 1.8; lat <= 3.61; lat += P.fast ? 0.3 : 0.15) {
      const x = sx + (ax * along + px * lat * sign) * D;
      const y = sy + (ay * along + py * lat * sign) * D;
      const soft = Math.hypot(along + 0.55, (lat - 2.2) * 1.4) * D * 0.55;
      bodies.push({
        x, y, angle, side: sign, opts, soft,
        approx: soft + scoreBox(figureBodyBox('sweeper', x, y, opts), P, 1.2 * D + 4),
      });
    }
  }
  const broomAngle = angle + sign * 0.75;
  const brooms = [];
  for (const along of [0.58, 0.69, 0.80, 0.91, 1.02, 1.10, 1.16]) {
    for (let lat = 0.05; lat <= 1.13; lat += 0.13) {
      const head = [
        sx + (ax * along + px * lat * sign) * D,
        sy + (ay * along + py * lat * sign) * D,
      ];
      const soft = Math.hypot(along - 1.02, (lat - 0.45) * 1.2) * D * 0.55;
      brooms.push({
        head, broomAngle, soft,
        approx: soft + scoreBox(broomHeadBox(head, broomAngle, D, 'sweeper'), P, null),
      });
    }
  }
  const topBroooms = topBy(brooms, P.fast ? 12 : brooms.length);
  return pickJoint(P, 'sweeper', topBy(bodies, P.fast ? 24 : 64), () => topBroooms,
    1.2 * D + 4, 'sweep', phase);
}

/** Skip beside/behind the house, upright vertical (fix2: body axis
 * vertical on screen, head north, angle -PI/2 on every shot):
 * body-box centre outside the 12-ft ring plus a stone radius, target
 * broom head planted toward the tee with its face pointing at it.
 * Cover/aim prefer the top-right corner (bubble room to its left);
 * replay prefers the right side lower down (clear of the banner,
 * the flight arrows and the scrubber). The compact standing-skip
 * footprint is what lets vertical + inside-ice + inside-board +
 * centre-outside-ring hold at once in that corner. */
function pickSkip(P) {
  const D = P.D;
  // Gate is centre outside houseR + stone radius; +0.5px margin
  // (recorded boxes round to 0.1px, gate slack is 0.6px). The
  // upright skip's ice-corner centre sits ~1px past the gate on
  // aim, so a larger margin would push it back inside the ring.
  const minCentre = P.houseR + D / 2 + 0.5;
  const angles = [-Math.PI / 2]; // upright vertical, head north (fix2)
  const x0 = P.kind === 'replay' ? 70 : 560;
  const x1 = P.kind === 'replay' ? 770 : 1230;
  const y0 = P.kind === 'replay' ? 130 : 84;
  const y1 = P.kind === 'replay' ? 690 : 640;
  const bodies = [];
  for (const angle of angles) {
    // Candidate rows that put the body edge just clear of the top
    // bar (cover/aim, bar ends y=56) or just above the BACK label /
    // scrubber (replay, label t=694, scrubber t=724). The plain
    // grid steps over the narrow cover window between the bar and
    // the top house stone's +6px box, so without these rows the
    // skip body overlaps the bar by ~4px. Scoring still decides:
    // stone/path/ring penalties outrank these edges.
    const ys = [];
    for (let y = y0; y <= y1; y += P.fast ? 26 : (y < 190 ? 6.5 : 13)) ys.push(y);
    const xs = [];
    for (let x = x0; x <= x1; x += P.fast ? 40 : 10) xs.push(x);
    if (!P.fast) {
      // Exact ice-edge anchors: the upright skip's clean corner sits
      // flush against the top ice edge and the end board (cover/aim)
      // or the right ice edge (replay); the plain grid steps over
      // that narrow window and would strand the centre inside the
      // ring or the body across the board. Scoring still decides.
      const probe = figureBodyBox('skip', 0, 0, { team: P.team, stoneD: D, angle, side: 1, pose: 'target' });
      for (const y of [P.bounds.t - probe.t, P.bounds.b - probe.b]) {
        if (y >= y0 - 60 && y <= y1 + 60) ys.push(y);
      }
      for (const x of [P.bounds.r - probe.r, P.bounds.l - probe.l]) {
        if (x >= x0 - 60 && x <= x1 + 60) xs.push(x);
      }
    }
    for (const x of xs) {
      for (const y of ys) {
        const side = y <= P.tee[1] ? 1 : -1;
        const opts = { team: P.team, stoneD: D, angle, side, pose: 'target' };
        const bodyBox = figureBodyBox('skip', x, y, opts);
        const cx = (bodyBox.l + bodyBox.r) / 2;
        const cy = (bodyBox.t + bodyBox.b) / 2;
        const centreDist = Math.hypot(cx - P.tee[0], cy - P.tee[1]);
        let soft = Math.abs(centreDist - (P.houseR + 0.8 * D)) * 0.4
          + (P.kind === 'replay' ? (cy < P.tee[1] ? 70 : 0) : (cy > P.tee[1] ? 40000 : 0))
          + (cx < P.tee[0] ? 90000 + (P.tee[0] - cx) * 200 : 0); // body centre behind the tee (gated)
        if (centreDist <= minCentre) soft += 90000 + (minCentre - centreDist) * 400;
        bodies.push({
          x, y, angle, side, opts, soft,
          approx: soft + scoreBox(bodyBox, P, 0.6 * D + 4),
          extra: (exactBox) => {
            const ex = (exactBox.l + exactBox.r) / 2;
            const ey = (exactBox.t + exactBox.b) / 2;
            const dist = Math.hypot(ex - P.tee[0], ey - P.tee[1]);
            let penalty = dist <= minCentre ? 90000 + (minCentre - dist) * 400 : 0;
            if (ex < P.tee[0]) penalty += 90000 + (P.tee[0] - ex) * 200;
            // Pointing arm (0.87S to the side) must stay on the ice:
            // a skip flush with the board has its arm cropped off
            // frame. Upright skip: tip is side * 0.97S east/west.
            const tipX = x + side * 0.87 * 1.8 * D;
            const outTip = Math.max(0, tipX - P.bounds.r) + Math.max(0, P.bounds.l - tipX);
            if (outTip > 0) penalty += 30000 + outTip * 400;
            return penalty;
          },
        });
      }
    }
  }
  const broomFor = (body) => {
    // Reference skip (sprite 3): upright, one arm pointing, the
    // other holding the broom planted beside the feet on the
    // broom-hand side, brush flat on the ice. Head candidates are
    // in the skip's local frame (facing +x local, angle -PI/2 on
    // screen): behind the hem and to the broom-hand side, never a
    // long reach toward the tee that stretches the arm across the
    // house. The skip stands outside the ring beside/behind the
    // house, so the planted brush sits at the ring edge.
    const S = 1.8 * D;
    const out = [];
    for (const backS of [0.35, 0.55, 0.75]) {
      for (const sideS of [0.60, 0.72, 0.85]) {
        const lx = -backS * S;
        const ly = -body.side * sideS * S;
        const cos = Math.cos(body.angle);
        const sin = Math.sin(body.angle);
        const head = [body.x + lx * cos - ly * sin, body.y + lx * sin + ly * cos];
        out.push({
          head,
          broomAngle: 0, // brush long axis horizontal, as in the ref
          soft: Math.hypot(backS - 0.55, sideS - 0.72) * D,
        });
      }
    }
    return out;
  };
  // Wider prefilter than the other roles: the skip's clean spots
  // can rank below many approx-cheap bodies whose exact broom /
  // ring score then blows up, which used to strand the replay
  // skip under the scrubber.
  return pickJoint(P, 'skip', topBy(bodies, P.fast ? 60 : 480), broomFor, 0.6 * D + 4, 'target', 0);
}

/** Thrower, aim only: setup crouch beside the hack, clear of the aim
 * corridor, broom planted on the ice beside them. Exactly one. */
function pickThrower(P) {
  const D = P.D;
  const [hackSx, hackSy] = P.cam.toScreen(SHEET.hackX, 0);
  const bodies = [];
  for (const sign of [1, -1]) {
    const opts = { team: P.team, stoneD: D, angle: 0, side: sign, pose: 'setup' };
    for (let dx = 0.7; dx <= 3.11; dx += 0.2) {
      for (let dy = 1.55; dy <= 2.91; dy += 0.225) {
        const x = hackSx + dx * D;
        const y = hackSy + sign * dy * D;
        const soft = Math.hypot(dx - 1.9, (dy - 2.1) * 1.3) * D * 0.55 + (sign < 0 ? 40 : 0);
        bodies.push({
          x, y, angle: 0, side: sign, opts, soft,
          approx: soft + scoreBox(figureBodyBox('thrower', x, y, opts), P, 0.6 * D + 4),
        });
      }
    }
  }
  const broomFor = (body) => [[1.25, -0.55], [1.0, -0.95], [0.55, -1.25], [1.45, 0.1]]
    .map(([ox, oy]) => ({
      head: [body.x + ox * D, body.y + body.side * oy * D],
      broomAngle: body.side * 0.75,
      soft: 0,
    }));
  return pickJoint(P, 'thrower', topBy(bodies, 40), broomFor, 0.6 * D + 4, 'setup', 0);
}

const castCache = new Map();

function placePlayers(cam, state, kind, paths, boxes) {
  const delivery = state.delivery;
  const cacheKey = [
    kind, state.thrower || 'hong', state.sweeping ? 1 : 0,
    delivery && delivery.alive
      ? Math.round(delivery.x / 0.35) + ':' + Math.round(delivery.y / 0.35) : '-',
    (state.stones || []).map((st) => st.id + ':' + st.x.toFixed(2) + ':' + st.y.toFixed(2) + ':' + (st.alive ? 1 : 0)).join(','),
    (state.knots || []).map((k) => k.x + ':' + k.y).join(','),
  ].join('|');
  const cached = castCache.get(cacheKey);
  if (cached) {
    for (const spot of cached) boxes.push(spot.bodyBox, spot.broomBox);
    return cached;
  }
  const D = stoneDiameter(cam);
  const rect = cam.rect;
  const boardR = kind === 'replay' ? rect.x + rect.w - 2 : Math.min(rect.x + rect.w - 2, 1246);
  // Reserved before figures: marking labels, hack/board marks. The
  // house AABB and lane ribbons are not obstacles (figures stand beside
  // the house; ribbons paint under people), the knot point is.
  const reserved = boxes.filter((box) => box && typeof box.kind === 'string'
    && box.kind !== 'house' && !box.kind.startsWith('lane-') && box.kind !== 'ghost');
  for (const knot of state.knots || []) {
    const [kx, ky] = cam.toScreen(knot.x, knot.y);
    reserved.push({ l: kx - 20, t: ky - 20, r: kx + 20, b: ky + 20, kind: 'knot' });
  }
  // HUD / top bar / panel / banner / scrubber: hard obstacles.
  if (kind === 'cover') {
    reserved.push({ l: 0, t: 0, r: 1280, b: 56, kind: 'hud' });
    reserved.push({ l: 0, t: 666, r: 1280, b: 800, kind: 'hud' });
  } else if (kind === 'aim') {
    reserved.push({ l: 0, t: 0, r: 1280, b: 56, kind: 'hud' });
    reserved.push({ l: 0, t: 646, r: 1280, b: 800, kind: 'hud' });
  } else if (kind === 'replay') {
    reserved.push({ l: 822, t: 66, r: 1270, b: 716, kind: 'hud' });
    reserved.push({ l: 10, t: 724, r: 1270, b: 792, kind: 'hud' });
    reserved.push({ l: 200, t: 58, r: 620, b: 98, kind: 'hud' });
  }
  const discs = stoneDiscs(cam, state);
  let pathPts = [];
  if (kind === 'replay') {
    for (const flight of state.flights || []) {
      if (flight.team !== 'bach') continue;
      for (const pt of flight.points || []) pathPts.push(cam.toScreen(pt.x, pt.y));
    }
  } else {
    pathPts = (paths.wet || []).map((pt) => cam.toScreen(pt.x, pt.y));
    const end = (paths.wet || [])[(paths.wet || []).length - 1];
    if (end) {
      const [gx, gy] = cam.toScreen(end.x, end.y);
      discs.push({ x: gx, y: gy, r: D / 2 }); // ghost on the button
    }
  }
  const P = {
    cam, state, kind, D,
    team: state.thrower || 'hong',
    discs,
    reserved,
    pathPts: samplePts(pathPts, 72),
    fast: !state.shotName,
    tee: cam.toScreen(SHEET.teeX, 0),
    houseR: SHEET.houseR * cam.ppm,
    bounds: { l: rect.x + 2, t: rect.y + 2, r: boardR, b: rect.y + rect.h - 2 },
  };
  const cast = [];
  const add = (spot) => {
    if (!spot) return;
    cast.push(spot);
    // Reserve body + broom head before any label painter runs.
    boxes.push(spot.bodyBox, spot.broomBox);
    P.reserved.push(spot.bodyBox, spot.broomBox);
  };
  const phase = state.broomPhase || 0;
  if (kind === 'aim') {
    add(pickThrower(P)); // exactly one thrower, aim only
    add(pickSkip(P));
    if (castCache.size > 8) castCache.clear();
    castCache.set(cacheKey, cast);
    return cast;
  }
  const stone = state.delivery;
  if (stone && stone.alive && (kind === 'replay' || stone.moving || state.sweeping)) {
    add(pickSweeper(P, stone, -1, phase));
    add(pickSweeper(P, stone, 1, phase + 1.2));
  }
  add(pickSkip(P));
  // Cover/replay: NO thrower. After release the hack area stays clean.
  if (castCache.size > 8) castCache.clear();
  castCache.set(cacheKey, cast);
  return cast;
}

function drawCast(ctx, cam, state, kind, cast, boxes) {
  drawPlayers(ctx, cam, state, cast);
}

function drawPlayers(ctx, cam, state, cast) {
  for (const spot of cast) {
    const phase = spot.kind === 'sweeper'
      ? (state.broomPhase || 0) + (spot.side < 0 ? 0 : 1.2) : spot.phase;
    let broomAt = spot.broomAt;
    if (spot.kind === 'sweeper') {
      const swing = Math.sin(phase) * 0.15 * 1.8 * spot.stoneD; // +-0.15S
      broomAt = [spot.head[0] + Math.sin(spot.angle) * swing,
        spot.head[1] - Math.cos(spot.angle) * swing];
    }
    const opts = {
      team: spot.team,
      stoneD: spot.stoneD,
      angle: spot.angle,
      phase,
      side: spot.side,
      pose: spot.pose,
      broomAt,
      broomAngle: spot.broomAngle,
    };
    const fn = spot.kind === 'sweeper' ? players.drawSweeper
      : spot.kind === 'skip' ? players.drawSkip
        : players.drawThrower;
    if (typeof fn === 'function') {
      fn(ctx, spot.x, spot.y, opts); // draw* logs broom-head + shoulder
    } else {
      drawFigureFallback(ctx, spot, phase);
      noteBox('main', spot.broomBox);
      if (spot.shoulderBox) noteBox('main', spot.shoulderBox);
    }
    // Log the body box placement actually used (broom head separate).
    noteBox('main', spot.bodyBox);
  }
}

/** HURRY HARD! as the skip's speech bubble, tail to the skip. Grid
 * search near the skip: never over a stone (+6px), figure, tag, knot
 * label, marking, the house circle, or the dashed path corridor. */
function paintHurryBubble(ctx, cam, state, cast, boxes, paths) {
  const skip = cast.find((spot) => spot.kind === 'skip');
  if (!skip) return;
  const label = 'HURRY HARD!';
  const w = labelWidth(20, label) + 18;
  const h = 36;
  const D = skip.stoneD;
  const discs = stoneDiscs(cam, state);
  const [teeSx, teeSy] = cam.toScreen(SHEET.teeX, 0);
  const houseR = SHEET.houseR * cam.ppm;
  const pathPts = samplePts(((paths && paths.wet) || []).map((pt) => cam.toScreen(pt.x, pt.y)), 140);
  let chosen = null;
  let bestScore = Infinity;
  for (let x = Math.max(cam.rect.x + 4, skip.box.l - w - 240); x <= Math.min(1246 - w, skip.box.r); x += 16) {
    // Fix2: bubble fully inside the sheet (was y=60, crossing the
    // top ice edge at y=82 and failing label-crosses-sheet).
    for (let y = cam.rect.y + 4; y <= cam.rect.y + cam.rect.h - h - 4; y += 16) {
      const box = { l: x, t: y, r: x + w, b: y + h };
      const cx = Math.max(box.l, Math.min(teeSx, box.r));
      const cy = Math.max(box.t, Math.min(teeSy, box.b));
      if (Math.hypot(cx - teeSx, cy - teeSy) < houseR + 2) continue;
      if (discs.some((disc) => boxDiscGap(box, disc) < 6)) continue;
      if (boxes.some((other) => boxesOverlap(box, other))) continue;
      if (pathPts.length && boxPathGap(box, pathPts) < 0.6 * D) continue;
      const score = Math.hypot(x + w / 2 - skip.x, y + h / 2 - skip.y)
        + (y + h / 2 > teeSy ? 30 : 0);
      if (score < bestScore) { bestScore = score; chosen = box; }
    }
  }
  if (!chosen) {
    const x = Math.max(cam.rect.x + 4, Math.min(skip.box.l - w - 12, 1246 - w));
    const y = Math.max(cam.rect.y + 4, skip.box.t + 8);
    chosen = { l: x, t: y, r: x + w, b: y + h };
  }
  // Tail from the bubble edge nearest the skip to the skip's head.
  const headX = skip.x + Math.cos(skip.angle) * spotHeadOffset(skip);
  const headY = skip.y + Math.sin(skip.angle) * spotHeadOffset(skip);
  const tailX = headX < chosen.l ? chosen.l + 4 : chosen.r - 4;
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#B3261E';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(tailX, chosen.t + 10);
  ctx.lineTo(headX, headY);
  ctx.lineTo(tailX, chosen.b - 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  roundRect(ctx, chosen.l, chosen.t, w, h, 10);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.stroke();
  text(ctx, label, chosen.l + 9, chosen.t + 6, 20, '#B3261E', 'left');
  boxes.push(chosen);
  noteLabel('main', chosen);
}

function spotHeadOffset(spot) {
  // Skip head centre is 0.30 S ahead of the anchor (render-players
  // drawHead), i.e. 0.54 stone diameters.
  return 0.54 * spot.stoneD;
}

// ---------------------------------------------------------------------
// Dry (unswept) curve. Cover: curve only, no tag (F2). Aim: curve plus
// the DRY -> GUARD tag beside the split, inside the sheet (F2/F4).
// ---------------------------------------------------------------------

function dryScreenPts(cam, state, paths, toGuard) {
  const dry = paths.dry || [];
  if (dry.length < 2) return [];
  let guard = null;
  if (toGuard) {
    const end = dry[dry.length - 1];
    let best = Infinity;
    for (const stone of state.stones || []) {
      if (!stone.alive || stone.team === (state.thrower || 'hong')) continue;
      const d = Math.hypot(stone.x - end.x, stone.y - end.y);
      if (d < best) { best = d; guard = stone; }
    }
    if (best > 2.5) guard = null;
  }
  const world = dry.filter((pt) => !guard || pt.x <= guard.x + 0.02);
  if (guard) world.push({ x: guard.x, y: guard.y });
  let pts = world.map((pt) => cam.toScreen(pt.x, pt.y));
  pts = smoothLine(pts);
  if (guard) pts = trimLineEnd(pts, SHEET.stoneR * cam.ppm * (cam.stoneDraw || 1));
  return pts;
}

function paintDryLine(ctx, cam, state, paths, toGuard) {
  const pts = dryScreenPts(cam, state, paths, toGuard);
  if (pts.length < 2) return;
  if (!toGuard) {
    // Aim with no sweep heat: wet == dry, the aim line already is the
    // dry line; drawing both only muddies the dash. Tag still paints.
    const wet = (paths.wet || []).map((pt) => cam.toScreen(pt.x, pt.y));
    let separated = false;
    for (const pt of pts) {
      let gap = Infinity;
      for (const other of wet) gap = Math.min(gap, Math.hypot(other[0] - pt[0], other[1] - pt[1]));
      if (gap > 6) { separated = true; break; }
    }
    if (!separated) return;
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(cam.rect.x, cam.rect.y, cam.rect.w, cam.rect.h);
  ctx.clip();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.setLineDash([9, 7]);
  ctx.strokeStyle = 'rgba(42,52,68,0.76)';
  ctx.lineWidth = 3.5;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
  notePath('unswept', pts);
}

function paintDryTag(ctx, cam, state, paths, boxes) {
  const pts = dryScreenPts(cam, state, paths, false);
  if (pts.length < 3) return;
  const label = 'DRY → GUARD';
  const size = 13;
  const w = labelWidth(size, label) + 14;
  const h = size + 9;
  const discs = stoneDiscs(cam, state);
  const [teeSx, teeSy] = cam.toScreen(SHEET.teeX, 0);
  const houseR = SHEET.houseR * cam.ppm;
  // Anchor where the dry line has split away from the aim line.
  const wet = (paths.wet || []).map((pt) => cam.toScreen(pt.x, pt.y));
  let anchor = pts[Math.floor(pts.length * 0.62)];
  let bestGap = -1;
  for (let i = 0; i < pts.length; i++) {
    if (pts[i][0] < 300 || pts[i][0] > 900) continue;
    let gap = Infinity;
    for (const pt of wet) gap = Math.min(gap, Math.hypot(pt[0] - pts[i][0], pt[1] - pts[i][1]));
    if (gap > bestGap) { bestGap = gap; anchor = pts[i]; }
  }
  const slots = [
    [anchor[0] - w / 2, anchor[1] + 18],
    [anchor[0] - w / 2, anchor[1] - h - 18],
    [anchor[0] + 18, anchor[1] - h / 2],
    [anchor[0] - w - 18, anchor[1] - h / 2],
    [anchor[0] - w / 2 - 60, anchor[1] + 22],
    [anchor[0] - w / 2 + 60, anchor[1] + 22],
    [anchor[0] - w / 2 - 60, anchor[1] - h - 22],
    [anchor[0] - w / 2 + 60, anchor[1] - h - 22],
  ];
  for (const [x, y] of slots) {
    const box = { l: x, t: y, r: x + w, b: y + h };
    if (box.l < cam.rect.x + 4 || box.t < cam.rect.y + 4
      || box.r > 1246 || box.b > cam.rect.y + cam.rect.h - 4) continue;
    const cx = Math.max(box.l, Math.min(teeSx, box.r));
    const cy = Math.max(box.t, Math.min(teeSy, box.b));
    if (Math.hypot(cx - teeSx, cy - teeSy) < houseR + 2) continue;
    if (discs.some((disc) => boxDiscGap(box, disc) < 0)) continue;
    if (boxes.some((other) => boxesOverlap(box, other))) continue;
    roundRect(ctx, x, y, w, h, 7);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(42,52,68,0.76)';
    ctx.stroke();
    text(ctx, label, x + 7, y + 4, size, '#2A3444', 'left');
    boxes.push(box);
    noteLabel('main', box);
    return;
  }
}

function smoothLine(pts) {
  let out = pts;
  for (let pass = 0; pass < 2; pass++) {
    const next = [out[0]];
    for (let i = 1; i < out.length - 1; i++) {
      next.push([
        (out[i - 1][0] + out[i][0] * 2 + out[i + 1][0]) / 4,
        (out[i - 1][1] + out[i][1] * 2 + out[i + 1][1]) / 4,
      ]);
    }
    next.push(out[out.length - 1]);
    out = next;
  }
  return out;
}

function trimLineEnd(pts, trim) {
  const out = pts.slice();
  let left = trim;
  while (out.length > 2 && left > 0) {
    const a = out[out.length - 2];
    const b = out[out.length - 1];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len <= left) {
      left -= len;
      out.pop();
    } else {
      const t = (len - left) / len;
      out[out.length - 1] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      left = 0;
    }
  }
  return out;
}

// ---------------------------------------------------------------------
// Fallback figure (only if render-players.js lacks drawSweeper /
// drawSkip / drawThrower). Slim elongated person in stoneD units:
// shoulder span 1.75 stoneD, torso length ~1.5x shoulder width, legs
// in stride, both arms to the broom head placement chose.
// Hồng Hạc red-lacquer, Bạch Ngọc jade/teal, both gold trim.
// ---------------------------------------------------------------------

function drawFigureFallback(ctx, spot, phase) {
  const d = spot.stoneD;
  const hong = spot.team !== 'bach';
  const jacket = hong ? '#B3261E' : '#0E7A66';
  const jacketDark = hong ? '#7A1712' : '#084C40';
  const bob = spot.pose === 'sweep' ? Math.sin(phase || 0) * 0.03 : 0;
  // Broom head in local (facing +x) stoneD units.
  const dx = (spot.head[0] - spot.x) / d;
  const dy = (spot.head[1] - spot.y) / d;
  const cos = Math.cos(-spot.angle);
  const sin = Math.sin(-spot.angle);
  const broom = [dx * cos - dy * sin, dx * sin + dy * cos];
  ctx.save();
  ctx.translate(spot.x, spot.y);
  ctx.rotate(spot.angle || 0);
  ctx.scale(d, d);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.fillStyle = 'rgba(43,27,18,0.30)';
  ctx.beginPath();
  ctx.ellipse(-0.05, 0.12, 1.05, 0.72, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.translate(0, bob);
  // Legs in stride, shoes at the tail; setup = crouch stance.
  ctx.strokeStyle = '#2E1D16';
  ctx.lineWidth = 0.17;
  const legs = spot.pose === 'setup'
    ? [[-0.3, 0.26, -0.85, 0.55], [-0.3, -0.26, -0.85, -0.55]]
    : [[-0.3, 0.24, -1.05, 0.42], [-0.3, -0.24, -0.95, -0.5]];
  for (const [x0, y0, x1, y1] of legs) {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo((x0 + x1) / 2, (y0 + y1) / 2 + 0.05);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    ctx.fillStyle = '#FFF8EC';
    ctx.strokeStyle = '#C9A227';
    ctx.lineWidth = 0.04;
    ctx.beginPath();
    ctx.ellipse(x1 - 0.05, y1, 0.15, 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#2E1D16';
    ctx.lineWidth = 0.17;
  }
  // Elongated torso: lacquer jacket, gold trim, centre stripe.
  roundRect(ctx, -0.55, -0.62, 1.1, 1.24, 0.3);
  ctx.fillStyle = jacket;
  ctx.fill();
  ctx.lineWidth = 0.05;
  ctx.strokeStyle = '#C9A227';
  ctx.stroke();
  roundRect(ctx, -0.43, -0.5, 0.86, 1.0, 0.24);
  ctx.fillStyle = jacketDark;
  ctx.fill();
  ctx.strokeStyle = '#F2D16B';
  ctx.lineWidth = 0.06;
  ctx.beginPath();
  ctx.moveTo(-0.4, 0);
  ctx.lineTo(0.42, 0);
  ctx.stroke();
  // Shoulders at +-0.68 with caps: span 1.75 stoneD.
  for (const sgn of [-1, 1]) {
    ctx.fillStyle = jacket;
    ctx.beginPath();
    ctx.arc(0.36, sgn * 0.68, 0.195, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 0.045;
    ctx.strokeStyle = '#C9A227';
    ctx.stroke();
  }
  // Both arms to hands on the broom shaft, head where placement put it.
  const hands = [
    [broom[0] * 0.55, broom[1] * 0.55 + 0.12],
    [broom[0] * 0.78, broom[1] * 0.78 - 0.08],
  ];
  ctx.strokeStyle = jacket;
  ctx.lineWidth = 0.16;
  hands.forEach(([hx, hy], i) => {
    ctx.beginPath();
    ctx.moveTo(0.36, (i === 0 ? 1 : -1) * 0.68);
    ctx.lineTo(hx, hy);
    ctx.stroke();
  });
  ctx.strokeStyle = '#8A6A12';
  ctx.lineWidth = 0.06;
  ctx.beginPath();
  ctx.moveTo(hands[0][0], hands[0][1]);
  ctx.lineTo(broom[0], broom[1]);
  ctx.stroke();
  ctx.save();
  ctx.translate(broom[0], broom[1]);
  ctx.rotate((spot.broomAngle || 0) - (spot.angle || 0));
  roundRect(ctx, -0.5, -0.2, 1.0, 0.4, 0.08);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 0.04;
  ctx.strokeStyle = '#2B1B12';
  ctx.stroke();
  ctx.fillStyle = jacket;
  ctx.fillRect(-0.5, -0.07, 1.0, 0.14);
  ctx.restore();
  ctx.fillStyle = '#F4D2B0';
  for (const [hx, hy] of hands) {
    ctx.beginPath();
    ctx.arc(hx, hy, 0.1, 0, Math.PI * 2);
    ctx.fill();
  }
  // Small head: skin, dark hair, gold headband; never hides shoulders.
  ctx.fillStyle = '#2B1B12';
  ctx.beginPath();
  ctx.ellipse(0.58, 0, 0.2, 0.24, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#F4D2B0';
  ctx.beginPath();
  ctx.arc(0.72, 0, 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 0.03;
  ctx.strokeStyle = '#2B1B12';
  ctx.stroke();
  ctx.strokeStyle = '#F2D16B';
  ctx.lineWidth = 0.08;
  ctx.beginPath();
  ctx.arc(0.7, 0, 0.21, -1.15, 1.15);
  ctx.stroke();
  ctx.restore();
}
