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
  base.addColorStop(0, '#dbeaf3');
  base.addColorStop(0.18, PALETTE.iceLo);
  base.addColorStop(0.5, PALETTE.iceHi);
  base.addColorStop(0.82, '#f7fbfe');
  base.addColorStop(1, '#d7e6f1');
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
    glow.addColorStop(0, 'rgba(255, 255, 255, 0.2)');
    glow.addColorStop(0.45, 'rgba(232, 242, 250, 0.05)');
    glow.addColorStop(1, 'rgba(232, 242, 250, 0)');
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
    [SHEET.houseR, PALETTE.houseBlue, PALETTE.houseBlueBright],
    [SHEET.ring8, PALETTE.houseWhite, '#ffffff'],
    [SHEET.ring4, PALETTE.houseRed, PALETTE.houseRedBright],
  ];
  for (let i = 0; i < rings.length; i++) {
    const radius = rings[i][0] * ppm;
    const shade = ctx.createRadialGradient(cx - radius * 0.18, cy - radius * 0.2, radius * 0.1, cx, cy, radius);
    shade.addColorStop(0, rings[i][2]);
    shade.addColorStop(1, rings[i][1]);
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = shade;
    ctx.fill();
  }
  const button = Math.max(5, SHEET.buttonR * ppm);
  ctx.beginPath();
  ctx.arc(cx, cy, button, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(1.6, button * 0.22), 0, Math.PI * 2);
  ctx.fillStyle = '#1a120c';
  ctx.fill();
  ctx.strokeStyle = 'rgba(28, 42, 58, 0.85)';
  ctx.lineWidth = 1.3;
  const hair = Math.max(10, button * 1.8);
  ctx.beginPath();
  ctx.moveTo(cx - hair, cy);
  ctx.lineTo(cx + hair, cy);
  ctx.moveTo(cx, cy - hair);
  ctx.lineTo(cx, cy + hair);
  ctx.stroke();
  const edges = [SHEET.houseR, SHEET.ring8, SHEET.ring4];
  for (let i = 0; i < edges.length; i++) {
    ctx.beginPath();
    ctx.arc(cx, cy, edges[i] * ppm, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(12, 18, 28, 0.82)';
    ctx.lineWidth = i === 0 ? 3 : 2;
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(cx, cy, SHEET.houseR * ppm + 2.4, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(244, 212, 130, 0.9)';
  ctx.lineWidth = 1.7;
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
  const topIce = Math.min(cam.toScreen(SHEET.teeX, SHEET.sideLine)[1], cam.toScreen(SHEET.teeX, -SHEET.sideLine)[1]);
  const botIce = Math.max(cam.toScreen(SHEET.teeX, SHEET.sideLine)[1], cam.toScreen(SHEET.teeX, -SHEET.sideLine)[1]);
  paintStand(ctx, sheet, sheet.y, topIce, true);
  paintStand(ctx, sheet, botIce, sheet.y + sheet.h, false);
}

function paintStand(ctx, sheet, y0, y1, top) {
  const gap = y1 - y0;
  if (gap < 16) return;
  const x = sheet.x;
  const w = sheet.w;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, Math.min(y0, y1), w, Math.abs(gap));
  ctx.clip();
  const g = ctx.createLinearGradient(x, y0, x, y1);
  g.addColorStop(0, top ? '#3a1612' : '#1a0b09');
  g.addColorStop(0.5, '#120706');
  g.addColorStop(1, top ? '#1a0b09' : '#3a1612');
  ctx.fillStyle = g;
  ctx.fillRect(x, Math.min(y0, y1), w, Math.abs(gap));
  paintLanterns(ctx, x, y0, w, gap, top ? 2 : 5);
  paintCrowd(ctx, x, y0, w, gap, top);
  paintLotus(ctx, x + 36, y0 + gap * 0.5, Math.min(16, gap * 0.28));
  paintCrane(ctx, x + w - 48, y0 + gap * 0.55, Math.min(18, gap * 0.32), !top);
  const font = gap >= 52 ? 24 : gap >= 36 ? 18 : 14;
  ctx.font = `700 ${font}px ${BOARD_SANS}`;
  ctx.fillStyle = PALETTE.goldBright;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const reserve = top && gap > 140 ? 240 : 0;
  const cx = x + (w - reserve) / 2;
  const bannerY = top ? y0 + Math.min(gap * 0.28, font * 0.7) : y1 - Math.min(gap * 0.28, font * 0.7);
  ctx.fillText('CỬU LONG ICE HALL · LACQUER CUP', cx, bannerY);
  ctx.restore();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

function paintLanterns(ctx, x, y, w, h, salt) {
  const n = Math.max(4, Math.floor(w / 120));
  for (let i = 0; i < n; i++) {
    const px = x + ((i + 0.5) * w) / n;
    const py = y + Math.min(Math.abs(h) * 0.42, 22);
    const glow = ctx.createRadialGradient(px, py, 1, px, py, 22);
    glow.addColorStop(0, 'rgba(255, 210, 120, 0.55)');
    glow.addColorStop(1, 'rgba(255, 150, 50, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(px, py, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = (i + salt) % 2 ? '#f2c56a' : '#e7a04a';
    ctx.fillRect(px - 3, py - 5, 6, 9);
  }
}

function paintCrowd(ctx, x, y0, w, h, top) {
  const n = Math.max(10, Math.floor(w / 22));
  const edge = top ? y0 + h - 4 : y0 + 4;
  for (let i = 0; i < n; i++) {
    const px = x + ((i + 0.5) * w) / n;
    const lift = (i * 5 + (top ? 1 : 4)) % 6;
    const head = 3.2 + (i % 3);
    const cy = top ? edge - 8 - lift : edge + 8 + lift;
    ctx.fillStyle = i % 4 === 0 ? '#4a2018' : '#1a0c0a';
    ctx.beginPath();
    ctx.arc(px, cy, head, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(px - head, top ? cy : cy - 2, head * 2, top ? 8 : 8);
    if (i % 5 === 0) {
      ctx.fillStyle = 'rgba(255, 196, 96, 0.8)';
      ctx.fillRect(px - 1, cy - head - 2, 2, 2);
    }
  }
}

function paintLotus(ctx, x, y, s) {
  if (s < 6) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = 'rgba(244, 212, 130, 0.9)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.ellipse(0, -s * 0.42, s * 0.16, s * 0.4, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.14, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function paintCrane(ctx, x, y, s, flip) {
  if (s < 6) return;
  ctx.save();
  ctx.translate(x, y);
  if (flip) ctx.scale(-1, 1);
  ctx.strokeStyle = 'rgba(244, 212, 130, 0.9)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-s, s * 0.15);
  ctx.quadraticCurveTo(-s * 0.2, -s * 0.05, s * 0.1, -s * 0.5);
  ctx.quadraticCurveTo(s * 0.28, -s * 0.7, s * 0.5, -s * 0.42);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-s * 0.1, 0);
  ctx.quadraticCurveTo(s * 0.35, -s * 0.32, s * 0.8, -s * 0.02);
  ctx.stroke();
  ctx.restore();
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
