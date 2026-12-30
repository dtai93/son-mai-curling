/** Replay shot-analysis panel. Every number is the staged simulation. */

import { PALETTE, SHEET } from './config.js';
import { noteBox } from './layout-log.js';
import { drawStone } from './render-stones.js';
import { panel, text } from './theme.js';

export function analysisLayout(rect) {
  const diameter = Math.min(230, Math.floor((rect.w - 48) / 2));
  const gap = 20;
  const total = diameter * 2 + gap;
  const left = rect.x + (rect.w - total) / 2;
  const top = rect.y + 44;
  const ppm = diameter / (SHEET.houseR * 2);
  const r = Math.max(3, SHEET.stoneR * ppm);
  return {
    diameter,
    ppm,
    r,
    top,
    before: { x: left, y: top },
    after: { x: left + diameter + gap, y: top },
  };
}

export function paintAnalysis(ctx, state, rect) {
  // Recorded for shots-check: the right-hand card and, below, its two
  // mini houses. No visual change.
  noteBox('main', { l: rect.x, t: rect.y, r: rect.x + rect.w, b: rect.y + rect.h, kind: 'analysis-panel' });
  panel(ctx, rect.x, rect.y, rect.w, rect.h);
  text(ctx, 'SHOT ANALYSIS', rect.x + 16, rect.y + 12, 16, PALETTE.ink, 'left');
  const info = state && state.analysis;
  if (!info) return;
  const layout = analysisLayout(rect);
  paintMiniHouse(ctx, info.beforeStones, layout.before.x, layout.before.y, layout.diameter, layout.ppm, layout.r, 'BEFORE');
  paintMiniHouse(ctx, info.afterStones, layout.after.x, layout.after.y, layout.diameter, layout.ppm, layout.r, 'AFTER');
  const lines = [
    `${info.removed} Bạch Ngọc removed`,
    `${scoreText(info.beforeTeam, info.beforePoints)} → ${scoreText(info.afterTeam, info.afterPoints)}`,
  ];
  let y = layout.top + layout.diameter + 28;
  for (let i = 0; i < lines.length; i++) {
    text(ctx, lines[i], rect.x + 18, y, 16, PALETTE.ink, 'left');
    y += 26;
  }
  paintRemoved(ctx, rect, y + 8, info);
}

/** Plain ivory strip: REMOVED label, the two crossed-out teal stones, real impact speeds. */
function paintRemoved(ctx, rect, top, info) {
  const x = rect.x + 14;
  const w = rect.w - 28;
  const h = rect.y + rect.h - top - 14;
  if (h < 40) return;
  const hit1 = Number(info && info.hit1) || 0;
  const hit2 = Number(info && info.hit2) || 0;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, top, w, h);
  ctx.clip();
  ctx.fillStyle = '#FBF6EC';
  ctx.fillRect(x, top, w, h);
  const cx = x + w / 2;
  text(ctx, 'REMOVED', cx, top + 6, 22, PALETTE.ink, 'center');
  const impactY = top + h - 26;
  const cy = top + 32 + (impactY - (top + 32)) / 2;
  const r = Math.max(12, Math.min(26, (impactY - top - 36) / 2));
  drawStone(ctx, cx - r * 1.7, cy, r, 'bach', 0.4, 1);
  drawStone(ctx, cx + r * 1.7, cy, r, 'bach', -0.5, 1);
  markOut(ctx, cx - r * 1.7, cy, r);
  markOut(ctx, cx + r * 1.7, cy, r);
  text(ctx, `Impact 1: ${hit1.toFixed(2)} m/s · Impact 2: ${hit2.toFixed(2)} m/s`, cx, impactY, 19, PALETTE.ink, 'center');
  ctx.restore();
}

function markOut(ctx, x, y, r) {
  ctx.lineCap = 'round';
  for (let pass = 0; pass < 2; pass++) {
    ctx.strokeStyle = pass === 0 ? 'rgba(255, 255, 255, 0.95)' : '#B3261E';
    ctx.lineWidth = pass === 0 ? 9 : 5;
    ctx.beginPath();
    ctx.moveTo(x - r * 0.55, y - r * 0.55);
    ctx.lineTo(x + r * 0.55, y + r * 0.55);
    ctx.moveTo(x + r * 0.55, y - r * 0.55);
    ctx.lineTo(x - r * 0.55, y + r * 0.55);
    ctx.stroke();
  }
}

function scoreText(team, points) {
  if (!team || !(points > 0)) return 'Blank 0';
  return `${sideName(team)} +${points}`;
}

function sideName(team) {
  if (team === 'bach') return 'Bạch';
  if (team === 'hong') return 'Hồng';
  return '—';
}

function paintMiniHouse(ctx, stones, x, y, diameter, ppm, r, label) {
  noteBox('main', { l: x, t: y, r: x + diameter, b: y + diameter, kind: label === 'BEFORE' ? 'mini-house-before' : 'mini-house-after' });
  const cx = x + diameter / 2;
  const cy = y + diameter / 2;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, diameter, diameter);
  ctx.clip();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(x, y, diameter, diameter);
  ctx.beginPath();
  ctx.arc(cx, cy, SHEET.houseR * ppm, 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.houseBlue;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, SHEET.ring8 * ppm, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, SHEET.ring4 * ppm, 0, Math.PI * 2);
  ctx.lineWidth = Math.max(4, ppm * 0.07);
  ctx.strokeStyle = PALETTE.houseRed;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(3, SHEET.buttonR * ppm), 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = PALETTE.houseLine;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x, cy);
  ctx.lineTo(x + diameter, cy);
  ctx.moveTo(cx, y);
  ctx.lineTo(cx, y + diameter);
  ctx.stroke();
  const list = stones || [];
  for (let i = 0; i < list.length; i++) {
    const stone = list[i];
    if (!stone.alive) continue;
    const sx = cx + (stone.x - SHEET.teeX) * ppm;
    const sy = cy - stone.y * ppm;
    drawStone(ctx, sx, sy, r, stone.team, stone.handle, 1);
  }
  ctx.restore();
  ctx.strokeStyle = PALETTE.lacquer;
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, diameter, diameter);
  text(ctx, label, x + diameter / 2, y + diameter + 4, 13, PALETTE.ink, 'center');
}
