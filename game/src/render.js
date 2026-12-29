/** Frame for the four scenes and the playable match. */

import { PALETTE } from './config.js';
import { shotPaths, travelReadout } from './commentary.js';
import { paintCup } from './cup.js';
import { paintAimCards, paintCallPanel, paintCaption, paintCommentary, paintHud, paintNextCard, paintReplayBar, paintTitle, paintTop } from './hud.js';
import { paintVignette } from './ice-texture.js';
import { paintSpray } from './particles.js';
import { paintAimLine, paintCrowd, paintSkip, paintSweepers, reserveSweepers } from './render-players.js';
import { paintFullLabels, paintIceLabels } from './render-house.js';
import { fullCamera, houseCamera, paintIceBed, paintLanes, paintStrip, replayCamera } from './render-sheet.js';
import { paintApproach, paintDryDash, paintMotion, paintPathTags, paintPaths, paintReadout, paintStarbursts, paintStones, stoneScreenBoxes } from './render-stones.js';
import { SANS, avoidRect, pill, ribbon } from './theme.js';

const ICE = { x: 0, y: 190, w: 880, h: 420 };
const REPLAY_ICE = { x: 0, y: 190, w: 1280, h: 420 };
const AIM_ICE = { x: 0, y: 190, w: 1280, h: 300 };
const STRIP = { x: 16, y: 60, w: 1248, h: 88 };
const CROWD = { x: 0, y: 150, w: 1280, h: 40 };
const PANEL = { x: 890, y: 190, w: 382, h: 420 };
const COMMENT = { x: 10, y: 560, w: 860, h: 42 };

export function renderFrame(ctx, state) {
  const kind = sceneKind(state);
  ctx.clearRect(0, 0, 1280, 800);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (kind === 'title') {
    state.ui = { buttons: [], view: { sheet: null }, cam: null };
    paintTitle(ctx, state);
    return;
  }
  if (kind === 'cup') {
    state.ui = { buttons: [], view: { sheet: null }, cam: null };
    paintCup(ctx, state);
    paintCaption(ctx);
    return;
  }
  const aim = kind === 'aim';
  const replay = kind === 'replay';
  const iceRect = aim ? AIM_ICE : replay ? REPLAY_ICE : ICE;
  const cam = aim ? fullCamera(iceRect) : replay ? replayCamera(REPLAY_ICE) : houseCamera(ICE, null, 16);
  const comment = replay ? { x: 10, y: 578, w: 860, h: 36 } : COMMENT;
  const headY = replay ? 192 : aim ? 196 : 198;
  state.ui = { buttons: [], view: { sheet: iceRect }, cam };
  const boxes = stoneScreenBoxes(cam, state);
  const head = headline(state, kind);
  if (head) {
    ctx.font = `700 30px ${SANS}`;
    const tw = ctx.measureText(head).width + 36;
    const hx = iceRect.x + iceRect.w / 2 - tw / 2;
    boxes.push({ l: hx, t: headY, r: hx + tw, b: headY + 46 });
  }
  if (!aim) boxes.push({ l: comment.x, t: comment.y, r: comment.x + comment.w, b: comment.y + comment.h });
  ctx.fillStyle = PALETTE.ivory;
  ctx.fillRect(0, 0, 1280, 800);
  paintTop(ctx, state);
  paintStrip(ctx, state, STRIP);
  paintCrowd(ctx, CROWD);
  paintIceBed(ctx, cam, state, !aim);
  if (!aim) paintLanes(ctx, cam, state);
  const paths = shotPaths(state);
  if (aim) paintAimLine(ctx, cam, paths);
  else if (!replay) paintPaths(ctx, cam, state, paths, boxes);
  if (replay) paintApproach(ctx, cam, paths.dry, state.delivery);
  paintStones(ctx, cam, state);
  paintMotion(ctx, cam, state);
  if (replay) paintStarbursts(ctx, cam, state.marks, state);
  if (!aim && !replay) reserveSweepers(cam, state, boxes);
  if (!aim && !replay) paintReadout(ctx, cam, state, travelReadout(state), boxes);
  paintSpray(ctx, cam, state);
  if (!aim) paintSweepers(ctx, cam, state, boxes);
  if (!aim && !replay) paintDryDash(ctx, cam, state, paths);
  if (!aim && !replay) paintPathTags(ctx, cam, state, paths, boxes);
  if (replay) {
    const marks = state.marks || [];
    for (let i = 0; i < marks.length && i < 2; i++) {
      const [mx, my] = cam.toScreen(marks[i].x, marks[i].y);
      boxes.push({ l: mx - 26, t: my - 26, r: mx + 26, b: my + 26 });
    }
  }
  if (aim) paintFullLabels(ctx, cam, boxes);
  else paintIceLabels(ctx, cam, boxes);
  if (!aim && state.lanes && state.lanes.length) paintLaneLabel(ctx, iceRect, boxes);
  if (!aim && state.lastStone) paintSkip(ctx, cam, state);
  paintVignette(ctx, iceRect.x, iceRect.y, iceRect.w, iceRect.h);
  if (head) ribbon(ctx, iceRect.x + iceRect.w / 2, headY, head, 30);
  if (!aim) paintCommentary(ctx, state, comment);
  if (!aim && !replay) paintCallPanel(ctx, state, PANEL);
  if (aim) paintAimCards(ctx, state);
  if (replay) paintReplayBar(ctx, state);
  else paintHud(ctx, state);
  paintCaption(ctx);
  if (state.phase === 'summary' && !state.shotName) paintNextCard(ctx, state);
}

function paintLaneLabel(ctx, iceRect, boxes) {
  const label = 'LACQUER MEMORY · bends next stone';
  ctx.font = `700 16px ${SANS}`;
  const w = ctx.measureText(label).width + 14;
  const h = 24;
  const floor = 556;
  const bounds = { x: iceRect.x + 8, y: iceRect.y + 250, w: iceRect.w - 16, h: floor - (iceRect.y + 250) };
  const [x, y] = avoidRect(iceRect.x + 10, floor - h, w, h, boxes, bounds);
  pill(ctx, label, x, y, 16, PALETTE.ink);
  if (boxes) boxes.push({ l: x, t: y, r: x + w, b: y + h });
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


