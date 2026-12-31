/** Broadcast frame: cover, aim deck, replay and the playable match. */

import { pathBend, shotPaths, travelReadout } from './commentary.js';
import { paintCup } from './cup.js';
import { paintAimPlanDeck, paintHud, paintNextCard, paintReplayBar, paintTitle, paintTop } from './hud.js';
import { paintAnalysis } from './analysis.js';
import { paintAimLine, paintSkip, paintSweepers, reserveSweepers } from './render-players.js';
import { fullSheetCamera, paintCrowdBand, paintIceBed, paintLanes, paintSpray, paintVignette, replayCamera } from './render-sheet.js';
import { paintBeforeGhosts, paintDryDash, paintFlightArrows, paintFlights, paintMotion, paintPaths, paintReadout, paintStarbursts, paintStones, stoneScreenBoxes } from './render-stones.js';
import { SANS, ribbon } from './theme.js';
import { beginLayout, finishLayout, noteGame, noteLabel, noteThrower } from './layout-log.js';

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
  const paths = shotPaths(state);
  if (!replay) {
    reserveSweepers(cam, state, boxes);
    paintLanes(ctx, cam, state, boxes, []);
  }
  if (aim) paintAimLine(ctx, cam, paths, state, boxes);
  else if (!replay) {
    paintDryDash(ctx, cam, state, paths, boxes);
    paintPaths(ctx, cam, state, paths, boxes);
  }
  if (replay) paintBeforeGhosts(ctx, cam, state);
  if (replay) paintFlights(ctx, cam, state.flights, state);
  paintStones(ctx, cam, state);
  paintMotion(ctx, cam, state);
  if (replay) paintFlightArrows(ctx, cam, state.flights, state);
  if (replay) paintStarbursts(ctx, cam, state.marks, state);
  if (!aim && !replay) {
    const readout = travelReadout(state);
    readout.bend = pathBend(paths.wet, paths.dry);
    paintReadout(ctx, cam, state, readout, boxes);
  }
  paintSpray(ctx, cam, state);
  if (!aim && !replay) paintSweepers(ctx, cam, state, boxes);
  if (!aim && !replay && state.lastStone) paintSkip(ctx, cam, state, boxes);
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
