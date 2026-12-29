/** Shot ring on the closest stone, and the zoomed house callout. */

import { PALETTE, SHEET } from './config.js';
import { predictShotTrajectory } from './physics.js';
import { shotRock } from './rules.js';

const SANS = '"Segoe UI", Candara, "Trebuchet MS", sans-serif';

export function renderHouseCallout(ctx, state, view) {
  const cam = view.cam;
  if (!cam || cam.mode !== 'full') return;
  const sheet = view.sheet;
  const iceTop = Math.min(cam.toScreen(SHEET.teeX, SHEET.sideLine)[1], cam.toScreen(SHEET.teeX, -SHEET.sideLine)[1]);
  const gap = iceTop - sheet.y;
  if (gap < 150) return;
  const size = Math.min(214, gap - 12);
  const x = sheet.x + sheet.w - size - 14;
  const y = sheet.y + 8;
  roundPath(ctx, x, y, size, size, 10);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = '#d5e4ee';
  ctx.fillRect(x, y, size, size);
  const ppm = (size - 44) / (SHEET.houseR * 2.5);
  const cx = x + size / 2;
  const cy = y + size / 2 + 10;
  const rings = [
    [SHEET.houseR, '#1d5fa7'],
    [SHEET.ring8, '#f4f8fc'],
    [SHEET.ring4, '#c82828'],
    [SHEET.buttonR, '#f7fbff'],
  ];
  for (let i = 0; i < rings.length; i++) {
    ctx.beginPath();
    ctx.arc(cx, cy, rings[i][0] * ppm, 0, Math.PI * 2);
    ctx.fillStyle = rings[i][1];
    ctx.fill();
    ctx.strokeStyle = 'rgba(20, 16, 12, 0.75)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(cx - SHEET.houseR * ppm, cy);
  ctx.lineTo(cx + SHEET.houseR * ppm, cy);
  ctx.moveTo(cx, cy - SHEET.houseR * ppm);
  ctx.lineTo(cx, cy + SHEET.houseR * ppm);
  ctx.stroke();
  const stones = state.stones || [];
  for (let i = 0; i < stones.length; i++) {
    const stone = stones[i];
    if (!stone.alive) continue;
    if (Math.hypot(stone.x - SHEET.teeX, stone.y) > SHEET.houseR * 1.4) continue;
    const sx = cx + (stone.x - SHEET.teeX) * ppm;
    const sy = cy - stone.y * ppm;
    ctx.beginPath();
    ctx.arc(sx, sy, Math.max(5, stone.r * ppm * SHEET.stoneScale), 0, Math.PI * 2);
    ctx.fillStyle = '#121416';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(sx, sy, Math.max(3.5, stone.r * ppm * SHEET.stoneScale * 0.72), 0, Math.PI * 2);
    ctx.fillStyle = stone.team === 'bach' ? '#2ad4c0' : '#e23a22';
    ctx.fill();
  }
  if (state.phase === 'aim' || state.shotName === 'aim') {
    const pts = predictShotTrajectory({
      x: SHEET.hackX,
      y: 0,
      aimY: state.aimY || 0,
      weight: state.weight,
      spin: state.spin || 1,
      sweep: 0,
      lanes: state.lanes,
    });
    const last = pts[pts.length - 1];
    if (last) {
      const sx = cx + (last.x - SHEET.teeX) * ppm;
      const sy = cy - last.y * ppm;
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(6, SHEET.stoneR * ppm * SHEET.stoneScale) + 3, 0, Math.PI * 2);
      ctx.strokeStyle = PALETTE.goldBright;
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }
  }
  ctx.restore();
  roundPath(ctx, x, y, size, size, 10);
  ctx.strokeStyle = PALETTE.goldBright;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.font = `700 18px ${SANS}`;
  const label = 'HOUSE';
  const tw = ctx.measureText(label).width + 18;
  roundPath(ctx, x + 8, y + 6, tw, 24, 7);
  ctx.fillStyle = PALETTE.gold;
  ctx.fill();
  ctx.fillStyle = '#2a160c';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 17, y + 19);
  ctx.textBaseline = 'alphabetic';
}

export function renderShotRing(ctx, state, view) {
  const rock = shotRock(state.stones);
  if (!rock) return;
  const [sx, sy] = view.cam.toScreen(rock.x, rock.y);
  const r = SHEET.stoneR * view.cam.ppm * SHEET.stoneScale;
  const pulse = state.frozen ? 1 : 0.55 + 0.45 * (0.5 + 0.5 * Math.sin((state.clock || 0) * 5));
  ctx.save();
  ctx.beginPath();
  ctx.arc(sx, sy, r + 8 + pulse * 3, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(244, 212, 130, ${0.35 + 0.4 * pulse})`;
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(sx, sy, r + 5, 0, Math.PI * 2);
  ctx.strokeStyle = PALETTE.goldBright;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  const label = 'SHOT';
  ctx.font = `700 13px ${SANS}`;
  const tw = ctx.measureText(label).width + 14;
  let px = sx + r + 12;
  let py = sy - r * 0.15;
  if (px + tw > view.sheet.x + view.sheet.w - 6) px = sx - r - 12 - tw;
  roundPath(ctx, px, py - 11, tw, 20, 8);
  ctx.fillStyle = PALETTE.gold;
  ctx.fill();
  ctx.fillStyle = '#2a160c';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, px + 7, py);
  ctx.restore();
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
