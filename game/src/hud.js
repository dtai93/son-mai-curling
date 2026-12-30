/** Top bar, call panel, bottom meters, replay bar, and the caption. */

import { PALETTE, SHEET, SKIPS, TEAMS } from './config.js';
import { weightZoneBounds } from './physics.js';
import { CALLS, activeCall, callById, callOdds, rivalIntent } from './forecast.js';
import { pathBend, shotPaths, winSeries, formatClock, commentaryLine } from './commentary.js';
import { paintLineScore, remainingRocks } from './scoreboard.js';
import { noteLabel } from './layout-log.js';
import { SANS, button, panel, roundRect, text } from './theme.js';

const CAPTION = 'Real curl & sweep physics · 8 shot calls · Skip AI forecast · Lacquer memory lanes · Hammer & last-stone tactics';

export function paintTop(ctx, state) {
  const bar = ctx.createLinearGradient(0, 0, 0, 58);
  bar.addColorStop(0, '#2A0E0A');
  bar.addColorStop(1, '#5A1410');
  ctx.fillStyle = bar;
  ctx.fillRect(0, 0, 1280, 58);
  ctx.fillStyle = '#C9A227';
  ctx.fillRect(0, 56, 1280, 2);
  ctx.font = `700 30px ${SANS}`;
  ctx.letterSpacing = '1.5px';
  text(ctx, 'S\u01a0N M\u00c0I CURLING', 16, 3, 30, '#F2D16B', 'left');
  ctx.letterSpacing = '0px';
  text(ctx, 'Gold lanes remember every sweep', 16, 36, 13, '#FFF8EC', 'left', '600');
  paintLineScore(ctx, state, 392, 7, 478, 44, 18);
  const hong = state.totals ? state.totals.hong : 0;
  const bach = state.totals ? state.totals.bach : 0;
  let headline;
  if (state.shotName === 'cover' || state.shotName === 'sweep') {
    headline = hong === bach ? `END ${state.end} \u00b7 TIED ${hong}-${bach}` : `END ${state.end} \u00b7 ${hong}-${bach}`;
  } else if (state.shotName === 'aim' || state.phase === 'aim') {
    headline = `END ${state.end} \u00b7 AIM \u00b7 ${hong}-${bach}`;
  } else {
    headline = hong === bach ? `END ${state.end} \u00b7 TIED ${hong}\u2013${bach}` : `END ${state.end} \u00b7 ${hong}\u2013${bach}`;
  }
  text(ctx, headline, 892, 7, 24, '#FFF8EC', 'left');
  text(ctx, `SHOT CLOCK ${formatClock(state.shotClock == null ? 90 : state.shotClock)}`, 892, 35, 15, '#F2D16B', 'left');
}

export function paintCaption(ctx, top) {
  const y = top == null ? 748 : top;
  ctx.fillStyle = '#5A1410';
  ctx.fillRect(0, y, 1280, 800 - y);
  ctx.fillStyle = '#C9A227';
  ctx.fillRect(0, y, 1280, 2);
  ctx.font = `700 16px ${SANS}`;
  text(ctx, CAPTION, 640, y + 14, 16, '#F2D16B', 'center');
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
  const teamLine = team.id === 'bach' ? 'BẠCH NGỌC' : 'HỒNG HẠC';
  text(ctx, 'CALLS', rect.x + 12, rect.y + 10, 16, PALETTE.ink, 'left');
  text(ctx, teamLine, rect.x + 12, rect.y + 28, 13, PALETTE.lacquer, 'left');
  const active = activeCall(state);
  const ids = [active.id];
  const extras = ['come', 'freeze', 'draw'];
  for (let i = 0; i < extras.length && ids.length < 3; i++) if (ids.indexOf(extras[i]) < 0) ids.push(extras[i]);
  let y = rect.y + 50;
  const cardW = rect.w - 20;
  for (let i = 0; i < ids.length; i++) {
    const call = callById(ids[i]);
    const odds = callOdds(state, call);
    const on = call.id === active.id;
    const x = rect.x + 10;
    roundRect(ctx, x, y, cardW, 52, 8);
    ctx.fillStyle = on ? PALETTE.goldBright : '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = on ? 3 : 1;
    ctx.strokeStyle = on ? PALETTE.lacquer : PALETTE.gold;
    ctx.stroke();
    const title = call.name.toUpperCase();
    text(ctx, title, x + 8, y + 6, 14, PALETTE.ink, 'left');
    text(ctx, `WIN ${odds.win}%`, x + 8, y + 26, 13, PALETTE.ink, 'left');
    y += 58;
  }
  const rival = rivalIntent(state);
  roundRect(ctx, rect.x + 10, y, cardW, 48, 8);
  ctx.fillStyle = '#E7F6F1';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#1FA88B';
  ctx.stroke();
  text(ctx, rival.name, rect.x + 20, y + 6, 14, PALETTE.ink, 'left');
  text(ctx, 'BẠCH NGỌC', rect.x + 20, y + 24, 13, '#0B6B5C', 'left');
  y += 56;
  paintSpark(ctx, state, rect.x + 10, y, cardW, rect.y + rect.h - y - 10);
}

function paintSpark(ctx, state, x, y, w, h) {
  const series = winSeries(state);
  const line = series.hong;
  text(ctx, 'WIN % E1–E8', x, y, 12, PALETTE.ink, 'left');
  const plotT = y + 18;
  const plotB = y + h - 16;
  const plotH = Math.max(24, plotB - plotT);
  if (line.length < 2) return;
  const n = line.length;
  const x0 = x + 4;
  const x1 = x + w - 8;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const px = x0 + ((x1 - x0) * i) / (n - 1);
    const py = plotB - (Math.max(0, Math.min(100, line[i])) / 100) * plotH;
    pts.push([px, py]);
  }
  ctx.beginPath();
  ctx.moveTo(pts[0][0], plotB);
  for (let i = 0; i < n; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.lineTo(pts[n - 1][0], plotB);
  ctx.closePath();
  ctx.fillStyle = 'rgba(179, 38, 30, 0.35)';
  ctx.fill();
  ctx.beginPath();
  ctx.strokeStyle = PALETTE.lacquer;
  ctx.lineWidth = 2;
  for (let i = 0; i < n; i++) {
    if (i === 0) ctx.moveTo(pts[i][0], pts[i][1]);
    else ctx.lineTo(pts[i][0], pts[i][1]);
  }
  ctx.stroke();
  for (let i = 0; i < n; i++) {
    ctx.beginPath();
    ctx.arc(pts[i][0], pts[i][1], i === n - 1 ? 3.5 : 2, 0, Math.PI * 2);
    ctx.fillStyle = i === n - 1 ? PALETTE.lacquer : '#8A6A12';
    ctx.fill();
    text(ctx, `E${i + 1}`, pts[i][0], y + h - 12, 9, PALETTE.ink, 'center');
  }
  const last = pts[n - 1];
  text(ctx, `${Math.round(line[n - 1])}%`, last[0] - 2, last[1] - 14, 11, PALETTE.lacquer, 'right');
}

export function paintHud(ctx, state) {
  const hud = ctx.createLinearGradient(0, 654, 0, 752);
  hud.addColorStop(0, '#5A1410');
  hud.addColorStop(1, '#2A0E0A');
  ctx.fillStyle = hud;
  ctx.fillRect(0, 654, 1280, 98);
  ctx.fillStyle = '#C9A227';
  ctx.fillRect(0, 654, 1280, 2);
  const call = activeCall(state);
  const pct = Math.round((state.weight || 0) * 100);
  if (call.id === 'come') {
    text(ctx, `COME-AROUND ${pct}% \u00b7 GUARD WEIGHT + SWEEP \u2192 BUTTON`, 16, 660, 14, '#F2D16B', 'left');
  } else {
    text(ctx, `WEIGHT \u00b7 ${call.name.toUpperCase()} ${pct}%`, 16, 660, 14, '#F2D16B', 'left');
  }
  paintWeightBar(ctx, state, 16, 682, 360, 18);
  paintDial(ctx, state, 400, 656);
  const paths = shotPaths(state);
  const bend = pathBend(paths.wet, paths.dry);
  const sweep = Math.round((state.sweepHeat || 0) * 100);
  text(ctx, `SWEEP ${sweep}%  +${bend.toFixed(1)} m`, 560, 660, 14, '#F2D16B', 'left');
  roundRect(ctx, 560, 682, 220, 18, 6);
  ctx.fillStyle = '#1A0C09';
  ctx.fill();
  roundRect(ctx, 560, 682, 220 * Math.max(0, Math.min(1, state.sweepHeat || 0)), 18, 6);
  ctx.fillStyle = '#C9A227';
  ctx.fill();
  text(ctx, 'STONES LEFT', 810, 660, 12, '#F2D16B', 'left');
  paintRocks(ctx, state, 810, 678);
  text(ctx, 'AIM mouse \u00b7 THROW hold \u00b7 CURL A/D \u00b7 SWEEP space', 16, 728, 12, '#FFF8EC', 'left', '600');
  text(ctx, 'SPACE sweep \u00b7 Q turn \u00b7 1-8 calls', 560, 712, 12, '#FFF8EC', 'left', '600');
  const hammerTeam = TEAMS[state.hammer] || TEAMS.hong;
  text(ctx, `HAMMER ${hammerTeam.short}`, 1264, 660, 13, '#F2D16B', 'right');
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
  ctx.strokeStyle = '#F2D16B';
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);
  // Marker stays inside the bar so it can never hit the title above or the
  // zone labels below: a white stem with a diamond at its centre.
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
    // Zone labels get their own row under the bar. DRAW's zone is only
    // ~35px of a 360px bar, so labels centre on their zone and may spill
    // sideways into the neighbouring zone's empty label space, never up
    // into the bar, title or marker.
    ctx.font = `700 12px ${SANS}`;
    for (let i = 0; i < 3; i++) {
      const mid = x + ((cuts[i] + cuts[i + 1]) / 2) * w;
      const half = ctx.measureText(names[i]).width / 2;
      const cx = Math.max(x + half, Math.min(mid, x + w - half));
      text(ctx, names[i], cx, y + h + 4, 12, '#F2D16B', 'center');
    }
  }
  button(state.ui && state.ui.buttons, 'meter', x, y - 2, w, h + (named === false ? 6 : 22));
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
    const colX = x + t * 180;
    text(ctx, teams[t][1], colX, y, 15, '#FFF8EC', 'left');
    for (let i = 0; i < SHEET.rocksPerTeam; i++) {
      const cx = colX + 8 + i * 20;
      const cy = y + 32;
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
  const hud = ctx.createLinearGradient(0, 656, 0, 748);
  hud.addColorStop(0, '#5A1410');
  hud.addColorStop(1, '#2A0E0A');
  ctx.fillStyle = hud;
  ctx.fillRect(0, 656, 1280, 92);
  ctx.fillStyle = '#C9A227';
  ctx.fillRect(0, 656, 1280, 2);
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
  roundRect(ctx, 16, 678, 28, 28, 6);
  ctx.fillStyle = '#F2D16B';
  ctx.fill();
  ctx.fillStyle = '#2A0E0A';
  ctx.fillRect(24, 684, 4, 16);
  ctx.fillRect(32, 684, 4, 16);
  const x = 56;
  const w = 1080;
  ctx.fillStyle = '#1A0C09';
  ctx.fillRect(x, 686, w, 10);
  ctx.fillStyle = '#C9A227';
  ctx.fillRect(x, 686, Math.max(0, head) * w, 10);
  for (let i = 0; i < shown.length; i++) {
    const tx = x + shown[i] * w;
    ctx.fillStyle = '#F2D16B';
    ctx.fillRect(tx - 2, 676, 4, 28);
  }
  const hx = x + head * w;
  ctx.fillStyle = '#FFF8EC';
  ctx.beginPath();
  ctx.arc(hx, 691, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#F2D16B';
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, 'IMPACT 1 · IMPACT 2', x, 708, 14, '#F2D16B', 'left');
  roundRect(ctx, 1160, 672, 80, 24, 6);
  ctx.fillStyle = '#F2D16B';
  ctx.fill();
  text(ctx, `${(bar.speed || 0.25).toFixed(2)}×`, 1172, 676, 14, '#2A0E0A', 'left');
}

/** Cover forecast card, top-right over open ice. Never covers a stone:
 * fixed slot right of the house top, recorded as a label. Max 240x115. */
export function paintCallCard(ctx, state, boxes) {
  const x = 1028;
  const y = 92;
  const w = 236;
  const h = 108;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fillStyle = 'rgba(42, 14, 10, 0.88)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#C9A227';
  ctx.stroke();
  const active = activeCall(state);
  const odds = callOdds(state, active);
  fitText(ctx, `CALL: ${active.name.toUpperCase()} \u00b7 WIN ${odds.win}%`, x + 12, y + 9, 15, '#F2D16B', w - 24);
  const rival = (state.rivalCall || 'takeout').toUpperCase();
  fitText(ctx, `KH\u00d3I: ${rival}`, x + 12, y + 32, 14, '#5FE3D2', w - 24);
  const trio = ['come', 'draw', 'freeze'].map((id) => {
    const call = callById(id);
    return { name: call.name, win: callOdds(state, call).win };
  });
  const total = trio.reduce((sum, item) => sum + item.win, 0) || 1;
  const barX = x + 12;
  const barW = w - 24;
  const barY = y + 58;
  const colors = ['#F2D16B', '#D7263D', '#1FA88B'];
  let cx = barX;
  for (let i = 0; i < trio.length; i++) {
    const segW = (barW * trio[i].win) / total;
    ctx.fillStyle = colors[i];
    ctx.fillRect(cx, barY, Math.max(2, segW - 2), 12);
    cx += segW;
  }
  const labels = trio.map((item) => `${item.name} ${item.win}%`);
  fitText(ctx, labels.join(' | '), x + 12, y + 76, 12, '#FFF8EC', w - 24);
  const box = { l: x, t: y, r: x + w, b: y + h };
  if (boxes) boxes.push(box);
  noteLabel('main', box);
  return box;
}

/** Draw text at size, shrinking until it fits maxW. */
function fitText(ctx, value, x, y, size, color, maxW) {
  let s = size;
  ctx.font = `700 ${s}px ${SANS}`;
  while (s > 9 && ctx.measureText(value).width > maxW) {
    s -= 0.5;
    ctx.font = `700 ${s}px ${SANS}`;
  }
  text(ctx, value, x, y, s, color, 'left');
}

/** Aim overlay: compact floating shot selector + weight/turn on open ice,
 * lower-left. Buttons keep their ids (call:*, meter, spin:*). */
export function paintAimCards(ctx, state, boxes) {
  const x0 = 16;
  const y0 = 448;
  const w = 344;
  const h = 164;
  roundRect(ctx, x0, y0, w, h, 12);
  ctx.fillStyle = 'rgba(42, 14, 10, 0.9)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#C9A227';
  ctx.stroke();
  text(ctx, '1 \u00b7 SHOT', x0 + 14, y0 + 10, 15, '#F2D16B', 'left');
  const active = activeCall(state);
  text(ctx, active.name.toUpperCase(), x0 + w - 14, y0 + 10, 15, '#FFF8EC', 'right');
  let x = x0 + 14;
  let y = y0 + 34;
  for (let i = 0; i < CALLS.length; i++) {
    const call = CALLS[i];
    ctx.font = '700 12px ' + SANS;
    const cw = Math.min(w - 28, ctx.measureText(call.name.toUpperCase()).width + 14);
    if (x + cw > x0 + w - 12) {
      x = x0 + 14;
      y += 28;
    }
    const on = call.id === active.id;
    roundRect(ctx, x, y, cw, 23, 6);
    ctx.fillStyle = on ? '#F2D16B' : 'rgba(255, 248, 236, 0.92)';
    ctx.fill();
    ctx.lineWidth = on ? 2.5 : 1;
    ctx.strokeStyle = on ? '#B3261E' : '#C9A227';
    ctx.stroke();
    text(ctx, call.name.toUpperCase(), x + 7, y + 5, 12, PALETTE.ink, 'left');
    button(state.ui && state.ui.buttons, `call:${call.id}`, x, y, cw, 23);
    x += cw + 5;
  }
  const wy = y0 + 102;
  text(ctx, '2 \u00b7 WEIGHT', x0 + 14, wy, 14, '#F2D16B', 'left');
  paintWeightBar(ctx, state, x0 + 14, wy + 20, 196, 15, false);
  const out = (state.spin || 1) < 0;
  chip(ctx, state, 'IN', x0 + 224, wy + 16, 52, 24, !out, 'spin:1');
  chip(ctx, state, 'OUT', x0 + 282, wy + 16, 52, 24, out, 'spin:-1');
  text(ctx, out ? 'OUT-TURN curls down' : 'IN-TURN curls up', x0 + 14, wy + 42, 13, '#FFF8EC', 'left');
  const box = { l: x0, t: y0, r: x0 + w, b: y0 + h };
  if (boxes) boxes.push(box);
  noteLabel('main', box);
  return box;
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


