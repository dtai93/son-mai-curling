/** Pebbled ice, the house, and the lacquer boards around Cửu Long. */

import { PALETTE, SHEET } from './config.js';
import { mulberry32 } from './random.js';

let cached = null;
let cacheKey = '';

export function buildPebbledIceCanvas(width, height, seed) {
  const w = Math.max(2, Math.round(width));
  const h = Math.max(2, Math.round(height));
  const key = `${w}x${h}:${seed}`;
  if (cached && cacheKey === key) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const base = ctx.createLinearGradient(0, 0, 0, h);
  base.addColorStop(0, '#d5e4ea');
  base.addColorStop(0.18, PALETTE.iceLo);
  base.addColorStop(0.5, PALETTE.iceHi);
  base.addColorStop(0.82, '#e7f1f4');
  base.addColorStop(1, '#d0e0e7');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);

  const rng = mulberry32(seed || 1);
  ctx.save();
  for (let i = 0; i < 26; i++) {
    const y = (i + 0.5) * (h / 26) + (rng() - 0.5) * 6;
    ctx.strokeStyle = `rgba(255,255,255,${0.03 + rng() * 0.045})`;
    ctx.lineWidth = 1 + rng() * 2.2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y + (rng() - 0.5) * 8);
    ctx.stroke();
  }
  const pebbles = Math.round((w * h) / 150);
  for (let i = 0; i < pebbles; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const r = 0.45 + rng() * 1.15;
    const light = rng();
    const alpha = 0.04 + rng() * 0.08;
    if (light > 0.62) ctx.fillStyle = `rgba(255,255,255,${alpha + 0.04})`;
    else if (light > 0.28) ctx.fillStyle = `rgba(150,176,186,${alpha})`;
    else ctx.fillStyle = `rgba(78,108,122,${alpha * 0.9})`;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (0.62 + rng() * 0.45), rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  const grains = Math.round((w * h) / 900);
  for (let i = 0; i < grains; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const r = 2.2 + rng() * 4.8;
    ctx.fillStyle = `rgba(${rng() > 0.5 ? '236,244,248' : '150,176,188'},${0.035 + rng() * 0.05})`;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (0.45 + rng() * 0.4), rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  const frostBlooms = 7;
  for (let i = 0; i < frostBlooms; i++) {
    const x = w * (0.18 + rng() * 0.7);
    const y = h * (0.2 + rng() * 0.6);
    const bloom = ctx.createRadialGradient(x, y, 4, x, y, 40 + rng() * 70);
    bloom.addColorStop(0, 'rgba(214, 230, 236, 0.16)');
    bloom.addColorStop(1, 'rgba(214, 230, 236, 0)');
    ctx.fillStyle = bloom;
    ctx.fillRect(x - 120, y - 80, 240, 160);
  }
  ctx.restore();

  for (let i = 0; i < 3; i++) {
    const cx = w * (0.22 + i * 0.28);
    const cy = h * (0.42 + (i % 2) * 0.08);
    const glow = ctx.createRadialGradient(cx, cy, 8, cx, cy, w * 0.26);
    glow.addColorStop(0, 'rgba(255, 246, 226, 0.22)');
    glow.addColorStop(0.42, 'rgba(255, 228, 190, 0.07)');
    glow.addColorStop(1, 'rgba(255, 228, 190, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
  }

  etchLotus(ctx, w * 0.3, h * 0.5, Math.min(w, h) * 0.16);
  cached = canvas;
  cacheKey = key;
  return canvas;
}

function etchLotus(ctx, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = 'rgba(86, 122, 132, 0.075)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.beginPath();
    ctx.ellipse(0, size * 0.42, size * 0.16, size * 0.4, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.16, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    ctx.arc(0, 0, size * (0.7 + i * 0.28), Math.PI * 0.15, Math.PI * 0.85);
  }
  ctx.stroke();
  ctx.restore();
}

export function drawHouseRings(ctx, cam) {
  const [cx, cy] = cam.toScreen(SHEET.teeX, 0);
  const ppm = cam.ppm;
  const rings = [
    [SHEET.houseR, PALETTE.vermilion],
    [SHEET.ring8, PALETTE.ivory],
    [SHEET.ring4, PALETTE.jade],
    [SHEET.buttonR, PALETTE.gold],
  ];
  for (let i = 0; i < rings.length; i++) {
    ctx.beginPath();
    ctx.arc(cx, cy, rings[i][0] * ppm, 0, Math.PI * 2);
    ctx.fillStyle = rings[i][1];
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(cx, cy, SHEET.buttonR * ppm, 0, Math.PI * 2);
  ctx.strokeStyle = PALETTE.goldDeep;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 2.2, 0, Math.PI * 2);
  ctx.fillStyle = '#3a2a12';
  ctx.fill();
  const edges = [SHEET.houseR, SHEET.ring8, SHEET.ring4];
  for (let i = 0; i < edges.length; i++) {
    ctx.beginPath();
    ctx.arc(cx, cy, edges[i] * ppm, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(28, 16, 12, 0.72)';
    ctx.lineWidth = i === 0 ? 2.5 : 1.6;
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(cx, cy, SHEET.houseR * ppm + 2.5, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(244, 212, 130, 0.85)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

export function drawLacquerFrame(ctx, view) {
  const { W, H, sheet } = view;
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#2a1210');
  g.addColorStop(0.18, PALETTE.lacquerDeep);
  g.addColorStop(0.5, PALETTE.lacquer);
  g.addColorStop(1, '#140807');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.strokeStyle = 'rgba(244, 212, 130, 0.22)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 5; i++) {
    const y = 18 + i * (H / 5);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y + 12);
    ctx.stroke();
  }
  ctx.restore();
  strokeGold(ctx, sheet.x - 7, sheet.y - 7, sheet.w + 14, sheet.h + 14, 10);
  strokeGold(ctx, sheet.x - 3, sheet.y - 3, sheet.w + 6, sheet.h + 6, 8);
  const corners = [
    [sheet.x, sheet.y],
    [sheet.x + sheet.w, sheet.y],
    [sheet.x, sheet.y + sheet.h],
    [sheet.x + sheet.w, sheet.y + sheet.h],
  ];
  for (let i = 0; i < corners.length; i++) {
    ctx.save();
    ctx.translate(corners[i][0], corners[i][1]);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = PALETTE.goldBright;
    ctx.fillRect(-5, -5, 10, 10);
    ctx.restore();
  }
}

const BOARD_SANS = '"Segoe UI", Candara, "Trebuchet MS", sans-serif';

export function drawRinkBoards(ctx, sheet, cam) {
  const topIce = cam.toScreen(SHEET.hogX, SHEET.sideLine)[1];
  const botIce = cam.toScreen(SHEET.hogX, -SHEET.sideLine)[1];
  const boardH = 26;
  const topY = sheet.y + 7;
  const botY = sheet.y + sheet.h - 7 - boardH;
  if (topY + boardH < topIce - 6) paintBoard(ctx, sheet.x + 10, topY, sheet.w - 20, boardH, 'CỬU LONG ICE HALL');
  if (botY > botIce + 6) paintBoard(ctx, sheet.x + 10, botY, sheet.w - 20, boardH, 'LACQUER CUP');
}

function paintBoard(ctx, x, y, w, h, label) {
  roundPath(ctx, x, y, w, h, 6);
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, '#4a221c');
  g.addColorStop(0.45, '#1a0b09');
  g.addColorStop(1, '#3a1612');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(244, 212, 130, 0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + 14, y + 4);
  ctx.lineTo(x + w - 14, y + 4);
  ctx.moveTo(x + 14, y + h - 4);
  ctx.lineTo(x + w - 14, y + h - 4);
  ctx.stroke();
  ctx.font = `700 13px ${BOARD_SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.goldBright;
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

function strokeGold(ctx, x, y, w, h, r) {
  roundPath(ctx, x, y, w, h, r);
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  roundPath(ctx, x + 2, y + 2, w - 4, h - 4, Math.max(0, r - 2));
  ctx.strokeStyle = 'rgba(244, 212, 130, 0.45)';
  ctx.lineWidth = 1;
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
