/** Granite stones with a solid team-colour top. Physics radius stays SHEET.stoneR. */

import { PALETTE, SHEET } from './config.js';
import { noteBox, noteLabel, notePath, noteStone } from './layout-log.js';
import { SANS, avoidRect, labelWidth, roundRect } from './theme.js';

export function drawnRadius(cam, stone) {
  const base = stone && stone.r ? stone.r : SHEET.stoneR;
  const ppm = cam && cam.ppm ? cam.ppm : 1;
  const scale = cam && cam.stoneDraw ? cam.stoneDraw : 1;
  return base * ppm * scale;
}

export function drawStone(ctx, x, y, r, team, handle, alpha) {
  if (!(r > 0)) return;
  if (r < 12) {
    drawStoneSmall(ctx, x, y, r, team, alpha);
    return;
  }
  const a = alpha == null ? 1 : alpha;
  const hong = team !== 'bach';
  ctx.save();
  ctx.globalAlpha = a;
  ctx.fillStyle = 'rgba(18, 20, 24, 0.38)';
  ctx.beginPath();
  ctx.ellipse(x + r * 0.16, y + r * 0.30, r * 1.05, r * 0.62, 0, 0, Math.PI * 2);
  ctx.fill();
  const body = ctx.createRadialGradient(x - r * 0.38, y - r * 0.42, r * 0.08, x, y, r);
  body.addColorStop(0, '#8B9096');
  body.addColorStop(0.55, '#3C4146');
  body.addColorStop(1, '#15171A');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = Math.max(3, r * 0.18);
  ctx.strokeStyle = '#07080A';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, r * 0.9, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = Math.max(1.25, r * 0.045);
  ctx.stroke();
  const top = ctx.createRadialGradient(x - r * 0.24, y - r * 0.28, r * 0.04, x, y, r * 0.72);
  if (hong) {
    top.addColorStop(0, '#FF6A45');
    top.addColorStop(0.55, '#D7263D');
    top.addColorStop(1, '#8D140E');
  } else {
    top.addColorStop(0, '#5FE3D2');
    top.addColorStop(0.55, '#1FA88B');
    top.addColorStop(1, '#0B6B5C');
  }
  ctx.fillStyle = top;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.72, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = Math.max(2.5, r * 0.10);
  ctx.strokeStyle = hong ? '#F2D16B' : '#F5C542';
  ctx.stroke();
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(handle || 0);
  if (hong) {
    ctx.strokeStyle = 'rgba(255, 248, 236, 0.95)';
    ctx.lineWidth = Math.max(2, r * 0.075);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.2, r * 0.08);
    ctx.lineTo(0, -r * 0.14);
    ctx.lineTo(r * 0.2, r * 0.08);
    ctx.stroke();
  } else {
    ctx.fillStyle = 'rgba(255, 248, 236, 0.95)';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.11, 0, Math.PI * 2);
    ctx.fill();
  }
  const barW = r * 0.5;
  const barH = Math.max(3.5, r * 0.11);
  const barY = -r * 0.5;
  ctx.fillStyle = hong ? '#6E100C' : '#084E44';
  roundRect(ctx, -barW / 2, barY, barW, barH, barH / 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.beginPath();
  ctx.ellipse(x - r * 0.28, y - r * 0.34, r * 0.15, r * 0.08, -0.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawStoneSmall(ctx, x, y, r, team, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha == null ? 1 : alpha;
  ctx.fillStyle = 'rgba(18, 20, 24, 0.38)';
  ctx.beginPath();
  ctx.ellipse(x + 1.2, y + 2, r * 1.05, r * 0.62, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = team === 'bach' ? '#1FA88B' : '#D7263D';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#07080A';
  ctx.stroke();
  ctx.restore();
}

export function stoneScreenBoxes(cam, state) {
  const boxes = [];
  const list = state.stones || [];
  for (let i = 0; i < list.length; i++) {
    const stone = list[i];
    if (!stone.alive) continue;
    const [sx, sy] = cam.toScreen(stone.x, stone.y);
    const r = drawnRadius(cam, stone) + 8;
    boxes.push({ l: sx - r, t: sy - r, r: sx + r, b: sy + r });
  }
  return boxes;
}

export function paintStones(ctx, cam, state) {
  const list = [];
  for (let i = 0; i < state.stones.length; i++) if (state.stones[i].alive && state.stones[i] !== state.delivery) list.push(state.stones[i]);
  for (let i = 0; i < list.length; i++) {
    paintOne(ctx, cam, list[i], 1);
    const [sx, sy] = cam.toScreen(list[i].x, list[i].y);
    noteStone('main', {
      team: list[i].team,
      x: sx,
      y: sy,
      r: drawnRadius(cam, list[i]),
      moving: !!list[i].moving,
      delivered: false,
    });
  }
  const live = state.delivery;
  if (live && live.alive) {
    const team = state.thrower || live.team;
    paintOne(ctx, cam, live, 1, team);
    const [sx, sy] = cam.toScreen(live.x, live.y);
    noteStone('main', {
      team,
      x: sx,
      y: sy,
      r: drawnRadius(cam, live),
      moving: !!live.moving,
      delivered: true,
    });
  }
}

function paintOne(ctx, cam, stone, alpha, team) {
  const [sx, sy] = cam.toScreen(stone.x, stone.y);
  drawStone(ctx, sx, sy, drawnRadius(cam, stone), team || stone.team, stone.handle, alpha);
}

export function paintPaths(ctx, cam, state, paths, boxes) {
  const wet = fromCamera(paths.wet, cam);
  if (cam.v6) {
    paintSweepRibbon(ctx, cam, state, wet);
    notePath('swept', fullPoly(cam, paths.wet));
    const end = wet[wet.length - 1];
    if (end) paintGhost(ctx, cam, end.x, end.y, state.thrower || 'hong', boxes);
    return;
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(cam.rect.x, cam.rect.y, cam.rect.w, cam.rect.h);
  ctx.clip();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  trace(ctx, cam, wet, null);
  ctx.setLineDash([14, 9]);
  ctx.strokeStyle = '#F2D16B';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();
  notePath('swept', fullPoly(cam, paths.wet));
  const end = wet[wet.length - 1];
  if (end) paintGhost(ctx, cam, end.x, end.y, state.thrower || 'hong', boxes);
}

/** Sweep trail as a cyan-white frost ribbon, nothing like the thin gold
 * lacquer lanes: faded behind the stone, then a thick 12px cyan ribbon
 * with a white core from the moving stone, curving round the guard and
 * into the button. */
function paintSweepRibbon(ctx, cam, state, wet) {
  if (!wet || wet.length < 2) return;
  const stone = state.delivery;
  const splitX = stone && stone.alive ? stone.x : -Infinity;
  const behind = wet.filter((point) => point.x <= splitX + 0.02);
  const ahead = wet.filter((point) => point.x >= splitX - 0.02);
  ctx.save();
  ctx.beginPath();
  ctx.rect(cam.rect.x, cam.rect.y, cam.rect.w, cam.rect.h);
  ctx.clip();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (behind.length > 1) {
    trace(ctx, cam, behind, null);
    ctx.strokeStyle = 'rgba(64, 224, 208, 0.18)';
    ctx.lineWidth = 13;
    ctx.stroke();
    trace(ctx, cam, behind, null);
    ctx.strokeStyle = 'rgba(25, 200, 216, 0.5)';
    ctx.lineWidth = 8;
    ctx.stroke();
    trace(ctx, cam, behind, null);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  if (ahead.length > 1) {
    trace(ctx, cam, ahead, null);
    ctx.strokeStyle = 'rgba(64, 224, 208, 0.35)';
    ctx.lineWidth = 18;
    ctx.stroke();
    trace(ctx, cam, ahead, null);
    ctx.strokeStyle = '#14B8D4';
    ctx.lineWidth = 12;
    ctx.stroke();
    trace(ctx, cam, ahead, null);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.lineWidth = 4.5;
    ctx.stroke();
  }
  ctx.restore();
}

/** Dashed unswept line, drawn after the sweepers so it stays readable. */
export function paintDryDash(ctx, cam, state, paths, boxes) {
  const guard = findGuard(state);
  const stone = state.delivery;
  if (cam.v6) {
    // Dashed dry line from the moving stone straight to the guard it would
    // have hit without sweeping.
    const from = stone && stone.alive ? { x: stone.x, y: stone.y } : null;
    const dry = fromCamera(paths.dry, cam).filter(
      (point) => (!from || point.x >= from.x - 0.02) && (!guard || point.x <= guard.x + 0.02),
    );
    const line = [];
    if (from) line.push(from);
    for (const point of dry) line.push(point);
    if (guard) line.push({ x: guard.x, y: guard.y });
    ctx.save();
    ctx.beginPath();
    ctx.rect(cam.rect.x, cam.rect.y, cam.rect.w, cam.rect.h);
    ctx.clip();
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'round';
    strokeWorld(ctx, cam, line, 'rgba(255,255,255,0.9)', 6.5, [11, 8], null);
    strokeWorld(ctx, cam, line, 'rgba(95, 107, 115, 0.95)', 3.5, [11, 8], null);
    ctx.restore();
    // Record exactly the dashed segment drawn (stone to guard), so the
    // layout path matches the picture and still sags off its chord.
    notePath('unswept', line.map((point) => cam.toScreen(point.x, point.y)));
    if (guard && boxes) {
      const [gx, gy] = cam.toScreen(guard.x, guard.y);
      // Beside the dashed line's start, just left of the moving stone;
      // later slots only if that ice is already taken.
      placeTag(ctx, 'DRY \u2192 GUARD', [
        [gx - 204, gy - 115],
        [gx - 232, gy - 107],
        [gx - 176, gy + 42],
        [gx - 312, gy + 93],
        [gx + 40, gy + 48],
        [gx - 90, gy + 86],
      ], 15, boxes, cam.rect);
    }
    return;
  }
  const dry = fromCamera(paths.dry, cam).filter((point) => !guard || point.x <= guard.x + 0.02);
  ctx.save();
  ctx.beginPath();
  ctx.rect(cam.rect.x, cam.rect.y, cam.rect.w, cam.rect.h);
  if (stone && stone.alive) {
    const [sx, sy] = cam.toScreen(stone.x, stone.y);
    const r = drawnRadius(cam, stone) + 4;
    ctx.arc(sx, sy, r, 0, Math.PI * 2, true);
    ctx.clip('evenodd');
  } else ctx.clip();
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';
  strokeWorld(ctx, cam, dry, 'rgba(43, 27, 18, 0.9)', 4, [10, 8], null);
  strokeWorld(ctx, cam, dry, 'rgba(255,255,255,0.95)', 2, [10, 8], null);
  ctx.restore();
  notePath('unswept', fullPoly(cam, paths.dry));
}

export function paintPathTags(ctx, cam, state, paths, boxes) {
  const guard = findGuard(state);
  const wet = fromHere(paths.wet, state.delivery, null);
  const end = wet[wet.length - 1];
  if (end) {
    const [sx, sy] = cam.toScreen(end.x, end.y);
    const r = drawnRadius(cam, { r: SHEET.stoneR });
    const dist = Math.hypot(end.x - SHEET.teeX, end.y);
    const where = dist <= SHEET.ring4 ? 'STOPS: BUTTON' : dist <= SHEET.houseR ? 'STOPS: HOUSE' : 'STOPS SHORT';
    placeTag(ctx, where, [
      [sx - 280, sy + 28],
      [sx - 240, sy - r - 36],
      [sx + r + 12, sy - r - 24],
      [sx - r - 160, sy + r + 10],
    ], 16, boxes, cam.rect);
  }
  if (guard) {
    const [gx, gy] = cam.toScreen(guard.x, guard.y);
    const gr = drawnRadius(cam, guard);
    placeTag(ctx, 'UNSWEPT → hits guard', [
      [Math.max(cam.rect.x + 8, gx - 230), gy - gr - 36],
      [gx - gr - 180, gy + 8],
      [gx + gr + 12, gy - gr - 20],
      [cam.rect.x + 8, cam.rect.y + cam.rect.h - 78],
    ], 15, boxes, cam.rect);
  }
}

/** Thick team-coloured flight lines. A white core is not used: it left only a thin double edge. */
export function paintFlights(ctx, cam, flights) {
  const prepared = flightPolys(cam, flights);
  if (!prepared.length) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(cam.rect.x, cam.rect.y, cam.rect.w, cam.rect.h);
  ctx.clip();
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';
  let recorded = 0;
  let deliveryPts = null;
  for (let i = 0; i < prepared.length; i++) {
    const flight = prepared[i];
    traceScreen(ctx, flight.pts);
    ctx.setLineDash(flight.arrow ? [] : [12, 8]);
    ctx.strokeStyle = flight.color;
    ctx.lineWidth = flight.width || 10;
    ctx.stroke();
    if (!flight.arrow && flight.color === '#D7263D' && flight.pts.length > (recorded || 0)) {
      recorded = flight.pts.length;
      deliveryPts = flight.pts;
    }
  }
  ctx.restore();
  if (deliveryPts) notePath('replay', clipScreen(cam, deliveryPts));
}

/** Arrowheads and short-trace extensions sit above the rocks. */
export function paintFlightArrows(ctx, cam, flights) {
  const prepared = flightPolys(cam, flights);
  if (!prepared.length) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(cam.rect.x, cam.rect.y, cam.rect.w, cam.rect.h);
  ctx.clip();
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';
  for (let i = 0; i < prepared.length; i++) {
    const flight = prepared[i];
    if (!flight.arrow || !flight.tip) continue;
    if (flight.tail) {
      traceScreen(ctx, flight.tail);
      ctx.strokeStyle = flight.color;
      ctx.lineWidth = flight.width || 10;
      ctx.stroke();
    }
    arrowHead(ctx, flight.tip[0], flight.tip[1], flight.ang, flight.color);
  }
  ctx.restore();
}

export function flightPolys(cam, flights) {
  const list = flights || [];
  const out = [];
  for (let i = 0; i < list.length; i++) {
    const flight = list[i];
    const points = flight.points || [];
    if (points.length < 2) continue;
    // Never trim the head: pts[0] is the stone's first sampled position, i.e.
    // where the teal exit arrow must start (its real BEFORE spot, give or take
    // the one physics step before sampling caught it moving).
    const pts = [];
    for (let q = 0; q < points.length; q++) pts.push(cam.toScreen(points[q].x, points[q].y));
    const dir = travelDir(pts);
    if (!dir) continue;
    const strike = flight.team === 'bach';
    const color = strike ? '#1FA88B' : '#D7263D';
    if (!strike) {
      if (points[0].x > SHEET.hogX) continue;
      out.push({ pts, tail: null, tip: null, ang: 0, color, width: 4, arrow: false });
      continue;
    }
    const exit = exitAlong(cam, points, dir);
    out.push({
      pts: exit.poly,
      tail: exit.extended ? [exit.tailFrom, exit.tip] : null,
      tip: exit.tip,
      ang: exit.ang,
      color,
      width: 10,
      arrow: true,
    });
  }
  return out;
}

function leavesSheet(x, y) {
  if (x >= SHEET.backX + 1.8) return true;
  if (Math.abs(y) >= SHEET.sideLine) return true;
  return false;
}

/** Real trace until the stone leaves the house or the end board, then a straight run of that heading. */
function exitAlong(cam, points, dir) {
  const poly = [];
  let tip = null;
  let ang = Math.atan2(dir.uy, dir.ux);
  for (let i = 0; i < points.length; i++) {
    const point = points[i];
    const screen = cam.toScreen(point.x, point.y);
    if (i > 0 && leavesSheet(point.x, point.y)) {
      const prev = points[i - 1];
      let lo = 0;
      let hi = 1;
      for (let k = 0; k < 10; k++) {
        const mid = (lo + hi) / 2;
        const x = prev.x + (point.x - prev.x) * mid;
        const y = prev.y + (point.y - prev.y) * mid;
        if (leavesSheet(x, y)) hi = mid;
        else lo = mid;
      }
      const x = prev.x + (point.x - prev.x) * hi;
      const y = prev.y + (point.y - prev.y) * hi;
      tip = cam.toScreen(x, y);
      const back = cam.toScreen(prev.x, prev.y);
      ang = Math.atan2(tip[1] - back[1], tip[0] - back[0]);
      poly.push(tip);
      break;
    }
    poly.push(screen);
  }
  if (!tip) {
    const last = points[points.length - 1];
    const end = cam.toScreen(last.x, last.y);
    let ux = dir.ux;
    let uy = dir.uy;
    if (points.length > 1) {
      const prev = cam.toScreen(points[points.length - 2].x, points[points.length - 2].y);
      const dx = end[0] - prev[0];
      const dy = end[1] - prev[1];
      const len = Math.hypot(dx, dy);
      if (len > 1) {
        ux = dx / len;
        uy = dy / len;
      }
    }
    let x = last.x;
    let y = last.y;
    const worldPerPx = 1 / Math.max(cam.ppm, 1);
    for (let n = 0; n < 400 && !leavesSheet(x, y); n++) {
      x += ux * worldPerPx * 4;
      y += -uy * worldPerPx * 4;
    }
    tip = cam.toScreen(x, y);
    ang = Math.atan2(uy, ux);
    poly.push(tip);
    return { poly, tip, ang, extended: true, tailFrom: end };
  }
  return { poly, tip, ang, extended: false, tailFrom: tip };
}

function travelDir(pts) {
  for (let i = pts.length - 1; i > 0; i--) {
    const ax = pts[i][0] - pts[i - 1][0];
    const ay = pts[i][1] - pts[i - 1][1];
    const len = Math.hypot(ax, ay);
    if (len >= 1) return { ux: ax / len, uy: ay / len };
  }
  return null;
}

function traceScreen(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
}

function arrowHead(ctx, x, y, ang, color) {
  const len = 42;
  const half = 18;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-len, half);
  ctx.lineTo(-len * 0.58, 0);
  ctx.lineTo(-len, -half);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#2A0E0A';
  ctx.stroke();
  ctx.restore();
}

export function paintGhost(ctx, cam, x, y, team, boxes) {
  const [sx, sy] = cam.toScreen(x, y);
  const r = drawnRadius(cam, { r: SHEET.stoneR });
  drawStone(ctx, sx, sy, r, team, 0.4, 0.5);
  ctx.save();
  ctx.setLineDash([8, 6]);
  ctx.strokeStyle = team === 'bach' ? '#5FE3D2' : '#FF6A45';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(sx, sy, r + 4, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  const ghost = { l: sx - r - 4, t: sy - r - 4, r: sx + r + 4, b: sy + r + 4 };
  if (boxes) boxes.push(ghost);
  noteLabel('main', ghost);
  return { sx, sy, r };
}

export function paintMotion(ctx, cam, state) {
  for (let s = 0; s < state.stones.length; s++) {
    const rock = state.stones[s];
    if (!rock.alive || !rock.moving) continue;
    streak(ctx, cam, rock);
  }
  const stone = state.delivery;
  if (!stone || !stone.alive || !stone.moving) return;
  const [sx, sy] = cam.toScreen(stone.x, stone.y);
  const dir = stone.spin >= 0 ? 1 : -1;
  const rad = drawnRadius(cam, stone) + (cam.v6 ? 17 : 14);
  ctx.strokeStyle = cam.v6 ? '#B3261E' : PALETTE.gold;
  ctx.lineWidth = cam.v6 ? 5 : 4;
  ctx.beginPath();
  ctx.arc(sx, sy, rad, dir > 0 ? -0.2 : -2.4, dir > 0 ? 2.4 : 0.2);
  ctx.stroke();
  const ang = dir > 0 ? 2.4 : -2.4;
  const ax = sx + Math.cos(ang) * rad;
  const ay = sy + Math.sin(ang) * rad;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(ax - 11 * dir, ay - 6);
  ctx.lineTo(ax + 2, ay - 12 * dir);
  ctx.fillStyle = cam.v6 ? '#B3261E' : PALETTE.gold;
  ctx.fill();
}

export function readoutRect(cam, state) {
  const stone = state && state.delivery;
  if (!stone || !stone.alive || !cam) return null;
  const [sx, sy] = cam.toScreen(stone.x, stone.y);
  const r = drawnRadius(cam, stone);
  const w = 124;
  const h = 46;
  const bounds = iceBounds(cam.rect);
  const x = Math.max(bounds.x, sx - r - w - 10);
  const y = Math.max(bounds.y, Math.min(sy - h / 2, bounds.y + bounds.h - h));
  return { l: x, t: y, r: x + w, b: y + h, sx, sy };
}

export function paintReadout(ctx, cam, state, readout, boxes) {
  const stone = state.delivery;
  if (!stone || !stone.alive) return;
  if (cam.v6) {
    paintSpeedPill(ctx, cam, state, readout, boxes);
    return;
  }
  const box = readoutRect(cam, state);
  if (!box) return;
  const speed = `${readout.speed.toFixed(2)} m/s`;
  const clock = `${readout.seconds.toFixed(1)} s`;
  roundBox(ctx, box.l, box.t, box.r - box.l, box.b - box.t);
  ctx.fillStyle = PALETTE.ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `700 16px ${SANS}`;
  ctx.fillText(speed, box.l + 8, box.t + 4);
  ctx.fillText(clock, box.l + 8, box.t + 24);
  ctx.strokeStyle = '#D7263D';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(box.r, box.t + (box.b - box.t) / 2);
  ctx.lineTo(box.sx - drawnRadius(cam, stone), box.sy);
  ctx.stroke();
  if (boxes) boxes.push(box);
  noteLabel('main', box);
}

/** "0.99 m/s \u00b7 +0.8 m BEND" pill on open ice beside the moving stone. */
function paintSpeedPill(ctx, cam, state, readout, boxes) {
  const stone = state.delivery;
  const [sx, sy] = cam.toScreen(stone.x, stone.y);
  const bend = readout.bend == null ? 0 : readout.bend;
  const label = `${readout.speed.toFixed(2)} m/s \u00b7 +${bend.toFixed(1)} m BEND`;
  const size = 17;
  ctx.font = `700 ${size}px ${SANS}`;
  const w = labelWidth(size, label) + 24;
  const h = 36;
  const slots = [
    [sx - w - 70, sy - 104],
    [sx - w - 40, sy + 62],
    [sx + 56, sy - 118],
    [sx - w / 2, sy - 128],
    [sx - w - 120, sy - 30],
    [sx + 70, sy + 70],
  ];
  const bounds = { x: cam.rect.x + 8, y: cam.rect.y + 8, w: cam.rect.w - 16, h: cam.rect.h - 16 };
  let chosen = null;
  for (const [x, y] of slots) {
    const px = Math.max(bounds.x, Math.min(x, bounds.x + bounds.w - w));
    const py = Math.max(bounds.y, Math.min(y, bounds.y + bounds.h - h));
    let hit = false;
    for (const box of boxes || []) {
      if (px < box.r && px + w > box.l && py < box.b && py + h > box.t) hit = true;
    }
    if (!hit) { chosen = [px, py]; break; }
  }
  if (!chosen) chosen = avoidRect(slots[0][0], slots[0][1], w, h, boxes, bounds);
  const [x, y] = chosen;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fillStyle = 'rgba(42, 14, 10, 0.92)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#40E0D0';
  ctx.stroke();
  ctx.fillStyle = '#FFF8EC';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `700 ${size}px ${SANS}`;
  ctx.fillText(label, x + 12, y + 7);
  const box = { l: x, t: y, r: x + w, b: y + h };
  if (boxes) boxes.push(box);
  noteLabel('main', box);
}

/** Impact stars sit exactly on the collision points marks[i]; no offset search. */
export function paintStarbursts(ctx, cam, marks, state) {
  const list = marks || [];
  const starR = 13;
  ctx.save();
  ctx.beginPath();
  ctx.rect(cam.rect.x, cam.rect.y, cam.rect.w, cam.rect.h);
  ctx.clip();
  for (let i = 0; i < list.length && i < 2; i++) {
    const [sx, sy] = cam.toScreen(list[i].x, list[i].y);
    drawStar(ctx, sx, sy, starR, String(i + 1));
    noteBox('main', { l: sx - starR - 3, t: sy - starR - 3, r: sx + starR + 3, b: sy + starR + 3 });
  }
  ctx.restore();
}

function drawStar(ctx, x, y, starR, label) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#F2D16B';
  ctx.beginPath();
  for (let k = 0; k < 10; k++) {
    const ang = (k / 10) * Math.PI * 2 - Math.PI / 2;
    const rad = k % 2 === 0 ? starR : starR * 0.45;
    const px = Math.cos(ang) * rad;
    const py = Math.sin(ang) * rad;
    if (k === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.fill();
  ctx.strokeStyle = '#B3261E';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = PALETTE.ink;
  ctx.font = `700 12px ${SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, 1);
  ctx.restore();
}

function streak(ctx, cam, stone) {
  const speed = Math.hypot(stone.vx, stone.vy);
  if (speed < 0.04) return;
  const [sx, sy] = cam.toScreen(stone.x, stone.y);
  const ux = stone.vx / speed;
  const uy = -stone.vy / speed;
  const start = drawnRadius(cam, stone) + 4;
  const end = start + (cam.v6 ? 105 : 70);
  ctx.save();
  for (let i = 0; i < 3; i++) {
    const off = (i - 1) * 8;
    const x0 = sx - ux * start + uy * off;
    const y0 = sy - uy * start - ux * off;
    const x1 = sx - ux * end + uy * off;
    const y1 = sy - uy * end - ux * off;
    tapered(ctx, x0 + 1, y0 + 1, x1 + 1, y1 + 1, 5.5 - i, 0.6, 'rgba(43, 27, 18, 0.55)');
    tapered(ctx, x0, y0, x1, y1, 4.2 - i * 0.7, 0.4, 'rgba(255,255,255,0.95)');
  }
  ctx.restore();
}

function tapered(ctx, x0, y0, x1, y1, w0, w1, color) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const px = -dy / len;
  const py = dx / len;
  ctx.beginPath();
  ctx.moveTo(x0 + px * w0, y0 + py * w0);
  ctx.lineTo(x1 + px * w1, y1 + py * w1);
  ctx.lineTo(x1 - px * w1, y1 - py * w1);
  ctx.lineTo(x0 - px * w0, y0 - py * w0);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function fromCamera(points, cam) {
  const out = [];
  const list = points || [];
  for (let i = 0; i < list.length; i++) {
    if (list[i].x < cam.xStart - 0.2) continue;
    if (list[i].x > cam.xEnd + 0.6) continue;
    out.push(list[i]);
  }
  return out;
}

export function fullPoly(cam, points) {
  return (points || []).map((point) => cam.toScreen(point.x, point.y));
}

export function visiblePoly(cam, points) {
  const rect = cam.rect;
  const out = [];
  for (let i = 0; i < (points || []).length; i++) {
    const s = cam.toScreen(points[i].x, points[i].y);
    if (s[0] < rect.x - 2 || s[0] > rect.x + rect.w + 2) continue;
    if (s[1] < rect.y - 2 || s[1] > rect.y + rect.h + 2) continue;
    out.push(s);
  }
  return out;
}

function clipScreen(cam, pts) {
  const rect = cam.rect;
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const s = pts[i];
    if (s[0] < rect.x - 2 || s[0] > rect.x + rect.w + 2) continue;
    if (s[1] < rect.y - 2 || s[1] > rect.y + rect.h + 2) continue;
    out.push(s);
  }
  return out;
}

function inView(points, cam, stone) {
  const out = [];
  const list = points || [];
  for (let i = 0; i < list.length; i++) {
    const point = list[i];
    if (point.x < cam.xStart - 0.05) continue;
    if (stone && stone.alive && point.x < stone.x - 2.2) continue;
    out.push(point);
  }
  if (stone && stone.alive) out.unshift({ x: stone.x, y: stone.y });
  return out;
}

function fromHere(points, stone, guard) {
  const out = [];
  if (stone && stone.alive) out.push({ x: stone.x, y: stone.y });
  const limit = guard ? guard.x + 0.02 : Infinity;
  for (let i = 0; i < (points || []).length; i++) {
    const point = points[i];
    if (stone && stone.alive && point.x < stone.x - 0.02) continue;
    if (point.x > limit) break;
    out.push(point);
  }
  if (guard) out.push({ x: guard.x, y: guard.y });
  return out;
}

function findGuard(state) {
  let guard = null;
  for (let i = 0; i < state.stones.length; i++) {
    const stone = state.stones[i];
    if (!stone.alive || stone.moving) continue;
    if (stone.x < SHEET.hogX || stone.x > SHEET.teeX - SHEET.houseR) continue;
    if (!guard || stone.y < guard.y) guard = stone;
  }
  return guard;
}

function strokeWorld(ctx, cam, points, color, width, dash, stop) {
  if (!points || points.length < 2) return;
  ctx.save();
  ctx.beginPath();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.setLineDash(dash || []);
  let started = false;
  for (let i = 0; i < points.length; i++) {
    if (stop && points[i].x > stop.x + 0.05) break;
    const [sx, sy] = cam.toScreen(points[i].x, points[i].y);
    if (!started) {
      ctx.moveTo(sx, sy);
      started = true;
    } else ctx.lineTo(sx, sy);
  }
  ctx.stroke();
  ctx.restore();
}

function trace(ctx, cam, points, stop) {
  ctx.beginPath();
  let started = false;
  for (let i = 0; i < points.length; i++) {
    if (stop && points[i].x > stop.x) break;
    const [sx, sy] = cam.toScreen(points[i].x, points[i].y);
    if (!started) {
      ctx.moveTo(sx, sy);
      started = true;
    } else ctx.lineTo(sx, sy);
  }
}

function iceBounds(rect) {
  return { x: rect.x + 8, y: rect.y + 10, w: rect.w - 16, h: rect.h - 20 };
}

function placeTag(ctx, label, slots, size, boxes, rect) {
  ctx.font = `700 ${size}px ${SANS}`;
  const w = labelWidth(size, label) + 12;
  const h = size + 8;
  const bounds = iceBounds(rect);
  let chosen = null;
  for (let i = 0; i < slots.length; i++) {
    const px = Math.max(bounds.x, Math.min(slots[i][0], bounds.x + bounds.w - w));
    const py = Math.max(bounds.y, Math.min(slots[i][1], bounds.y + bounds.h - h));
    let blocked = false;
    const list = boxes || [];
    for (let b = 0; b < list.length; b++) {
      const box = list[b];
      if (px < box.r - 0.5 && px + w > box.l + 0.5 && py < box.b - 0.5 && py + h > box.t + 0.5) blocked = true;
    }
    if (!blocked) {
      chosen = [px, py];
      break;
    }
  }
  if (!chosen) chosen = avoidRect(slots[0][0], slots[0][1], w, h, boxes, bounds);
  const blocked = (px, py) => {
    const list = boxes || [];
    for (let b = 0; b < list.length; b++) {
      const box = list[b];
      if (px < box.r - 0.5 && px + w > box.l + 0.5 && py < box.b - 0.5 && py + h > box.t + 0.5) return true;
    }
    return false;
  };
  if (blocked(chosen[0], chosen[1])) {
    let found = null;
    for (let py = bounds.y + bounds.h - h; py >= bounds.y && !found; py -= 6) {
      for (let px = bounds.x; px <= bounds.x + bounds.w - w; px += 8) {
        if (!blocked(px, py)) {
          found = [px, py];
          break;
        }
      }
    }
    if (found) chosen = found;
  }
  tag(ctx, label, chosen[0], chosen[1], size);
  const box = { l: chosen[0], t: chosen[1], r: chosen[0] + w, b: chosen[1] + h };
  if (boxes) boxes.push(box);
  noteLabel('main', box);
}

function tag(ctx, label, x, y, size) {
  ctx.font = `700 ${size}px ${SANS}`;
  const w = labelWidth(size, label) + 12;
  roundBox(ctx, x, y, w, size + 8);
  ctx.fillStyle = PALETTE.ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(label, x + 6, y + 3);
}

function roundBox(ctx, x, y, w, h) {
  roundRect(ctx, x, y, w, h, 8);
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fill();
}
