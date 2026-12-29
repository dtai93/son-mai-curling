/** Frame, cameras, the called line, and the lacquer caption. */

import { PALETTE, SHEET, TEAMS } from './config.js';
import { drawLacquerFrame } from './ice-texture.js';
import { activeCall, rivalIntent, skipShout } from './forecast.js';
import { measureIceTelemetry, predictShotTrajectory } from './physics.js';
import { renderControlPanel, renderEndSummary, renderForecastPanel, renderMatchFinal, renderMeasureOverlay } from './hud.js';
import { renderScoreboard } from './scoreboard.js';
import { renderLacquerLanes, renderSheet } from './render-sheet.js';
import { renderHouseCallout, renderShotRing } from './render-house.js';
import { drawStone, paintFrostRibbon, renderBrooms, renderBrushTrails, renderImpactEffects, renderStones, renderVelocityStreaks, smoothAimArc, traceScreen } from './render-stones.js';

const SERIF = '"Palatino Linotype", Palatino, "Times New Roman", serif';
const SANS = '"Segoe UI", Candara, "Trebuchet MS", sans-serif';

export function layoutGame(state) {
  const W = 1280;
  const H = 800;
  const summary = state.phase === 'summary' || state.phase === 'over' || state.shotName === 'summary';
  const top = summary ? 88 : 96;
  const bot = 68;
  const caption = 0;
  const panel = summary ? 340 : 188;
  const sheet = {
    x: 10,
    y: top + 4,
    w: W - 20 - panel - 8,
    h: H - top - bot - caption - 8,
  };
  const sideRect = { x: sheet.x + sheet.w + 8, y: sheet.y, w: panel - 4, h: sheet.h };
  const mode = cameraMode(state);
  return {
    W,
    H,
    top,
    bot,
    caption,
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
  if (state.shotName === 'sweep') return 'broadcast';
  if (state.phase === 'aim') return 'full';
  if (state.phase === 'summary' || state.phase === 'over') return 'house';
  return 'play';
}

function sheetCamera(sheet, mode) {
  if (mode === 'broadcast') return broadcastCamera(sheet);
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
  const iceH = SHEET.halfWidth * 2 * ppm;
  let midY = sheet.y + sheet.h * 0.5;
  if (mode === 'full') {
    const topGap = Math.min(376, sheet.h - iceH - 68);
    midY = sheet.y + topGap + iceH * 0.5;
  }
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

function broadcastCamera(sheet) {
  const xStart = SHEET.hackX - 0.85;
  const xEnd = SHEET.backBoard + 0.45;
  const span = Math.max(1, xEnd - xStart);
  const x0 = sheet.x + 14;
  const ppmX = (sheet.w - 28) / span;
  const near = (sheet.h - 16) / (SHEET.halfWidth * 2);
  const far = near * 0.7;
  const midY = sheet.y + 8 + SHEET.halfWidth * near;
  function scaleAt(x) {
    const u = Math.max(0, Math.min(1, (x - xStart) / span));
    const s = u * u * (3 - 2 * u);
    return far + (near - far) * s;
  }
  return {
    ppm: near,
    ppmX,
    mode: 'broadcast',
    xStart,
    xEnd,
    scaleAt,
    hogScreen: x0 + (SHEET.hogX - xStart) * ppmX,
    toScreen(x, y) {
      return [x0 + (x - xStart) * ppmX, midY - y * scaleAt(x)];
    },
    toWorld(sx, sy) {
      const x = xStart + (sx - x0) / ppmX;
      return [x, (midY - sy) / Math.max(0.01, scaleAt(x))];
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
  renderHouseCallout(ctx, state, view);
  drawSheetStory(ctx, state, view);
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
  const wide = cam.mode === 'broadcast' || cam.mode === 'full';
  strokeWorldPath(ctx, cam, dry, '#e6c27a', wide ? 5 : 4, [14, 9]);
  if (state.shotName === 'sweep' || state.sweeping) {
    const arc = cam.mode === 'play' ? sweepRibbonPoints(wet, stone) : wet;
    const screen = [];
    for (let i = 0; i < arc.length; i++) screen.push(cam.toScreen(arc[i].x, arc[i].y));
    paintFrostRibbon(ctx, screen, 1, false, wide ? 0.5 : 0.78);
    strokeWorldPath(ctx, cam, arc, 'rgba(236, 252, 255, 0.98)', wide ? 3 : 4.2, []);
  } else {
    strokeWorldPath(ctx, cam, wet, 'rgba(103, 214, 232, 0.95)', 4.5, []);
    strokeWorldPath(ctx, cam, wet, 'rgba(255, 232, 160, 0.95)', 1.6, []);
  }
  const end = wet[wet.length - 1];
  if (end && cam.mode !== 'broadcast') drawBroomReticle(ctx, cam, end.x, end.y);
  if (wide) drawPathTags(ctx, cam, wet, dry);
  else drawPathLegend(ctx, cam);
}

function drawPathTags(ctx, cam, wet, dry) {
  pathPlate(ctx, cam, 17.2, -0.22, 'SWEPT', '#d7f6ff');
  pathPlate(ctx, cam, 23.4, -0.95, 'UNSWEPT', '#e6c27a');
}

function pathPlate(ctx, cam, x, y, text, color) {
  const at = cam.toScreen(x, y);
  ctx.save();
  ctx.font = `700 20px ${SANS}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + 16;
  roundPath(ctx, at[0], at[1] - 14, w, 28, 8);
  ctx.fillStyle = 'rgba(12, 16, 22, 0.82)';
  ctx.fill();
  ctx.fillStyle = color;
  ctx.fillText(text, at[0] + 8, at[1]);
  ctx.restore();
}

function sweepRibbonPoints(wet, stone) {
  const from = stone && stone.x ? stone.x - 0.5 : 0;
  const arc = [];
  for (let i = 0; i < wet.length; i++) if (wet[i].x >= from) arc.push(wet[i]);
  const src = arc.length > 4 ? arc : wet.slice(-16);
  const n = src.length;
  const bow = 0.52;
  const out = [];
  for (let i = 0; i < n; i++) {
    const u = n <= 1 ? 0 : i / (n - 1);
    out.push({ x: src[i].x, y: src[i].y + Math.sin(Math.PI * u) * bow });
  }
  return out;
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
  if (!stone || !stone.alive || !stone.moving || state.shotName === 'takeout' || cam.mode === 'broadcast') return;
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
  const { sheet } = view;
  if (state.shotName === 'takeout' && state.banner) {
    const bw = Math.min(sheet.w - 24, 980);
    drawRibbon(ctx, sheet.x + (sheet.w - bw) / 2, sheet.y + 16, bw, 92, state.banner, '#fff6d4', '#8f1d1d', 42);
    return;
  }
  if (state.banner && state.shotName !== 'sweep') {
    const bw = Math.min(640, sheet.w - 28);
    drawRibbon(ctx, sheet.x + (sheet.w - bw) / 2, sheet.y + 12, bw, 46, state.banner, '#fff6d4', '#8f1d1d', 24);
  }
}

function drawSheetStory(ctx, state, view) {
  const cam = view.cam;
  const sheet = view.sheet;
  if (cam.mode === 'broadcast') drawBroadcastStory(ctx, state, view);
  else if (state.shotName === 'aim' || (!state.shotName && state.phase === 'aim')) drawAimHeadline(ctx, state, view);
  else if (state.matchFinal || state.shotName === 'summary') {
    drawRibbon(ctx, sheet.x + 18, sheet.y + 14, Math.min(sheet.w - 36, 760), 78, 'HỒNG HẠC WINS 6–5', '#2a160c', PALETTE.gold, 46);
  }
  if (cam.mode === 'broadcast' || cam.mode === 'full') drawLaneCaption(ctx, state, view);
}

function drawBroadcastStory(ctx, state, view) {
  const sheet = view.sheet;
  const cam = view.cam;
  const call = activeCall(state);
  const x = sheet.x + 250;
  const y = sheet.y + 8;
  const boxW = Math.min(560, sheet.w - 270);
  roundPath(ctx, x, y, boxW, 46, 10);
  ctx.fillStyle = 'rgba(20, 8, 6, 0.88)';
  ctx.fill();
  ctx.strokeStyle = PALETTE.goldBright;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `700 26px ${SERIF}`;
  ctx.fillStyle = '#fff6d4';
  const headline = `LAST STONE · ${call.name.toUpperCase()} FOR THE CUP`;
  const hw = ctx.measureText(headline).width;
  ctx.save();
  ctx.translate(x + 14, y + 24);
  if (hw > boxW - 28) ctx.scale((boxW - 28) / hw, 1);
  ctx.fillText(headline, 0, 0);
  ctx.restore();
  placeBubble(ctx, cam, sheet, 9.4, 1.68, skipShout(state), '#102028', '#d7f6ff');
  if (state.sweeping && state.delivery) placeBubble(ctx, cam, sheet, 27.2, 1.7, 'SWEEP! HARD!', '#3a120c', '#ffe7a8');
}

function placeBubble(ctx, cam, sheet, worldX, worldY, text, fill, ink) {
  ctx.save();
  ctx.font = `700 20px ${SANS}`;
  const w = ctx.measureText(text).width + 20;
  ctx.restore();
  const at = cam.toScreen(worldX, worldY);
  const top = cam.toScreen(worldX, SHEET.sideLine)[1];
  const bot = cam.toScreen(worldX, -SHEET.sideLine)[1];
  if (at[1] < Math.min(top, bot) + 8 || at[1] + 32 > Math.max(top, bot) - 8) return;
  if (at[0] < sheet.x + 8 || at[0] + w > sheet.x + sheet.w - 8) return;
  bubble(ctx, at[0], at[1], text, fill, ink);
}

function drawAimHeadline(ctx, state, view) {
  const sheet = view.sheet;
  const call = activeCall(state);
  const spin = (state.spin || 1) > 0 ? 'IN-TURN' : 'OUT-TURN';
  const w = Math.min(420, sheet.w * 0.42);
  roundPath(ctx, sheet.x + 16, sheet.y + 16, w, 118, 12);
  ctx.fillStyle = 'rgba(20, 8, 6, 0.9)';
  ctx.fill();
  ctx.strokeStyle = PALETTE.goldBright;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `700 64px ${SERIF}`;
  ctx.fillStyle = PALETTE.goldBright;
  ctx.fillText(call.name.toUpperCase(), sheet.x + 32, sheet.y + 58);
  ctx.font = `700 26px ${SANS}`;
  ctx.fillStyle = '#fff6d4';
  ctx.fillText(spin, sheet.x + 34, sheet.y + 104);
}

function drawLaneCaption(ctx, state, view) {
  const lanes = state.lanes || [];
  if (!lanes.length || !lanes[0].points || lanes[0].points.length < 2) return;
  const cam = view.cam;
  const pts = lanes[0].points;
  if (cam.mode === 'full') {
    const at = cam.toScreen(16, SHEET.sideLine);
    bubble(ctx, at[0] - 20, at[1] - 42, 'LACQUER MEMORY', '#3a2808', PALETTE.goldBright);
    return;
  }
  const mid = pointNearX(pts, 15);
  const at = cam.toScreen(mid.x, 1.2);
  bubble(ctx, at[0], at[1], 'LACQUER MEMORY', '#3a2808', PALETTE.goldBright);
  const note = cam.toScreen(mid.x, 0.82);
  bubble(ctx, note[0], note[1], 'Bends the next stone', '#3a2808', '#fff1c2');
}

function pointNearX(points, x) {
  let best = points[0];
  let bestD = Infinity;
  for (let i = 0; i < points.length; i++) {
    const d = Math.abs(points[i].x - x);
    if (d < bestD) {
      best = points[i];
      bestD = d;
    }
  }
  return best;
}

function bubble(ctx, x, y, text, fill, ink) {
  ctx.save();
  ctx.font = `700 20px ${SANS}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + 20;
  roundPath(ctx, x, y, w, 32, 10);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = PALETTE.goldBright;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = ink;
  ctx.fillText(text, x + 10, y + 17);
  ctx.restore();
}

function drawRibbon(ctx, x, y, w, h, text, ink, fill, fontPx) {
  ctx.save();
  roundPath(ctx, x, y, w, h, 8);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = PALETTE.goldBright;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.font = `700 ${fontPx || 18}px ${SANS}`;
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + w / 2, y + h / 2 + 1);
  ctx.restore();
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
  const full = cam.mode === 'full';
  traceScreen(ctx, arc);
  ctx.strokeStyle = full ? 'rgba(255, 206, 80, 0.88)' : 'rgba(216, 168, 78, 0.55)';
  ctx.lineWidth = full ? 14 : 18;
  ctx.stroke();
  traceScreen(ctx, arc);
  ctx.strokeStyle = full ? '#fff3c4' : PALETTE.goldBright;
  ctx.lineWidth = full ? 4 : 5;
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
  const call = activeCall(state);
  plateText(ctx, tag[0] + 12, tag[1] - 28, `${call.name.toUpperCase()} · ${spin > 0 ? 'IN-TURN' : 'OUT-TURN'}`, PALETTE.goldBright);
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

function drawCallPlaque(ctx, state, view) {
  if (state.shotName || state.banner || state.lastStone || state.matchFinal || state.phase === 'summary' || state.phase === 'over') return;
  const sheet = view.sheet;
  const cam = view.cam;
  const iceTop = Math.min(cam.toScreen(SHEET.teeX, SHEET.sideLine)[1], cam.toScreen(SHEET.teeX, -SHEET.sideLine)[1]);
  const iceBot = Math.max(cam.toScreen(SHEET.teeX, SHEET.sideLine)[1], cam.toScreen(SHEET.teeX, -SHEET.sideLine)[1]);
  const x = sheet.x + 14;
  let y = sheet.y + 48;
  if (iceTop - sheet.y < 130) y = Math.min(iceBot + 8, sheet.y + sheet.h - 58);
  roundPath(ctx, x, y, 196, 52, 8);
  ctx.fillStyle = 'rgba(13, 7, 6, 0.82)';
  ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  const team = TEAMS[state.thrower] || TEAMS.hong;
  const call = activeCall(state);
  let title = team.name;
  let sub = `${call.name} · ${state.spin > 0 ? 'In-turn' : 'Out-turn'}`;
  if (state.phase === 'slide' && state.sweeping) {
    title = 'SWEEPING';
    sub = call.name;
  } else if (state.phase === 'slide' && state.impacts && state.impacts.length) {
    title = call.name.toUpperCase();
    sub = state.spin > 0 ? 'In-turn' : 'Out-turn';
  } else if (state.phase === 'slide') {
    title = 'RUNNING';
    sub = call.name;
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
