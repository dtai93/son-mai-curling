/** Top bar, call panel, bottom meters, replay bar, and the caption. */

import { PALETTE, SHEET, SKIPS, TEAMS } from './config.js';
import { weightZoneBounds } from './physics.js';
import { CALLS, activeCall, callById, callOdds, rivalIntent } from './forecast.js';
import { pathBend, shotPaths, winSeries, formatClock, commentaryLine } from './commentary.js';
import { paintLineScore, remainingRocks } from './scoreboard.js';
import { SANS, button, panel, roundRect, text } from './theme.js';

const CAPTION = 'Real curl & sweep physics · 8 shot calls · Skip AI forecast · Lacquer memory lanes · Hammer & last-stone tactics';

export function paintTop(ctx, state) {
  const bar = ctx.createLinearGradient(0, 0, 0, 56);
  bar.addColorStop(0, '#2A0E0A');
  bar.addColorStop(1, '#5A1410');
  ctx.fillStyle = bar;
  ctx.fillRect(0, 0, 1280, 56);
  ctx.fillStyle = '#C9A227';
  ctx.fillRect(0, 54, 1280, 2);
  ctx.font = `700 30px ${SANS}`;
  ctx.letterSpacing = '1.5px';
  text(ctx, 'SƠN MÀI CURLING', 16, 4, 30, '#F2D16B', 'left');
  ctx.letterSpacing = '0px';
  text(ctx, 'Gold lanes remember every sweep', 16, 36, 14, '#FFF8EC', 'left', '600');
  paintLineScore(ctx, state, 400, 6, 480, 44, 18);
  const hong = state.totals ? state.totals.hong : 0;
  const bach = state.totals ? state.totals.bach : 0;
  const tied = hong === bach;
  const headline = tied ? `END ${state.end} · TIED ${hong}–${bach}` : `END ${state.end} · ${hong}–${bach}`;
  text(ctx, headline, 940, 8, 24, '#FFF8EC', 'left');
  text(ctx, `SHOT CLOCK ${formatClock(state.shotClock == null ? 90 : state.shotClock)}`, 940, 34, 16, '#F2D16B', 'left');
}

export function paintCaption(ctx) {
  ctx.fillStyle = '#5A1410';
  ctx.fillRect(0, 744, 1280, 56);
  ctx.font = `700 22px ${SANS}`;
  let size = 22;
  let width = ctx.measureText(CAPTION).width;
  if (width > 1240) {
    size = 20;
    ctx.font = `700 ${size}px ${SANS}`;
  }
  text(ctx, CAPTION, 640, 744 + (56 - size) / 2, size, '#F2D16B', 'center');
}

export function paintCommentary(ctx, state, rect) {
  const line = commentaryLine(state);
  if (!line) return;
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 10);
  ctx.fillStyle = PALETTE.panel;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = PALETTE.lacquer;
  ctx.stroke();
  roundRect(ctx, rect.x + 8, rect.y + 8, 58, 26, 6);
  ctx.fillStyle = PALETTE.lacquer;
  ctx.fill();
  text(ctx, 'LIVE', rect.x + 16, rect.y + 12, 16, '#FFFFFF', 'left');
  const parts = line.split(' · ');
  ctx.font = `700 16px ${SANS}`;
  const max = rect.w - 86;
  if (parts.length > 1 && ctx.measureText(line).width > max && rect.h >= 40) {
    text(ctx, parts[0], rect.x + 76, rect.y + 8, 16, PALETTE.ink, 'left');
    text(ctx, parts.slice(1).join(' · '), rect.x + 76, rect.y + 28, 16, PALETTE.ink, 'left');
  } else {
    let size = 17;
    ctx.font = `700 ${size}px ${SANS}`;
    while (size > 13 && ctx.measureText(line).width > max) {
      size -= 1;
      ctx.font = `700 ${size}px ${SANS}`;
    }
    text(ctx, line, rect.x + 76, rect.y + 11, size, PALETTE.ink, 'left');
  }
}

export function paintCallPanel(ctx, state, rect) {
  panel(ctx, rect.x, rect.y, rect.w, rect.h);
  const team = TEAMS[state.thrower] || TEAMS.hong;
  text(ctx, `SKIP CALL — ${team.name}`, rect.x + 16, rect.y + 12, 20, PALETTE.ink, 'left');
  const active = activeCall(state);
  const ids = [active.id];
  const extras = ['come', 'freeze', 'draw'];
  for (let i = 0; i < extras.length && ids.length < 3; i++) if (ids.indexOf(extras[i]) < 0) ids.push(extras[i]);
  let y = rect.y + 44;
  for (let i = 0; i < ids.length; i++) {
    const call = callById(ids[i]);
    const odds = callOdds(state, call);
    const on = call.id === active.id;
    const x = rect.x + 11;
    roundRect(ctx, x, y, 360, 70, 10);
    ctx.fillStyle = on ? PALETTE.goldBright : PALETTE.panel;
    ctx.fill();
    ctx.lineWidth = on ? 3 : 1;
    ctx.strokeStyle = on ? PALETTE.lacquer : PALETTE.gold;
    ctx.stroke();
    const title = call.id === 'draw' ? 'DRAW TO BUTTON' : call.name.toUpperCase();
    text(ctx, title, x + 14, y + 8, on ? 26 : 24, PALETTE.ink, 'left');
    text(ctx, `RISK ${odds.risk}% · WIN ${odds.win}%`, x + 14, y + 40, on ? 18 : 16, PALETTE.ink, 'left');
    if (on) {
      ctx.strokeStyle = PALETTE.lacquer;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x + 324, y + 28);
      ctx.lineTo(x + 332, y + 38);
      ctx.lineTo(x + 346, y + 20);
      ctx.stroke();
    }
    y += 75;
  }
  const rival = rivalIntent(state);
  roundRect(ctx, rect.x + 11, y, 360, 64, 10);
  ctx.fillStyle = '#E7F6F1';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#1FA88B';
  ctx.stroke();
  ctx.fillStyle = '#1FA88B';
  ctx.beginPath();
  ctx.arc(rect.x + 36, y + 32, 16, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, 'K', rect.x + 30, y + 22, 18, '#FFFFFF', 'left');
  text(ctx, `${rival.name} · ${rival.team}`, rect.x + 60, y + 8, 18, PALETTE.ink, 'left');
  text(ctx, `plans: ${rival.plan}`, rect.x + 60, y + 34, 16, PALETTE.ink, 'left');
  y += 68;
  paintSpark(ctx, state, rect.x + 11, y, 360, 72);
}

function paintSpark(ctx, state, x, y, w, h) {
  const series = winSeries(state);
  const line = series.hong;
  text(ctx, 'WIN % BY END', x, y, 13, PALETTE.ink, 'left');
  const plotT = y + 22;
  const plotB = y + h - 16;
  const plotH = Math.max(20, plotB - plotT);
  ctx.strokeStyle = 'rgba(43, 27, 18, 0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + 18, plotT);
  ctx.lineTo(x + w - 8, plotT);
  ctx.moveTo(x + 18, plotB);
  ctx.lineTo(x + w - 8, plotB);
  ctx.stroke();
  text(ctx, '100', x, plotT - 4, 9, PALETTE.ink, 'left');
  text(ctx, '0', x, plotB - 8, 9, PALETTE.ink, 'left');
  if (line.length < 2) return;
  const n = line.length;
  const x0 = x + 28;
  const x1 = x + w - 14;
  ctx.beginPath();
  ctx.strokeStyle = PALETTE.lacquer;
  ctx.lineWidth = 3;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const px = x0 + ((x1 - x0) * i) / (n - 1);
    const py = plotB - (Math.max(0, Math.min(100, line[i])) / 100) * plotH;
    pts.push([px, py]);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
  for (let i = 0; i < n; i++) {
    ctx.beginPath();
    ctx.arc(pts[i][0], pts[i][1], i === n - 1 ? 4 : 2.5, 0, Math.PI * 2);
    ctx.fillStyle = i === n - 1 ? PALETTE.lacquer : '#8A6A12';
    ctx.fill();
    const lab = `E${i + 1}`;
    text(ctx, lab, pts[i][0], y + h - 12, 10, PALETTE.ink, 'center');
  }
  const last = pts[n - 1];
  const mark = `${Math.round(line[n - 1])}%`;
  text(ctx, mark, last[0] - 4, last[1] - 18, 13, PALETTE.lacquer, 'right');
}

export function paintHud(ctx, state) {
  const hud = ctx.createLinearGradient(0, 616, 0, 744);
  hud.addColorStop(0, '#5A1410');
  hud.addColorStop(1, '#2A0E0A');
  ctx.fillStyle = hud;
  ctx.fillRect(0, 616, 1280, 128);
  ctx.fillStyle = '#C9A227';
  ctx.fillRect(0, 616, 1280, 2);
  const call = activeCall(state);
  const pct = Math.round((state.weight || 0) * 100);
  if (call.id === 'come') {
    const label = `COME-AROUND ${pct}% · GUARD WEIGHT + SWEEP → BUTTON`;
    let size = 20;
    ctx.font = `700 ${size}px ${SANS}`;
    while (size > 16 && ctx.measureText(label).width > 400) {
      size -= 2;
      ctx.font = `700 ${size}px ${SANS}`;
    }
    const natural = ctx.measureText(label).width;
    const limit = 400;
    ctx.letterSpacing = natural > limit ? `${(limit - natural) / (label.length - 1)}px` : '0px';
    text(ctx, label, 20, 622, size, '#F2D16B', 'left');
    ctx.letterSpacing = '0px';
    paintWeightBar(ctx, state, 20, 662, 420, 20);
  } else {
    text(ctx, `WEIGHT · ${call.name.toUpperCase()} ${pct}%`, 20, 624, 18, '#F2D16B', 'left');
    paintWeightBar(ctx, state, 20, 658, 420, 22);
  }
  paintDial(ctx, state, 460, 624);
  const paths = shotPaths(state);
  const bend = pathBend(paths.wet, paths.dry);
  const sweep = Math.round((state.sweepHeat || 0) * 100);
  text(ctx, `SWEEP ${sweep}% · line bends +${bend.toFixed(1)} m`, 610, 624, 18, '#F2D16B', 'left');
  roundRect(ctx, 610, 658, 300, 22, 8);
  ctx.fillStyle = '#1A0C09';
  ctx.fill();
  roundRect(ctx, 610, 658, 300 * Math.max(0, Math.min(1, state.sweepHeat || 0)), 22, 8);
  ctx.fillStyle = '#C9A227';
  ctx.fill();
  text(ctx, 'STONES LEFT', 930, 624, 14, '#F2D16B', 'left');
  paintRocks(ctx, state, 930, 648);
  text(ctx, 'MOUSE aim · HOLD/RELEASE throw · A/D curl · SPACE sweep · R replay · P pause', 20, 712, 15, '#FFF8EC', 'left', '600');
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
    ctx.lineTo(tick, y + h);
    ctx.stroke();
  }
  ctx.font = `700 13px ${SANS}`;
  for (let i = 0; i < 3; i++) {
    const a = x + cuts[i] * w;
    const b = x + cuts[i + 1] * w;
    const zoneW = b - a;
    const label = names[i];
    const textW = ctx.measureText(label).width;
    if (named === false) continue;
    if (zoneW >= textW + 8) {
      const size = zoneW < 88 ? 13 : 15;
      const mid = (a + b) / 2;
      const ink = mid < mx - 8 ? '#2A0E0A' : '#F2D16B';
      text(ctx, label, mid, y + Math.max(0, (h - size) / 2 - 1), size, ink, 'center');
    } else {
      const mid = (a + b) / 2;
      const ly = y - 18;
      ctx.strokeStyle = '#F2D16B';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(mid, y);
      ctx.lineTo(mid, ly + 12);
      ctx.stroke();
      text(ctx, label, mid, ly - 2, 13, '#F2D16B', 'center');
    }
  }
  ctx.strokeStyle = '#F2D16B';
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = '#F2D16B';
  ctx.beginPath();
  ctx.moveTo(mx, y - 4);
  ctx.lineTo(mx - 6, y - 14);
  ctx.lineTo(mx + 6, y - 14);
  ctx.fill();
  if (named !== false && state.callId === 'come') paintSweepCarry(ctx, state, x, y, w, h, mx);
  button(state.ui && state.ui.buttons, 'meter', x, y - 16, w, h + 20);
}

/** Gold carry from the guard-weight marker into the draw zone. Words come from the traces. */
function paintSweepCarry(ctx, state, x, y, w, h, mx) {
  const bounds = weightZoneBounds();
  const paths = shotPaths(state);
  const dry = `DRY: ${stopWord(paths.dry)}`;
  const wet = `SWEPT: ${stopWord(paths.wet)}`;
  let head = x + ((bounds.draw + bounds.take) / 2) * w;
  const drawEnd = x + (bounds.take - 0.012) * w;
  if (head < mx + 34) head = mx + 34;
  if (head > drawEnd) head = drawEnd;
  const base = y + h + 8;
  ctx.strokeStyle = PALETTE.gold;
  ctx.fillStyle = PALETTE.gold;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(mx, base);
  ctx.lineTo(head - 9, base);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(head, base);
  ctx.lineTo(head - 10, base - 5);
  ctx.lineTo(head - 10, base + 5);
  ctx.fill();
  ctx.fillRect(mx - 1, y + h, 2, 6);
  ctx.fillRect(head - 1, y + h, 2, 6);
  ctx.font = `700 14px ${SANS}`;
  const dryW = ctx.measureText(dry).width;
  const wetW = ctx.measureText(wet).width;
  const dryX = Math.max(x, mx - 8 - dryW);
  let wetX = head + 6;
  if (wetX + wetW > x + w) wetX = x + w - wetW;
  if (wetX < dryX + dryW + 8) wetX = dryX + dryW + 8;
  text(ctx, dry, dryX, base - 7, 14, '#F2D16B', 'left');
  text(ctx, wet, wetX, base - 7, 14, '#FFF8EC', 'left');
}

function stopWord(points) {
  const end = points && points.length ? points[points.length - 1] : null;
  if (!end) return '—';
  const dist = Math.hypot(end.x - SHEET.teeX, end.y);
  if (dist <= SHEET.ring4) return 'BUTTON';
  if (dist <= SHEET.houseR) return 'HOUSE';
  const front = SHEET.teeX - SHEET.houseR;
  if (end.x >= SHEET.hogX - 0.05 && end.x <= front + 0.25) return 'FGZ';
  return 'OUT';
}

function paintDial(ctx, state, x, y) {
  const out = (state.spin || 1) < 0;
  const cx = x + 36;
  const cy = y + 28;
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
  ctx.font = `700 14px ${SANS}`;
  const inW = ctx.measureText('IN').width;
  const gap = 6;
  const labelY = cy - 7;
  text(ctx, 'IN', cx - r - gap - inW, labelY, 14, '#F2D16B', 'left');
  text(ctx, 'OUT', cx + r + gap, labelY, 14, '#F2D16B', 'left');
  text(ctx, out ? 'OUT-TURN' : 'IN-TURN', x + 4, y + 56, 16, '#FFF8EC', 'left');
  button(state.ui && state.ui.buttons, 'spin:1', x, y + 4, 36, 48);
  button(state.ui && state.ui.buttons, 'spin:-1', x + 36, y + 4, 36, 48);
}

function paintRocks(ctx, state, x, y) {
  const teams = [['hong', 'HỒNG'], ['bach', 'BẠCH']];
  for (let t = 0; t < 2; t++) {
    const left = remainingRocks(state, teams[t][0]);
    text(ctx, teams[t][1], x + t * 160, y, 16, '#FFF8EC', 'left');
    for (let i = 0; i < SHEET.rocksPerTeam; i++) {
      const cx = x + t * 160 + 8 + (i % 4) * 22;
      const cy = y + 24 + Math.floor(i / 4) * 20;
      ctx.beginPath();
      ctx.arc(cx, cy, 7, 0, Math.PI * 2);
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

export function paintReplayBar(ctx, state) {
  const hud = ctx.createLinearGradient(0, 616, 0, 744);
  hud.addColorStop(0, '#5A1410');
  hud.addColorStop(1, '#2A0E0A');
  ctx.fillStyle = hud;
  ctx.fillRect(0, 616, 1280, 128);
  ctx.fillStyle = '#C9A227';
  ctx.fillRect(0, 616, 1280, 2);
  const bar = state.replayBar || { head: 0.5, ticks: [0.4, 0.6], speed: 0.25 };
  const rawTicks = (bar.ticks || []).slice(0, 2);
  let shown = rawTicks.slice();
  let head = bar.head == null ? 0.5 : bar.head;
  if (shown.length === 2) {
    const t0 = shown[0];
    const t1 = shown[1];
    const shown0 = 0.28;
    const shown1 = 0.62;
    if (head <= t1) {
      const span = t1 - t0 || 1;
      const u = Math.max(0, Math.min(1, (head - t0) / span));
      head = shown0 + (shown1 - shown0) * u;
    } else {
      const after = (head - t1) / Math.max(0.004, 1 - t1);
      head = Math.min(0.74, shown1 + 0.045 + Math.min(0.06, after * 0.05));
    }
    shown = [shown0, shown1];
  }
  roundRect(ctx, 24, 648, 36, 36, 8);
  ctx.fillStyle = '#F2D16B';
  ctx.fill();
  ctx.fillStyle = '#2A0E0A';
  ctx.fillRect(34, 658, 6, 16);
  ctx.fillRect(44, 658, 6, 16);
  const x = 80;
  const w = 1100;
  ctx.fillStyle = '#1A0C09';
  ctx.fillRect(x, 658, w, 10);
  ctx.fillStyle = '#C9A227';
  ctx.fillRect(x, 658, Math.max(0, head) * w, 10);
  for (let i = 0; i < shown.length; i++) {
    const tx = x + shown[i] * w;
    ctx.fillStyle = '#F2D16B';
    ctx.fillRect(tx - 3, 648, 6, 32);
  }
  const hx = x + head * w;
  ctx.fillStyle = '#FFF8EC';
  ctx.beginPath();
  ctx.arc(hx, 663, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#F2D16B';
  ctx.lineWidth = 3;
  ctx.stroke();
  text(ctx, 'IMPACT 1 · IMPACT 2', x, 692, 18, '#F2D16B', 'left');
  roundRect(ctx, 80 + w - 90, 628, 90, 28, 8);
  ctx.fillStyle = '#F2D16B';
  ctx.fill();
  text(ctx, `${(bar.speed || 0.25).toFixed(2)}×`, 80 + w - 78, 632, 16, '#2A0E0A', 'left');
}

export function paintAimCards(ctx, state) {
  const x0 = 898;
  const w = 360;
  panel(ctx, x0, 206, w, 210);
  text(ctx, '1 · CHOOSE SHOT', x0 + 14, 214, 20, PALETTE.ink, 'left');
  let x = x0 + 14;
  let y = 246;
  const active = activeCall(state);
  for (let i = 0; i < CALLS.length; i++) {
    const call = CALLS[i];
    ctx.font = '700 16px ' + SANS;
    const cw = ctx.measureText(call.name.toUpperCase()).width + 16;
    if (x + cw > x0 + w - 12) {
      x = x0 + 14;
      y += 30;
    }
    const on = call.id === active.id;
    roundRect(ctx, x, y, cw, 26, 8);
    ctx.fillStyle = on ? PALETTE.goldBright : '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = on ? 3 : 1;
    ctx.strokeStyle = on ? PALETTE.lacquer : PALETTE.gold;
    ctx.stroke();
    text(ctx, call.name.toUpperCase(), x + 8, y + 4, 16, PALETTE.ink, 'left');
    button(state.ui && state.ui.buttons, `call:${call.id}`, x, y, cw, 26);
    x += cw + 6;
  }
  panel(ctx, x0, 414, w, 88);
  text(ctx, '2 · SET WEIGHT & TURN', x0 + 14, 420, 18, PALETTE.ink, 'left');
  paintWeightBar(ctx, state, x0 + 14, 452, 200, 16, false);
  const out = (state.spin || 1) < 0;
  chip(ctx, state, 'IN', x0 + 224, 446, 52, 28, !out, 'spin:1');
  chip(ctx, state, 'OUT', x0 + 282, 446, 60, 28, out, 'spin:-1');
  text(ctx, out ? 'OUT-TURN' : 'IN-TURN', x0 + 224, 478, 15, PALETTE.ink, 'left');
  panel(ctx, x0, 510, w, 98);
  text(ctx, '3 · DIFFICULTY', x0 + 14, 516, 18, PALETTE.ink, 'left');
  const modes = [['EASY', 'easy'], ['CLUB', 'club'], ['MASTER', 'master']];
  for (let i = 0; i < modes.length; i++) {
    const on = (state.difficulty || 'club') === modes[i][1];
    chip(ctx, state, modes[i][0], x0 + 14 + i * 114, 544, 108, 28, on, `diff:${modes[i][1]}`);
  }
  text(ctx, 'In-turn curls up — aim below', x0 + 14, 578, 16, PALETTE.ink, 'left');
}

function chip(ctx, state, label, x, y, w, h, on, id) {
  roundRect(ctx, x, y, w, h, 8);
  ctx.fillStyle = on ? PALETTE.goldBright : '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = on ? 3 : 1;
  ctx.strokeStyle = on ? PALETTE.lacquer : PALETTE.gold;
  ctx.stroke();
  text(ctx, label, x + 8, y + 5, 16, PALETTE.ink, 'left');
  button(state.ui && state.ui.buttons, id, x, y, w, h);
}

export function paintTitle(ctx, state) {
  ctx.fillStyle = '#2A0E0A';
  ctx.fillRect(0, 0, 1280, 800);
  const bar = ctx.createLinearGradient(0, 0, 0, 56);
  bar.addColorStop(0, '#2A0E0A');
  bar.addColorStop(1, '#5A1410');
  ctx.fillStyle = bar;
  ctx.fillRect(0, 0, 1280, 56);
  ctx.fillStyle = '#C9A227';
  ctx.fillRect(0, 54, 1280, 2);
  text(ctx, 'SƠN MÀI CURLING', 16, 8, 30, '#F2D16B', 'left');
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
  paintCaption(ctx);
}

function roleOf(skip) {
  if (skip.id === 'vang') return 'gambler';
  if (skip.style === 'draw') return 'drawer';
  if (skip.style === 'peel') return 'hitter';
  return 'gambler';
}

export function paintNextCard(ctx, state) {
  panel(ctx, 340, 300, 600, 160);
  text(ctx, state.message || 'End complete', 360, 330, 28, PALETTE.ink, 'left');
  roundRect(ctx, 520, 390, 240, 44, 10);
  ctx.fillStyle = PALETTE.lacquer;
  ctx.fill();
  text(ctx, 'NEXT END', 562, 400, 22, '#FFFFFF', 'left');
  button(state.ui && state.ui.buttons, 'next', 520, 390, 240, 44);
}


