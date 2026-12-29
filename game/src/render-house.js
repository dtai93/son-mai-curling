/** Shot ring on the closest stone, and the zoomed house callout. */

import { PALETTE, SHEET } from './config.js';
import { predictShotTrajectory } from './physics.js';
import { shotRock } from './rules.js';

const SANS = '"Segoe UI", Candara, "Trebuchet MS", sans-serif';

export function renderHouseCallout(ctx, state, view) {
  const cam = view.cam;
  if (!cam || (cam.mode !== 'full' && cam.mode !== 'broadcast')) return;
  const sheet = view.sheet;
  const iceTop = Math.min(cam.toScreen(SHEET.teeX, SHEET.sideLine)[1], cam.toScreen(SHEET.teeX, -SHEET.sideLine)[1]);
  let x;
  let y;
  let w;
  let h;
  if (cam.mode === 'broadcast') {
    w = Math.min(368, Math.round(sheet.w * 0.36));
    h = 228;
    x = sheet.x + 12;
    y = sheet.y + sheet.h - h - 10;
    if (y < sheet.y + 8) return;
  } else {
    const gap = iceTop - sheet.y;
    if (gap < 160) return;
    y = sheet.y + 12;
    h = iceTop - y - 32;
    if (h < 180) return;
    w = Math.min(sheet.w * 0.5, Math.round(h * 1.22));
    x = sheet.x + sheet.w - w - 14;
  }
  roundPath(ctx, x, y, w, h, 12);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = '#d5e4ee';
  ctx.fillRect(x, y, w, h);
  const spanX = cam.mode === 'broadcast' ? 9.2 : SHEET.houseR * 2.15;
  const spanY = cam.mode === 'broadcast' ? 4.7 : SHEET.houseR * 2.15;
  const focusX = cam.mode === 'broadcast' ? 33.5 : SHEET.teeX;
  const ppm = Math.min((w - 28) / spanX, (h - 24) / spanY);
  const cx = x + w * (cam.mode === 'broadcast' ? 0.46 : 0.56);
  const cy = y + h * 0.52;
  const hx = cx + (SHEET.teeX - focusX) * ppm;
  const hy = cy;
  const rings = [
    [SHEET.houseR, '#1d5fa7'],
    [SHEET.ring8, '#f4f8fc'],
    [SHEET.ring4, '#c82828'],
    [SHEET.buttonR, '#f7fbff'],
  ];
  for (let i = 0; i < rings.length; i++) {
    ctx.beginPath();
    ctx.arc(hx, hy, rings[i][0] * ppm, 0, Math.PI * 2);
    ctx.fillStyle = rings[i][1];
    ctx.fill();
    ctx.strokeStyle = 'rgba(20, 16, 12, 0.9)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(hx - SHEET.houseR * ppm, hy);
  ctx.lineTo(hx + SHEET.houseR * ppm, hy);
  ctx.moveTo(hx, hy - SHEET.houseR * ppm);
  ctx.lineTo(hx, hy + SHEET.houseR * ppm);
  ctx.stroke();
  if (cam.mode === 'broadcast' && state.delivery) {
    const swept = predictShotTrajectory({
      x: SHEET.hackX,
      y: 0,
      aimY: state.aimY || 0,
      weight: state.weight,
      spin: state.spin || 1,
      sweep: 0.48,
      lanes: state.lanes,
    });
    const dry = predictShotTrajectory({
      x: SHEET.hackX,
      y: 0,
      aimY: state.aimY || 0,
      weight: state.weight,
      spin: state.spin || 1,
      sweep: 0,
      lanes: state.lanes,
    });
    strokeInset(ctx, dry, cx, cy, ppm, focusX, 'rgba(230, 194, 122, 0.95)', 3, [6, 5]);
    strokeInset(ctx, swept, cx, cy, ppm, focusX, 'rgba(120, 220, 240, 0.95)', 4, []);
  }
  const stones = state.stones || [];
  for (let i = 0; i < stones.length; i++) {
    const stone = stones[i];
    if (!stone.alive) continue;
    const nearHouse = Math.hypot(stone.x - SHEET.teeX, stone.y) <= SHEET.houseR * 1.55;
    const inPlay = cam.mode === 'broadcast' && stone.x > 30;
    if (!nearHouse && !inPlay && stone !== state.delivery) continue;
    const sx = cx + (stone.x - focusX) * ppm;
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

function strokeInset(ctx, points, cx, cy, ppm, focusX, color, width, dash) {
  if (!points || points.length < 2) return;
  ctx.save();
  ctx.beginPath();
  let moved = false;
  for (let i = 0; i < points.length; i++) {
    if (points[i].x < focusX - 4.2) continue;
    const sx = cx + (points[i].x - focusX) * ppm;
    const sy = cy - points[i].y * ppm;
    if (!moved) {
      ctx.moveTo(sx, sy);
      moved = true;
    } else ctx.lineTo(sx, sy);
  }
  if (moved) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    if (dash && dash.length) ctx.setLineDash(dash);
    ctx.stroke();
  }
  ctx.restore();
}

export function renderShotRing(ctx, state, view) {
  const rock = shotRock(state.stones);
  if (!rock) return;
  const [sx, sy] = view.cam.toScreen(rock.x, rock.y);
  const ppm = view.cam.scaleAt ? view.cam.scaleAt(rock.x) : view.cam.ppm;
  const r = SHEET.stoneR * ppm * SHEET.stoneScale;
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
