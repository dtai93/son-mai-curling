/** Broadcast top bar, 3-column cover HUD and the aim plan deck. */

import { PALETTE, SHEET, SKIPS, TEAMS } from './config.js';
import { weightZoneBounds } from './physics.js';
import { CALLS, activeCall, callById, callOdds } from './forecast.js';
import { pathBend, shotPaths, formatClock } from './commentary.js';
import { paintLineScore, remainingRocks } from './scoreboard.js';
import { SANS, button, panel, roundRect, text } from './theme.js';
import { noteBox } from './layout-log.js';

export function paintTop(ctx, state) {
  const bar = ctx.createLinearGradient(0, 0, 0, 56);
  bar.addColorStop(0, '#2A0E0A');
  bar.addColorStop(1, '#5A1410');
  ctx.fillStyle = bar;
  ctx.fillRect(0, 0, 1280, 56);
  ctx.fillStyle = '#C9A227';
  ctx.fillRect(0, 54, 1280, 2);
  ctx.font = `700 27px ${SANS}`;
  ctx.letterSpacing = '1px';
  text(ctx, 'SƠN MÀI CURLING', 16, 2, 27, '#F2D16B', 'left');
  ctx.letterSpacing = '0px';
  text(ctx, 'LAST STONE · 8 SKIPS · 12 TRIALS · LIVING LACQUER ICE', 16, 34, 11, '#FFF8EC', 'left', '600');
  paintLineScore(ctx, state, 392, 6, 478, 44, 18);
  const hong = state.totals ? state.totals.hong : 0;
  const bach = state.totals ? state.totals.bach : 0;
  const headline = hong === bach ? `END ${state.end} · TIED ${hong}–${bach}` : `END ${state.end} · ${hong}–${bach}`;
  text(ctx, headline, 892, 5, 24, '#FFF8EC', 'left');
  text(ctx, `SHOT CLOCK ${formatClock(state.shotClock == null ? 73 : state.shotClock)}`, 892, 33, 15, '#F2D16B', 'left');
}

export function paintHud(ctx, state) {
  const hud = ctx.createLinearGradient(0, 666, 0, 800);
  hud.addColorStop(0, '#5A1410');
  hud.addColorStop(1, '#2A0E0A');
  ctx.fillStyle = hud;
  ctx.fillRect(0, 666, 1280, 134);
  ctx.fillStyle = '#C9A227';
  ctx.fillRect(0, 666, 1280, 2);
  for (const x of [435, 835]) {
    ctx.fillStyle = 'rgba(201,162,39,0.35)';
    ctx.fillRect(x, 680, 2, 106);
  }
  const call = activeCall(state);
  const pct = Math.round((state.weight || 0) * 100);
  // Column 1: call, weight bar, spin dial.
  text(ctx, `${call.name.toUpperCase()} · ${pct}%`, 18, 676, 18, '#F2D16B', 'left');
  paintWeightBar(ctx, state, 18, 706, 282, 20);
  paintDial(ctx, state, 318, 682);
  text(ctx, 'SPACE SWEEP · Q TURN · 1–8 CALLS', 18, 762, 12, '#FFF8EC', 'left', '600');
  // Column 2: sweep, resurface, lacquer memory.
  const paths = shotPaths(state);
  const bend = pathBend(paths.wet, paths.dry);
  const sweep = Math.round((state.sweepHeat || 0) * 100);
  text(ctx, `SWEEP ${sweep}% · +${bend.toFixed(1)} m`, 450, 676, 17, '#40E0D0', 'left');
  roundRect(ctx, 450, 704, 370, 16, 6);
  ctx.fillStyle = '#1A0C09';
  ctx.fill();
  const sweepW = 370 * Math.max(0, Math.min(1, state.sweepHeat || 0));
  if (sweepW > 4) {
    const grad = ctx.createLinearGradient(450, 0, 820, 0);
    grad.addColorStop(0, '#14B8D4');
    grad.addColorStop(1, '#F2D16B');
    roundRect(ctx, 450, 704, sweepW, 16, 6);
    ctx.fillStyle = grad;
    ctx.fill();
  }
  const resurfaces = state.resurfacesLeft == null ? 2 : state.resurfacesLeft;
  roundRect(ctx, 450, 732, 196, 34, 8);
  ctx.fillStyle = resurfaces > 0 ? '#F2D16B' : '#6B5A4A';
  ctx.fill();
  text(ctx, `RESURFACE ×${resurfaces} [R]`, 466, 739, 15, '#2A0E0A', 'left');
  button(state.ui && state.ui.buttons, 'resurface', 450, 732, 196, 34);
  const memory = laneMemory(state);
  text(ctx, `${memory.depth}-END MEMORY · HỒNG ${memory.hongPct}%`, 662, 740, 13, '#F2D16B', 'left');
  // Column 3: hammer, stones left, win/steal.
  const hammerTeam = TEAMS[state.hammer] || TEAMS.hong;
  roundRect(ctx, 850, 674, 214, 36, 9);
  ctx.fillStyle = '#B3261E';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#F2D16B';
  ctx.stroke();
  text(ctx, `HAMMER: ${hammerTeam.short}`, 866, 681, 17, '#F2D16B', 'left');
  const odds = callOdds(state, call);
  const staged = state.winSteal || {};
  const win = staged.win == null ? odds.win : staged.win;
  const steal = staged.steal == null
    ? (odds.steal == null ? Math.max(4, Math.round((100 - odds.win) * 0.65)) : odds.steal)
    : staged.steal;
  text(ctx, `WIN ${win}% · STEAL ${steal}%`, 1262, 680, 17, '#FFF8EC', 'right');
  paintRocks(ctx, state, 850, 724);
}

export function paintAimPlanDeck(ctx, state) {
  const deck = ctx.createLinearGradient(0, 646, 0, 800);
  deck.addColorStop(0, '#3A100C');
  deck.addColorStop(1, '#1E0806');
  ctx.fillStyle = deck;
  ctx.fillRect(0, 646, 1280, 154);
  ctx.fillStyle = '#C9A227';
  ctx.fillRect(0, 646, 1280, 2);
  // Micro-row: fixed-width 8-call selector, COME-AROUND never wraps.
  const labels = ['DRAW', 'GUARD', 'FREEZE', 'TAKEOUT', 'HIT&ROLL', 'DOUBLE', 'RAISE', 'COME-AROUND'];
  const widths = [62, 72, 82, 92, 92, 82, 72, 122];
  let x = 18;
  for (let i = 0; i < CALLS.length; i++) {
    const call = CALLS[i];
    const on = call.id === state.callId;
    roundRect(ctx, x, 652, widths[i], 26, 7);
    ctx.fillStyle = on ? '#F2D16B' : 'rgba(255,248,236,0.92)';
    ctx.fill();
    ctx.lineWidth = on ? 2.5 : 1;
    ctx.strokeStyle = on ? '#B3261E' : '#C9A227';
    ctx.stroke();
    text(ctx, labels[i], x + widths[i] / 2, 657, 13, PALETTE.ink, 'center');
    button(state.ui && state.ui.buttons, `call:${call.id}`, x, 652, widths[i], 26);
    noteBox('main', { l: x, t: 652, r: x + widths[i], b: 678, kind: `aim-chip-${call.id}` });
    if (call.id === 'come') noteBox('main', { l: x, t: 652, r: x + widths[i], b: 678, kind: 'come-around-chip' });
    x += widths[i] + 8;
  }
  const out = (state.spin || 1) < 0;
  chip(ctx, state, 'IN', 772, 652, 44, 26, !out, 'spin:1');
  chip(ctx, state, 'OUT', 822, 652, 52, 26, out, 'spin:-1');
  paintWeightBar(ctx, state, 888, 656, 218, 16, false);
  noteBox('main', { l: 888, t: 656, r: 1106, b: 672, kind: 'aim-weight' });
  noteBox('main', { l: 888, t: 656, r: 1106, b: 672, kind: 'weight-bar' });
  text(ctx, `${Math.round((state.weight || 0) * 100)}%`, 1114, 655, 15, '#F2D16B', 'left');
  const broom = broomName(state);
  if (broom) text(ctx, broom, 1262, 657, 11, '#5FE3D2', 'right', '600');
  // Main 4-card deck: 3 physics plans + the rival read.
  const plans = planCards(state);
  for (let i = 0; i < 4; i++) {
    const cx = 18 + i * 312;
    const card = plans[i];
    roundRect(ctx, cx, 686, 298, 106, 12);
    ctx.fillStyle = i === 3 ? 'rgba(11,107,92,0.55)' : 'rgba(255,248,236,0.07)';
    ctx.fill();
    ctx.lineWidth = i === 0 ? 3 : 1.5;
    ctx.strokeStyle = i === 0 ? '#F2D16B' : i === 3 ? '#1FA88B' : 'rgba(201,162,39,0.55)';
    ctx.stroke();
    fitText(ctx, card.title, cx + 16, 698, 17, i === 3 ? '#5FE3D2' : '#F2D16B', 266);
    fitText(ctx, card.line1, cx + 16, 728, 15, '#FFF8EC', 266);
    if (card.line2) fitText(ctx, card.line2, cx + 16, 750, 14, '#E8D9BE', 266);
    if (card.confidence != null) {
      roundRect(ctx, cx + 16, 766, 266, 10, 5);
      ctx.fillStyle = '#1A0C09';
      ctx.fill();
      roundRect(ctx, cx + 16, 766, 266 * card.confidence, 10, 5);
      ctx.fillStyle = '#1FA88B';
      ctx.fill();
    }
    if (card.callId) button(state.ui && state.ui.buttons, `call:${card.callId}`, cx, 686, 298, 106);
    noteBox('main', { l: cx, t: 686, r: cx + 298, b: 792, kind: `aim-card-${i + 1}` });
  }
}

function planCards(state) {
  const rival = state.rivalRead || state.habits || {};
  const rivalName = (state.rivalName || 'KHÓI').toUpperCase();
  const readCard = {
    title: `${rivalName} READS YOU`,
    line1: `${rival.pct == null ? 72 : rival.pct}% ${rival.dominantTurn || 'out-turn'} · ${rival.counterPlan || 'guards right lane'}`,
    line2: `confidence ${Math.round((rival.confidence == null ? 0.75 : rival.confidence) * 100)}%`,
    confidence: rival.confidence == null ? 0.75 : rival.confidence,
  };
  const supplied = state.planOutcomes || state.plans;
  if (supplied && supplied.length >= 3) {
    return [...supplied.slice(0, 3).map((plan, i) => ({
      title: `${i + 1} · ${String(plan.name || plan.id || '').toUpperCase()}`,
      line1: plan.summary || planLine(plan),
      line2: plan.id === 'freeze' && plan.stealPct != null
        ? `Steal ${plan.stealPct}%`
        : plan.winPct != null ? `Win ${plan.winPct}%`
          : plan.stealPct != null ? `Steal ${plan.stealPct}%`
            : plan.grade ? `grade ${plan.grade}` : '',
      callId: plan.id,
    })), readCard];
  }
  const wet = shotPaths(state).wet;
  const end = wet[wet.length - 1] || { x: SHEET.teeX, y: 0 };
  const stopCm = Math.round(Math.hypot(end.x - SHEET.teeX, end.y) * 100);
  const lying = (state.stones || []).filter((stone) => stone.alive && stone.team === (state.thrower || 'hong')
    && Math.hypot(stone.x - SHEET.teeX, stone.y) <= SHEET.houseR).length + 1;
  const drawOdds = callOdds(state, callById('draw'));
  const takeOdds = callOdds(state, callById('takeout'));
  const freezeOdds = callOdds(state, callById('freeze'));
  const shot = (state.stones || []).filter((stone) => stone.alive && stone.team !== (state.thrower || 'hong')
    && Math.hypot(stone.x - SHEET.teeX, stone.y) <= SHEET.houseR).length;
  return [
    { title: '1 · DRAW TO BUTTON', line1: `${stopCm} cm from tee · lying ${lying}`, line2: `Win ${drawOdds.win}%`, callId: 'draw' },
    { title: '2 · TAKEOUT SHOT', line1: `removes ${Math.max(1, shot)} Bạch`, line2: `Win ${takeOdds.win}%`, callId: 'takeout' },
    { title: '3 · FREEZE ON SHOT', line1: '16 cm bite', line2: `Steal ${freezeOdds.steal == null ? 24 : freezeOdds.steal}%`, callId: 'freeze' },
    readCard,
  ];
}

function planLine(plan) {
  const parts = [];
  if (plan.stopCm != null) parts.push(`${plan.stopCm} cm from tee`);
  if (plan.removes) parts.push(`removes ${plan.removes} Bạch`);
  if (plan.biteCm != null) parts.push(`${plan.biteCm} cm bite`);
  if (plan.lying != null) parts.push(`lying ${plan.lying}`);
  return parts.join(' · ');
}

function laneMemory(state) {
  const lanes = state.lanes || [];
  let hong = 0;
  let bach = 0;
  let depth = 0;
  for (const lane of lanes) {
    const strength = lane.strength == null ? (lane.heat == null ? 0.9 : lane.heat) : lane.strength;
    if (lane.team === 'bach') bach += strength;
    else hong += strength;
    depth = Math.max(depth, (lane.age || 0) + 1);
  }
  const total = hong + bach;
  return {
    depth: Math.max(1, Math.min(5, state.memoryDepth || depth || 5)),
    hongPct: total > 0 ? Math.round((hong / total) * 100) : 56,
  };
}

function broomName(state) {
  // broomStyle is the BROOM_STYLES object in live play, an id string in
  // staged scenes: read its name/id, never stringify the object.
  const broom = state.broomStyle || state.broom;
  if (!broom && !state.broomStyleId) return '';
  const names = { 'gold-leaf': 'GOLD-LEAF HAIR', bamboo: 'BAMBOO POWER', jade: 'JADE FEATHER' };
  const id = typeof broom === 'string' ? broom : (broom && broom.id) || state.broomStyleId;
  const name = (broom && typeof broom === 'object' && broom.name) || names[id] || id;
  return name ? String(name).toUpperCase() : '';
}

function paintWeightBar(ctx, state, x, y, w, h, named) {
  const bounds = weightZoneBounds();
  const cuts = [0, bounds.draw, bounds.take, 1];
  const names = ['GUARD', 'DRAW', 'TAKEOUT'];
  const mx = x + (state.weight || 0) * w;
  ctx.fillStyle = '#1A0C09';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#C9A227';
  ctx.fillRect(x, y, Math.max(0, mx - x), h);
  ctx.strokeStyle = '#F2D16B';
  ctx.lineWidth = 1;
  for (let i = 1; i < 3; i++) {
    const tick = x + cuts[i] * w;
    ctx.beginPath();
    ctx.moveTo(tick, y);
    ctx.lineTo(tick, y + h + (named === false ? 0 : 4));
    ctx.stroke();
  }
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = '#FFF8EC';
  ctx.fillRect(mx - 1.5, y + 1, 3, h - 2);
  ctx.beginPath();
  ctx.moveTo(mx, y + h / 2 - 6);
  ctx.lineTo(mx + 5, y + h / 2);
  ctx.lineTo(mx, y + h / 2 + 6);
  ctx.lineTo(mx - 5, y + h / 2);
  ctx.closePath();
  ctx.fillStyle = '#B3261E';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#FFF8EC';
  ctx.stroke();
  if (named !== false) {
    ctx.font = `700 12px ${SANS}`;
    for (let i = 0; i < 3; i++) {
      const mid = x + ((cuts[i] + cuts[i + 1]) / 2) * w;
      const half = ctx.measureText(names[i]).width / 2;
      const cx = Math.max(x + half, Math.min(mid, x + w - half));
      text(ctx, names[i], cx, y + h + 5, 12, '#F2D16B', 'center');
    }
  }
  button(state.ui && state.ui.buttons, 'meter', x, y - 2, w, h + (named === false ? 6 : 22));
}

function paintDial(ctx, state, x, y) {
  const out = (state.spin || 1) < 0;
  const cx = x + 52;
  const cy = y + 34;
  const r = 24;
  ctx.beginPath();
  ctx.arc(cx, cy, r, Math.PI / 2, -Math.PI / 2);
  ctx.fillStyle = out ? '#3A221C' : '#F2D16B';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, r, -Math.PI / 2, Math.PI / 2);
  ctx.fillStyle = out ? '#F2D16B' : '#3A221C';
  ctx.fill();
  ctx.strokeStyle = '#F2D16B';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  text(ctx, 'IN', cx - r - 24, cy - 7, 13, '#F2D16B', 'left');
  text(ctx, 'OUT', cx + r + 6, cy - 7, 13, '#F2D16B', 'left');
  text(ctx, out ? 'OUT-TURN' : 'IN-TURN', cx, y + 66, 14, '#FFF8EC', 'center');
  button(state.ui && state.ui.buttons, 'spin:1', cx - r, cy - r, r, r * 2);
  button(state.ui && state.ui.buttons, 'spin:-1', cx, cy - r, r, r * 2);
}

function paintRocks(ctx, state, x, y) {
  const teams = [['hong', 'HỒNG'], ['bach', 'BẠCH']];
  for (let t = 0; t < 2; t++) {
    const left = remainingRocks(state, teams[t][0]);
    const colX = x + t * 212;
    text(ctx, teams[t][1], colX, y, 16, '#FFF8EC', 'left');
    for (let i = 0; i < SHEET.rocksPerTeam; i++) {
      const cx = colX + 10 + i * 23;
      const cy = y + 40;
      ctx.beginPath();
      ctx.arc(cx, cy, 8.5, 0, Math.PI * 2);
      if (i < left) {
        ctx.fillStyle = teams[t][0] === 'hong' ? '#D7263D' : '#1FA88B';
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = '#F2D16B';
        ctx.stroke();
      } else {
        ctx.strokeStyle = '#F2D16B';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }
}

/** Replay scrubber, y 724..792 under the zoomed ice. */
export function paintReplayBar(ctx, state) {
  const hud = ctx.createLinearGradient(0, 724, 0, 800);
  hud.addColorStop(0, '#5A1410');
  hud.addColorStop(1, '#2A0E0A');
  ctx.fillStyle = hud;
  ctx.fillRect(0, 716, 1280, 84);
  ctx.fillStyle = '#C9A227';
  ctx.fillRect(0, 716, 1280, 2);
  const bar = state.replayBar || { head: 0.5, ticks: [0.4, 0.6], speed: 0.25 };
  const ticks = (bar.ticks || []).slice(0, 2);
  const head = bar.head == null ? 0.5 : bar.head;
  roundRect(ctx, 16, 738, 32, 32, 7);
  ctx.fillStyle = '#F2D16B';
  ctx.fill();
  ctx.fillStyle = '#2A0E0A';
  ctx.fillRect(25, 745, 5, 18);
  ctx.fillRect(34, 745, 5, 18);
  const x = 64;
  const w = 1072;
  ctx.fillStyle = '#1A0C09';
  ctx.fillRect(x, 750, w, 11);
  ctx.fillStyle = '#C9A227';
  ctx.fillRect(x, 750, Math.max(0, Math.min(1, head)) * w, 11);
  for (const tick of ticks) {
    const tx = x + Math.max(0, Math.min(1, tick)) * w;
    ctx.fillStyle = '#F2D16B';
    ctx.fillRect(tx - 2, 740, 4, 31);
  }
  const hx = x + Math.max(0, Math.min(1, head)) * w;
  ctx.fillStyle = '#FFF8EC';
  ctx.beginPath();
  ctx.arc(hx, 755, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#F2D16B';
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, 'IMPACT 1 · IMPACT 2', x, 772, 13, '#F2D16B', 'left');
  roundRect(ctx, 1152, 736, 92, 30, 7);
  ctx.fillStyle = '#F2D16B';
  ctx.fill();
  text(ctx, `${(bar.speed || 0.25).toFixed(2)}×`, 1172, 742, 15, '#2A0E0A', 'left');
  noteBox('main', { l: 16, t: 724, r: 1244, b: 792, kind: 'replay-scrubber' });
}

function chip(ctx, state, label, x, y, w, h, on, id) {
  roundRect(ctx, x, y, w, h, 7);
  ctx.fillStyle = on ? '#F2D16B' : 'rgba(255,248,236,0.92)';
  ctx.fill();
  ctx.lineWidth = on ? 2.5 : 1;
  ctx.strokeStyle = on ? '#B3261E' : '#C9A227';
  ctx.stroke();
  text(ctx, label, x + w / 2, y + 5, 14, PALETTE.ink, 'center');
  button(state.ui && state.ui.buttons, id, x, y, w, h);
}

function fitText(ctx, value, x, y, size, color, maxW) {
  let s = size;
  ctx.font = `700 ${s}px ${SANS}`;
  while (s > 10 && ctx.measureText(value).width > maxW) {
    s -= 0.5;
    ctx.font = `700 ${s}px ${SANS}`;
  }
  text(ctx, value, x, y, s, color, 'left');
}

export function paintTitle(ctx, state) {
  ctx.fillStyle = '#2A0E0A';
  ctx.fillRect(0, 0, 1280, 800);
  paintTop(ctx, state);
  text(ctx, 'CỬU LONG ICE HALL', 640, 90, 36, '#F2D16B', 'center');
  text(ctx, 'Choose a skip, or play both stones', 640, 140, 22, '#FFF8EC', 'center');
  for (let i = 0; i < SKIPS.length; i++) {
    const skip = SKIPS[i];
    const x = 80 + i * 300;
    panel(ctx, x, 200, 270, 220);
    ctx.fillStyle = i === 1 ? '#1FA88B' : PALETTE.lacquer;
    ctx.beginPath();
    ctx.arc(x + 135, 270, 36, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, skip.name.replace('Skip ', '').toUpperCase(), x + 24, 320, 28, PALETTE.ink, 'left');
    text(ctx, roleOf(skip), x + 24, 360, 18, PALETTE.ink, 'left');
    button(state.ui && state.ui.buttons, `skip:${skip.id}`, x, 200, 270, 220);
  }
  panel(ctx, 980, 200, 240, 220);
  text(ctx, '2 PLAYERS', 1000, 270, 28, PALETTE.lacquer, 'left');
  text(ctx, 'Share one sheet', 1000, 314, 18, PALETTE.ink, 'left');
  button(state.ui && state.ui.buttons, 'local', 980, 200, 240, 220);
  text(ctx, '1 MAI   2 KHÓI   3 LAN   4 TWO PLAYERS', 640, 460, 18, '#F2D16B', 'center');
  const modes = [['EASY', 'easy'], ['CLUB', 'club'], ['MASTER', 'master']];
  for (let i = 0; i < modes.length; i++) {
    const on = (state.difficulty || 'club') === modes[i][1];
    chip(ctx, state, modes[i][0], 430 + i * 150, 520, 130, 40, on, `diff:${modes[i][1]}`);
  }
  text(ctx, 'LAST STONE · 8 SKIPS · 12 TRIALS · LIVING LACQUER ICE', 640, 720, 16, '#F2D16B', 'center');
}

function roleOf(skip) {
  if (skip.id === 'vang') return 'gambler';
  if (skip.style === 'draw') return 'drawer';
  if (skip.style === 'peel') return 'hitter';
  return 'gambler';
}

export function paintNextCard(ctx, state) {
  panel(ctx, 340, 300, 600, 160);
  // F4: message shrinks to one line inside the card, never wraps out.
  fitText(ctx, state.message || 'End complete', 360, 330, 28, PALETTE.ink, 560);
  noteBox('main', { l: 360, t: 330, r: 920, b: 362, kind: 'text-lines-1' });
  roundRect(ctx, 520, 390, 240, 44, 10);
  ctx.fillStyle = PALETTE.lacquer;
  ctx.fill();
  text(ctx, 'NEXT END', 562, 400, 22, '#FFFFFF', 'left');
  button(state.ui && state.ui.buttons, 'next', 520, 390, 240, 44);
}
