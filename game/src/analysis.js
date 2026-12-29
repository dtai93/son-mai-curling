/** Replay shot-analysis panel. Every number is the staged simulation. */

import { PALETTE, SHEET } from './config.js';
import { drawStone } from './render-stones.js';
import { labelWidth, panel, text } from './theme.js';

export function analysisLayout(rect) {
  const diameter = 168;
  const gap = 28;
  const total = diameter * 2 + gap;
  const left = rect.x + (rect.w - total) / 2;
  const top = rect.y + 50;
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
  panel(ctx, rect.x, rect.y, rect.w, rect.h);
  const title = 'SHOT ANALYSIS · PHÂN TÍCH CÚ ĐÁNH';
  let size = 18;
  while (size > 14 && labelWidth(size, title) > rect.w - 36) size -= 1;
  text(ctx, title, rect.x + 16, rect.y + 14, size, PALETTE.ink, 'left');
  const info = state && state.analysis;
  if (!info) return;
  const layout = analysisLayout(rect);
  paintMiniHouse(ctx, info.beforeStones, layout.before.x, layout.before.y, layout.diameter, layout.ppm, layout.r, 'BEFORE');
  paintMiniHouse(ctx, info.afterStones, layout.after.x, layout.after.y, layout.diameter, layout.ppm, layout.r, 'AFTER');
  const lines = [
    `${info.removed} Bạch Ngọc stones removed`,
    `Impact 1: ${Number(info.hit1).toFixed(2)} m/s · Impact 2: ${Number(info.hit2).toFixed(2)} m/s`,
    `Shooter rests ${Number(info.restMeters).toFixed(2)} m from button`,
    `End count: ${sideName(info.beforeTeam)} +${info.beforePoints} → ${sideName(info.afterTeam)} +${info.afterPoints}`,
  ];
  let y = layout.top + layout.diameter + 28;
  for (let i = 0; i < lines.length; i++) {
    text(ctx, lines[i], rect.x + 20, y, 18, PALETTE.ink, 'left');
    y += 34;
  }
}

function sideName(team) {
  if (team === 'bach') return 'Bạch';
  if (team === 'hong') return 'Hồng';
  return '—';
}

function paintMiniHouse(ctx, stones, x, y, diameter, ppm, r, label) {
  const cx = x + diameter / 2;
  const cy = y + diameter / 2;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, diameter, diameter);
  ctx.clip();
  ctx.fillStyle = '#F3F8FC';
  ctx.fillRect(x, y, diameter, diameter);
  const rings = [
    [SHEET.houseR, PALETTE.houseBlue],
    [SHEET.ring8, '#FFFFFF'],
    [SHEET.ring4, PALETTE.houseRed],
    [SHEET.buttonR, '#FFFFFF'],
  ];
  for (let i = 0; i < rings.length; i++) {
    ctx.beginPath();
    ctx.arc(cx, cy, rings[i][0] * ppm, 0, Math.PI * 2);
    ctx.fillStyle = rings[i][1];
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = PALETTE.houseLine;
    ctx.stroke();
  }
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
