/** Broadcast frame: cover, aim deck, replay and the playable match.
 * v6.2 layout (Worker B): human-scale players on every in-play screen.
 * Shoulder width = 2.0x the drawn stone diameter (spec 1.8-2.2x), same
 * world scale on cover/aim/replay because stoneD derives from cam.ppm.
 * Player boxes are reserved in `boxes` BEFORE any label painter runs, so
 * the speed pill, knot whisper and STOPS HERE label route around people
 * (that reservation is what flips STOPS HERE inside the side board).
 * Sprite contract with render-players.js (landed): scene painters
 * paintSweepers/paintSkip/paintThrower(ctx, cam, state, boxes, opts)
 * place at human scale with part-level stone avoidance, log
 * figure-sweeper/figure-skip/figure-thrower boxes, and paintSkip
 * draws the HURRY HARD! bubble. This file owns scene order and the
 * skip/thrower anchor spots; the local fallback cast below only runs
 * if those painters are absent. */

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
  for (const box of markingBoxes) boxes.push(box);
  // Reserve the side-board strip so every label painter flips inside
  // the sheet instead of crossing the board (F4 STOPS HERE).
  if (cam.v6) boxes.push({ l: 1246, t: iceRect.y, r: 1280, b: iceRect.y + iceRect.h, kind: 'board-reserve' });
  const paths = shotPaths(state);
  const spritePainters = typeof players.paintSweepers === 'function'
    && typeof players.paintSkip === 'function'
    && typeof players.paintThrower === 'function';
  // F1: reserve player boxes before lanes/labels paint. Sprite painters
  // reserve sweepers themselves; the fallback cast reserves everyone.
  const cast = spritePainters ? null : placePlayers(cam, state, kind, paths, boxes);
  if (spritePainters && !aim && !replay && typeof players.reserveSweepers === 'function') {
    players.reserveSweepers(cam, state, boxes);
  }
  if (!replay) paintLanes(ctx, cam, state, boxes, []);
  if (aim) {
    paintDryLine(ctx, cam, state, paths, false);
    // Thrower + skip first: their boxes make STOPS HERE flip inside.
    drawCast(ctx, cam, state, kind, cast, boxes, spritePainters);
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
  if (!aim) drawCast(ctx, cam, state, kind, cast, boxes, spritePainters);
  if (!aim && !replay) {
    // Speed/bend pill last among tags: it routes around players+bubble.
    const readout = travelReadout(state);
    readout.bend = pathBend(paths.wet, paths.dry);
    paintReadout(ctx, cam, state, readout, boxes);
    if (!spritePainters) paintHurryBubble(ctx, cam, state, cast, boxes);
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
// F1 player placement. One world scale: stoneD is the drawn stone
// diameter on this camera (cover/aim 62px, replay 83px), shoulder
// 2.0 x stoneD, body box 2.2 (along facing) x 2.0 (across) stoneD.
// Sweepers sit to the sides of the stone path, skip centre outside the
// 12-ft ring behind the tee, thrower at the hack. A spot is hard-
// rejected if its box leaves the ice, crosses the side board, covers a
// stone disc / marking label / another player, or covers a protected
// path point (predicted arc ahead, aim line, replay exit arrows).
// ---------------------------------------------------------------------

const PLAYER_L = 2.2;
const PLAYER_W = 2.0;

function stoneDiameter(cam) {
  return 2 * SHEET.stoneR * cam.ppm * (cam.stoneDraw || 1);
}

function playerBox(x, y, angle, stoneD) {
  const l = PLAYER_L * stoneD;
  const w = PLAYER_W * stoneD;
  const cos = Math.abs(Math.cos(angle));
  const sin = Math.abs(Math.sin(angle));
  const bw = l * cos + w * sin;
  const bh = l * sin + w * cos;
  return { l: x - bw / 2, t: y - bh / 2, r: x + bw / 2, b: y + bh / 2 };
}

function stoneDiscs(cam, state) {
  const discs = [];
  const list = (state && state.stones) || [];
  for (const stone of list) {
    if (!stone.alive) continue;
    const [sx, sy] = cam.toScreen(stone.x, stone.y);
    discs.push({ x: sx, y: sy, r: SHEET.stoneR * cam.ppm * (cam.stoneDraw || 1) });
  }
  const live = state && state.delivery;
  if (live && live.alive && list.indexOf(live) < 0) {
    const [sx, sy] = cam.toScreen(live.x, live.y);
    discs.push({ x: sx, y: sy, r: SHEET.stoneR * cam.ppm * (cam.stoneDraw || 1) });
  }
  // BEFORE ghosts on replay are stones too: never stand on them.
  for (const ghost of (state && state.analysis && state.analysis.beforeGhosts) || []) {
    const [sx, sy] = cam.toScreen(ghost.x, ghost.y);
    discs.push({ x: sx, y: sy, r: SHEET.stoneR * cam.ppm * (cam.stoneDraw || 1) + 3 });
  }
  return discs;
}

function boxHitsDisc(box, disc) {
  const cx = Math.max(box.l, Math.min(disc.x, box.r));
  const cy = Math.max(box.t, Math.min(disc.y, box.b));
  return (cx - disc.x) * (cx - disc.x) + (cy - disc.y) * (cy - disc.y) < disc.r * disc.r;
}

function boxesOverlap(a, b) {
  return a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
}

/** First candidate passing every hard rule; else the least-bad one so
 * live play always shows its players. Candidates: [x, y, angle]. */
function pickSpot(cam, kind, candidates, stoneD, discs, avoidPts, reserved) {
  const rect = cam.rect;
  const boardL = cam.v6 ? 1246 : rect.x + rect.w;
  let best = null;
  let bestPenalty = Infinity;
  for (const [x, y, angle] of candidates) {
    const box = playerBox(x, y, angle, stoneD);
    let penalty = 0;
    if (box.l < rect.x + 2) penalty += (rect.x + 2 - box.l) * 10;
    if (box.t < rect.y + 2) penalty += (rect.y + 2 - box.t) * 10;
    if (box.r > Math.min(rect.x + rect.w - 2, boardL)) penalty += (box.r - Math.min(rect.x + rect.w - 2, boardL)) * 10;
    if (box.b > rect.y + rect.h - 2) penalty += (box.b - (rect.y + rect.h - 2)) * 10;
    for (const disc of discs) if (boxHitsDisc(box, disc)) penalty += 400;
    for (const other of reserved) if (boxesOverlap(box, other)) penalty += 300;
    for (const pt of avoidPts) {
      if (pt[0] > box.l && pt[0] < box.r && pt[1] > box.t && pt[1] < box.b) penalty += 25;
    }
    if (penalty === 0) return { kind, x, y, angle, box, stoneD };
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      best = { kind, x, y, angle, box, stoneD };
    }
  }
  return best;
}

function placePlayers(cam, state, kind, paths, boxes) {
  const stoneD = stoneDiameter(cam);
  const team = state.thrower || 'hong';
  const discs = stoneDiscs(cam, state);
  // Marking labels (HACK/HOG/TEE...) are already in boxes with kinds;
  // stone boxes are untagged squares, the disc test covers those.
  const reserved = boxes.filter((box) => box && typeof box.kind === 'string');
  const cast = [];
  const add = (spot, side, pose) => {
    if (!spot) return null;
    spot.team = team;
    spot.side = side || 1;
    spot.pose = pose || spot.kind;
    cast.push(spot);
    boxes.push(spot.box);
    reserved.push(spot.box);
    return spot;
  };
  const [teeSx, teeSy] = cam.toScreen(SHEET.teeX, 0);
  const houseR = SHEET.houseR * cam.ppm;
  const skipAngle = Math.PI; // facing the hack, broom up as the target
  if (kind === 'replay') {
    const rect = cam.rect;
    const arrowPts = [];
    for (const flight of state.flights || []) {
      if (flight.team !== 'bach') continue;
      for (const pt of flight.points || []) arrowPts.push(cam.toScreen(pt.x, pt.y));
    }
    // Sweepers at the captured moment: left column flanking the entry
    // path, clear of ghosts, arrows and the rested stones.
    const sweepCands = (dy) => [
      [rect.x + 115, teeSy + dy, 0],
      [rect.x + 125, teeSy + dy + 12, 0.15],
      [rect.x + 105, teeSy + dy - 18, 0],
      [rect.x + 150, teeSy + dy, 0],
    ];
    add(pickSpot(cam, 'sweeper', sweepCands(-123), stoneD, discs, arrowPts, reserved), -1, 'sweep');
    add(pickSpot(cam, 'sweeper', sweepCands(192), stoneD, discs, arrowPts, reserved), 1, 'sweep');
    const skipX = rect.x + rect.w - PLAYER_L * stoneD / 2 - 14;
    add(pickSpot(cam, 'skip', [
      [skipX, teeSy + 162, skipAngle],
      [skipX, teeSy - 162, skipAngle],
      [skipX, teeSy + 210, skipAngle],
      [skipX, teeSy - 210, skipAngle],
    ], stoneD, discs, arrowPts, reserved), 1, 'target');
    return cast;
  }
  // Cover / aim share the v6 full-sheet camera.
  const boardL = 1246;
  const skipX = boardL - PLAYER_L * stoneD / 2 - 8;
  const skipCands = [-211, -201, -221, 211, 201, -180, 180]
    .map((dy) => [skipX, teeSy + dy, skipAngle]);
  const aimPts = kind === 'aim'
    ? (paths.wet || []).map((pt) => cam.toScreen(pt.x, pt.y))
    : [];
  if (kind === 'aim') {
    const [hackSx, hackSy] = cam.toScreen(SHEET.hackX, 0);
    add(pickSpot(cam, 'thrower', [
      [hackSx + 96, hackSy + 95, 0],
      [hackSx + 96, hackSy - 95, 0],
      [hackSx + 150, hackSy + 95, 0],
      [hackSx + 96, hackSy, 0],
    ], stoneD, discs, aimPts, reserved), 1, 'setup');
    add(pickSpot(cam, 'skip', skipCands, stoneD, discs, aimPts, reserved), 1, 'target');
    return cast;
  }
  // Cover: 2 sweepers beside the moving stone, skip, thrower at hack.
  const stone = state.delivery;
  const aheadPts = [];
  if (stone && stone.alive) {
    for (const pt of paths.wet || []) {
      if (pt.x > stone.x + SHEET.stoneR) aheadPts.push(cam.toScreen(pt.x, pt.y));
    }
  }
  if (stone && stone.alive) {
    const [sx, sy] = cam.toScreen(stone.x, stone.y);
    const speed = Math.hypot(stone.vx, stone.vy) || 1;
    let ax = stone.vx / speed;
    let ay = -stone.vy / speed;
    if (ax < 0.25) { ax = 1; ay = 0; }
    const len = Math.hypot(ax, ay) || 1;
    ax /= len; ay /= len;
    const px = -ay;
    const py = ax;
    const angle = Math.atan2(ay, ax);
    for (const sign of [-1, 1]) {
      const cands = [];
      for (const along of [-0.9, -1.5, -0.3, -2.1, 0.2, -2.7]) {
        for (const off of [1.7, 1.95, 1.5]) {
          cands.push([
            sx + ax * along * stoneD + px * off * stoneD * sign,
            sy + ay * along * stoneD + py * off * stoneD * sign,
            angle,
          ]);
        }
      }
      add(pickSpot(cam, 'sweeper', cands, stoneD, discs, aheadPts, reserved), sign, 'sweep');
    }
  }
  add(pickSpot(cam, 'skip', skipCands, stoneD, discs, aheadPts, reserved), 1, 'target');
  const [hackSx, hackSy] = cam.toScreen(SHEET.hackX, 0);
  add(pickSpot(cam, 'thrower', [
    [hackSx + 96, hackSy, 0],
    [hackSx + 96, hackSy + 95, 0],
    [hackSx + 96, hackSy - 95, 0],
    [hackSx + 160, hackSy, 0],
  ], stoneD, discs, aheadPts, reserved), 1, 'slide');
  return cast;
}

/** Scene cast via render-players painters; anchors chosen so the
 * returned figure boxes stay inside the ice/board and the skip centre
 * sits outside the 12-ft ring behind the tee (verified in harness). */
function drawCast(ctx, cam, state, kind, cast, boxes, spritePainters) {
  if (!spritePainters) {
    drawPlayers(ctx, cam, state, cast);
    return;
  }
  const team = state.thrower || 'hong';
  const [teeSx, teeSy] = cam.toScreen(SHEET.teeX, 0);
  const [hackSx, hackSy] = cam.toScreen(SHEET.hackX, 0);
  if (kind === 'aim') {
    players.paintThrower(ctx, cam, state, boxes, {
      team, pose: 'setup', x: hackSx + 96, y: hackSy + 135,
    });
    players.paintSkip(ctx, cam, state, boxes, {
      team, x: 1150, y: teeSy - 186, shout: false,
    });
    return;
  }
  if (kind === 'replay') {
    const stoneD = stoneDiameter(cam);
    const phase = state.broomPhase || 0;
    const spots = [
      { x: 170, y: 240, side: -1, broomAt: [290, 300] },
      { x: 170, y: 560, side: 1, broomAt: [290, 520] },
    ];
    spots.forEach((spot, i) => {
      const box = players.drawSweeper(ctx, spot.x, spot.y, {
        team, stoneD, angle: 0, side: spot.side,
        phase: phase + i * 1.2, broomAt: spot.broomAt, broomAngle: spot.side * 1.05,
      });
      if (box) {
        boxes.push(box);
        noteBox('main', box);
      }
    });
    players.paintSkip(ctx, cam, state, boxes, {
      team, x: 660, y: 545, shout: false,
    });
    return;
  }
  players.paintSweepers(ctx, cam, state, boxes, { team });
  players.paintSkip(ctx, cam, state, boxes, {
    team, x: 1150, y: teeSy - 186, shout: !!(state.sweeping || state.lastStone),
  });
  players.paintThrower(ctx, cam, state, boxes, { team, pose: 'slide' });
}

function drawPlayers(ctx, cam, state, cast) {
  const phase = state.broomPhase || 0;
  for (let i = 0; i < cast.length; i++) {
    const spot = cast[i];
    const opts = {
      team: spot.team,
      stoneD: spot.stoneD,
      angle: spot.angle,
      phase: phase + i * 1.2,
      side: spot.side,
      pose: spot.pose,
    };
    const fn = spot.kind === 'sweeper' ? players.drawSweeper
      : spot.kind === 'skip' ? players.drawSkip
        : players.drawThrower;
    let drawn = null;
    if (typeof fn === 'function') drawn = fn(ctx, spot.x, spot.y, opts);
    else drawFigureFallback(ctx, spot, opts.phase);
    const box = drawn && [drawn.l, drawn.t, drawn.r, drawn.b].every(Number.isFinite)
      ? drawn : spot.box;
    noteBox('main', { ...box, kind: spot.kind });
  }
}

/** F2: HURRY HARD! as the skip's speech bubble, tail to the skip. */
function paintHurryBubble(ctx, cam, state, cast, boxes) {
  const skip = cast.find((spot) => spot.kind === 'skip');
  if (!skip) return;
  const label = 'HURRY HARD!';
  const w = labelWidth(20, label) + 18;
  const h = 36;
  const discs = stoneDiscs(cam, state);
  const [teeSx, teeSy] = cam.toScreen(SHEET.teeX, 0);
  const houseR = SHEET.houseR * cam.ppm;
  const cands = [
    [skip.box.l - w - 12, skip.box.t + 8],
    [skip.box.l - w - 12, skip.box.t + 56],
    [skip.box.l - w / 2, skip.box.b + 10],
    [skip.box.l - w - 60, skip.box.t + 8],
    [skip.box.l - w - 12, skip.box.b - h - 8],
  ];
  let chosen = null;
  for (const [x, y] of cands) {
    const box = { l: x, t: y, r: x + w, b: y + h };
    if (box.l < cam.rect.x + 4 || box.t < cam.rect.y + 4
      || box.r > 1246 || box.b > cam.rect.y + cam.rect.h - 4) continue;
    const cx = Math.max(box.l, Math.min(teeSx, box.r));
    const cy = Math.max(box.t, Math.min(teeSy, box.b));
    if (Math.hypot(cx - teeSx, cy - teeSy) < houseR + 2) continue;
    if (discs.some((disc) => boxHitsDisc(box, disc))) continue;
    if (boxes.some((other) => boxesOverlap(box, other))) continue;
    chosen = box;
    break;
  }
  if (!chosen) {
    const x = Math.max(cam.rect.x + 4, Math.min(cands[0][0], 1246 - w));
    const y = Math.max(cam.rect.y + 4, cands[0][1]);
    chosen = { l: x, t: y, r: x + w, b: y + h };
  }
  // Tail from the bubble's right edge to the skip's head.
  const headX = skip.x + Math.cos(skip.angle) * spotHeadOffset(skip);
  const headY = skip.y + Math.sin(skip.angle) * spotHeadOffset(skip);
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#B3261E';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(chosen.r - 4, chosen.t + 10);
  ctx.lineTo(headX, headY);
  ctx.lineTo(chosen.r - 4, chosen.b - 10);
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
  return 0.55 * spot.stoneD;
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
    if (discs.some((disc) => boxHitsDisc(box, disc))) continue;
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
// Fallback figure (only until render-players.js exports drawSweeper /
// drawSkip / drawThrower). 3/4 top-down person in stoneD units inside
// the 2.2 x 2.0 box: head + cap, lacquer jacket with gold trim,
// shoulders 2.0 stoneD apart, arms to the broom, legs/feet trailing.
// Hồng Hạc red-lacquer, Bạch Ngọc jade/teal, both gold trim.
// ---------------------------------------------------------------------

function drawFigureFallback(ctx, spot, phase) {
  const d = spot.stoneD;
  const hong = spot.team !== 'bach';
  const jacket = hong ? '#B3261E' : '#0E7A66';
  const jacketDark = hong ? '#7A1712' : '#084C40';
  const bob = spot.pose === 'sweep' ? Math.sin(phase || 0) * 0.03 : 0;
  ctx.save();
  ctx.translate(spot.x, spot.y);
  ctx.rotate(spot.angle || 0);
  ctx.scale(d, d);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Shadow.
  ctx.fillStyle = 'rgba(43,27,18,0.30)';
  ctx.beginPath();
  ctx.ellipse(-0.05, 0.14, 1.02, 0.86, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.translate(0, bob);
  // Legs trailing, shoes at the tail; thrower slide = one knee down.
  ctx.strokeStyle = '#2E1D16';
  ctx.lineWidth = 0.21;
  const legs = spot.pose === 'slide'
    ? [[-0.25, 0.30, -0.95, 0.52], [-0.25, -0.30, -0.55, -0.62]]
    : spot.pose === 'setup'
      ? [[-0.25, 0.32, -0.72, 0.66], [-0.25, -0.32, -0.72, -0.66]]
      : [[-0.25, 0.30, -0.92, 0.46], [-0.25, -0.30, -0.86, -0.58]];
  for (const [x0, y0, x1, y1] of legs) {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo((x0 + x1) / 2, (y0 + y1) / 2 + 0.06);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    ctx.fillStyle = '#FFF8EC';
    ctx.strokeStyle = '#C9A227';
    ctx.lineWidth = 0.045;
    ctx.beginPath();
    ctx.ellipse(x1 - 0.05, y1, 0.17, 0.11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#2E1D16';
    ctx.lineWidth = 0.21;
  }
  // Torso: lacquer jacket, gold trim, centre stripe.
  roundRect(ctx, -0.52, -0.78, 1.02, 1.56, 0.34);
  ctx.fillStyle = jacket;
  ctx.fill();
  ctx.lineWidth = 0.055;
  ctx.strokeStyle = '#C9A227';
  ctx.stroke();
  roundRect(ctx, -0.40, -0.64, 0.78, 1.28, 0.26);
  ctx.fillStyle = jacketDark;
  ctx.fill();
  ctx.strokeStyle = '#F2D16B';
  ctx.lineWidth = 0.07;
  ctx.beginPath();
  ctx.moveTo(-0.38, 0);
  ctx.lineTo(0.34, 0);
  ctx.stroke();
  // Shoulders at +-0.78: shoulder span with caps = 2.0 stoneD.
  for (const sgn of [-1, 1]) {
    ctx.fillStyle = jacket;
    ctx.beginPath();
    ctx.arc(0.34, sgn * 0.78, 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 0.05;
    ctx.strokeStyle = '#C9A227';
    ctx.stroke();
  }
  // Arms + broom by pose. Broom head stays inside the box (x <= 1.08).
  const side = spot.side || 1;
  let hands;
  let broom = null;
  if (spot.pose === 'sweep') {
    const swing = Math.sin(phase || 0) * 0.10;
    broom = [0.92, -side * 0.34 + swing];
    hands = [[0.52, -side * 0.52], [0.78, -side * 0.40 + swing * 0.6]];
  } else if (spot.pose === 'target') {
    broom = [1.0, 0.30];
    hands = [[0.55, 0.42], [0.80, 0.34]];
  } else if (spot.pose === 'slide') {
    hands = [[0.95, -0.18], [0.30, 0.72]];
  } else {
    broom = [0.86, 0.62];
    hands = [[0.55, 0.30], [0.72, 0.52]];
  }
  ctx.strokeStyle = jacket;
  ctx.lineWidth = 0.20;
  for (const [hx, hy] of hands) {
    ctx.beginPath();
    ctx.moveTo(0.34, (hy >= 0 ? 1 : -1) * 0.78);
    ctx.lineTo(hx, hy);
    ctx.stroke();
  }
  if (broom) {
    ctx.strokeStyle = '#8A6A12';
    ctx.lineWidth = 0.07;
    ctx.beginPath();
    ctx.moveTo(hands[0][0], hands[0][1]);
    ctx.lineTo(broom[0], broom[1]);
    ctx.stroke();
    ctx.save();
    ctx.translate(broom[0], broom[1]);
    ctx.rotate(spot.pose === 'sweep' ? side * 1.05 : Math.PI / 2.4);
    roundRect(ctx, -0.34, -0.10, 0.68, 0.20, 0.06);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 0.04;
    ctx.strokeStyle = '#2B1B12';
    ctx.stroke();
    ctx.fillStyle = jacket;
    ctx.fillRect(-0.34, -0.035, 0.68, 0.07);
    ctx.restore();
    if (spot.pose === 'sweep') {
      // Ice dust kicked back from the broom head.
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      for (let i = 0; i < 10; i++) {
        const fx = broom[0] - 0.16 - (i % 5) * 0.09;
        const fy = broom[1] + side * (0.10 + Math.floor(i / 5) * 0.14) + ((i * 7) % 3 - 1) * 0.05;
        ctx.beginPath();
        ctx.arc(fx, fy, 0.035, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.fillStyle = '#F4D2B0';
  for (const [hx, hy] of hands) {
    ctx.beginPath();
    ctx.arc(hx, hy, 0.11, 0, Math.PI * 2);
    ctx.fill();
  }
  // Head: skin, dark hair, gold headband (readable at size, no face).
  ctx.fillStyle = '#2B1B12';
  ctx.beginPath();
  ctx.ellipse(0.52, 0, 0.24, 0.29, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#F4D2B0';
  ctx.beginPath();
  ctx.arc(0.68, 0, 0.26, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 0.035;
  ctx.strokeStyle = '#2B1B12';
  ctx.stroke();
  ctx.strokeStyle = '#F2D16B';
  ctx.lineWidth = 0.09;
  ctx.beginPath();
  ctx.arc(0.66, 0, 0.25, -1.15, 1.15);
  ctx.stroke();
  ctx.restore();
}
