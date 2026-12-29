/** Weight bar, eight-call forecast, shot log, and the match card. */

import { PALETTE, SHEET, SKIPS, TEAMS, weightLabel } from './config.js';
import { boardRows, drawHammerIcon, shownHammer } from './scoreboard.js';
import { activeCall, ownSkipLine, rivalSkipLine, topCalls, visibleShotLog } from './forecast.js';
import { measureIceTelemetry } from './physics.js';
import { measureButtonDistances, shotRock } from './rules.js';

const SERIF = '"Palatino Linotype", Palatino, "Times New Roman", serif';
const SANS = '"Segoe UI", Candara, "Trebuchet MS", sans-serif';

export function renderControlPanel(ctx, state, view) {
  const { W, H, bot } = view;
  const y = H - bot;
  const h = bot - 6;
  roundPath(ctx, 8, y, W - 16, h, 10);
  ctx.fillStyle = 'rgba(13, 7, 6, 0.94)';
  ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  const done = state.phase === 'summary' || state.phase === 'over' || state.shotName === 'summary';
  const call = activeCall(state);
  const spinIn = (state.spin || 1) > 0;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `700 20px ${SERIF}`;
  ctx.fillStyle = PALETTE.goldBright;
  const shotName = done ? 'FINAL' : call.name.toUpperCase();
  fitText(ctx, shotName, 18, y + h * 0.42, 200);

  hitButton(ctx, state, 230, y + 10, 108, h - 20, 'IN-TURN', spinIn, 'spin:1', 16);
  hitButton(ctx, state, 344, y + 10, 118, h - 20, 'OUT-TURN', !spinIn, 'spin:-1', 16);

  ctx.font = `700 14px ${SANS}`;
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText('WEIGHT', 478, y + 14);
  drawZoneMeter(ctx, 478, y + 26, 250, state.weight);

  ctx.font = `700 13px ${SANS}`;
  ctx.fillStyle = state.sweeping ? '#d7f6ff' : PALETTE.gold;
  ctx.fillText(state.sweeping ? 'SWEEPING' : 'SWEEP', 746, y + 14);
  drawSweepMeter(ctx, 746, y + 26, 150, state.sweepHeat || 0, !!state.sweeping);

  const ice = measureIceTelemetry(state.weight, state.aimY || 0, state.spin || 1, state.sweeping ? Math.max(0.2, state.sweepHeat || 0) : 0);
  ctx.font = `700 16px ${SANS}`;
  ctx.fillStyle = PALETTE.goldBright;
  ctx.fillText(`HOG ${ice.splitSeconds.toFixed(1)}s`, 910, y + 18);

  const modeLabel = state.mode === 'local' ? '2P' : state.mode === 'cup' ? 'CUP' : 'AI';
  const skip = skipById(state.personality);
  const primary = primaryAction(state);
  hitButton(ctx, state, 1024, y + 8, 100, 26, primary.label, true, primary.id, 14);
  hitButton(ctx, state, 1130, y + 8, 46, 26, modeLabel, false, 'mode', 14);
  hitButton(ctx, state, 1182, y + 8, 80, 26, skip.short, false, 'skip', 14);
  ctx.font = `700 14px ${SANS}`;
  ctx.fillStyle = 'rgba(244, 236, 210, 0.92)';
  ctx.textAlign = 'left';
  fitText(ctx, 'SPACE THROW · DRAG AIM · 1–8 CALLS · Q TURN · N NEXT', 478, y + h - 8, 520);
  ctx.textBaseline = 'alphabetic';
}

export function renderForecastPanel(ctx, state, view) {
  const panel = view.sideRect;
  if (!panel) return;
  roundPath(ctx, panel.x, panel.y, panel.w, panel.h, 12);
  ctx.fillStyle = 'rgba(16, 7, 6, 0.94)';
  ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  const x = panel.x + 10;
  const width = panel.w - 20;
  let y = panel.y + 28;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `700 20px ${SANS}`;
  ctx.fillStyle = PALETTE.goldBright;
  ctx.fillText('CALLS', x, y);
  ctx.font = `700 13px ${SANS}`;
  ctx.fillStyle = 'rgba(244, 212, 130, 0.8)';
  ctx.fillText('KEYS 1–8', x, y + 18);
  y += 36;
  const rows = topCalls(state, 3);
  const current = activeCall(state);
  const room = panel.y + panel.h - 168 - y;
  const cardH = Math.max(78, Math.min(128, Math.floor(room / Math.max(1, rows.length)) - 8));
  for (let i = 0; i < rows.length; i++) {
    const call = rows[i].call;
    const odds = rows[i].odds;
    const on = call.id === current.id;
    roundPath(ctx, x, y, width, cardH, 10);
    ctx.fillStyle = on ? PALETTE.gold : 'rgba(255,255,255,0.04)';
    ctx.fill();
    if (!on) {
      ctx.strokeStyle = 'rgba(216, 168, 78, 0.45)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `700 18px ${SANS}`;
    ctx.fillStyle = on ? '#2a160c' : PALETTE.ivory;
    fitText(ctx, call.name.toUpperCase(), x + 10, y + cardH * 0.34, width - 20);
    ctx.font = `700 20px ${SANS}`;
    ctx.fillStyle = on ? '#3a220c' : PALETTE.goldBright;
    ctx.fillText(`RISK ${odds.risk}%`, x + 10, y + cardH * 0.72);
    ctx.textAlign = 'right';
    ctx.fillText(`${odds.win}%`, x + width - 10, y + cardH * 0.72);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    if (state.ui) state.ui.buttons.push({ x, y, w: width, h: cardH, id: `call:${call.id}` });
    y += cardH + 8;
  }

  y += 6;
  ctx.font = `700 13px ${SANS}`;
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText('SKIP', x, y);
  y += 8;
  ctx.font = `700 15px ${SANS}`;
  const ownLines = wrapLines(ctx, ownSkipLine(state), width);
  ctx.fillStyle = PALETTE.goldBright;
  for (let i = 0; i < ownLines.length && i < 2; i++) {
    y += 18;
    ctx.fillText(ownLines[i], x, y);
  }
  const rivalLines = wrapLines(ctx, rivalSkipLine(state), width);
  ctx.font = `700 15px ${SANS}`;
  ctx.fillStyle = '#d8fff4';
  for (let i = 0; i < rivalLines.length && i < 3; i++) {
    y += 18;
    if (y > panel.y + panel.h - 52) break;
    ctx.fillText(rivalLines[i], x, y);
  }
  if (panel.y + panel.h - y > 40) {
    const logs = visibleShotLog(state).slice(-2);
    ctx.font = `700 13px ${SANS}`;
    ctx.fillStyle = PALETTE.ivory;
    for (let i = 0; i < logs.length; i++) {
      y += 16;
      if (y > panel.y + panel.h - 8) break;
      const entry = logs[i];
      fitText(ctx, `${entry.tag}: ${entry.call}`, x, y, width);
    }
  }
}

export function renderMatchFinal(ctx, state, view) {
  const panel = view.summaryRect || view.sideRect;
  if (!panel) return;
  roundPath(ctx, panel.x, panel.y, panel.w, panel.h, 12);
  ctx.fillStyle = 'rgba(16, 7, 6, 0.96)';
  ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 2;
  ctx.stroke();
  const x = panel.x + 16;
  const w = panel.w - 32;
  let y = panel.y + 18;
  drawTrophy(ctx, x + 36, y + 34, 28);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `700 16px ${SANS}`;
  ctx.fillStyle = PALETTE.gold;
  fitText(ctx, 'LACQUER CUP', x + 72, y + 10, w - 76);
  ctx.font = `700 28px ${SERIF}`;
  ctx.fillStyle = PALETTE.goldBright;
  fitText(ctx, 'HỒNG HẠC', x + 72, y + 38, w - 76);
  ctx.font = `700 26px ${SANS}`;
  ctx.fillStyle = '#ffb4a8';
  fitText(ctx, 'WINS 6–5', x + 72, y + 66, w - 76);
  ctx.textBaseline = 'alphabetic';
  y += 96;
  ctx.font = `700 16px ${SANS}`;
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText('EIGHT ENDS', x, y);
  y += 10;
  paintFinalEnds(ctx, state, x, y, w);
  y += 70;
  const stats = state.matchStats || {};
  const lines = [
    ['DRAW ACCURACY', stats.drawAccuracy || '78%'],
    ['TAKEOUTS', String(stats.takeouts != null ? stats.takeouts : 4)],
    ['LACQUER LANES', String(stats.lanes != null ? stats.lanes : (state.lanes ? state.lanes.length : 0))],
    ['WINNING SHOT', winningMetres(state, stats)],
  ];
  for (let i = 0; i < lines.length; i++) {
    ctx.font = `700 15px ${SANS}`;
    ctx.fillStyle = PALETTE.gold;
    ctx.textAlign = 'left';
    ctx.fillText(lines[i][0], x, y);
    ctx.font = `700 20px ${SERIF}`;
    ctx.fillStyle = PALETTE.ivory;
    ctx.textAlign = 'right';
    ctx.fillText(lines[i][1], x + w, y);
    y += 32;
  }
  hitButton(ctx, state, x, panel.y + panel.h - 48, w, 34, 'NEXT', true, 'next');
}

function paintFinalEnds(ctx, state, x, y, w) {
  const rows = boardRows(state);
  const cols = SHEET.ends;
  const gap = 4;
  const boxW = (w - gap * (cols - 1)) / cols;
  for (let i = 0; i < cols; i++) {
    const bx = x + i * (boxW + gap);
    const row = rows[i];
    const current = i + 1 === state.end;
    ctx.fillStyle = current ? 'rgba(244, 212, 130, 0.95)' : 'rgba(255,255,255,0.05)';
    ctx.fillRect(bx, y, boxW, 40);
    ctx.strokeStyle = current ? '#fff1c2' : 'rgba(216, 168, 78, 0.55)';
    ctx.lineWidth = current ? 2 : 1;
    ctx.strokeRect(bx, y, boxW, 40);
    ctx.textAlign = 'center';
    ctx.font = `700 12px ${SANS}`;
    ctx.fillStyle = current ? '#2a160c' : PALETTE.gold;
    ctx.fillText(String(i + 1), bx + boxW / 2, y + 14);
    ctx.font = `700 16px ${SANS}`;
    let mark = '';
    if (row && !row.blank && row.hong) {
      ctx.fillStyle = PALETTE.cinnabar;
      mark = String(row.hong);
    } else if (row && !row.blank && row.bach) {
      ctx.fillStyle = PALETTE.jadeBright;
      mark = String(row.bach);
    } else if (row) {
      ctx.fillStyle = PALETTE.ivory;
      mark = '0';
    }
    if (mark) ctx.fillText(mark, bx + boxW / 2, y + 34);
    if (row && row.hammer) {
      ctx.fillStyle = current ? '#2a160c' : PALETTE.goldBright;
      ctx.fillRect(bx + 3, y + 3, 8, 4);
    }
  }
}

function wrapLines(ctx, text, max) {
  const words = String(text).split(' ');
  const lines = [];
  let line = '';
  for (let i = 0; i < words.length; i++) {
    const next = line ? `${line} ${words[i]}` : words[i];
    if (line && ctx.measureText(next).width > max) {
      lines.push(line);
      line = words[i];
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

function winningMetres(state, stats) {
  const rock = shotRock(state.stones);
  if (rock) return `${rock.meters.toFixed(2)} m`;
  return stats.winningShot || '0.14 m';
}

function drawTrophy(ctx, cx, cy, s) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = '#5c1010';
  ctx.beginPath();
  ctx.moveTo(-s * 0.7, -s * 0.15);
  ctx.quadraticCurveTo(-s * 0.2, s * 0.55, 0, s * 0.15);
  ctx.quadraticCurveTo(s * 0.2, s * 0.55, s * 0.7, -s * 0.15);
  ctx.quadraticCurveTo(0, -s * 0.85, -s * 0.7, -s * 0.15);
  ctx.fill();
  ctx.strokeStyle = PALETTE.goldBright;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(-s * 0.78, -s * 0.05, s * 0.28, Math.PI * 0.3, Math.PI * 1.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(s * 0.78, -s * 0.05, s * 0.28, Math.PI * 1.5, Math.PI * 0.7);
  ctx.stroke();
  ctx.fillStyle = PALETTE.gold;
  ctx.fillRect(-s * 0.12, s * 0.12, s * 0.24, s * 0.42);
  ctx.fillRect(-s * 0.42, s * 0.5, s * 0.84, s * 0.14);
  ctx.fillStyle = PALETTE.goldBright;
  ctx.fillRect(-s * 0.08, s * 0.16, s * 0.06, s * 0.32);
  ctx.restore();
}

export function renderEndSummary(ctx, state, view) {
  const panel = view.summaryRect;
  if (!panel) return;
  roundPath(ctx, panel.x, panel.y, panel.w, panel.h, 12);
  ctx.fillStyle = 'rgba(18, 8, 7, 0.94)';
  ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  const result = state.summary;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `700 14px ${SANS}`;
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText(state.phase === 'over' ? 'MATCH' : `END ${state.end}`, panel.x + 18, panel.y + 28);

  const blank = !result || result.blank || !result.team;
  const headline = blank ? 'BLANK' : `+${result.points}`;
  const who = blank ? 'NO SCORE' : TEAMS[result.team].name;
  ctx.font = `700 68px ${SERIF}`;
  ctx.fillStyle = '#3a2410';
  ctx.fillText(headline, panel.x + 19, panel.y + 104);
  ctx.fillStyle = blank ? PALETTE.ivory : TEAMS[result.team].lacquer;
  ctx.fillText(headline, panel.x + 16, panel.y + 100);
  ctx.font = `700 26px ${SERIF}`;
  ctx.fillStyle = PALETTE.goldBright;
  ctx.fillText(who, panel.x + 18, panel.y + 136);

  const hammer = shownHammer(state);
  drawHammerIcon(ctx, panel.x + 28, panel.y + 168, 18);
  ctx.font = `700 14px ${SANS}`;
  ctx.fillStyle = PALETTE.goldBright;
  ctx.fillText(`NEXT HAMMER  ${TEAMS[hammer].name}`, panel.x + 46, panel.y + 174);

  ctx.font = `700 13px ${SANS}`;
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText('DISTANCE TO THE BUTTON', panel.x + 18, panel.y + 204);
  const measured = (result && result.measured) || measureButtonDistances(state.stones);
  let rowY = panel.y + 226;
  const shown = measured.slice(0, 5);
  for (let i = 0; i < shown.length; i++) {
    const item = shown[i];
    ctx.fillStyle = TEAMS[item.team].lacquer;
    ctx.beginPath();
    ctx.arc(panel.x + 28, rowY - 4, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = `600 15px ${SANS}`;
    ctx.fillStyle = PALETTE.ivory;
    ctx.fillText(TEAMS[item.team].short, panel.x + 42, rowY);
    ctx.textAlign = 'right';
    ctx.fillStyle = item.inHouse ? PALETTE.goldBright : 'rgba(244,236,224,0.55)';
    ctx.fillText(`${item.meters.toFixed(2)} m`, panel.x + panel.w - 18, rowY);
    ctx.textAlign = 'left';
    rowY += 24;
  }

  drawCupProgress(ctx, state, panel.x + 18, panel.y + panel.h - 118, panel.w - 36);
  hitButton(ctx, state, panel.x + 18, panel.y + panel.h - 58, (panel.w - 48) / 2, 36, 'REPLAY', false, 'replay');
  hitButton(
    ctx,
    state,
    panel.x + 30 + (panel.w - 48) / 2,
    panel.y + panel.h - 58,
    (panel.w - 48) / 2,
    36,
    state.phase === 'over' ? 'NEXT' : 'NEXT END',
    true,
    'next',
  );
}

export function renderMeasureOverlay(ctx, state, view) {
  if (!state.measure) return;
  const cam = view.cam;
  const measured = measureButtonDistances(state.stones).filter((item) => item.inHouse);
  const [bx, by] = cam.toScreen(SHEET.teeX, 0);
  ctx.strokeStyle = PALETTE.goldBright;
  ctx.fillStyle = PALETTE.goldBright;
  ctx.lineWidth = 1.6;
  for (let i = 0; i < measured.length; i++) {
    const item = measured[i];
    const [sx, sy] = cam.toScreen(item.x, item.y);
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(sx, sy);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(sx, sy, 5, 0, Math.PI * 2);
    ctx.fill();
    const label = item.meters.toFixed(2);
    ctx.font = `700 13px ${SANS}`;
    const tw = ctx.measureText(label).width + 8;
    const lx = sx + 10;
    const ly = sy - 16;
    ctx.fillStyle = 'rgba(13, 7, 6, 0.82)';
    ctx.fillRect(lx, ly - 11, tw, 16);
    ctx.fillStyle = TEAMS[item.team].lacquer;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(label, lx + 4, ly);
  }
}

function drawCupProgress(ctx, state, x, y, w) {
  ctx.font = `700 13px ${SANS}`;
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.gold;
  if (!state.cup) {
    const skip = skipById(state.personality);
    const line = state.mode === 'local' ? 'LOCAL RINK  ·  TWO PLAYERS' : `VERSUS  ${skip.name.toUpperCase()}`;
    ctx.fillText(line, x, y + 18);
    ctx.font = `600 13px ${SANS}`;
    ctx.fillStyle = PALETTE.ivory;
    ctx.fillText(state.mode === 'local' ? 'Hot seat on one sheet' : skip.title, x, y + 38);
    return;
  }
  const cup = state.cup;
  const index = Math.max(0, Math.min(2, cup.match));
  ctx.fillText(`LACQUER CUP  ·  MATCH ${Math.min(3, index + 1)} / 3`, x, y + 16);
  const names = cup.roundNames || ['Opening', 'Semi-Final', 'Final'];
  const gap = 8;
  const bw = (w - gap * 2) / 3;
  for (let i = 0; i < 3; i++) {
    const bx = x + i * (bw + gap);
    const done = i < cup.results.length;
    const now = i === index && state.phase !== 'over';
    roundPath(ctx, bx, y + 26, bw, 22, 6);
    ctx.fillStyle = done ? 'rgba(216, 168, 78, 0.85)' : now ? 'rgba(216, 168, 78, 0.22)' : 'rgba(255,255,255,0.04)';
    ctx.fill();
    ctx.strokeStyle = PALETTE.gold;
    ctx.stroke();
    ctx.font = `700 11px ${SANS}`;
    ctx.fillStyle = done ? '#2a160c' : PALETTE.goldBright;
    ctx.textAlign = 'center';
    ctx.fillText(names[i].toUpperCase(), bx + bw / 2, y + 41);
  }
  ctx.textAlign = 'left';
}

function drawGauge(ctx, x, y, w, t) {
  roundPath(ctx, x, y, w, 10, 5);
  ctx.fillStyle = '#1a100c';
  ctx.fill();
  const fill = Math.max(0.04, Math.min(1, t)) * (w - 4);
  roundPath(ctx, x + 2, y + 2, fill, 6, 3);
  ctx.fillStyle = PALETTE.gold;
  ctx.fill();
  const marks = [0.26, 0.39, 0.66, 0.9];
  for (let i = 0; i < marks.length; i++) {
    const mx = x + marks[i] * w;
    ctx.fillStyle = PALETTE.ivory;
    ctx.fillRect(mx, y - 2, 1.5, 14);
  }
}

function drawSweepMeter(ctx, x, y, w, heat, on) {
  roundPath(ctx, x, y, w, 12, 6);
  ctx.fillStyle = '#1a100c';
  ctx.fill();
  const t = Math.max(0, Math.min(1, heat));
  if (t > 0.02) {
    const grad = ctx.createLinearGradient(x, y, x + w, y);
    grad.addColorStop(0, PALETTE.gold);
    grad.addColorStop(1, '#f7fbff');
    roundPath(ctx, x + 2, y + 2, Math.max(6, (w - 4) * t), 8, 4);
    ctx.fillStyle = grad;
    ctx.fill();
  }
  ctx.strokeStyle = on ? PALETTE.goldBright : PALETTE.goldDeep;
  ctx.lineWidth = 1.2;
  roundPath(ctx, x, y, w, 12, 6);
  ctx.stroke();
}

function drawZoneMeter(ctx, x, y, w, t) {
  const zones = [
    [0, 0.34, 'GUARD'],
    [0.34, 0.54, 'DRAW'],
    [0.54, 0.78, 'HACK'],
    [0.78, 1, 'PEEL'],
  ];
  const h = 14;
  for (let i = 0; i < zones.length; i++) {
    const x0 = x + zones[i][0] * w;
    const x1 = x + zones[i][1] * w;
    roundPath(ctx, x0 + 1, y, Math.max(4, x1 - x0 - 2), h, 4);
    ctx.fillStyle = i % 2 ? '#3a2414' : '#24160f';
    ctx.fill();
    ctx.font = `700 11px ${SANS}`;
    ctx.fillStyle = 'rgba(255, 236, 196, 0.8)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(zones[i][2], (x0 + x1) / 2, y + h / 2 + 0.5);
  }
  const mx = x + Math.max(0.02, Math.min(0.98, t)) * w;
  ctx.fillStyle = '#fff6d4';
  ctx.fillRect(mx - 2, y - 3, 4, h + 6);
  ctx.textAlign = 'left';
}

function fitText(ctx, text, x, y, max) {
  const full = ctx.measureText(text).width;
  ctx.save();
  if (full > max) {
    ctx.translate(x, y);
    ctx.scale(max / full, 1);
    ctx.fillText(text, 0, 0);
  } else ctx.fillText(text, x, y);
  ctx.restore();
}

function hitButton(ctx, state, x, y, w, h, label, active, id, fontPx) {
  roundPath(ctx, x, y, w, h, 7);
  ctx.fillStyle = active ? PALETTE.gold : '#2a1410';
  ctx.fill();
  ctx.strokeStyle = active ? PALETTE.goldBright : PALETTE.gold;
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.font = `700 ${fontPx || 13}px ${SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = active ? '#2a160c' : PALETTE.goldBright;
  fitText(ctx, label, x + w / 2, y + h / 2 + 1, w - 10);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  if (state.ui) state.ui.buttons.push({ x, y, w, h, id });
}

function primaryAction(state) {
  if (state.phase === 'over') return { label: 'NEXT', id: 'next' };
  if (state.phase === 'summary') return { label: 'NEXT END', id: 'next' };
  if (state.phase === 'slide') return { label: state.sweeping ? 'SWEEPING' : 'SLIDING', id: 'noop' };
  if (state.phase === 'replay') return { label: 'REPLAY', id: 'noop' };
  return { label: 'DELIVER', id: 'deliver' };
}

function skipById(id) {
  for (let i = 0; i < SKIPS.length; i++) {
    if (SKIPS[i].id === id) {
      return {
        id: SKIPS[i].id,
        name: SKIPS[i].name,
        title: SKIPS[i].title,
        epithet: SKIPS[i].epithet || 'SKIP',
        short: SKIPS[i].name.replace('Skip ', '').toUpperCase(),
      };
    }
  }
  return { id: 'vang', name: 'Skip Vàng', title: 'The Hammer', epithet: 'HAMMER', short: 'VÀNG' };
}

function roundPath(ctx, x, y, w, h, r) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}
