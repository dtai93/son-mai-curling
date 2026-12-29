/** Frame for the four scenes and the playable match. */

import { PALETTE } from './config.js';
import { shotPaths, travelReadout } from './commentary.js';
import { paintCup } from './cup.js';
import { paintAimCards, paintCallPanel, paintCaption, paintHud, paintNextCard, paintReplayBar, paintTitle, paintTop } from './hud.js';
import { paintVignette } from './ice-texture.js';
import { paintSpray } from './particles.js';
import { paintAnalysis } from './analysis.js';
import { beginLayout, finishLayout, noteGame, noteLabel, noteThrower } from './layout-log.js';
import { paintAimLine, paintSkip, paintSweepers, reserveSweepers } from './render-players.js';
import { paintIceLabels } from './render-house.js';
import { houseCamera, paintIceBed, paintLanes, paintStrip, replayCamera } from './render-sheet.js';
import { paintDryDash, paintFlightArrows, paintFlights, paintMotion, paintPaths, paintReadout, paintStarbursts, paintStones, stoneScreenBoxes } from './render-stones.js';
import { SANS, ribbon } from './theme.js';

const ICE = { x: 0, y: 150, w: 1032, h: 506 };
const REPLAY_ICE = { x: 8, y: 168, w: 748, h: 480 };
const AIM_ICE = ICE;
const STRIP = { x: 16, y: 58, w: 1248, h: 68 };
const PANEL = { x: 1040, y: 150, w: 232, h: 506 };
const REPLAY_PANEL = { x: 768, y: 168, w: 500, h: 480 };
const CAPTION_TOP = 748;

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
  noteGame(150, CAPTION_TOP);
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
    paintStrip(ctx, state, { x: 16, y: 112, w: 1248, h: 42 });
    paintCaption(ctx);
    state.layout = finishLayout();
    return;
  }
  const aim = kind === 'aim';
  const replay = kind === 'replay';
  const iceRect = replay ? REPLAY_ICE : ICE;
  const cam = replay ? replayCamera(REPLAY_ICE) : houseCamera(iceRect, null, 0);
  const headY = 130;
  state.ui = { buttons: [], view: { sheet: iceRect }, cam };
  const boxes = stoneScreenBoxes(cam, state);
  const head = headline(state, kind);
  const headSize = replay ? 18 : 20;
  const headCx = replay ? REPLAY_ICE.x + REPLAY_ICE.w / 2 : 520;
  if (head) {
    ctx.font = `700 ${headSize}px ${SANS}`;
    const tw = Math.min(ctx.measureText(head).width + 28, replay ? REPLAY_ICE.w - 8 : 760);
    const hx = headCx - tw / 2;
    const banner = { l: hx, t: headY, r: hx + tw, b: headY + headSize + 12 };
    boxes.push(banner);
    noteLabel('main', banner);
  }
  ctx.fillStyle = '#2A0E0A';
  ctx.fillRect(0, 0, 1280, 800);
  paintTop(ctx, state);
  paintStrip(ctx, state, STRIP);
  paintIceBed(ctx, cam, state, true);
  if (!aim && !replay) paintLanes(ctx, cam, state);
  const paths = shotPaths(state);
  if (aim) paintAimLine(ctx, cam, paths, state, boxes);
  else if (!replay) paintPaths(ctx, cam, state, paths, boxes);
  if (replay) paintFlights(ctx, cam, state.flights);
  paintStones(ctx, cam, state);
  paintMotion(ctx, cam, state);
  if (replay) paintFlightArrows(ctx, cam, state.flights);
  if (replay) paintStarbursts(ctx, cam, state.marks, state);
  if (!aim && !replay) reserveSweepers(cam, state, boxes);
  if (!aim && !replay) paintReadout(ctx, cam, state, travelReadout(state), boxes);
  paintSpray(ctx, cam, state);
  if (!aim && !replay) paintSweepers(ctx, cam, state, boxes);
  if (!aim && !replay) paintDryDash(ctx, cam, state, paths);
  paintIceLabels(ctx, cam, boxes);
  if (!aim && !replay && state.lastStone) paintSkip(ctx, cam, state, boxes);
  if (!replay) paintLegend(ctx, cam, boxes);
  paintVignette(ctx, iceRect.x, iceRect.y, iceRect.w, iceRect.h);
  if (head) ribbon(ctx, headCx, headY, head, headSize);
  if (!aim && !replay) paintCallPanel(ctx, state, PANEL);
  if (replay) paintAnalysis(ctx, state, REPLAY_PANEL);
  if (aim) paintAimCards(ctx, state);
  if (replay) paintReplayBar(ctx, state);
  else paintHud(ctx, state);
  paintCaption(ctx);
  if (state.phase === 'summary' && !state.shotName) paintNextCard(ctx, state);
  state.layout = finishLayout();
}

function paintLegend(ctx, cam, boxes) {
  const w = 108;
  const h = 34;
  const rect = cam.rect;
  const slots = [
    [rect.x + 10, rect.y + rect.h - h - 8],
    [rect.x + rect.w - w - 10, rect.y + rect.h - h - 8],
    [rect.x + 10, rect.y + 30],
    [rect.x + rect.w - w - 10, rect.y + 30],
  ];
  let chosen = slots[0];
  for (let s = 0; s < slots.length; s++) {
    const px = slots[s][0];
    const py = slots[s][1];
    let hit = false;
    const list = boxes || [];
    for (let i = 0; i < list.length; i++) {
      const box = list[i];
      if (px < box.r && px + w > box.l && py < box.b && py + h > box.t) hit = true;
    }
    if (!hit) {
      chosen = [px, py];
      break;
    }
  }
  const x = chosen[0];
  const y = chosen[1];
  ctx.fillStyle = 'rgba(255,248,236,0.92)';
  ctx.strokeStyle = '#C9A227';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#F2D16B';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x + 8, y + 11);
  ctx.lineTo(x + 28, y + 11);
  ctx.stroke();
  ctx.setLineDash([4, 3]);
  ctx.strokeStyle = '#2B1B12';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + 8, y + 24);
  ctx.lineTo(x + 28, y + 24);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.font = `700 11px ${SANS}`;
  ctx.fillStyle = PALETTE.ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('SWEPT', x + 34, y + 4);
  ctx.fillText('DRY', x + 34, y + 17);
  const box = { l: x, t: y, r: x + w, b: y + h };
  if (boxes) boxes.push(box);
  noteLabel('main', box);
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


