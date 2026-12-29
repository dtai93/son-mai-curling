/** The sheet: ice, lines, hog, hack, the free-guard band, and lacquer memory lanes. */

import { PALETTE, SHEET } from './config.js';
import { buildPebbledIceCanvas, drawHouseRings, drawRinkBoards, paintLotus } from './ice-texture.js';

const SANS = '"Segoe UI", Candara, "Trebuchet MS", sans-serif';

export function renderSheet(ctx, state, view) {
  const { sheet, cam } = view;
  ctx.fillStyle = '#c98448';
  ctx.fillRect(sheet.x, sheet.y, sheet.w, sheet.h);
  if (cam.mode === 'broadcast') drawBroadcastDecor(ctx, sheet, cam);
  const iceTop = Math.min(cam.toScreen(SHEET.teeX, SHEET.sideLine)[1], cam.toScreen(SHEET.teeX, -SHEET.sideLine)[1]);
  const iceBot = Math.max(cam.toScreen(SHEET.teeX, SHEET.sideLine)[1], cam.toScreen(SHEET.teeX, -SHEET.sideLine)[1]);
  const iceLeft = cam.toScreen(cam.xStart, 0)[0];
  const iceRight = cam.toScreen(cam.xEnd, 0)[0];
  const ix = Math.max(sheet.x, Math.min(iceLeft, iceRight));
  const iy = Math.max(sheet.y, Math.min(iceTop, iceBot));
  const iw = Math.min(sheet.x + sheet.w, Math.max(iceLeft, iceRight)) - ix;
  const ih = Math.min(sheet.y + sheet.h, Math.max(iceTop, iceBot)) - iy;
  if (iw > 2 && ih > 2) {
    const ice = buildPebbledIceCanvas(Math.round(Math.max(2, iw)), Math.round(Math.max(2, ih)), state.seed || 1);
    ctx.save();
    if (cam.mode === 'broadcast') clipIcePolygon(ctx, cam);
    ctx.drawImage(ice, ix, iy, iw, ih);
    ctx.restore();
  }
  drawHistoricWear(ctx, cam);
  drawFgzBand(ctx, state, cam);
  drawLines(ctx, cam);
  drawHouseRings(ctx, cam);
  drawHacks(ctx, cam);
  drawBumper(ctx, cam);
  if (cam.mode !== 'broadcast') drawRinkBoards(ctx, sheet, cam);
  if (cam.mode !== 'house') drawSheetTags(ctx, cam);
}

function drawLines(ctx, cam) {
  ctx.strokeStyle = PALETTE.line;
  ctx.lineWidth = 2;
  strokeWorld(ctx, cam, SHEET.hackX, SHEET.sideLine, SHEET.backX, SHEET.sideLine);
  strokeWorld(ctx, cam, SHEET.hackX, -SHEET.sideLine, SHEET.backX, -SHEET.sideLine);
  strokeWorld(ctx, cam, SHEET.hackX, 0, SHEET.backX, 0);
  ctx.lineWidth = 2;
  strokeWorld(ctx, cam, SHEET.teeX, -SHEET.sideLine, SHEET.teeX, SHEET.sideLine);
  strokeWorld(ctx, cam, SHEET.backX, -SHEET.sideLine, SHEET.backX, SHEET.sideLine);
  ctx.strokeStyle = '#8f1d1d';
  ctx.lineWidth = 4;
  strokeWorld(ctx, cam, SHEET.hogX, -SHEET.sideLine, SHEET.hogX, SHEET.sideLine);
  strokeWorld(ctx, cam, SHEET.nearHogX, -SHEET.sideLine, SHEET.nearHogX, SHEET.sideLine);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

function drawSheetTags(ctx, cam) {
  ctx.font = `700 16px ${SANS}`;
  ctx.fillStyle = '#fff6d4';
  tagAt(ctx, cam, SHEET.hackX, 'HACK');
  tagAt(ctx, cam, SHEET.nearHogX, 'HOG LINE');
  tagAt(ctx, cam, SHEET.hogX, 'HOG LINE');
  tagAt(ctx, cam, SHEET.backX, 'BACK LINE');
  tagAt(ctx, cam, SHEET.teeX, 'BUTTON');
  if (cam.mode === 'broadcast') {
    ctx.font = `700 16px ${SANS}`;
    const fx = SHEET.hogX - 0.9;
    const fy = -1.72;
    const fp = cam.toScreen(fx, fy);
    const fw = ctx.measureText('FREE GUARD ZONE').width + 12;
    if (tagBoxFits(cam, fx, fy, fw)) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      roundPath(ctx, fp[0] - fw / 2, fp[1] - 11, fw, 22, 5);
      ctx.fillStyle = 'rgba(20, 10, 8, 0.78)';
      ctx.fill();
      ctx.fillStyle = '#fff6d4';
      ctx.fillText('FREE GUARD ZONE', fp[0], fp[1] + 1);
    }
  }
}

function tagAt(ctx, cam, worldX, text) {
  const x = cam.mode === 'broadcast' && text === 'HACK' ? worldX + 0.85 : cam.mode === 'broadcast' && text === 'BACK LINE' ? worldX - 1.35 : worldX;
  const yWorld = cam.mode === 'broadcast' ? broadcastTagY(text, x) : SHEET.sideLine + 0.02;
  const p = cam.toScreen(x, yWorld);
  ctx.font = `700 16px ${SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + 12;
  if (!tagBoxFits(cam, x, yWorld, w)) return;
  roundPath(ctx, p[0] - w / 2, p[1] - 11, w, 22, 5);
  ctx.fillStyle = 'rgba(20, 10, 8, 0.78)';
  ctx.fill();
  ctx.fillStyle = '#fff6d4';
  ctx.fillText(text, p[0], p[1] + 1);
}

function broadcastTagY(text, worldX) {
  if (text === 'HACK' || worldX < SHEET.nearHogX + 1.2) return SHEET.sideLine - 0.72;
  if (text === 'BACK LINE') return 1.58;
  if (text === 'BUTTON') return -SHEET.houseR - 0.14;
  return -SHEET.sideLine + 0.78;
}

function tagBoxFits(cam, worldX, worldY, w) {
  const p = cam.toScreen(worldX, worldY);
  if (cam.mode === 'broadcast' && cam.ppmX) {
    const iceL = cam.toScreen(cam.xStart, 0)[0];
    const iceR = cam.toScreen(cam.xEnd, 0)[0];
    const top = cam.toScreen(worldX, SHEET.sideLine)[1];
    const bot = cam.toScreen(worldX, -SHEET.sideLine)[1];
    const left = p[0] - w / 2;
    const insideX = left >= Math.min(iceL, iceR) + 2 && left + w <= Math.max(iceL, iceR) - 2;
    const insideY = p[1] > Math.min(top, bot) + 8 && p[1] < Math.max(top, bot) - 8;
    return insideX && insideY;
  }
  const iceT = Math.min(cam.toScreen(worldX, SHEET.sideLine)[1], cam.toScreen(worldX, -SHEET.sideLine)[1]);
  const iceB = Math.max(cam.toScreen(worldX, SHEET.sideLine)[1], cam.toScreen(worldX, -SHEET.sideLine)[1]);
  const iceL = Math.min(cam.toScreen(cam.xStart, 0)[0], cam.toScreen(cam.xEnd, 0)[0]) + 8;
  const iceR = Math.max(cam.toScreen(cam.xStart, 0)[0], cam.toScreen(cam.xEnd, 0)[0]) - 8;
  const left = p[0] - w / 2;
  return left >= iceL && left + w <= iceR && p[1] >= iceT - 26 && p[1] <= iceB - 6;
}

function clipIcePolygon(ctx, cam) {
  const n = 28;
  ctx.beginPath();
  for (let i = 0; i <= n; i++) {
    const x = cam.xStart + ((cam.xEnd - cam.xStart) * i) / n;
    const p = cam.toScreen(x, SHEET.sideLine);
    if (i === 0) ctx.moveTo(p[0], p[1]);
    else ctx.lineTo(p[0], p[1]);
  }
  for (let i = n; i >= 0; i--) {
    const x = cam.xStart + ((cam.xEnd - cam.xStart) * i) / n;
    const p = cam.toScreen(x, -SHEET.sideLine);
    ctx.lineTo(p[0], p[1]);
  }
  ctx.closePath();
  ctx.clip();
}

function drawBroadcastDecor(ctx, sheet, cam) {
  for (let i = 0; i < 3; i++) {
    const sx = sheet.x + 36 + i * 58;
    const sy = sheet.y + 78;
    if (broadcastInside(cam, sx, sy)) continue;
    ctx.fillStyle = i % 2 ? '#ffe7a4' : '#ffc15a';
    ctx.fillRect(sx - 6, sy - 10, 12, 18);
    ctx.fillStyle = '#fff8dc';
    ctx.fillRect(sx - 2, sy - 5, 4, 8);
  }
  if (!broadcastInside(cam, sheet.x + 48, sheet.y + 118)) paintLotus(ctx, sheet.x + 48, sheet.y + 118, 26);
  ctx.font = `700 18px ${SANS}`;
  ctx.fillStyle = '#fff6d4';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  if (!broadcastInside(cam, sheet.x + 90, sheet.y + 36)) ctx.fillText('CỬU LONG ICE HALL', sheet.x + 16, sheet.y + 36);
}

function broadcastInside(cam, sx, sy) {
  if (!cam.ppmX) return false;
  const origin = cam.toScreen(cam.xStart, 0)[0];
  const x = cam.xStart + (sx - origin) / cam.ppmX;
  const top = cam.toScreen(x, SHEET.sideLine)[1];
  const bot = cam.toScreen(x, -SHEET.sideLine)[1];
  return sy > Math.min(top, bot) + 6 && sy < Math.max(top, bot) - 6;
}

function drawHacks(ctx, cam) {
  for (const side of [-1, 1]) {
    const [sx, sy] = cam.toScreen(SHEET.hackX, side * 0.42);
    ctx.save();
    ctx.translate(sx, sy);
    if (cam.scaleAt) ctx.scale(Math.max(0.55, cam.scaleAt(SHEET.hackX) / 80), Math.max(0.55, cam.scaleAt(SHEET.hackX) / 80));
    ctx.fillStyle = '#140c0a';
    ctx.fillRect(-16, -7, 32, 14);
    ctx.strokeStyle = PALETTE.goldDeep;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-16, -7, 32, 14);
    ctx.restore();
  }
}

function drawBumper(ctx, cam) {
  const top = cam.toScreen(SHEET.backBoard, SHEET.sideLine);
  const bot = cam.toScreen(SHEET.backBoard, -SHEET.sideLine);
  const y = Math.min(top[1], bot[1]);
  ctx.fillStyle = '#2a1210';
  ctx.fillRect(top[0] - 2, y, 9, Math.abs(bot[1] - top[1]));
  ctx.fillStyle = PALETTE.gold;
  ctx.fillRect(top[0] - 2, y, 2, Math.abs(bot[1] - top[1]));
}

export function renderLacquerLanes(ctx, state, cam) {
  const lanes = state.lanes || [];
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < lanes.length; i++) {
    const lane = lanes[i];
    if (!lane.points || lane.points.length < 2) continue;
    ctx.beginPath();
    for (let p = 0; p < lane.points.length; p++) {
      const at = cam.toScreen(lane.points[p].x, lane.points[p].y);
      if (p === 0) ctx.moveTo(at[0], at[1]);
      else ctx.lineTo(at[0], at[1]);
    }
    const heat = lane.heat == null ? 0.8 : lane.heat;
    const wide = cam.mode === 'broadcast' ? 14 : 10;
    ctx.strokeStyle = `rgba(212, 160, 40, ${(0.45 + 0.4 * heat).toFixed(3)})`;
    ctx.lineWidth = wide;
    ctx.stroke();
    ctx.strokeStyle = `rgba(255, 236, 170, ${(0.75 + 0.2 * heat).toFixed(3)})`;
    ctx.lineWidth = Math.max(2, wide * 0.28);
    ctx.stroke();
    for (let p = 0; p < lane.points.length; p++) {
      if ((i * 5 + p * 3) % 2 !== 0) continue;
      const at = cam.toScreen(lane.points[p].x, lane.points[p].y);
      const tw = 1.3 + ((i + p) % 3) * 0.5;
      ctx.fillStyle = `rgba(255, 246, 214, ${(0.45 + 0.4 * heat).toFixed(3)})`;
      ctx.fillRect(at[0] - tw * 0.5, at[1] - tw * 0.5, tw, tw);
    }
  }
  ctx.restore();
}

function drawHistoricWear(ctx, cam) {
  const scars = [
    [29.75, 0.22, 33.4, 0.72, 35.1, 0.35],
    [29.9, -0.18, 32.6, -0.62, 34.6, -0.28],
    [30.4, 0.55, 33.1, 0.15, 35.4, 0.48],
  ];
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(86, 116, 128, 0.22)';
  ctx.lineWidth = 2.4;
  for (let s = 0; s < scars.length; s++) {
    const scar = scars[s];
    ctx.beginPath();
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      const u = 1 - t;
      const x = u * u * scar[0] + 2 * u * t * scar[2] + t * t * scar[4];
      const y = u * u * scar[1] + 2 * u * t * scar[3] + t * t * scar[5];
      const p = cam.toScreen(x, y);
      if (i === 0) ctx.moveTo(p[0], p[1]);
      else ctx.lineTo(p[0], p[1]);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawFgzBand(ctx, state, cam) {
  const front = SHEET.teeX - SHEET.houseR;
  const active = state.stonesThrown < SHEET.fgzRocks && state.phase !== 'summary' && state.phase !== 'over';
  if (active) {
    ctx.fillStyle = 'rgba(37, 99, 235, 0.07)';
    fillWorldRect(ctx, cam, SHEET.hogX, front, -SHEET.sideLine, SHEET.sideLine);
  }
  ctx.save();
  ctx.strokeStyle = active ? 'rgba(216, 168, 78, 0.85)' : 'rgba(216, 168, 78, 0.4)';
  ctx.lineWidth = 1.4;
  ctx.setLineDash([7, 6]);
  strokeWorld(ctx, cam, SHEET.hogX, SHEET.sideLine - 0.08, front, SHEET.sideLine - 0.08);
  strokeWorld(ctx, cam, SHEET.hogX, -SHEET.sideLine + 0.08, front, -SHEET.sideLine + 0.08);
  ctx.setLineDash([]);
  if (cam.mode !== 'broadcast') {
    const mid = cam.toScreen((SHEET.hogX + front) * 0.5, SHEET.sideLine - 0.28);
    ctx.font = `700 16px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = active ? PALETTE.goldBright : 'rgba(244, 212, 130, 0.72)';
    if (labelFits(ctx, cam, 'FREE GUARD ZONE', mid[0], mid[1], 'center')) ctx.fillText('FREE GUARD ZONE', mid[0], mid[1]);
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.restore();
}

function labelFits(ctx, cam, text, x, y, align) {
  const w = ctx.measureText(text).width;
  const left = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  const iceL = Math.min(cam.toScreen(cam.xStart, 0)[0], cam.toScreen(cam.xEnd, 0)[0]) + 6;
  const iceR = Math.max(cam.toScreen(cam.xStart, 0)[0], cam.toScreen(cam.xEnd, 0)[0]) - 6;
  const iceT = Math.min(cam.toScreen(SHEET.teeX, SHEET.sideLine)[1], cam.toScreen(SHEET.teeX, -SHEET.sideLine)[1]) + 2;
  const iceB = Math.max(cam.toScreen(SHEET.teeX, SHEET.sideLine)[1], cam.toScreen(SHEET.teeX, -SHEET.sideLine)[1]) - 2;
  return left >= iceL && left + w <= iceR && y - 16 >= iceT && y <= iceB;
}

function strokeWorld(ctx, cam, x1, y1, x2, y2) {
  const dist = Math.hypot(x2 - x1, y2 - y1);
  const n = Math.max(1, Math.ceil(dist / 0.4));
  ctx.beginPath();
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p = cam.toScreen(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t);
    if (i === 0) ctx.moveTo(p[0], p[1]);
    else ctx.lineTo(p[0], p[1]);
  }
  ctx.stroke();
}

function fillWorldRect(ctx, cam, x0, x1, y0, y1) {
  ctx.beginPath();
  for (let i = 0; i <= 12; i++) {
    const x = x0 + (x1 - x0) * (i / 12);
    const p = cam.toScreen(x, y1);
    if (i === 0) ctx.moveTo(p[0], p[1]);
    else ctx.lineTo(p[0], p[1]);
  }
  for (let i = 12; i >= 0; i--) {
    const x = x0 + (x1 - x0) * (i / 12);
    const p = cam.toScreen(x, y0);
    ctx.lineTo(p[0], p[1]);
  }
  ctx.closePath();
  ctx.fill();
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
