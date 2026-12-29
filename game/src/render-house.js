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
  if (gap < 160) return;
  const y = sheet.y + 42;
  const h = Math.max(168, iceTop - y - 8);
  const w = Math.min(sheet.w - 36, Math.round(h * 1.28));
  const x = sheet.x + (sheet.w - w) / 2;
  roundPath(ctx, x, y, w, h, 12);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = '#d5e4ee';
  ctx.fillRect(x, y, w, h);
  const ppm = Math.min((w - 36) / (SHEET.houseR * 2.15), (h - 28) / (SHEET.houseR * 2.15));
  const cx = x + w * 0.56;
  const cy = y + h * 0.52;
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
    ctx.strokeStyle = 'rgba(20, 16, 12, 0.9)';
    ctx.lineWidth = 3;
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
    const rr = Math.max(9, stone.r * ppm * SHEET.stoneScale);
    ctx.beginPath();
    ctx.arc(sx, sy, rr, 0, Math.PI * 2);
    ctx.fillStyle = '#121416';
    ctx.fill();
    ctx.lineWidth = Math.max(3, rr * 0.16);
    ctx.strokeStyle = '#07080a';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(sx, sy, rr * 0.7, 0, Math.PI * 2);
    ctx.fillStyle = stone.team === 'bach' ? '#14e0c8' : '#ff3b22';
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
    ctx.beginPath();
    let moved = false;
    for (let i = 0; i < pts.length; i++) {
      if (pts[i].x < SHEET.teeX - SHEET.houseR * 1.45) continue;
      const sx = cx + (pts[i].x - SHEET.teeX) * ppm;
      const sy = cy - pts[i].y * ppm;
      if (!moved) {
        ctx.moveTo(sx, sy);
        moved = true;
      } else ctx.lineTo(sx, sy);
    }
    if (moved) {
      ctx.strokeStyle = 'rgba(255, 196, 64, 0.95)';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.strokeStyle = '#fff6d0';
      ctx.lineWidth = 3.5;
      ctx.stroke();
    }
    const last = pts[pts.length - 1];
    if (last) {
      const sx = cx + (last.x - SHEET.teeX) * ppm;
      const sy = cy - last.y * ppm;
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(10, SHEET.stoneR * ppm * SHEET.stoneScale) + 4, 0, Math.PI * 2);
      ctx.strokeStyle = PALETTE.goldBright;
      ctx.lineWidth = 3.2;
      ctx.stroke();
    }
  }
  ctx.restore();
  roundPath(ctx, x, y, w, h, 12);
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
