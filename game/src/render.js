/** Sheet, stones, broom frost, the called line, and impact rings. */

import { PALETTE, SHEET, TEAMS, weightLabel } from './config.js';
import { buildPebbledIceCanvas, drawHouseRings, drawLacquerFrame } from './ice-texture.js';
import { predictShotTrajectory } from './physics.js';
import { renderControlPanel, renderEndSummary, renderMeasureOverlay, renderScoreboard } from './hud.js';

const SERIF = '"Palatino Linotype", Palatino, "Times New Roman", serif';
const SANS = '"Segoe UI", Candara, "Trebuchet MS", sans-serif';

export function layoutGame(state) {
  const W = 1280;
  const H = 720;
  const summary = state.phase === 'summary' || state.phase === 'over' || state.shotName === 'summary';
  const top = 112;
  const bot = 90;
  const panel = summary ? 332 : 0;
  const sheet = {
    x: 14,
    y: top + 6,
    w: W - 28 - panel,
    h: H - top - bot - 12,
  };
  const summaryRect = summary
    ? { x: sheet.x + sheet.w + 12, y: sheet.y, w: panel - 18, h: sheet.h }
    : null;
  return { W, H, top, bot, sheet, summaryRect, summary, cam: sheetCamera(sheet) };
}

function sheetCamera(sheet) {
  const nearFrac = 0.17;
  const hogScreen = sheet.x + sheet.w * nearFrac;
  const ppm = Math.min(
    (sheet.w * (1 - nearFrac) - 12) / (SHEET.backBoard - SHEET.hogX),
    (sheet.h * 0.9) / (SHEET.halfWidth * 2),
  );
  const midY = sheet.y + sheet.h * 0.5;
  const x0 = sheet.x + 6;
  return {
    ppm,
    hogScreen,
    toScreen(x, y) {
      let sx;
      if (x <= SHEET.hogX) {
        const t = (x - SHEET.hackX) / (SHEET.hogX - SHEET.hackX);
        sx = x0 + Math.max(0, Math.min(1.08, t)) * (hogScreen - x0);
      } else {
        sx = hogScreen + (x - SHEET.hogX) * ppm;
      }
      return [sx, midY - y * ppm];
    },
    toWorld(sx, sy) {
      let x;
      if (sx <= hogScreen) {
        const span = Math.max(1, hogScreen - x0);
        x = SHEET.hackX + ((sx - x0) / span) * (SHEET.hogX - SHEET.hackX);
      } else {
        x = SHEET.hogX + (sx - hogScreen) / ppm;
      }
      return [x, (midY - sy) / ppm];
    },
  };
}

export function renderFrame(ctx, state) {
  const view = layoutGame(state);
  state.ui = { buttons: [], view, cam: view.cam };
  ctx.clearRect(0, 0, view.W, view.H);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  drawLacquerFrame(ctx, view);
  clipSheet(ctx, view.sheet);
  renderSheet(ctx, state, view);
  renderBrushTrails(ctx, state, view.cam);
  if (state.phase === 'aim' || state.shotName === 'aim') renderAimTrajectory(ctx, state, view.cam);
  renderStones(ctx, state, view.cam);
  renderMeasureOverlay(ctx, state, view);
  renderImpactEffects(ctx, state, view.cam);
  renderBrooms(ctx, state, view.cam);
  drawCallPlaque(ctx, state, view);
  drawVignette(ctx, view.sheet);
  ctx.restore();
  renderScoreboard(ctx, state, view);
  renderControlPanel(ctx, state, view);
  if (view.summaryRect) renderEndSummary(ctx, state, view);
}

function clipSheet(ctx, sheet) {
  ctx.save();
  roundPath(ctx, sheet.x, sheet.y, sheet.w, sheet.h, 8);
  ctx.clip();
}

export function renderSheet(ctx, state, view) {
  const { sheet, cam } = view;
  const ice = buildPebbledIceCanvas(Math.round(sheet.w), Math.round(sheet.h), state.seed || 1);
  ctx.drawImage(ice, sheet.x, sheet.y, sheet.w, sheet.h);
  if (state.stonesThrown < SHEET.fgzRocks && state.phase !== 'summary' && state.phase !== 'over') {
    ctx.fillStyle = 'rgba(216, 168, 78, 0.09)';
    fillWorldRect(ctx, cam, SHEET.hogX, SHEET.teeX - SHEET.houseR, -SHEET.sideLine, SHEET.sideLine);
  }
  drawLines(ctx, cam);
  drawHouseRings(ctx, cam);
  drawHacks(ctx, cam);
  drawBumper(ctx, cam);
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
  ctx.strokeStyle = 'rgba(28, 58, 68, 0.45)';
  ctx.lineWidth = 1.5;
  strokeWorld(ctx, cam, SHEET.nearHogX, -SHEET.sideLine, SHEET.nearHogX, SHEET.sideLine);
  ctx.strokeStyle = PALETTE.vermilion;
  ctx.lineWidth = 3;
  strokeWorld(ctx, cam, SHEET.hogX, -SHEET.sideLine, SHEET.hogX, SHEET.sideLine);
  const hog = cam.toScreen(SHEET.hogX, -SHEET.sideLine);
  ctx.font = `700 14px ${SANS}`;
  ctx.fillStyle = PALETTE.vermilion;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillText('HOG', hog[0] + 8, hog[1] - 4);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

function drawHacks(ctx, cam) {
  for (const side of [-1, 1]) {
    const [sx, sy] = cam.toScreen(SHEET.hackX, side * 0.42);
    ctx.save();
    ctx.translate(sx, sy);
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

export function renderBrushTrails(ctx, state, cam) {
  const trails = state.trails || [];
  for (let t = 0; t < trails.length; t++) {
    const trail = trails[t];
    if (!trail.points || trail.points.length < 2) continue;
    const alpha = trail.fresh === false ? 0.72 : 1;
    traceTrail(ctx, cam, trail.points);
    ctx.strokeStyle = `rgba(42, 86, 104, ${0.62 * alpha})`;
    ctx.lineWidth = 22;
    ctx.stroke();
    traceTrail(ctx, cam, trail.points);
    ctx.strokeStyle = `rgba(232, 250, 255, ${0.96 * alpha})`;
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.92 * alpha})`;
    ctx.lineWidth = 2.5;
    for (let i = 3; i < trail.points.length; i += 3) {
      const a = cam.toScreen(trail.points[i - 1].x, trail.points[i - 1].y);
      const b = cam.toScreen(trail.points[i].x, trail.points[i].y);
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]) + Math.PI / 2;
      const len = trail.fresh === false ? 11 : 16;
      ctx.beginPath();
      ctx.moveTo(b[0] - Math.cos(ang) * len, b[1] - Math.sin(ang) * len);
      ctx.lineTo(b[0] + Math.cos(ang) * len, b[1] + Math.sin(ang) * len);
      ctx.stroke();
    }
  }
}

export function renderAimTrajectory(ctx, state, cam) {
  const spin = state.spin || 1;
  const points = predictShotTrajectory({
    x: SHEET.hackX,
    y: 0,
    aimY: state.aimY || 0,
    weight: state.weight,
    spin,
    sweep: 0,
  });
  if (points.length < 2) return;
  traceTrail(ctx, cam, points);
  ctx.strokeStyle = 'rgba(216, 168, 78, 0.4)';
  ctx.lineWidth = 16;
  ctx.stroke();
  traceTrail(ctx, cam, points);
  ctx.strokeStyle = PALETTE.goldBright;
  ctx.lineWidth = 4;
  ctx.stroke();
  traceTrail(ctx, cam, points);
  ctx.setLineDash([2, 11]);
  ctx.strokeStyle = '#fff6d2';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.setLineDash([]);
  const last = points[points.length - 1];
  const [gx, gy] = cam.toScreen(last.x, last.y);
  const ghostR = SHEET.stoneR * cam.ppm;
  ctx.beginPath();
  ctx.arc(gx, gy, ghostR + 5, 0, Math.PI * 2);
  ctx.strokeStyle = PALETTE.goldBright;
  ctx.lineWidth = 2;
  ctx.stroke();
  drawStone(ctx, gx, gy, ghostR, {
    team: state.thrower || 'hong',
    spin,
    handle: spin > 0 ? -0.7 : 0.7,
  }, 0.5);
  drawCurlArrow(ctx, gx, gy, ghostR, spin);
  const [hx, hy] = cam.toScreen(SHEET.hackX, 0);
  drawStone(ctx, hx, hy, ghostR, {
    team: state.thrower || 'hong',
    spin,
    handle: spin > 0 ? -0.9 : 0.9,
  }, 1);
  const tag = cam.toScreen(points[Math.min(points.length - 1, 8)].x, points[Math.min(points.length - 1, 8)].y);
  plateText(ctx, tag[0] + 12, tag[1] - 28, `${weightLabel(state.weight).toUpperCase()} · ${spin > 0 ? 'IN-TURN' : 'OUT-TURN'}`, PALETTE.goldBright);
}

export function renderStones(ctx, state, cam) {
  const list = [];
  for (let i = 0; i < state.stones.length; i++) if (state.stones[i].alive) list.push(state.stones[i]);
  list.sort((a, b) => (a.moving === b.moving ? a.y - b.y : a.moving ? 1 : -1));
  for (let i = 0; i < list.length; i++) {
    const stone = list[i];
    const [sx, sy] = cam.toScreen(stone.x, stone.y);
    drawStone(ctx, sx, sy, stone.r * cam.ppm, stone, 1);
  }
}

export function renderBrooms(ctx, state, cam) {
  const stone = state.delivery;
  if (!state.sweeping || !stone || !stone.alive) return;
  const phase = state.broomPhase || 0;
  const ahead = 0.62;
  const [ax, ay] = cam.toScreen(stone.x + ahead, stone.y);
  const wobble = Math.sin(phase) * 14;
  drawBroom(ctx, ax - 8 + wobble, ay - 26, -0.55 + Math.sin(phase) * 0.55);
  drawBroom(ctx, ax + 6 - wobble, ay + 24, 0.45 + Math.cos(phase) * 0.5);
}

function drawBroom(ctx, x, y, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(1.35, 1.35);
  ctx.strokeStyle = '#5c341c';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-6, 0);
  ctx.lineTo(34, 0);
  ctx.stroke();
  ctx.strokeStyle = PALETTE.goldDeep;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-6, 0);
  ctx.lineTo(28, 0);
  ctx.stroke();
  ctx.fillStyle = '#3a2416';
  ctx.fillRect(24, -11, 18, 22);
  ctx.strokeStyle = PALETTE.goldBright;
  ctx.lineWidth = 2;
  ctx.strokeRect(24, -11, 18, 22);
  ctx.strokeStyle = '#f7fbff';
  ctx.lineWidth = 2;
  for (let i = 0; i < 7; i++) {
    const yy = -10 + i * 3.3;
    ctx.beginPath();
    ctx.moveTo(40, yy);
    ctx.lineTo(56, yy + (i - 3) * 0.4);
    ctx.stroke();
  }
  ctx.restore();
}

export function renderImpactEffects(ctx, state, cam) {
  const impacts = state.impacts || [];
  for (let i = 0; i < impacts.length; i++) {
    const impact = impacts[i];
    const [sx, sy] = cam.toScreen(impact.x, impact.y);
    const alpha = Math.max(0, 1 - impact.age / impact.life);
    const radius = Math.max(26, cam.ppm * (0.32 + impact.age * 2.5));
    ctx.beginPath();
    ctx.arc(sx, sy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(244, 212, 130, ${0.95 * alpha})`;
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(sx, sy, radius * 0.62, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(247, 252, 255, ${0.9 * alpha})`;
    ctx.lineWidth = 3;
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
    const rad = Math.max(1.6, p.r * cam.ppm);
    ctx.beginPath();
    ctx.arc(sx, sy, rad, 0, Math.PI * 2);
    if (p.kind === 'shard') ctx.fillStyle = hexAlpha(p.tint || '#f4d482', alpha);
    else ctx.fillStyle = `rgba(255, 255, 255, ${0.92 * alpha})`;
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

function drawStone(ctx, sx, sy, r, stone, alpha) {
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
  ctx.beginPath();
  ctx.arc(sx, sy, r * 0.9, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = Math.max(1.5, r * 0.06);
  ctx.stroke();
  if (team === 'hong') {
    const top = ctx.createRadialGradient(sx - r * 0.22, sy - r * 0.28, r * 0.08, sx, sy, r * 0.74);
    top.addColorStop(0, '#ff7a62');
    top.addColorStop(0.55, PALETTE.cinnabar);
    top.addColorStop(1, '#7a140e');
    ctx.beginPath();
    ctx.arc(sx, sy, r * 0.7, 0, Math.PI * 2);
    ctx.fillStyle = top;
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(sx, sy, r * 0.7, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.jadeBright;
    ctx.fill();
    const ivory = ctx.createRadialGradient(sx - r * 0.12, sy - r * 0.16, r * 0.04, sx, sy, r * 0.46);
    ivory.addColorStop(0, '#fffaf0');
    ivory.addColorStop(1, TEAMS.bach.ivory);
    ctx.beginPath();
    ctx.arc(sx, sy, r * 0.4, 0, Math.PI * 2);
    ctx.fillStyle = ivory;
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(sx, sy, r * 0.7, 0, Math.PI * 2);
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = Math.max(1.6, r * 0.07);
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
  ctx.restore();
}

function drawCurlArrow(ctx, x, y, r, spin) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = PALETTE.goldBright;
  ctx.fillStyle = PALETTE.goldBright;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  if (spin >= 0) {
    ctx.arc(0, 0, r + 14, -Math.PI * 0.15, -Math.PI * 0.72, true);
  } else {
    ctx.arc(0, 0, r + 14, Math.PI + Math.PI * 0.15, Math.PI + Math.PI * 0.72, false);
  }
  ctx.stroke();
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

function drawCallPlaque(ctx, state, view) {
  const sheet = view.sheet;
  const x = sheet.x + 12;
  const y = sheet.y + 12;
  roundPath(ctx, x, y, 196, 52, 8);
  ctx.fillStyle = 'rgba(13, 7, 6, 0.82)';
  ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  const team = TEAMS[state.thrower] || TEAMS.hong;
  let title = team.name;
  let sub = `${weightLabel(state.weight)} · ${state.spin > 0 ? 'In-turn' : 'Out-turn'}`;
  if (state.phase === 'slide' && state.sweeping) {
    title = 'SWEEPING';
    sub = 'Hold the line';
  } else if (state.phase === 'slide' && state.impacts && state.impacts.length) {
    title = 'TAKEOUT';
    sub = weightLabel(state.weight);
  } else if (state.phase === 'slide') {
    title = 'RUNNING';
    sub = weightLabel(state.weight);
  } else if (state.phase === 'summary' || state.phase === 'over') {
    title = 'MEASURE';
    sub = 'Button count';
  }
  ctx.font = `700 16px ${SERIF}`;
  ctx.fillStyle = PALETTE.goldBright;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(title, x + 12, y + 22);
  ctx.font = `600 13px ${SANS}`;
  ctx.fillStyle = '#f4ece0';
  ctx.fillText(sub, x + 12, y + 40);
}

function drawVignette(ctx, sheet) {
  const cx = sheet.x + sheet.w * 0.55;
  const cy = sheet.y + sheet.h * 0.5;
  const g = ctx.createRadialGradient(cx, cy, sheet.h * 0.2, cx, cy, sheet.w * 0.62);
  g.addColorStop(0, 'rgba(90, 40, 24, 0)');
  g.addColorStop(1, 'rgba(48, 16, 10, 0.2)');
  ctx.fillStyle = g;
  ctx.fillRect(sheet.x, sheet.y, sheet.w, sheet.h);
}

function plateText(ctx, x, y, text, color) {
  ctx.font = `700 14px ${SANS}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + 14;
  roundPath(ctx, x, y - 11, w, 22, 6);
  ctx.fillStyle = 'rgba(13, 7, 6, 0.8)';
  ctx.fill();
  ctx.strokeStyle = PALETTE.goldDeep;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fillText(text, x + 7, y);
  ctx.textBaseline = 'alphabetic';
}

function traceTrail(ctx, cam, points) {
  ctx.beginPath();
  for (let i = 0; i < points.length; i++) {
    const p = cam.toScreen(points[i].x, points[i].y);
    if (i === 0) ctx.moveTo(p[0], p[1]);
    else ctx.lineTo(p[0], p[1]);
  }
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

function hexAlpha(hex, alpha) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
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
