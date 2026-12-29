/** Frame for the four scenes and the playable match. */

import { PALETTE } from './config.js';
import { shotPaths, travelReadout } from './commentary.js';
import { paintCup } from './cup.js';
import { paintAimCards, paintCallPanel, paintCaption, paintCommentary, paintHud, paintNextCard, paintReplayBar, paintTitle, paintTop } from './hud.js';
import { paintVignette } from './ice-texture.js';
import { paintSpray } from './particles.js';
import { paintAnalysis } from './analysis.js';
import { paintAimLine, paintCrowd, paintSkip, paintSweepers, reserveSweepers } from './render-players.js';
import { paintIceLabels } from './render-house.js';
import { houseCamera, paintIceBed, paintLanes, paintStrip, replayCamera } from './render-sheet.js';
import { paintDryDash, paintFlightArrows, paintFlights, paintMotion, paintPathTags, paintPaths, paintReadout, paintStarbursts, paintStones, stoneScreenBoxes } from './render-stones.js';
import { SANS, avoidRect, labelWidth, pill, ribbon } from './theme.js';

const ICE = { x: 0, y: 198, w: 880, h: 418 };
const REPLAY_ICE = { x: 12, y: 252, w: 736, h: 352 };
const AIM_ICE = { x: 0, y: 198, w: 880, h: 418 };
const STRIP = { x: 16, y: 58, w: 1248, h: 88 };
const CROWD = { x: 0, y: 148, w: 1280, h: 50 };
const PANEL = { x: 890, y: 198, w: 382, h: 418 };
const REPLAY_PANEL = { x: 764, y: 168, w: 500, h: 432 };
const COMMENT = { x: 16, y: 574, w: 400, h: 40 };
const REPLAY_COMMENT = { x: 16, y: 204, w: 520, h: 40 };

export const SCENE = {
  ice: ICE,
  replayIce: REPLAY_ICE,
  aimIce: AIM_ICE,
  strip: STRIP,
  panel: PANEL,
  replayPanel: REPLAY_PANEL,
  comment: COMMENT,
  replayComment: REPLAY_COMMENT,
};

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
  const cam = aim ? houseCamera(AIM_ICE, null, 0) : replay ? replayCamera(REPLAY_ICE) : houseCamera(ICE, null, 0);
  const comment = replay ? REPLAY_COMMENT : COMMENT;
  const headY = 150;
  state.ui = { buttons: [], view: { sheet: iceRect }, cam };
  const boxes = stoneScreenBoxes(cam, state);
  const head = headline(state, kind);
  const headSize = replay ? 22 : aim ? 28 : 30;
  const headCx = replay ? REPLAY_ICE.x + REPLAY_ICE.w / 2 : iceRect.x + iceRect.w / 2;
  if (head) {
    ctx.font = `700 ${headSize}px ${SANS}`;
    const tw = ctx.measureText(head).width + 36;
    const hx = headCx - tw / 2;
    boxes.push({ l: hx, t: headY, r: hx + tw, b: headY + headSize + 16 });
  }
  if (!aim) boxes.push({ l: comment.x, t: comment.y, r: comment.x + comment.w, b: comment.y + comment.h });
  ctx.fillStyle = '#2A0E0A';
  ctx.fillRect(0, 0, 1280, 800);
  paintTop(ctx, state);
  const strip = STRIP;
  paintStrip(ctx, state, strip);
  if (strip.y + strip.h < CROWD.y) {
    paintCrowd(ctx, { x: 0, y: strip.y + strip.h, w: 1280, h: CROWD.y - (strip.y + strip.h) });
  }
  paintCrowd(ctx, CROWD);
  paintIceBed(ctx, cam, state, true);
  if (!aim) paintLanes(ctx, cam, state);
  const paths = shotPaths(state);
  if (aim) paintAimLine(ctx, cam, paths, state, boxes);
  else if (!replay) paintPaths(ctx, cam, state, paths, boxes);
  if (replay) paintFlights(ctx, cam, state.flights);
  paintStones(ctx, cam, state);
  paintMotion(ctx, cam, state);
  if (replay) paintStarbursts(ctx, cam, state.marks, state);
  if (replay) paintFlightArrows(ctx, cam, state.flights);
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
  paintIceLabels(ctx, cam, boxes);
  if (!aim && state.lanes && state.lanes.length) paintLaneLabel(ctx, iceRect, boxes);
  if (!aim && state.lastStone) paintSkip(ctx, cam, state, boxes);
  paintVignette(ctx, iceRect.x, iceRect.y, iceRect.w, iceRect.h);
  if (head) ribbon(ctx, headCx, headY, head, headSize);
  if (!aim) paintCommentary(ctx, state, comment);
  if (!aim && !replay) paintCallPanel(ctx, state, PANEL);
  if (replay) paintAnalysis(ctx, state, REPLAY_PANEL);
  if (aim) paintAimCards(ctx, state);
  if (replay) paintReplayBar(ctx, state);
  else paintHud(ctx, state);
  paintCaption(ctx);
  if (state.phase === 'summary' && !state.shotName) paintNextCard(ctx, state);
}

export function paintLaneLabel(ctx, iceRect, boxes) {
  const label = 'LACQUER MEMORY · bends next stone';
  ctx.font = `700 16px ${SANS}`;
  const w = labelWidth(16, label) + 14;
  const h = 24;
  const bounds = { x: iceRect.x + 8, y: iceRect.y + 8, w: iceRect.w - 16, h: iceRect.h - 16 };
  const slots = [
    [iceRect.x + iceRect.w - w - 12, iceRect.y + iceRect.h - h - 8],
    [iceRect.x + 16, iceRect.y + iceRect.h - h - 8],
    [iceRect.x + 16, iceRect.y + 28],
  ];
  let chosen = null;
  for (let s = 0; s < slots.length; s++) {
    const px = Math.max(bounds.x, Math.min(slots[s][0], bounds.x + bounds.w - w));
    const py = Math.max(bounds.y, Math.min(slots[s][1], bounds.y + bounds.h - h));
    let hit = false;
    const list = boxes || [];
    for (let i = 0; i < list.length; i++) {
      const box = list[i];
      if (px < box.r - 0.5 && px + w > box.l + 0.5 && py < box.b - 0.5 && py + h > box.t + 0.5) hit = true;
    }
    if (!hit) {
      chosen = [px, py];
      break;
    }
  }
  if (!chosen) chosen = avoidRect(slots[1][0], slots[1][1], w, h, boxes, bounds);
  pill(ctx, label, chosen[0], chosen[1], 16, PALETTE.ink);
  if (boxes) boxes.push({ l: chosen[0], t: chosen[1], r: chosen[0] + w, b: chosen[1] + h });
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


