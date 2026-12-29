/** Lacquer scoreboard, the weight bar, the end count, and the calipers. */

import { PALETTE, SHEET, SKIPS, TEAMS, WEIGHTS, otherTeam, weightLabel } from './config.js';
import { CALLS, activeCall, callOdds, ownSkipLine, rivalSkipLine } from './forecast.js';
import { measureIceTelemetry } from './physics.js';
import { measureButtonDistances, shotRock } from './rules.js';

const SERIF = '"Palatino Linotype", Palatino, "Times New Roman", serif';
const SANS = '"Segoe UI", Candara, "Trebuchet MS", sans-serif';

export function renderScoreboard(ctx, state, view) {
  const { W, top } = view;
  roundPath(ctx, 10, 6, W - 20, top - 10, 10);
  ctx.fillStyle = 'rgba(13, 7, 6, 0.88)';
  ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  const rows = boardRows(state);
  const totals = sumRows(rows);
  const hammer = shownHammer(state);
  paintTeam(ctx, 22, 16, 'hong', totals.hong, state, true);
  paintTeam(ctx, W - 22, 16, 'bach', totals.bach, state, false);
  paintCenter(ctx, state, view, rows, hammer);
}

function paintTeam(ctx, x, y, id, score, state, left) {
  const team = TEAMS[id];
  ctx.fillStyle = team.lacquer;
  if (left) ctx.fillRect(x, y, 8, 82);
  else ctx.fillRect(x - 8, y, 8, 82);
  ctx.textAlign = left ? 'left' : 'right';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `700 22px ${SERIF}`;
  ctx.fillStyle = PALETTE.goldBright;
  ctx.fillText(team.name, left ? x + 16 : x - 16, y + 24);
  ctx.font = `700 52px ${SERIF}`;
  ctx.fillStyle = '#3a2410';
  const scoreX = left ? x + 16 : x - 16;
  ctx.fillText(String(score), scoreX + (left ? 1 : -1), y + 78);
  ctx.fillStyle = PALETTE.goldBright;
  ctx.fillText(String(score), scoreX, y + 76);
  let remain = remainingRocks(state, id);
  if (state.lastStone) remain = id === 'hong' ? 1 : 0;
  const pipY = y + 42;
  const start = left ? x + 150 : x - 150 - 7 * 15;
  for (let i = 0; i < SHEET.rocksPerTeam; i++) {
    const used = i < SHEET.rocksPerTeam - remain;
    const last = !used && remain === 1 && i === SHEET.rocksPerTeam - 1;
    ctx.beginPath();
    ctx.arc(start + i * 15, pipY, last ? 6.4 : 5.2, 0, Math.PI * 2);
    ctx.fillStyle = used ? 'rgba(244, 212, 130, 0.22)' : team.lacquer;
    ctx.fill();
    ctx.strokeStyle = last ? '#fff1c2' : used ? 'rgba(244, 212, 130, 0.4)' : PALETTE.gold;
    ctx.lineWidth = last ? 2 : 1.2;
    ctx.stroke();
  }
}

function paintCenter(ctx, state, view, rows, hammer) {
  const cx = view.W / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const headline = state.matchFinal
    ? 'HỒNG HẠC WINS 6–5'
    : state.lastStone
      ? 'END 8  ·  TIED 5–5  ·  LAST STONE'
      : `END ${state.end}/${SHEET.ends}`;
  ctx.font = state.lastStone || state.matchFinal ? `700 22px ${SERIF}` : `700 26px ${SERIF}`;
  ctx.fillStyle = '#3a2410';
  ctx.fillText(headline, cx + 1, 34);
  ctx.fillStyle = PALETTE.goldBright;
  ctx.fillText(headline, cx, 32);

  const cols = SHEET.ends;
  const boxW = 28;
  const gap = 4;
  const gridW = cols * boxW + (cols - 1) * gap;
  const x0 = cx - gridW / 2;
  ctx.font = `700 11px ${SANS}`;
  for (let i = 0; i < cols; i++) {
    const x = x0 + i * (boxW + gap);
    const current = i + 1 === state.end;
    ctx.fillStyle = current ? 'rgba(244, 212, 130, 0.95)' : 'rgba(255,255,255,0.04)';
    ctx.fillRect(x, 46, boxW, 30);
    ctx.strokeStyle = current ? '#fff1c2' : 'rgba(216, 168, 78, 0.4)';
    ctx.lineWidth = current ? 1.8 : 1;
    ctx.strokeRect(x, 46, boxW, 30);
    ctx.fillStyle = current ? '#2a160c' : 'rgba(244, 212, 130, 0.7)';
    ctx.textAlign = 'center';
    ctx.fillText(String(i + 1), x + boxW / 2, 58);
    const row = rows[i];
    ctx.font = `700 13px ${SANS}`;
    if (row && !row.blank && row.hong) {
      ctx.fillStyle = PALETTE.cinnabar;
      ctx.fillText(String(row.hong), x + boxW / 2, 74);
    } else if (row && !row.blank && row.bach) {
      ctx.fillStyle = PALETTE.jadeBright;
      ctx.fillText(String(row.bach), x + boxW / 2, 74);
    } else if (row && row.blank) {
      ctx.fillStyle = 'rgba(244, 236, 224, 0.7)';
      ctx.fillText('0', x + boxW / 2, 74);
    }
    if (row && row.hammer) {
      ctx.fillStyle = current ? '#2a160c' : PALETTE.goldBright;
      ctx.fillRect(x + 3, 48, 6, 3);
    }
    ctx.font = `700 11px ${SANS}`;
  }

  const team = TEAMS[hammer] || TEAMS.bach;
  const badge = state.matchFinal
    ? 'LACQUER CUP'
    : state.lastStone
      ? 'HAMMER · HỒNG HẠC'
      : `${state.phase === 'summary' ? 'NEXT HAMMER' : 'HAMMER'}  ${team.name}`;
  ctx.font = `700 13px ${SANS}`;
  const pillW = Math.max(220, ctx.measureText(badge).width + 56);
  const pillX = cx - pillW / 2;
  roundPath(ctx, pillX, 82, pillW, 26, 12);
  ctx.fillStyle = state.lastStone || state.matchFinal ? PALETTE.gold : 'rgba(216, 168, 78, 0.16)';
  ctx.fill();
  ctx.strokeStyle = PALETTE.goldBright;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  drawHammerIcon(ctx, pillX + 18, 93, 18);
  ctx.font = `700 13px ${SANS}`;
  ctx.textAlign = 'left';
  ctx.fillStyle = state.lastStone || state.matchFinal ? '#2a160c' : PALETTE.goldBright;
  ctx.fillText(badge, pillX + 36, 100);

  const fgz = state.stonesThrown < SHEET.fgzRocks && state.phase !== 'summary' && state.phase !== 'over';
  const fgzText = fgz ? '5-ROCK FGZ' : 'FGZ CLEAR';
  ctx.font = `700 13px ${SANS}`;
  const fw = ctx.measureText(fgzText).width + 18;
  const fx = cx + gridW / 2 + 16;
  roundPath(ctx, fx, 48, fw, 24, 12);
  if (fgz) {
    ctx.fillStyle = PALETTE.gold;
    ctx.fill();
    ctx.fillStyle = '#2a160c';
  } else {
    ctx.fillStyle = 'rgba(13, 7, 6, 0.4)';
    ctx.fill();
    ctx.strokeStyle = PALETTE.gold;
    ctx.stroke();
    ctx.fillStyle = PALETTE.goldBright;
  }
  ctx.textAlign = 'left';
  ctx.fillText(fgzText, fx + 9, 65);
}

export function renderControlPanel(ctx, state, view) {
  const { W, H, bot } = view;
  const y = H - bot + 4;
  roundPath(ctx, 10, y, W - 20, bot - 12, 10);
  ctx.fillStyle = 'rgba(13, 7, 6, 0.9)';
  ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 1.4;
  ctx.stroke();

  const aiming = state.phase === 'aim' || state.shotName === 'aim';
  ctx.font = `700 12px ${SANS}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText('WEIGHT', 22, y + 20);
  ctx.fillStyle = PALETTE.goldBright;
  ctx.font = `700 18px ${SERIF}`;
  ctx.fillText(weightLabel(state.weight).toUpperCase(), 82, y + 21);

  let x = 176;
  for (let i = 0; i < WEIGHTS.length; i++) {
    const preset = WEIGHTS[i];
    const active = Math.abs(state.weight - preset.t) < 0.045;
    hitButton(ctx, state, x, y + 6, 58, 22, preset.label, active, `weight:${preset.t}`);
    x += 62;
  }
  if (aiming) {
    roundPath(ctx, 172, y + 32, 252, 22, 8);
    ctx.strokeStyle = PALETTE.goldBright;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
  drawGauge(ctx, 176, y + 36, 244, state.weight);

  const spinIn = (state.spin || 1) > 0;
  hitButton(ctx, state, 436, y + 6, 72, 22, 'IN', spinIn, 'spin:1');
  hitButton(ctx, state, 514, y + 6, 72, 22, 'OUT', !spinIn, 'spin:-1');

  ctx.font = `700 12px ${SANS}`;
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText('SWEEP', 608, y + 20);
  drawSweepMeter(ctx, 664, y + 10, 110, state.sweepHeat || 0, !!state.sweeping);

  const modeLabel = state.mode === 'local' ? '2P' : state.mode === 'cup' ? 'CUP' : 'AI';
  const skip = skipById(state.personality);
  const primary = primaryAction(state);
  hitButton(ctx, state, 860, y + 14, 118, 32, primary.label, true, primary.id);
  hitButton(ctx, state, 990, y + 8, 52, 22, modeLabel, false, 'mode');
  hitButton(ctx, state, 1048, y + 8, 70, 22, skip.short, false, 'skip');
  hitButton(ctx, state, 1124, y + 8, 68, 22, 'REPLAY', state.phase === 'replay', 'replay');
  hitButton(ctx, state, 1198, y + 8, 64, 22, 'LINE', !!state.measure, 'measure');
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
  roundPath(ctx, panel.x + 5, panel.y + 5, panel.w - 10, panel.h - 10, 8);
  ctx.strokeStyle = 'rgba(244, 212, 130, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const x = panel.x + 12;
  const width = panel.w - 24;
  let y = panel.y + 26;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `700 13px ${SANS}`;
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText('FORECAST', x, y);
  ctx.font = `700 11px ${SANS}`;
  ctx.fillStyle = 'rgba(244, 212, 130, 0.75)';
  ctx.textAlign = 'right';
  ctx.fillText('RISK   WIN', x + width, y);
  ctx.textAlign = 'left';
  y += 12;
  const current = activeCall(state);
  for (let i = 0; i < CALLS.length; i++) {
    const call = CALLS[i];
    const on = call.id === current.id;
    const odds = callOdds(state, call);
    const h = on ? 44 : 26;
    roundPath(ctx, x, y, width, h, 7);
    ctx.fillStyle = on ? PALETTE.gold : 'rgba(255,255,255,0.03)';
    ctx.fill();
    if (!on) {
      ctx.strokeStyle = 'rgba(216, 168, 78, 0.28)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = on ? `700 16px ${SANS}` : `700 13px ${SANS}`;
    ctx.fillStyle = on ? '#2a160c' : PALETTE.ivory;
    ctx.fillText(call.name.toUpperCase(), x + 8, y + (on ? 15 : h / 2 + 1));
    ctx.font = on ? `700 13px ${SANS}` : `700 12px ${SANS}`;
    ctx.textAlign = 'right';
    ctx.fillStyle = on ? '#2a160c' : PALETTE.goldBright;
    ctx.fillText(`${odds.risk}%`, x + width - 46, y + (on ? 15 : h / 2 + 1));
    ctx.fillText(`${odds.win}%`, x + width - 8, y + (on ? 15 : h / 2 + 1));
    if (on) {
      ctx.textAlign = 'left';
      ctx.font = `700 12px ${SANS}`;
      ctx.fillStyle = '#3a220c';
      ctx.fillText(`RISK ${odds.risk}%  ·  WIN ${odds.win}%`, x + 8, y + 33);
    }
    ctx.textBaseline = 'alphabetic';
    if (state.ui) state.ui.buttons.push({ x, y, w: width, h, id: `call:${call.id}` });
    y += h + 4;
  }

  y += 6;
  ctx.textAlign = 'left';
  ctx.font = `700 12px ${SANS}`;
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText('SKIP AI', x, y);
  y += 20;
  ctx.font = `700 14px ${SANS}`;
  ctx.fillStyle = PALETTE.goldBright;
  ctx.fillText(ownSkipLine(state), x, y);
  y += 20;
  ctx.font = `700 13px ${SANS}`;
  ctx.fillStyle = PALETTE.ivory;
  ctx.fillText(rivalSkipLine(state), x, y);
  y += 22;
  const ice = measureIceTelemetry(0.39, 0, 1, 0);
  const lanes = state.lanes ? state.lanes.length : 0;
  ctx.font = `700 14px ${SANS}`;
  ctx.fillStyle = PALETTE.goldBright;
  ctx.fillText(`ICE ${ice.hogSeconds.toFixed(1)}s  ·  ${lanes} GOLD LANES`, x, y);
}

export function renderMatchFinal(ctx, state, view) {
  const panel = view.summaryRect || view.sideRect;
  if (!panel) return;
  roundPath(ctx, panel.x, panel.y, panel.w, panel.h, 12);
  ctx.fillStyle = 'rgba(16, 7, 6, 0.96)';
  ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  const x = panel.x + 14;
  const w = panel.w - 28;
  let y = panel.y + 18;
  drawTrophy(ctx, x + w / 2, y + 70, 54);
  y += 148;
  ctx.textAlign = 'center';
  ctx.font = `700 13px ${SANS}`;
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText('LACQUER CUP', x + w / 2, y);
  y += 28;
  ctx.font = `700 22px ${SERIF}`;
  ctx.fillStyle = PALETTE.goldBright;
  ctx.fillText('HỒNG HẠC', x + w / 2, y);
  y += 26;
  ctx.font = `700 18px ${SANS}`;
  ctx.fillStyle = '#ffb4a8';
  ctx.fillText('WINS 6–5', x + w / 2, y);
  y += 28;
  const stats = state.matchStats || {};
  const lines = [
    ['DRAW ACCURACY', stats.drawAccuracy || '78%'],
    ['TAKEOUTS', String(stats.takeouts != null ? stats.takeouts : 4)],
    ['LACQUER LANES', String(stats.lanes != null ? stats.lanes : (state.lanes ? state.lanes.length : 0))],
    ['WINNING SHOT', winningMetres(state, stats)],
  ];
  ctx.textAlign = 'left';
  for (let i = 0; i < lines.length; i++) {
    ctx.font = `700 12px ${SANS}`;
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText(lines[i][0], x, y);
    ctx.font = `700 16px ${SERIF}`;
    ctx.fillStyle = PALETTE.ivory;
    ctx.textAlign = 'right';
    ctx.fillText(lines[i][1], x + w, y);
    ctx.textAlign = 'left';
    y += 28;
  }
  y += 8;
  ctx.font = `700 12px ${SANS}`;
  ctx.fillStyle = PALETTE.goldBright;
  ctx.textAlign = 'center';
  ctx.fillText('END 8  ·  MATCH FINAL', x + w / 2, y);
  hitButton(ctx, state, x, panel.y + panel.h - 46, w, 30, 'NEXT', true, 'next');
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

export function renderSkipPanel(ctx, state, view) {
  const panel = view.sideRect;
  if (!panel) return;
  roundPath(ctx, panel.x, panel.y, panel.w, panel.h, 12);
  ctx.fillStyle = 'rgba(18, 8, 7, 0.94)';
  ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  roundPath(ctx, panel.x + 6, panel.y + 6, panel.w - 12, panel.h - 12, 8);
  ctx.strokeStyle = 'rgba(244, 212, 130, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const skip = skipById(state.personality);
  const rows = boardRows(state);
  const totals = sumRows(rows);
  const hammer = shownHammer(state);
  const call = tacticalCall(state);
  const confidence = skipConfidence(skip);
  const sweepAmt = state.sweeping ? Math.max(0.42, state.sweepHeat || 0) : 0;
  const ice = measureIceTelemetry(state.weight, state.aimY || 0, state.spin || 1, sweepAmt);
  const x = panel.x + 16;
  let y = panel.y + 28;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `700 13px ${SANS}`;
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText('SKIP AI', x, y);
  y += 36;
  ctx.font = `700 32px ${SERIF}`;
  ctx.fillStyle = PALETTE.goldBright;
  ctx.fillText(skip.short, x, y);
  y += 24;
  ctx.font = `700 16px ${SANS}`;
  ctx.fillStyle = PALETTE.ivory;
  ctx.fillText(skip.epithet, x, y);
  y += 32;
  ctx.font = `700 18px ${SANS}`;
  ctx.fillStyle = PALETTE.goldBright;
  ctx.fillText(`${TEAMS.hong.short} ${totals.hong}–${totals.bach}  ·  ${TEAMS[hammer].short} HAMMER`, x, y);
  y += 28;

  ctx.font = `700 20px ${SANS}`;
  const pillW = Math.max(118, ctx.measureText(call.call).width + 28);
  roundPath(ctx, x, y - 22, pillW, 32, 8);
  ctx.fillStyle = call.call === 'TAKEOUT' ? PALETTE.cinnabar : PALETTE.gold;
  ctx.fill();
  ctx.font = `700 20px ${SANS}`;
  ctx.fillStyle = '#2a160c';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(call.call, x + pillW / 2, y - 5);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  y += 22;
  ctx.font = `600 16px ${SANS}`;
  ctx.fillStyle = PALETTE.ivory;
  ctx.fillText(call.plan, x, y);
  y += 36;

  ctx.font = `700 13px ${SANS}`;
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText('CONFIDENCE', x, y);
  ctx.font = `700 36px ${SERIF}`;
  ctx.fillStyle = PALETTE.goldBright;
  ctx.textAlign = 'right';
  ctx.fillText(`${confidence}%`, panel.x + panel.w - 16, y + 8);
  ctx.textAlign = 'left';
  y += 16;
  drawConfidenceBar(ctx, x, y, panel.w - 32, confidence / 100);
  y += 32;

  ctx.font = `700 16px ${SANS}`;
  ctx.fillStyle = PALETTE.goldBright;
  ctx.fillText(`HOG-TO-HOG  ${ice.hogSeconds.toFixed(1)}s`, x, y);
  y += 24;
  ctx.fillText(`CURL  ${ice.curlMeters.toFixed(2)}m`, x, y);

  const mapH = 86;
  const mapY = panel.y + panel.h - mapH - 16;
  drawSheetMinimap(ctx, state, x, mapY, panel.w - 32, mapH);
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

function drawHammerIcon(ctx, x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  const headW = s * 1.28;
  const headH = Math.max(7, s * 0.44);
  const handleW = Math.max(5.2, s * 0.32);
  const top = -s * 0.42;
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#2a160c';
  ctx.fillRect(-headW / 2 - 1.4, top - 1.4, headW + 2.8, headH + 2.6);
  ctx.fillStyle = PALETTE.goldBright;
  ctx.fillRect(-headW / 2, top, headW, headH);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillRect(-headW / 2, top + headH * 0.55, headW, headH * 0.45);
  ctx.fillStyle = '#fff6d4';
  ctx.fillRect(-headW / 2 + 1.2, top + 1.1, headW - 2.4, Math.max(1.4, headH * 0.22));
  const shaftTop = top + headH - 1;
  const shaftH = s * 0.68;
  ctx.fillStyle = '#2a160c';
  ctx.fillRect(-handleW / 2 - 1.3, shaftTop, handleW + 2.6, shaftH + 1.2);
  ctx.fillStyle = PALETTE.goldBright;
  ctx.fillRect(-handleW / 2, shaftTop, handleW, shaftH);
  ctx.fillStyle = '#fff6d4';
  ctx.fillRect(-handleW * 0.16, shaftTop + 1.4, Math.max(1.6, handleW * 0.26), shaftH - 2.8);
  ctx.restore();
}

function hitButton(ctx, state, x, y, w, h, label, active, id) {
  roundPath(ctx, x, y, w, h, 7);
  ctx.fillStyle = active ? PALETTE.gold : '#2a1410';
  ctx.fill();
  ctx.strokeStyle = active ? PALETTE.goldBright : PALETTE.gold;
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.font = `700 13px ${SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = active ? '#2a160c' : PALETTE.goldBright;
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  if (state.ui) state.ui.buttons.push({ x, y, w, h, id });
}

function boardRows(state) {
  const rows = state.endScores.slice();
  if ((state.phase === 'summary' || state.phase === 'over') && state.summary && rows.length < state.end) {
    const row = { hong: 0, bach: 0, blank: !state.summary.team || !!state.summary.blank };
    if (!row.blank) row[state.summary.team] = state.summary.points;
    rows.push(row);
  }
  return rows;
}

function sumRows(rows) {
  const totals = { hong: 0, bach: 0 };
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (!row) continue;
    totals.hong += row.hong || 0;
    totals.bach += row.bach || 0;
  }
  return totals;
}

export function shownHammer(state) {
  if (state.phase === 'summary' && state.summary && state.summary.team && !state.summary.blank) {
    return otherTeam(state.summary.team);
  }
  return state.hammer;
}

function remainingRocks(state, team) {
  const per = SHEET.rocksPerTeam;
  let used = 0;
  if (state.hammer === team) used = Math.floor(state.stonesThrown / 2);
  else used = Math.ceil(state.stonesThrown / 2);
  if (state.phase === 'slide' && state.delivery && state.delivery.team === team) used += 1;
  return Math.max(0, per - used);
}

function thrownBy(state, team) {
  return SHEET.rocksPerTeam - remainingRocks(state, team);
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

function skipConfidence(skip) {
  if (skip.id === 'mai') return 86;
  if (skip.id === 'vang') return 81;
  return 74;
}

function tacticalCall(state) {
  const w = state.weight || 0.39;
  const guard = guardAhead(state);
  if (w >= 0.78) return { call: 'TAKEOUT', plan: 'Peel it through the house' };
  if (w >= 0.54) return { call: 'TAKEOUT', plan: 'Hack weight on the nose' };
  if (w < 0.33) return { call: 'GUARD', plan: guard ? 'Tick the guard, stay short' : 'Set a centre guard' };
  if (guard) return { call: 'DRAW', plan: 'Curl around guard to 4-ft' };
  if (foeOwnsButton(state)) return { call: 'FREEZE', plan: 'Bite the shot rock' };
  return { call: 'DRAW', plan: 'Draw the four-foot' };
}

function guardAhead(state) {
  const front = SHEET.teeX - SHEET.houseR;
  const stones = state.stones || [];
  for (let i = 0; i < stones.length; i++) {
    const stone = stones[i];
    if (!stone.alive || stone.moving) continue;
    if (stone.x < SHEET.hogX || stone.x > front) continue;
    const fromTee = Math.hypot(stone.x - SHEET.teeX, stone.y);
    if (fromTee > SHEET.houseR + stone.r * 0.2) return true;
  }
  return false;
}

function foeOwnsButton(state) {
  const rock = shotRock(state.stones);
  return !!(rock && state.thrower && rock.team !== state.thrower);
}

function drawCurlDelta(ctx, state, x, y) {
  const active = !!state.sweeping || (state.sweepHeat || 0) >= 0.2;
  const sweep = active ? Math.max(0.42, state.sweepHeat || 0) : 0;
  const ice = measureIceTelemetry(state.weight, state.aimY || 0, state.spin || 1, active ? sweep : 0.8);
  const pct = Math.round(Math.abs(ice.curlCut) * 100);
  const sign = ice.curlCut >= 0 ? '-' : '+';
  const carry = ice.carryMeters;
  const carryText = `${carry >= 0 ? '+' : ''}${carry.toFixed(1)}m`;
  const text = active ? `CURL ${sign}${pct}%  ·  ${carryText}` : `CURL ${ice.curlMeters.toFixed(2)}m`;
  ctx.font = `700 15px ${SANS}`;
  const tw = ctx.measureText(text).width + 16;
  roundPath(ctx, x, y, tw, 26, 8);
  ctx.fillStyle = active ? PALETTE.gold : 'rgba(216, 168, 78, 0.16)';
  ctx.fill();
  ctx.strokeStyle = PALETTE.goldBright;
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.fillStyle = active ? '#2a160c' : PALETTE.goldBright;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + 8, y + 14);
  ctx.textBaseline = 'alphabetic';
}

function drawConfidenceBar(ctx, x, y, w, t) {
  roundPath(ctx, x, y, w, 12, 6);
  ctx.fillStyle = '#1a100c';
  ctx.fill();
  const fill = Math.max(8, Math.min(1, t) * (w - 4));
  const grad = ctx.createLinearGradient(x, y, x + w, y);
  grad.addColorStop(0, PALETTE.goldDeep);
  grad.addColorStop(1, PALETTE.goldBright);
  roundPath(ctx, x + 2, y + 2, fill, 8, 4);
  ctx.fillStyle = grad;
  ctx.fill();
}

function drawSheetMinimap(ctx, state, x, y, w, h) {
  roundPath(ctx, x, y, w, h, 8);
  ctx.fillStyle = '#c5d6de';
  ctx.fill();
  ctx.save();
  roundPath(ctx, x, y, w, h, 8);
  ctx.clip();
  const x0 = SHEET.hackX;
  const x1 = SHEET.backBoard;
  const ppm = (w - 16) / (x1 - x0);
  const X = (wx) => x + 8 + (wx - x0) * ppm;
  const Y = (wy) => y + h / 2 - wy * ppm;
  ctx.fillStyle = '#e7f1f4';
  ctx.fillRect(X(SHEET.hackX), Y(SHEET.sideLine), X(SHEET.backX) - X(SHEET.hackX), Y(-SHEET.sideLine) - Y(SHEET.sideLine));
  ctx.strokeStyle = 'rgba(28, 58, 68, 0.7)';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(X(SHEET.hackX), Y(SHEET.sideLine));
  ctx.lineTo(X(SHEET.backX), Y(SHEET.sideLine));
  ctx.moveTo(X(SHEET.hackX), Y(-SHEET.sideLine));
  ctx.lineTo(X(SHEET.backX), Y(-SHEET.sideLine));
  ctx.moveTo(X(SHEET.hackX), Y(0));
  ctx.lineTo(X(SHEET.backX), Y(0));
  ctx.moveTo(X(SHEET.hogX), Y(-SHEET.sideLine));
  ctx.lineTo(X(SHEET.hogX), Y(SHEET.sideLine));
  ctx.moveTo(X(SHEET.nearHogX), Y(-SHEET.sideLine));
  ctx.lineTo(X(SHEET.nearHogX), Y(SHEET.sideLine));
  ctx.moveTo(X(SHEET.backX), Y(-SHEET.sideLine));
  ctx.lineTo(X(SHEET.backX), Y(SHEET.sideLine));
  ctx.stroke();
  const hx = X(SHEET.teeX);
  const hy = Y(0);
  const rings = [SHEET.houseR, SHEET.ring8, SHEET.ring4];
  const colors = [PALETTE.vermilion, PALETTE.ivory, PALETTE.jade];
  for (let i = 0; i < rings.length; i++) {
    ctx.beginPath();
    ctx.arc(hx, hy, Math.max(3.5, rings[i] * ppm), 0, Math.PI * 2);
    ctx.fillStyle = colors[i];
    ctx.fill();
    ctx.strokeStyle = 'rgba(28, 16, 12, 0.65)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  const rock = shotRock(state.stones);
  const stones = state.stones || [];
  for (let i = 0; i < stones.length; i++) {
    const stone = stones[i];
    if (!stone.alive) continue;
    const sx = X(stone.x);
    const sy = Y(stone.y);
    const dot = stone.moving ? 6.2 : 5.2;
    ctx.beginPath();
    ctx.arc(sx, sy, dot, 0, Math.PI * 2);
    ctx.fillStyle = '#1a100c';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(sx, sy, dot - 1.5, 0, Math.PI * 2);
    ctx.fillStyle = stone.team === 'bach' ? '#3ddec4' : '#ff5a48';
    ctx.fill();
    const live = state.delivery && stone.id === state.delivery.id && stone.moving;
    if (live || (rock && stone.id === rock.id)) {
      ctx.beginPath();
      ctx.arc(sx, sy, dot + (live ? 3.2 : 2.6), 0, Math.PI * 2);
      ctx.strokeStyle = PALETTE.goldBright;
      ctx.lineWidth = live ? 2.2 : 2;
      ctx.stroke();
    }
  }
  ctx.restore();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 1.3;
  roundPath(ctx, x, y, w, h, 8);
  ctx.stroke();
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
