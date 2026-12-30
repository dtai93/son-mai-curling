/** Frame for the four scenes and the playable match. */

import { PALETTE } from './config.js';
import { pathBend, shotPaths, travelReadout } from './commentary.js';
import { paintCup } from './cup.js';
import { paintAimCards, paintCallCard, paintCaption, paintHud, paintNextCard, paintReplayBar, paintTitle, paintTop } from './hud.js';
import { paintVignette } from './ice-texture.js';
import { paintSpray } from './particles.js';
import { paintAnalysis } from './analysis.js';
import { beginLayout, finishLayout, noteGame, noteLabel, noteThrower } from './layout-log.js';
import { paintAimLine, paintSkip, paintSweepers, reserveSweepers } from './render-players.js';
import { paintIceLabels } from './render-house.js';
import { fullSheetCamera, paintCrowdBand, paintIceBed, paintLanes, paintStrip, replayCamera } from './render-sheet.js';
import { paintDryDash, paintFlightArrows, paintFlights, paintMotion, paintPaths, paintReadout, paintStarbursts, paintStones, stoneScreenBoxes } from './render-stones.js';
import { SANS, ribbon, roundRect, text } from './theme.js';

// V6 cover/aim: one unified full-width sheet, no sidebar, no mini strip.
// Top bar 0-58, crowd 58-86, sheet 86-628, crowd 628-654, HUD 654-752,
// caption 752-800.
const ICE = { x: 0, y: 86, w: 1280, h: 542 };
const REPLAY_ICE = { x: 8, y: 168, w: 748, h: 480 };
const AIM_ICE = ICE;
const STRIP = { x: 16, y: 58, w: 1248, h: 68 };
const PANEL = { x: 1040, y: 150, w: 232, h: 506 };
const REPLAY_PANEL = { x: 768, y: 168, w: 500, h: 480 };
const CAPTION_TOP = 752;

export const SCENE = {
  ice: ICE,
  replayIce: REPLAY_ICE,
  aimIce: AIM_ICE,
  strip: STRIP,
  panel: PANEL,
  replayPanel: REPLAY_PANEL,
  captionTop: CAPTION_TOP,
};

export function renderFrame(ctx, state) {
  const kind = sceneKind(state);
  beginLayout(kind);
  noteThrower(state && state.thrower);
  const replay = kind === 'replay';
  ctx.clearRect(0, 0, 1280, 800);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (kind === 'title') {
    state.ui = { buttons: [], view: { sheet: null }, cam: null };
    paintTitle(ctx, state);
    paintCaption(ctx);
    state.layout = finishLayout();
    return;
  }
  if (kind === 'cup') {
    state.ui = { buttons: [], view: { sheet: null }, cam: null };
    paintCup(ctx, state);
    paintCaption(ctx);
    state.layout = finishLayout();
    return;
  }
  const aim = kind === 'aim';
  noteGame(replay ? 150 : 86, replay ? 748 : CAPTION_TOP);
  const iceRect = replay ? REPLAY_ICE : ICE;
  const cam = replay ? replayCamera(REPLAY_ICE) : fullSheetCamera(iceRect);
  const headY = 130;
  state.ui = { buttons: [], view: { sheet: iceRect }, cam };
  const boxes = stoneScreenBoxes(cam, state);
  const head = replay ? headline(state, kind) : '';
  const headSize = 18;
  const headCx = REPLAY_ICE.x + REPLAY_ICE.w / 2;
  if (head) {
    ctx.font = `700 ${headSize}px ${SANS}`;
    const tw = Math.min(ctx.measureText(head).width + 28, REPLAY_ICE.w - 8);
    const hx = headCx - tw / 2;
    const banner = { l: hx, t: headY, r: hx + tw, b: headY + headSize + 12 };
    boxes.push(banner);
    noteLabel('main', banner);
  }
  ctx.fillStyle = '#2A0E0A';
  ctx.fillRect(0, 0, 1280, 800);
  paintTop(ctx, state);
  if (replay) {
    paintStrip(ctx, state, STRIP);
  } else {
    paintCrowdBand(ctx, { x: 0, y: 58, w: 1280, h: 28 });
    paintCrowdBand(ctx, { x: 0, y: 628, w: 1280, h: 26 });
  }
  paintIceBed(ctx, cam, state, true);
  const paths = shotPaths(state);
  if (!replay) {
    // Fixed overlays first so every later label placer avoids them, and
    // hand their boxes to the lane painter so lanes clip out from under
    // the panels instead of painting over them.
    const overlays = [];
    if (aim) overlays.push(paintAimCards(ctx, state, boxes));
    else if (state.lastStone) {
      overlays.push(paintLastStonePill(ctx, boxes));
      overlays.push(paintCallCard(ctx, state, boxes));
    }
    reserveSweepers(cam, state, boxes);
    paintLanes(ctx, cam, state, boxes, overlays);
  }
  if (aim) paintAimLine(ctx, cam, paths, state, boxes);
  else if (!replay) {
    paintDryDash(ctx, cam, state, paths, boxes);
    paintPaths(ctx, cam, state, paths, boxes);
  }
  if (replay) paintFlights(ctx, cam, state.flights);
  paintStones(ctx, cam, state);
  paintMotion(ctx, cam, state);
  if (replay) paintFlightArrows(ctx, cam, state.flights);
  if (replay) paintStarbursts(ctx, cam, state.marks, state);
  if (!aim && !replay) {
    const readout = travelReadout(state);
    readout.bend = pathBend(paths.wet, paths.dry);
    paintReadout(ctx, cam, state, readout, boxes);
  }
  paintSpray(ctx, cam, state);
  if (!aim && !replay) paintSweepers(ctx, cam, state, boxes);
  paintIceLabels(ctx, cam, boxes);
  if (!aim && !replay && state.lastStone) paintSkip(ctx, cam, state, boxes);
  if (replay) paintVignette(ctx, iceRect.x, iceRect.y, iceRect.w, iceRect.h);
  if (head) ribbon(ctx, headCx, headY, head, headSize);
  if (replay) paintAnalysis(ctx, state, REPLAY_PANEL);
  if (replay) paintReplayBar(ctx, state);
  else paintHud(ctx, state);
  paintCaption(ctx, replay ? 748 : CAPTION_TOP);
  if (state.phase === 'summary' && !state.shotName) paintNextCard(ctx, state);
  state.layout = finishLayout();
}

/** Top-left cover pill over open ice at the hack end. */
function paintLastStonePill(ctx, boxes) {
  const label = 'LAST STONE \u00b7 COME-AROUND FOR THE CUP';
  const size = 17;
  ctx.font = `700 ${size}px ${SANS}`;
  const w = Math.ceil(ctx.measureText(label).width) + 28;
  const h = 36;
  const x = 16;
  const y = 96;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fillStyle = '#B3261E';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#F2D16B';
  ctx.stroke();
  text(ctx, label, x + 14, y + 7, size, '#FFF8EC', 'left');
  const box = { l: x, t: y, r: x + w, b: y + h };
  if (boxes) boxes.push(box);
  noteLabel('main', box);
  return box;
}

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

function headline(state, kind) {
  if (kind === 'aim') return 'AIM · PICK THE SHOT, SET THE WEIGHT';
  if (kind === 'replay') {
    const speed = state.hitSpeed || 0;
    return `REPLAY · DOUBLE TAKEOUT · ${speed.toFixed(2)} m/s`;
  }
  if (state.lastStone && state.callId === 'come') return 'LAST STONE · COME-AROUND FOR THE CUP';
  if (state.phase === 'slide' && state.delivery) {
    return `${Math.hypot(state.delivery.vx, state.delivery.vy).toFixed(2)} m/s`;
  }
  return '';
}


