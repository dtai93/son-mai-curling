/** Sheet, stones, broom frost, the called line, and impact rings. */

import { PALETTE, SHEET, TEAMS, weightLabel } from './config.js';
import { buildPebbledIceCanvas, drawHouseRings, drawLacquerFrame, drawRinkBoards } from './ice-texture.js';
import { measureIceTelemetry, predictShotTrajectory } from './physics.js';
import { shotRock } from './rules.js';
import { renderControlPanel, renderEndSummary, renderForecastPanel, renderMatchFinal, renderMeasureOverlay, renderScoreboard } from './hud.js';

const SERIF = '"Palatino Linotype", Palatino, "Times New Roman", serif';
const SANS = '"Segoe UI", Candara, "Trebuchet MS", sans-serif';

export function layoutGame(state) {
  const W = 1280;
  const H = 720;
  const summary = state.phase === 'summary' || state.phase === 'over' || state.shotName === 'summary';
  const top = 118;
  const bot = 74;
  const panel = 258;
  const sheet = {
    x: 10,
    y: top + 4,
    w: W - 20 - panel - 8,
    h: H - top - bot - 8,
  };
  const sideRect = { x: sheet.x + sheet.w + 8, y: sheet.y, w: panel - 4, h: sheet.h };
  const mode = cameraMode(state);
  return {
    W,
    H,
    top,
    bot,
    sheet,
    sideRect,
    summaryRect: summary ? sideRect : null,
    summary,
    cam: sheetCamera(sheet, mode),
  };
}

function cameraMode(state) {
  if (!state) return 'play';
  if (state.shotName === 'takeout') return 'house';
  if (state.shotName === 'summary' || state.matchFinal) return 'house';
  if (state.shotName === 'aim') return 'full';
  if (state.shotName === 'sweep') return 'play';
  if (state.phase === 'aim') return 'full';
  if (state.phase === 'summary' || state.phase === 'over') return 'house';
  return 'play';
}

function sheetCamera(sheet, mode) {
  let xStart = SHEET.hogX - 0.45;
  let xEnd = SHEET.backBoard + 0.2;
  if (mode === 'full') {
    xStart = SHEET.hackX - 0.85;
    xEnd = SHEET.backBoard + 0.45;
  } else if (mode === 'house') {
    xStart = SHEET.teeX - 3.05;
    xEnd = SHEET.teeX + 2.45;
  }
  const span = Math.max(1, xEnd - xStart);
  const ppm = Math.min((sheet.w - 16) / span, (sheet.h - 16) / (SHEET.halfWidth * 2));
  const used = span * ppm;
  const x0 = sheet.x + (sheet.w - used) / 2;
  const midY = sheet.y + sheet.h * 0.5;
  return {
    ppm,
    mode,
    xStart,
    xEnd,
    hogScreen: x0 + (SHEET.hogX - xStart) * ppm,
    toScreen(x, y) {
      return [x0 + (x - xStart) * ppm, midY - y * ppm];
    },
    toWorld(sx, sy) {
      return [xStart + (sx - x0) / ppm, (midY - sy) / ppm];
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
  renderLacquerLanes(ctx, state, view.cam);
  renderSplitPaths(ctx, state, view.cam);
  renderBrushTrails(ctx, state, view.cam);
  if (state.phase === 'aim' || state.shotName === 'aim') renderAimTrajectory(ctx, state, view.cam);
  renderVelocityStreaks(ctx, state, view.cam);
  renderStones(ctx, state, view.cam);
  renderShotRing(ctx, state, view);
  renderMeasureOverlay(ctx, state, view);
  renderImpactEffects(ctx, state, view.cam);
  renderBrooms(ctx, state, view.cam);
  drawSpeedPill(ctx, state, view.cam);
  drawIceBanners(ctx, state, view);
  drawCallPlaque(ctx, state, view);
  drawVignette(ctx, view.sheet);
  ctx.restore();
  renderScoreboard(ctx, state, view);
  renderControlPanel(ctx, state, view);
  if (state.matchFinal || (state.shotName === 'summary' && state.phase === 'over')) renderMatchFinal(ctx, state, view);
  else if (view.summary) renderEndSummary(ctx, state, view);
  else renderForecastPanel(ctx, state, view);
}

function clipSheet(ctx, sheet) {
  ctx.save();
  roundPath(ctx, sheet.x, sheet.y, sheet.w, sheet.h, 8);
  ctx.clip();
}

export function renderSheet(ctx, state, view) {
  const { sheet, cam } = view;
  ctx.fillStyle = '#140a08';
  ctx.fillRect(sheet.x, sheet.y, sheet.w, sheet.h);
  const iceTop = Math.min(cam.toScreen(SHEET.teeX, SHEET.sideLine)[1], cam.toScreen(SHEET.teeX, -SHEET.sideLine)[1]);
  const iceBot = Math.max(cam.toScreen(SHEET.teeX, SHEET.sideLine)[1], cam.toScreen(SHEET.teeX, -SHEET.sideLine)[1]);
  const iceLeft = cam.toScreen(cam.xStart, 0)[0];
  const iceRight = cam.toScreen(cam.xEnd, 0)[0];
  const ix = Math.max(sheet.x, Math.min(iceLeft, iceRight));
  const iy = Math.max(sheet.y, Math.min(iceTop, iceBot));
  const iw = Math.min(sheet.x + sheet.w, Math.max(iceLeft, iceRight)) - ix;
  const ih = Math.min(sheet.y + sheet.h, Math.max(iceTop, iceBot)) - iy;
  if (iw > 2 && ih > 2) {
    const ice = buildPebbledIceCanvas(Math.round(iw), Math.round(ih), state.seed || 1);
    ctx.drawImage(ice, ix, iy, iw, ih);
  }
  drawHistoricWear(ctx, cam);
  drawFgzBand(ctx, state, cam);
  drawLines(ctx, cam);
  drawHouseRings(ctx, cam);
  drawHacks(ctx, cam);
  drawBumper(ctx, cam);
  drawRinkBoards(ctx, sheet, cam);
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

function renderLacquerLanes(ctx, state, cam) {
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
    ctx.strokeStyle = `rgba(196, 146, 48, ${(0.28 + 0.22 * heat).toFixed(3)})`;
    ctx.lineWidth = 18;
    ctx.stroke();
    ctx.strokeStyle = `rgba(255, 226, 150, ${(0.45 + 0.3 * heat).toFixed(3)})`;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = `rgba(255, 250, 230, ${(0.35 * heat).toFixed(3)})`;
    ctx.lineWidth = 1.4;
    ctx.setLineDash([2, 10]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

function renderSplitPaths(ctx, state, cam) {
  if (state.shotName === 'takeout' || state.shotName === 'summary' || state.shotName === 'aim') return;
  if (state.phase !== 'slide' && state.shotName !== 'sweep') return;
  const sweep = state.sweeping ? Math.max(0.2, state.sweepHeat || 0) : 0;
  if (!state.weight && sweep <= 0) return;
  const stone = state.delivery;
  let dry;
  let wet;
  if (state.shotName === 'sweep' || !stone || !stone.moving) {
    const origin = {
      x: SHEET.hackX,
      y: 0,
      aimY: state.aimY || 0,
      weight: state.weight,
      spin: state.spin || 1,
      lanes: state.lanes,
    };
    dry = predictShotTrajectory({ ...origin, sweep: 0 });
    wet = predictShotTrajectory({ ...origin, sweep: sweep || 0.26 });
  } else {
    const moving = {
      x: stone.x,
      y: stone.y,
      vx: stone.vx,
      vy: stone.vy,
      spin: stone.spin || 1,
      lanes: state.lanes,
    };
    dry = predictShotTrajectory({ ...moving, sweep: 0 });
    wet = predictShotTrajectory({ ...moving, sweep: Math.max(sweep, 0.2) });
  }
  strokeWorldPath(ctx, cam, dry, 'rgba(92, 70, 42, 0.9)', 3.2, [8, 7]);
  strokeWorldPath(ctx, cam, wet, 'rgba(170, 224, 240, 0.4)', 12, []);
  strokeWorldPath(ctx, cam, wet, 'rgba(103, 214, 232, 0.95)', 4, []);
  strokeWorldPath(ctx, cam, wet, 'rgba(255, 232, 160, 0.95)', 1.5, []);
  const end = wet[wet.length - 1];
  if (end) drawBroomReticle(ctx, cam, end.x, end.y);
  drawPathLegend(ctx, viewSafe(cam));
}

function viewSafe(cam) {
  return cam;
}

function strokeWorldPath(ctx, cam, points, color, width, dash) {
  if (!points || points.length < 2) return;
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < points.length; i++) {
    const at = cam.toScreen(points[i].x, points[i].y);
    if (i === 0) ctx.moveTo(at[0], at[1]);
    else ctx.lineTo(at[0], at[1]);
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (dash && dash.length) ctx.setLineDash(dash);
  ctx.stroke();
  ctx.restore();
}

function drawBroomReticle(ctx, cam, x, y) {
  const [sx, sy] = cam.toScreen(x, y);
  const r = SHEET.ring4 * cam.ppm * 0.55;
  ctx.save();
  ctx.strokeStyle = 'rgba(20, 16, 10, 0.75)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = PALETTE.goldBright;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.moveTo(sx - r - 8, sy);
  ctx.lineTo(sx + r + 8, sy);
  ctx.moveTo(sx, sy - r - 8);
  ctx.lineTo(sx, sy + r + 8);
  ctx.stroke();
  ctx.restore();
}

function drawPathLegend(ctx, cam) {
  const anchor = cam.toScreen(Math.max(cam.xStart + 0.3, SHEET.hogX + 0.2), -SHEET.sideLine + 0.32);
  ctx.save();
  ctx.font = `700 13px ${SANS}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const text = '— SWEPT    --- UNSWEPT';
  const w = ctx.measureText(text).width + 16;
  roundPath(ctx, anchor[0], anchor[1] - 12, w, 24, 8);
  ctx.fillStyle = 'rgba(12, 18, 24, 0.72)';
  ctx.fill();
  ctx.fillStyle = '#d7f6ff';
  ctx.fillText('— SWEPT', anchor[0] + 8, anchor[1]);
  const sweptW = ctx.measureText('— SWEPT    ').width;
  ctx.fillStyle = '#e6c27a';
  ctx.fillText('--- UNSWEPT', anchor[0] + 8 + sweptW, anchor[1]);
  ctx.restore();
}

function drawSpeedPill(ctx, state, cam) {
  const stone = state.delivery;
  if (!stone || !stone.alive || !stone.moving || state.shotName === 'takeout') return;
  const [sx, sy] = cam.toScreen(stone.x, stone.y);
  const speed = Math.hypot(stone.vx, stone.vy);
  const ice = measureIceTelemetry(state.weight, state.aimY || 0, state.spin || 1, state.sweeping ? Math.max(0.2, state.sweepHeat || 0) : 0);
  const split = ice.splitSeconds || ice.hogSeconds;
  const text = `${speed.toFixed(2)} m/s  ·  ${split.toFixed(1)}s`;
  ctx.save();
  ctx.font = `700 15px ${SANS}`;
  const w = ctx.measureText(text).width + 16;
  const x = sx - w - 18;
  const y = sy + 22;
  roundPath(ctx, x, y, w, 26, 8);
  ctx.fillStyle = 'rgba(10, 16, 22, 0.82)';
  ctx.fill();
  ctx.strokeStyle = '#7ee7f7';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = '#e8fbff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + 8, y + 14);
  ctx.restore();
}

function drawIceBanners(ctx, state, view) {
  const { sheet, cam } = view;
  if (state.lastStone) {
    const iceTop = Math.min(cam.toScreen(SHEET.teeX, SHEET.sideLine)[1], cam.toScreen(SHEET.teeX, -SHEET.sideLine)[1]);
    const y = Math.max(sheet.y + 3, Math.min(iceTop + 6, sheet.y + 8));
    drawRibbon(ctx, sheet.x + sheet.w * 0.5 - 250, y, 500, 26, 'END 8  ·  TIED 5–5  ·  LAST STONE', '#2a160c', PALETTE.gold);
  }
  if (state.banner) {
    drawRibbon(ctx, sheet.x + 18, sheet.y + 10, Math.min(460, sheet.w - 36), 34, state.banner, '#fff6d4', '#8f1d1d');
  }
  const count = state.lanes ? state.lanes.length : 0;
  if (count && state.shotName !== 'summary') {
    const iceBot = Math.max(cam.toScreen(SHEET.teeX, SHEET.sideLine)[1], cam.toScreen(SHEET.teeX, -SHEET.sideLine)[1]);
    const label = `LACQUER MEMORY  ·  ${count} GOLD LANES`;
    ctx.save();
    ctx.font = `700 13px ${SANS}`;
    const w = ctx.measureText(label).width + 16;
    const x = sheet.x + 12;
    const y = Math.min(sheet.y + sheet.h - 30, iceBot - 28);
    roundPath(ctx, x, y, w, 22, 8);
    ctx.fillStyle = 'rgba(28, 16, 8, 0.78)';
    ctx.fill();
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = PALETTE.goldBright;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + 8, y + 12);
    ctx.restore();
  }
}

function drawRibbon(ctx, x, y, w, h, text, ink, fill) {
  ctx.save();
  roundPath(ctx, x, y, w, h, 8);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = PALETTE.goldBright;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.font = `700 15px ${SANS}`;
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + w / 2, y + h / 2 + 1);
  ctx.restore();
}

export function renderBrushTrails(ctx, state, cam) {
  const trails = state.trails || [];
  for (let t = 0; t < trails.length; t++) {
    const trail = trails[t];
    if (!trail.points || trail.points.length < 2) continue;
    const alpha = trail.fresh === false ? 0.8 : 1;
    const attached = trail === state.activeTrail && !!(state.delivery && state.delivery.alive);
    paintFrostRibbon(ctx, trailScreenPoints(trail, state, cam), alpha, attached);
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
    lanes: state.lanes,
  });
  if (points.length < 2) return;
  const arc = smoothAimArc(points, cam);
  traceScreen(ctx, arc);
  ctx.strokeStyle = 'rgba(216, 168, 78, 0.45)';
  ctx.lineWidth = 18;
  ctx.stroke();
  traceScreen(ctx, arc);
  ctx.strokeStyle = PALETTE.goldBright;
  ctx.lineWidth = 5;
  ctx.stroke();
  traceScreen(ctx, arc);
  ctx.setLineDash([2, 12]);
  ctx.strokeStyle = '#fff6d2';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.setLineDash([]);
  const last = points[points.length - 1];
  const [gx, gy] = cam.toScreen(last.x, last.y);
  const ghostR = SHEET.stoneR * cam.ppm * SHEET.stoneScale;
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
    drawStone(ctx, sx, sy, stone.r * cam.ppm * SHEET.stoneScale, stone, 1);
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
  const upper = cam.toScreen(stone.x + fx * 0.42 + px * (1.02 + sway), stone.y + fy * 0.42 + py * (1.02 + sway));
  const lower = cam.toScreen(stone.x + fx * 0.34 - px * (1.02 - sway), stone.y + fy * 0.34 - py * (1.02 - sway));
  drawSweeper(ctx, upper[0], upper[1], 0.72, phase);
  drawSweeper(ctx, lower[0], lower[1], -0.72, phase + 1.7);
}

function drawSweeper(ctx, x, y, lean, phase) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(lean);
  ctx.scale(1.6, 1.6);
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

function renderShotRing(ctx, state, view) {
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
  const mid = cam.toScreen((SHEET.hogX + front) * 0.5, SHEET.sideLine - 0.28);
  ctx.font = `700 12px ${SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = active ? PALETTE.goldBright : 'rgba(244, 212, 130, 0.72)';
  ctx.fillText('FREE GUARD ZONE', mid[0], mid[1]);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.restore();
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
    ctx.arc(sx, sy, radius * 1.22, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(200, 32, 32, ${(0.92 * alpha).toFixed(3)})`;
    ctx.lineWidth = 6;
    ctx.stroke();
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
    jade.addColorStop(0, '#b8ffe4');
    jade.addColorStop(0.4, '#34d399');
    jade.addColorStop(1, '#047857');
    ctx.beginPath();
    ctx.arc(sx, sy, r * 0.72, 0, Math.PI * 2);
    ctx.fillStyle = jade;
    ctx.fill();
    const ivory = ctx.createRadialGradient(sx - r * 0.1, sy - r * 0.14, r * 0.02, sx, sy, r * 0.4);
    ivory.addColorStop(0, '#fffef6');
    ivory.addColorStop(1, '#f5c542');
    ctx.beginPath();
    ctx.arc(sx, sy, r * 0.34, 0, Math.PI * 2);
    ctx.fillStyle = ivory;
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(sx, sy, r * 0.72, 0, Math.PI * 2);
  ctx.strokeStyle = team === 'bach' ? '#f5c542' : PALETTE.goldBright;
  ctx.lineWidth = Math.max(2.2, r * 0.09);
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
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const radius = r + 16;
  const ccw = spin >= 0;
  const a0 = ccw ? -Math.PI * 0.12 : Math.PI + Math.PI * 0.12;
  const a1 = ccw ? -Math.PI * 0.78 : Math.PI + Math.PI * 0.78;
  ctx.beginPath();
  ctx.arc(0, 0, radius, a0, a1, ccw);
  ctx.strokeStyle = 'rgba(42, 24, 8, 0.82)';
  ctx.lineWidth = 5.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, radius, a0, a1, ccw);
  ctx.strokeStyle = PALETTE.goldBright;
  ctx.lineWidth = 3;
  ctx.stroke();
  const tx = ccw ? Math.sin(a1) : -Math.sin(a1);
  const ty = ccw ? -Math.cos(a1) : Math.cos(a1);
  const px = Math.cos(a1) * radius;
  const py = Math.sin(a1) * radius;
  const head = 11;
  ctx.fillStyle = 'rgba(42, 24, 8, 0.82)';
  ctx.beginPath();
  ctx.moveTo(px + tx * 4, py + ty * 4);
  ctx.lineTo(px - tx * head + ty * 6.2, py - ty * head - tx * 6.2);
  ctx.lineTo(px - tx * head - ty * 6.2, py - ty * head + tx * 6.2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.goldBright;
  ctx.beginPath();
  ctx.moveTo(px + tx * 3.2, py + ty * 3.2);
  ctx.lineTo(px - tx * (head - 2) + ty * 4.4, py - ty * (head - 2) - tx * 4.4);
  ctx.lineTo(px - tx * (head - 2) - ty * 4.4, py - ty * (head - 2) + tx * 4.4);
  ctx.closePath();
  ctx.fill();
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

function renderVelocityStreaks(ctx, state, cam) {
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
    ctx.strokeStyle = stone.team === 'bach' ? 'rgba(16, 185, 129, 0.95)' : 'rgba(226, 58, 34, 0.92)';
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 248, 220, 0.95)';
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }
  ctx.restore();
}

function drawCallPlaque(ctx, state, view) {
  if (state.banner || state.lastStone || state.matchFinal || state.shotName === 'summary' || state.shotName === 'takeout') return;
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
  g.addColorStop(0, 'rgba(20, 32, 44, 0)');
  g.addColorStop(1, 'rgba(16, 24, 32, 0.12)');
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

function drawLampSheen(ctx, sheet) {
  ctx.save();
  const band = ctx.createLinearGradient(sheet.x, sheet.y, sheet.x, sheet.y + sheet.h);
  band.addColorStop(0, 'rgba(255, 236, 205, 0)');
  band.addColorStop(0.16, 'rgba(255, 246, 224, 0.10)');
  band.addColorStop(0.4, 'rgba(255, 232, 196, 0.045)');
  band.addColorStop(0.72, 'rgba(255, 228, 190, 0)');
  ctx.fillStyle = band;
  ctx.fillRect(sheet.x, sheet.y, sheet.w, sheet.h);
  const pools = [
    [0.48, 0.32, 0.22, 0.14, 0.15],
    [0.74, 0.5, 0.15, 0.11, 0.09],
  ];
  for (let i = 0; i < pools.length; i++) {
    const cx = sheet.x + sheet.w * pools[i][0];
    const cy = sheet.y + sheet.h * pools[i][1];
    const rx = sheet.w * pools[i][2];
    const ry = Math.max(8, sheet.h * pools[i][3]);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, rx * 0.06, 0, 0, rx);
    const a = pools[i][4];
    g.addColorStop(0, `rgba(255, 248, 230, ${a})`);
    g.addColorStop(0.5, `rgba(255, 230, 190, ${(a * 0.32).toFixed(3)})`);
    g.addColorStop(1, 'rgba(255, 230, 190, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function traceScreen(ctx, pts) {
  ctx.beginPath();
  if (!pts.length) return;
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
}

function smoothAimArc(worldPoints, cam) {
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

function paintFrostRibbon(ctx, raw, alpha, attached) {
  const pts = decimateScreen(raw, 3.4);
  if (pts.length < 2) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const outer = attached ? 48 : 40;
  fillTaperedRibbon(ctx, pts, outer, attached ? 'rgba(86, 142, 162, 0.5)' : 'rgba(112, 156, 172, 0.40)', 3, attached);
  fillTaperedRibbon(ctx, pts, attached ? 30 : 26, 'rgba(186, 220, 232, 0.62)', 0, attached);
  fillTaperedRibbon(ctx, pts, attached ? 16 : 14, 'rgba(236, 248, 252, 0.86)', 0, attached);
  fillTaperedRibbon(ctx, pts, attached ? 7 : 5.5, 'rgba(255, 255, 255, 0.94)', 0, attached);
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
