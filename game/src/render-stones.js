/** Stones, sweepers, the frost ribbon, impact shockwaves, and velocity streaks. */

import { PALETTE, SHEET } from './config.js';

export function renderBrushTrails(ctx, state, cam) {
  const trails = state.trails || [];
  for (let t = 0; t < trails.length; t++) {
    const trail = trails[t];
    if (!trail.points || trail.points.length < 2) continue;
    if (state.shotName === 'sweep' && trail === state.activeTrail) continue;
    const alpha = trail.fresh === false ? 0.8 : 1;
    const attached = trail === state.activeTrail && !!(state.delivery && state.delivery.alive);
    paintFrostRibbon(ctx, trailScreenPoints(trail, state, cam), alpha, attached);
  }
}

export function renderStones(ctx, state, cam) {
  const list = [];
  for (let i = 0; i < state.stones.length; i++) if (state.stones[i].alive) list.push(state.stones[i]);
  list.sort((a, b) => (a.moving === b.moving ? a.y - b.y : a.moving ? 1 : -1));
  for (let i = 0; i < list.length; i++) {
    const stone = list[i];
    const [sx, sy] = cam.toScreen(stone.x, stone.y);
    const ppm = cam.scaleAt ? cam.scaleAt(stone.x) : cam.ppm;
    drawStone(ctx, sx, sy, stone.r * ppm * SHEET.stoneScale, stone, 1);
  }
}

export function renderBrooms(ctx, state, cam) {
  const stone = state.delivery;
  if (!state.sweeping || !stone || !stone.alive) return;
  const phase = state.broomPhase || 0;
  const speed = Math.hypot(stone.vx, stone.vy) || 1;
  const fx = stone.vx / speed;
  const fy = stone.vy / speed;
  const px = -fy;
  const py = fx;
  const sway = Math.sin(phase) * 0.05;
  const side = 0.92;
  const upper = cam.toScreen(stone.x + fx * 0.1 + px * (side + sway), stone.y + fy * 0.1 + py * (side + sway));
  const lower = cam.toScreen(stone.x + fx * 0.08 - px * (side - sway), stone.y + fy * 0.08 - py * (side - sway));
  const ppm = cam.scaleAt ? cam.scaleAt(stone.x) : cam.ppm;
  const fig = Math.max(1.35, Math.min(1.9, ppm / 68));
  drawSweeper(ctx, upper[0], upper[1], 0.72, phase, fig);
  drawSweeper(ctx, lower[0], lower[1], -0.72, phase + 1.7, fig);
}

function drawSweeper(ctx, x, y, lean, phase, fig) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(lean);
  ctx.scale(fig || 1.5, fig || 1.5);
  const reach = Math.sin(phase) * 5;
  ctx.fillStyle = 'rgba(18, 12, 10, 0.32)';
  ctx.beginPath();
  ctx.ellipse(8, 10, 20, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#2a0c09';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-2, 4);
  ctx.lineTo(-18, 9);
  ctx.moveTo(-1, -3);
  ctx.lineTo(-16, -8);
  ctx.stroke();
  ctx.fillStyle = PALETTE.cinnabar;
  ctx.beginPath();
  ctx.ellipse(2, 0, 13, 8.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.goldBright;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-7, 3);
  ctx.lineTo(9, -2);
  ctx.stroke();
  ctx.fillStyle = '#f4d2b0';
  ctx.beginPath();
  ctx.arc(13, -1, 5.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1a100c';
  ctx.beginPath();
  ctx.arc(13.4, -2.6, 4.4, Math.PI * 1.02, Math.PI * 1.95);
  ctx.fill();
  ctx.strokeStyle = '#f4d2b0';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(6, -5);
  ctx.lineTo(22 + reach, -12);
  ctx.moveTo(6, 5);
  ctx.lineTo(22 + reach, 7);
  ctx.stroke();
  ctx.strokeStyle = '#5c341c';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(18 + reach, -2);
  ctx.lineTo(38 + reach, -1);
  ctx.stroke();
  ctx.strokeStyle = PALETTE.goldBright;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = 'rgba(247, 251, 255, 0.55)';
  ctx.beginPath();
  ctx.ellipse(44 + reach, -1, 11, 6, -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f7fbff';
  ctx.lineWidth = 1.35;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(36 + reach, -8 + i * 2.6);
    ctx.lineTo(48 + reach, -9 + i * 2.8);
    ctx.stroke();
  }
  ctx.restore();
}

function trailScreenPoints(trail, state, cam) {
  const stone = state.delivery;
  const attach = trail === state.activeTrail && stone && stone.alive;
  const world = [];
  for (let i = 0; i < trail.points.length; i++) {
    const point = trail.points[i];
    if (attach) {
      const dx = point.x - stone.x;
      const dy = point.y - stone.y;
      if (dx * dx + dy * dy < stone.r * stone.r * 0.85) continue;
    }
    world.push(point);
  }
  if (attach) {
    const speed = Math.hypot(stone.vx, stone.vy) || 1;
    world.push({
      x: stone.x - (stone.vx / speed) * stone.r * 0.36,
      y: stone.y - (stone.vy / speed) * stone.r * 0.36,
    });
  }
  if (world.length < 2) return [];
  return smoothAimArc(world, cam);
}

export function renderImpactEffects(ctx, state, cam) {
  const impacts = state.impacts || [];
  for (let i = 0; i < impacts.length; i++) {
    const impact = impacts[i];
    const [sx, sy] = cam.toScreen(impact.x, impact.y);
    const alpha = Math.max(0, 1 - impact.age / impact.life);
    const radius = Math.max(26, cam.ppm * (0.32 + impact.age * 2.5));
    ctx.beginPath();
    ctx.arc(sx, sy, radius * 1.28, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(200, 32, 32, ${(0.95 * alpha).toFixed(3)})`;
    ctx.lineWidth = 10;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(sx, sy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(244, 212, 130, ${0.98 * alpha})`;
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(sx, sy, radius * 0.62, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(247, 252, 255, ${0.95 * alpha})`;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(sx, sy, 10, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 248, 230, ${0.85 * alpha})`;
    ctx.fill();
  }
  const particles = state.particles || [];
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    const alpha = Math.max(0, 1 - p.age / p.life);
    if (alpha <= 0) continue;
    const [sx, sy] = cam.toScreen(p.x, p.y);
    const rad = p.kind === 'shard'
      ? Math.max(1.8, p.r * cam.ppm)
      : Math.max(0.75, p.r * cam.ppm * 0.42);
    ctx.beginPath();
    ctx.arc(sx, sy, rad, 0, Math.PI * 2);
    if (p.kind === 'shard') ctx.fillStyle = hexAlpha(p.tint || '#f4d482', alpha);
    else ctx.fillStyle = `rgba(255, 255, 255, ${0.8 * alpha})`;
    ctx.fill();
  }
  for (let i = 0; i < impacts.length; i++) {
    const impact = impacts[i];
    const [sx, sy] = cam.toScreen(impact.x, impact.y);
    const alpha = Math.max(0, 1 - impact.age / impact.life);
    const dx = impact.bx * cam.ppm * 0.55;
    const dy = -impact.by * cam.ppm * 0.55;
    if (Math.hypot(dx, dy) > 8) drawArrow(ctx, sx, sy, sx + dx, sy + dy, `rgba(244, 212, 130, ${Math.max(0.85, alpha)})`);
  }
}

export function drawStone(ctx, sx, sy, r, stone, alpha) {
  const team = stone.team === 'bach' ? 'bach' : 'hong';
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.ellipse(sx + r * 0.16, sy + r * 0.34, r * 1.02, r * 0.62, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(18, 28, 34, 0.38)';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(sx - r * 0.05, sy + r * 0.08, r * 0.85, r * 0.28, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.fill();
  const body = ctx.createRadialGradient(sx - r * 0.35, sy - r * 0.4, r * 0.15, sx, sy, r);
  body.addColorStop(0, '#8b9096');
  body.addColorStop(0.55, '#3c4146');
  body.addColorStop(1, '#15171a');
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.fillStyle = body;
  ctx.fill();
  ctx.strokeStyle = '#07080a';
  ctx.lineWidth = Math.max(4, r * 0.22);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(sx, sy, r * 0.9, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = Math.max(1.5, r * 0.06);
  ctx.stroke();
  if (team === 'hong') {
    const top = ctx.createRadialGradient(sx - r * 0.22, sy - r * 0.28, r * 0.08, sx, sy, r * 0.74);
    top.addColorStop(0, '#ff6a45');
    top.addColorStop(0.45, '#e23a22');
    top.addColorStop(1, '#8d140e');
    ctx.beginPath();
    ctx.arc(sx, sy, r * 0.72, 0, Math.PI * 2);
    ctx.fillStyle = top;
    ctx.fill();
    ctx.strokeStyle = '#fff1c9';
    ctx.lineWidth = Math.max(1.4, r * 0.045);
    ctx.beginPath();
    ctx.moveTo(sx - r * 0.22, sy + r * 0.08);
    ctx.lineTo(sx, sy - r * 0.22);
    ctx.lineTo(sx + r * 0.22, sy + r * 0.08);
    ctx.stroke();
  } else {
    const jade = ctx.createRadialGradient(sx - r * 0.2, sy - r * 0.24, r * 0.06, sx, sy, r * 0.74);
    jade.addColorStop(0, '#e9fffb');
    jade.addColorStop(0.38, '#2ad4c0');
    jade.addColorStop(1, '#075e56');
    ctx.beginPath();
    ctx.arc(sx, sy, r * 0.72, 0, Math.PI * 2);
    ctx.fillStyle = jade;
    ctx.fill();
    const ivory = ctx.createRadialGradient(sx - r * 0.1, sy - r * 0.14, r * 0.02, sx, sy, r * 0.4);
    ivory.addColorStop(0, '#f7fbff');
    ivory.addColorStop(1, '#8ec8ea');
    ctx.beginPath();
    ctx.arc(sx, sy, r * 0.34, 0, Math.PI * 2);
    ctx.fillStyle = ivory;
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(sx, sy, r * 0.72, 0, Math.PI * 2);
  ctx.strokeStyle = team === 'bach' ? '#f5c542' : PALETTE.goldBright;
  ctx.lineWidth = Math.max(2.8, r * 0.11);
  ctx.stroke();
  ctx.save();
  ctx.beginPath();
  ctx.arc(sx, sy, r * 0.9, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.62)';
  ctx.beginPath();
  ctx.ellipse(sx - r * 0.28, sy - r * 0.36, r * 0.3, r * 0.15, -0.65, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(stone.handle || 0);
  ctx.fillStyle = PALETTE.goldDeep;
  ctx.fillRect(-r * 0.09, -r * 0.7, r * 0.18, r * 1.4);
  ctx.fillStyle = PALETTE.goldBright;
  ctx.fillRect(-r * 0.06, -r * 0.66, r * 0.08, r * 1.32);
  ctx.beginPath();
  ctx.arc(0, -r * 0.68, r * 0.16, 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.gold;
  ctx.fill();
  ctx.beginPath();
  const dir = (stone.spin || 1) >= 0 ? 1 : -1;
  ctx.moveTo(dir * r * 0.18, -r * 0.18);
  ctx.lineTo(dir * r * 0.48, 0);
  ctx.lineTo(dir * r * 0.18, r * 0.18);
  ctx.fillStyle = PALETTE.goldBright;
  ctx.fill();
  ctx.restore();
  if (stone.moving) drawSpinTicks(ctx, sx, sy, r, stone.spin || 1);
  ctx.restore();
}

function drawSpinTicks(ctx, sx, sy, r, spin) {
  const dir = spin >= 0 ? 1 : -1;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.strokeStyle = 'rgba(255, 244, 210, 0.95)';
  ctx.lineWidth = Math.max(1.8, r * 0.05);
  const a0 = dir > 0 ? -0.35 : Math.PI + 0.35;
  const a1 = dir > 0 ? -2.15 : Math.PI + 2.15;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.12, a0, a1, dir < 0);
  ctx.stroke();
  for (let k = 0; k < 3; k++) {
    const a = a0 + ((a1 - a0) * k) / 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 1.02, Math.sin(a) * r * 1.02);
    ctx.lineTo(Math.cos(a) * r * 1.24, Math.sin(a) * r * 1.24);
    ctx.stroke();
  }
  ctx.restore();
}

function drawArrow(ctx, x1, y1, x2, y2, color) {
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 86) {
    x2 = x1 + Math.cos(ang) * 86;
    y2 = y1 + Math.sin(ang) * 86;
  }
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(20, 10, 6, 0.9)';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - Math.cos(ang - 0.45) * 16, y2 - Math.sin(ang - 0.45) * 16);
  ctx.lineTo(x2 - Math.cos(ang + 0.45) * 16, y2 - Math.sin(ang + 0.45) * 16);
  ctx.closePath();
  ctx.fill();
}

export function renderVelocityStreaks(ctx, state, cam) {
  if (state.shotName !== 'takeout') return;
  const stones = state.stones || [];
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < stones.length; i++) {
    const stone = stones[i];
    if (!stone.alive || stone === state.delivery) continue;
    const speed = Math.hypot(stone.vx, stone.vy);
    if (speed < 0.45) continue;
    const reach = 0.55;
    const [x1, y1] = cam.toScreen(stone.x, stone.y);
    const [x0, y0] = cam.toScreen(stone.x - (stone.vx / speed) * reach, stone.y - (stone.vy / speed) * reach);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.strokeStyle = stone.team === 'bach' ? 'rgba(16, 185, 129, 0.95)' : 'rgba(226, 58, 34, 0.95)';
    ctx.lineWidth = 12;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 248, 220, 0.98)';
    ctx.lineWidth = 3.4;
    ctx.stroke();
  }
  ctx.restore();
}

export function traceScreen(ctx, pts) {
  ctx.beginPath();
  if (!pts.length) return;
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
}

export function smoothAimArc(worldPoints, cam) {
  const pts = [];
  for (let i = 0; i < worldPoints.length; i++) pts.push(cam.toScreen(worldPoints[i].x, worldPoints[i].y));
  if (pts.length < 4) return pts;
  const hog = cam.hogScreen;
  const band = 88;
  let i0 = 0;
  let i1 = pts.length - 1;
  for (let i = 0; i < pts.length; i++) {
    if (pts[i][0] < hog - band) i0 = i;
    if (pts[i][0] <= hog + band) i1 = i;
  }
  if (i1 <= i0 + 1) return pts;
  const prev = pts[Math.max(0, i0 - 8)];
  const next = pts[Math.min(pts.length - 1, i1 + 8)];
  const p0 = pts[i0];
  const p1 = pts[i1];
  const chord = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1;
  let t0x = p0[0] - prev[0];
  let t0y = p0[1] - prev[1];
  let t1x = next[0] - p1[0];
  let t1y = next[1] - p1[1];
  const l0 = Math.hypot(t0x, t0y) || 1;
  const l1 = Math.hypot(t1x, t1y) || 1;
  const mag = chord * 0.88;
  t0x = (t0x / l0) * mag;
  t0y = (t0y / l0) * mag;
  t1x = (t1x / l1) * mag;
  t1y = (t1y / l1) * mag;
  const steps = Math.max(20, i1 - i0);
  const out = pts.slice(0, i0);
  for (let s = 0; s <= steps; s++) {
    const u = s / steps;
    const u2 = u * u;
    const u3 = u2 * u;
    const h00 = 2 * u3 - 3 * u2 + 1;
    const h10 = u3 - 2 * u2 + u;
    const h01 = -2 * u3 + 3 * u2;
    const h11 = u3 - u2;
    out.push([
      h00 * p0[0] + h10 * t0x + h01 * p1[0] + h11 * t1x,
      h00 * p0[1] + h10 * t0y + h01 * p1[1] + h11 * t1y,
    ]);
  }
  for (let i = i1 + 1; i < pts.length; i++) out.push(pts[i]);
  return out;
}

function decimateScreen(pts, minStep) {
  if (pts.length < 2) return pts;
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const prev = out[out.length - 1];
    const dx = pts[i][0] - prev[0];
    const dy = pts[i][1] - prev[1];
    if (dx * dx + dy * dy >= minStep * minStep) out.push(pts[i]);
  }
  const last = pts[pts.length - 1];
  const tail = out[out.length - 1];
  if (tail[0] !== last[0] || tail[1] !== last[1]) out.push(last);
  return out;
}

function screenFrame(pts, i) {
  const a = pts[Math.max(0, i - 1)];
  const b = pts[Math.min(pts.length - 1, i + 1)];
  let dx = b[0] - a[0];
  let dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  if (len < 1e-4) return [1, 0, 0, 1];
  dx /= len;
  dy /= len;
  return [dx, dy, -dy, dx];
}

function ribbonProfile(i, n, attached) {
  const u = n <= 1 ? 1 : i / (n - 1);
  if (!attached) return Math.sin(Math.PI * u);
  if (u >= 0.76) return 1;
  return Math.pow(u / 0.76, 0.62);
}

function fillTaperedRibbon(ctx, pts, width, color, shift, attached) {
  const n = pts.length;
  if (n < 2) return;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const frame = screenFrame(pts, i);
    const pinch = ribbonProfile(i, n, attached);
    const half = width * 0.5 * (attached ? 0.16 + 0.84 * pinch : 0.3 + 0.7 * pinch);
    const slide = (shift || 0) * (attached ? Math.min(pinch, 0.85) : pinch);
    const x = pts[i][0] + frame[2] * (slide + half);
    const y = pts[i][1] + frame[3] * (slide + half);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  for (let i = n - 1; i >= 0; i--) {
    const frame = screenFrame(pts, i);
    const pinch = ribbonProfile(i, n, attached);
    const half = width * 0.5 * (attached ? 0.16 + 0.84 * pinch : 0.3 + 0.7 * pinch);
    const slide = (shift || 0) * (attached ? Math.min(pinch, 0.85) : pinch);
    ctx.lineTo(pts[i][0] + frame[2] * (slide - half), pts[i][1] + frame[3] * (slide - half));
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

export function paintFrostRibbon(ctx, raw, alpha, attached, scale) {
  const pts = decimateScreen(raw, 3.4);
  if (pts.length < 2) return;
  const k = scale || 1;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const outer = (attached ? 62 : 46) * k;
  fillTaperedRibbon(ctx, pts, outer, attached ? 'rgba(70, 190, 210, 0.66)' : 'rgba(70, 200, 220, 0.62)', 3, attached);
  fillTaperedRibbon(ctx, pts, (attached ? 36 : 28) * k, 'rgba(186, 236, 244, 0.78)', 0, attached);
  fillTaperedRibbon(ctx, pts, (attached ? 16 : 14) * k, 'rgba(236, 248, 252, 0.9)', 0, attached);
  fillTaperedRibbon(ctx, pts, (attached ? 7 : 5.5) * k, 'rgba(255, 255, 255, 0.96)', 0, attached);
  const n = pts.length;
  const lastStroke = attached ? n - 1 : n - 2;
  for (let i = 2; i < lastStroke; i += 2) {
    const frame = screenFrame(pts, i);
    const pinch = ribbonProfile(i, n, attached);
    if (pinch < 0.18) continue;
    const tilt = 0.62 + ((i * 3) % 4) * 0.06;
    const c = Math.cos(tilt);
    const s = Math.sin(tilt);
    const dx = frame[0] * c - frame[1] * s;
    const dy = frame[0] * s + frame[1] * c;
    const side = (((i * 13) % 11) - 5) * (attached ? 1.35 : 1.05);
    const ox = pts[i][0] + frame[2] * side;
    const oy = pts[i][1] + frame[3] * side;
    const len = (attached ? 13 : 9) + (i % 4) * 1.8;
    ctx.beginPath();
    ctx.moveTo(ox - dx * len * 0.72, oy - dy * len * 0.72);
    ctx.lineTo(ox + dx * len * 0.32, oy + dy * len * 0.32);
    ctx.strokeStyle = `rgba(36, 72, 88, ${(0.5 * pinch).toFixed(3)})`;
    ctx.lineWidth = attached ? 1.7 : 1.15;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(ox - dx * len * 0.42 + frame[2], oy - dy * len * 0.42 + frame[3]);
    ctx.lineTo(ox + dx * len * 0.22 + frame[2], oy + dy * len * 0.22 + frame[3]);
    ctx.strokeStyle = `rgba(255, 255, 255, ${(0.72 * pinch).toFixed(3)})`;
    ctx.lineWidth = attached ? 1.25 : 1.05;
    ctx.stroke();
  }
  for (let i = 3; i < n - 1; i += attached ? 3 : 4) {
    const frame = screenFrame(pts, i);
    const pinch = ribbonProfile(i, n, attached);
    const along = ((i * 5) % 7) - 3;
    const across = ((i * 13) % 15) - 7;
    const x = pts[i][0] + frame[0] * along * 0.8 + frame[2] * across * (attached ? 1.15 : 1);
    const y = pts[i][1] + frame[1] * along * 0.8 + frame[3] * across * (attached ? 1.15 : 1);
    ctx.beginPath();
    ctx.arc(x, y, attached ? 1.15 + (i % 3) * 0.55 : 0.55 + (i % 3) * 0.28, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 255, 255, ${(0.5 + 0.45 * pinch).toFixed(3)})`;
    ctx.fill();
  }
  ctx.restore();
}

function hexAlpha(hex, alpha) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
