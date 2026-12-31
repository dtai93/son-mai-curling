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

/** Swept delivery: thick ribbed brush swath BEHIND the stone only, one
 * crisp dashed predicted arc ahead to the ghost on the button. */
export function paintPaths(ctx, cam, state, paths, boxes) {
  const wet = fromCamera(paths.wet, cam);
  notePath('swept', fullPoly(cam, paths.wet));
  if (cam.v6) {
    paintBrushSwath(ctx, cam, state, wet);
    paintPredictedArc(ctx, cam, state, wet);
  } else {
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
  }
  const end = wet[wet.length - 1];
  if (end) paintGhost(ctx, cam, end.x, end.y, state.thrower || 'hong', boxes);
}

function screenPts(cam, points) {
  return points.map((point) => cam.toScreen(point.x, point.y));
}

/** Clip a screen polyline to x <= limit (behind) or x >= limit (ahead),
 * interpolating the cut point so the trail ends exactly at the stone. */
function clipX(pts, limit, behind) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const inside = behind ? pts[i][0] <= limit : pts[i][0] >= limit;
    if (inside) {
      if (out.length === 0 && i > 0) {
        const a = pts[i - 1];
        const b = pts[i];
        const t = (limit - a[0]) / ((b[0] - a[0]) || 1e-9);
        out.push([limit, a[1] + (b[1] - a[1]) * t]);
      }
      out.push(pts[i]);
    } else if (out.length && behind) {
      const a = pts[i - 1];
      const b = pts[i];
      const t = (limit - a[0]) / ((b[0] - a[0]) || 1e-9);
      out.push([limit, a[1] + (b[1] - a[1]) * t]);
      break;
    }
  }
  return out;
}

/** Midpoint-quadratic smoothing, resampled: no kinks, ever. */
function smoothPts(pts, step) {
  if (pts.length < 3) return pts;
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2;
    const my = (pts[i][1] + pts[i + 1][1]) / 2;
    const px = out[out.length - 1][0];
    const py = out[out.length - 1][1];
    const n = Math.max(2, Math.ceil(Math.hypot(mx - px, my - py) / (step || 9)));
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      const x = (1 - t) * (1 - t) * px + 2 * (1 - t) * t * pts[i][0] + t * t * mx;
      const y = (1 - t) * (1 - t) * py + 2 * (1 - t) * t * pts[i][1] + t * t * my;
      out.push([x, y]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/** Trim arc-length from both ends (stone edge to guard edge). */
function trimPolyline(pts, startTrim, endTrim) {
  if (pts.length < 2) return pts;
  const total = pts.reduce((sum, pt, i) => (i ? sum + Math.hypot(pt[0] - pts[i - 1][0], pt[1] - pts[i - 1][1]) : sum), 0);
  const from = Math.min(startTrim, total * 0.45);
  const to = Math.max(from + 4, total - Math.min(endTrim, total * 0.45));
  const out = [];
  let travelled = 0;
  for (let i = 1; i < pts.length; i++) {
    const len = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    for (const target of [from, to]) {
      if (target >= travelled && target <= travelled + len && len > 0) {
        const t = (target - travelled) / len;
        out.push([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t]);
      }
    }
    if (travelled + len > from && travelled + len < to) out.push(pts[i]);
    travelled += len;
  }
  return out.length >= 2 ? out : pts;
}

function strokePts(ctx, pts, color, width, dash) {
  if (pts.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.setLineDash(dash || []);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.setLineDash([]);
}

/** v6.6 gold-white ribbed swath (the legend's SWEPT sample): 30px
 * gold halo, 19px gold body, 10px white core, 2.5px glint, dark
 * lacquer cross-broom ribs every 12px at +-11px so the ribbing
 * reads at dossier scale. Ends at the rear edge of the stone. */
function paintBrushSwath(ctx, cam, state, wet) {
  const stone = state.delivery;
  if (!stone || !stone.alive || wet.length < 2) return;
  const [sx] = cam.toScreen(stone.x, stone.y);
  const rear = sx - drawnRadius(cam, stone);
  const behind = smoothPts(clipX(screenPts(cam, wet), rear, true), 10);
  if (behind.length < 2) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(cam.rect.x, cam.rect.y, cam.rect.w, cam.rect.h);
  ctx.clip();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  strokePts(ctx, behind, 'rgba(242,209,107,0.32)', 30);
  strokePts(ctx, behind, 'rgba(230,184,58,0.82)', 19);
  strokePts(ctx, behind, 'rgba(255,248,220,0.95)', 10);
  strokePts(ctx, behind, 'rgba(255,255,255,0.95)', 2.5);
  ctx.strokeStyle = 'rgba(90,40,10,0.55)';
  ctx.lineWidth = 3;
  let travelled = 0;
  let nextRib = 6;
  for (let i = 1; i < behind.length; i++) {
    const dx = behind[i][0] - behind[i - 1][0];
    const dy = behind[i][1] - behind[i - 1][1];
    const len = Math.hypot(dx, dy);
    if (len < 0.01) continue;
    while (travelled + len >= nextRib) {
      const t = (nextRib - travelled) / len;
      const cx = behind[i - 1][0] + dx * t;
      const cy = behind[i - 1][1] + dy * t;
      const px = -dy / len;
      const py = dx / len;
      ctx.beginPath();
      ctx.moveTo(cx - px * 11, cy - py * 11);
      ctx.lineTo(cx + px * 11, cy + py * 11);
      ctx.stroke();
      nextRib += 12;
    }
    travelled += len;
  }
  ctx.restore();
  notePath('swath', behind);
}

/** One dashed arc from the stone nose to the ghost, nothing thicker. */
function paintPredictedArc(ctx, cam, state, wet) {
  const stone = state.delivery;
  if (!stone || !stone.alive || wet.length < 2) return;
  const [sx] = cam.toScreen(stone.x, stone.y);
  const nose = sx + drawnRadius(cam, stone);
  const ahead = smoothPts(clipX(screenPts(cam, wet), nose, false), 10);
  if (ahead.length < 2) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(cam.rect.x, cam.rect.y, cam.rect.w, cam.rect.h);
  ctx.clip();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  strokePts(ctx, ahead, '#0D94A8', 4.5, [10, 7]);
  ctx.restore();
  notePath('predicted', ahead);
}

/** Unswept dry line: one smooth dashed curve ending cleanly at the
 * guard front edge, its tiny tag tucked 12-22px beside the arc. */
export function paintDryDash(ctx, cam, state, paths, boxes) {
  const guard = findGuard(state, paths.dry);
  const stone = state.delivery;
  if (cam.v6) {
    // The whole unswept trajectory, hack to guard: one smooth curve
    // that starts under the brush swath and splits away below it as
    // sweeping carries the real stone around the guard. (Starting the
    // dash at the moving stone instead drew a near-vertical stub from
    // the swept line down to the guard: sag 0.05 px, an L-hook.)
    const dry = fromCamera(paths.dry, cam).filter(
      (point) => !guard || point.x <= guard.x + 0.02,
    );
    const world = dry.slice();
    if (guard) world.push({ x: guard.x, y: guard.y });
    let pts = smoothPts(screenPts(cam, world), 9);
    pts = trimPolyline(pts, 0, guard ? drawnRadius(cam, guard) : 0);
    ctx.save();
    ctx.beginPath();
    ctx.rect(cam.rect.x, cam.rect.y, cam.rect.w, cam.rect.h);
    ctx.clip();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    strokePts(ctx, pts, 'rgba(42,52,68,0.76)', 3.5, [9, 7]);
    ctx.restore();
    notePath('unswept', pts);
    if (guard && boxes && pts.length > 2) {
      // Anchor the tag on the split-away stretch, ~190 px short of the
      // guard, where the dry arc runs clear of swath, lanes and stones.
      const guardSx = cam.toScreen(guard.x, guard.y)[0];
      let mid = pts[pts.length - 1];
      for (const pt of pts) {
        if (Math.abs(pt[0] - (guardSx - 190)) < Math.abs(mid[0] - (guardSx - 190))) mid = pt;
      }
      const label = 'DRY \u2192 GUARD';
      const size = 13;
      ctx.font = `700 ${size}px ${SANS}`;
      const w = labelWidth(size, label) + 14;
      const h = size + 9;
      // Slots ring the arc so the tag edge stays 12-22px from the line;
      // pick the least-overlapping slot rather than fleeing across ice.
      const slots = [];
      for (const [dx, dy] of [[0, 20], [0, -h - 20], [16, -h / 2], [-w - 16, -h / 2],
        [-w / 2 - 44, 22], [-w / 2 + 44, 22], [-w / 2 - 44, -h - 22], [-w / 2 + 44, -h - 22],
        [-w - 20, 18], [-w - 20, -h - 18], [20, 18], [20, -h - 18]]) {
        slots.push([mid[0] + dx - (dx === 0 ? w / 2 : 0), mid[1] + dy]);
      }
      let best = null;
      let bestScore = Infinity;
      for (const [x, y] of slots) {
        if (x < cam.rect.x + 4 || y < cam.rect.y + 4 || x + w > cam.rect.x + cam.rect.w - 4 || y + h > cam.rect.y + cam.rect.h - 4) continue;
        let score = houseHit(cam, x, y, w, h) ? 100000 : 0;
        for (const box of boxes) {
          const ox = Math.min(x + w, box.r) - Math.max(x, box.l);
          const oy = Math.min(y + h, box.b) - Math.max(y, box.t);
          if (ox > 0 && oy > 0) score += ox * oy;
        }
        if (score < bestScore) { bestScore = score; best = [x, y]; }
      }
      if (best) {
        tag(ctx, label, best[0], best[1], size);
        const box = { l: best[0], t: best[1], r: best[0] + w, b: best[1] + h };
        boxes.push(box);
        noteLabel('main', box);
      }
    }
    return;
  }
  const dry = fromCamera(paths.dry, cam).filter((point) => !guard || point.x <= guard.x + 0.02);
  ctx.save();
  ctx.beginPath();
  ctx.rect(cam.rect.x, cam.rect.y, cam.rect.w, cam.rect.h);
  ctx.clip();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  strokePts(ctx, smoothPts(screenPts(cam, dry), 9), 'rgba(42,52,68,0.76)', 3.5, [9, 7]);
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
export function paintFlights(ctx, cam, flights, state) {
  const prepared = flightPolys(cam, flights, state);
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
  // Record the full curled delivery trace hack->rest, not the on-ice
  // tail: clipping to the zoomed rect left a near-straight segment
  // (sag 6.89 px) that hid the delivery curl the replay is about.
  if (deliveryPts) notePath('replay', deliveryPts);
}

/** Arrowheads and short-trace extensions sit above the rocks. */
export function paintFlightArrows(ctx, cam, flights, state) {
  const prepared = flightPolys(cam, flights, state);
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
  let n = 0;
  for (const flight of prepared) if (flight.arrow) notePath(`arrow-${++n}`, flight.pts);
}


/** BEFORE ghost stones at exact pre-impact spots: alpha 0.35, dashed
 * gold outline, drawn before flights, stones and arrows. */
export function paintBeforeGhosts(ctx, cam, state) {
  let before = (state && state.beforeStones) || [];
  if (!before.length && state && state.flights) {
    before = state.flights.filter((flight) => flight.team === 'bach' && flight.points && flight.points.length)
      .map((flight) => ({ team: 'bach', x: flight.points[0].x, y: flight.points[0].y }));
  }
  const now = (state && state.stones) || [];
  for (const stone of before) {
    const settled = now.some((live) => live.alive && live.team === stone.team
      && Math.hypot(live.x - stone.x, live.y - stone.y) < 0.3);
    if (settled) continue;
    const [sx, sy] = cam.toScreen(stone.x, stone.y);
    const r = drawnRadius(cam, stone);
    drawStone(ctx, sx, sy, r, stone.team, stone.handle || 0, 0.35);
    ctx.save();
    ctx.setLineDash([7, 6]);
    ctx.strokeStyle = '#C9A227';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx, sy, r + 3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    noteBox('main', { l: sx - r - 3, t: sy - r - 3, r: sx + r + 3, b: sy + r + 3, kind: 'before-ghost' });
  }
}

function nearestBefore(state, point) {
  const before = (state && state.beforeStones) || [];
  let best = null;
  let dist = 1.0;
  for (const stone of before) {
    if (stone.team !== 'bach') continue;
    const d = Math.hypot(stone.x - point.x, stone.y - point.y);
    if (d < dist) {
      dist = d;
      best = stone;
    }
  }
  return best;
}

/** TEE / BACK label boxes at the bottom ice edge (same geometry the
 * sheet painter records), inflated for arrow routing. */
function teeBackBoxes(cam) {
  const y = cam.rect.y + cam.rect.h - 22;
  return [SHEET.teeX, SHEET.backX].map((wx) => {
    const sx = cam.toScreen(wx, 0)[0];
    return { l: sx - 26, t: y - 6, r: sx + 26, b: y + 22 };
  });
}

function segHitsBox(a, b, box) {
  const steps = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4));
  for (let i = 0; i <= steps; i++) {
    const x = a[0] + ((b[0] - a[0]) * i) / steps;
    const y = a[1] + ((b[1] - a[1]) * i) / steps;
    if (x > box.l && x < box.r && y > box.t && y < box.b) return true;
  }
  return false;
}

/** Route an exit arrow above any TEE/BACK label it would cross. */
function detourLabels(cam, pts) {
  const labels = teeBackBoxes(cam);
  let out = pts;
  for (const box of labels) {
    const next = [];
    for (let i = 0; i < out.length; i++) {
      if (i > 0 && segHitsBox(out[i - 1], out[i], box)) {
        next.push([box.l - 10, box.t - 14]);
        next.push([box.r + 10, box.t - 14]);
        next.push([box.r + 10, box.b + 10]);
      }
      next.push(out[i]);
    }
    out = next;
  }
  return out;
}

/** Clip a screen polyline to a rect (Liang-Barsky per segment). */
function clipPolylineRect(pts, rect) {
  const out = [];
  const push = (pt) => {
    const last = out[out.length - 1];
    if (!last || Math.hypot(pt[0] - last[0], pt[1] - last[1]) > 0.5) out.push(pt);
  };
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    let t0 = 0;
    let t1 = 1;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const edges = [[-dx, a[0] - rect.l], [dx, rect.r - a[0]], [-dy, a[1] - rect.t], [dy, rect.b - a[1]]];
    let ok = true;
    for (const [p, q] of edges) {
      if (Math.abs(p) < 1e-9) {
        if (q < 0) { ok = false; break; }
      } else {
        const t = q / p;
        if (p < 0) t0 = Math.max(t0, t);
        else t1 = Math.min(t1, t);
        if (t0 > t1) { ok = false; break; }
      }
    }
    if (!ok) continue;
    push([a[0] + dx * t0, a[1] + dy * t0]);
    push([a[0] + dx * t1, a[1] + dy * t1]);
  }
  return out.length >= 2 ? out : pts;
}

export function flightPolys(cam, flights, state) {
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
    const color = strike ? '#0D94A8' : '#D7263D';
    if (!strike) {
      if (points[0].x > SHEET.hogX) continue;
      out.push({ pts, tail: null, tip: null, ang: 0, color, width: 4, arrow: false });
      continue;
    }
    const exit = exitAlong(cam, points, dir);
    const before = nearestBefore(state, points[0]);
    if (before) exit.poly[0] = cam.toScreen(before.x, before.y);
    exit.poly = detourLabels(cam, exit.poly);
    // Arrows end inside the ice rect, never into the analysis panel:
    // clip the routed polyline to the rect (inset for the arrowhead)
    // and re-aim the head along the clipped final segment.
    exit.poly = clipPolylineRect(exit.poly, {
      l: cam.rect.x + 10, t: cam.rect.y + 10,
      r: cam.rect.x + cam.rect.w - 10, b: cam.rect.y + cam.rect.h - 10,
    });
    if (exit.poly.length >= 2) {
      const tip = exit.poly[exit.poly.length - 1];
      const prev = exit.poly[exit.poly.length - 2];
      exit.tip = tip;
      exit.ang = Math.atan2(tip[1] - prev[1], tip[0] - prev[0]);
      if (exit.tailFrom) exit.tailFrom = prev;
    }
    out.push({
      pts: exit.poly,
      tail: exit.extended ? [exit.tailFrom, exit.tip] : null,
      tip: exit.tip,
      ang: exit.ang,
      color,
      width: 6,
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
  drawStone(ctx, sx, sy, r, team, 0.4, 0.40);
  ctx.save();
  ctx.setLineDash([]);
  ctx.strokeStyle = '#FFF8EC';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(sx, sy, r + 4, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  const ghost = { l: sx - r - 4, t: sy - r - 4, r: sx + r + 4, b: sy + r + 4 };
  if (boxes) boxes.push(ghost);
  noteBox('main', { ...ghost, kind: 'ghost' });
  return { sx, sy, r };
}

/** Spin indicator only. No speed streaks behind the stone (v6.2 F2):
 * the ribbed brush swath behind + one dashed arc ahead are the only
 * trails, so nothing reads as a faint gray dual-track artifact. */
export function paintMotion(ctx, cam, state) {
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
    // v6.6 cover fix: open ice above-right of the moving stone,
    // right of the upper sweeper and below the story banner. The
    // old slots all hit a figure/broom/stone on the cover frame
    // and avoidRect then slid the pill down onto the lower
    // sweeper's feet and over the GOLD-JADE KNOT tag.
    [sx + 8, sy - 172],
    [sx + 8, sy + 128],
  ];
  const bounds = { x: cam.rect.x + 8, y: cam.rect.y + 8, w: cam.rect.w - 16, h: cam.rect.h - 16 };
  let chosen = null;
  for (const [x, y] of slots) {
    const px = Math.max(bounds.x, Math.min(x, bounds.x + bounds.w - w));
    const py = Math.max(bounds.y, Math.min(y, bounds.y + bounds.h - h));
    let hit = houseHit(cam, px, py, w, h);
    for (const box of boxes || []) {
      if (px < box.r && px + w > box.l && py < box.b && py + h > box.t) hit = true;
    }
    if (!hit) { chosen = [px, py]; break; }
  }
  if (!chosen) {
    // Grid fallback: nearest spot to the stone that clears every
    // reserved box (figures, tags, legend, stones) with padding,
    // so the pill never lands on a person or another tag. Coarse
    // step keeps this cheap on live frames; avoidRect is only the
    // last resort when no clean spot exists at all.
    for (const pad of [6, 0]) {
      let best = null;
      for (let py = bounds.y; py <= bounds.y + bounds.h - h; py += 8) {
        for (let px = bounds.x; px <= bounds.x + bounds.w - w; px += 8) {
          if (houseHit(cam, px, py, w, h)) continue;
          let hit = false;
          for (const box of boxes || []) {
            if (px - pad < box.r && px + w + pad > box.l
              && py - pad < box.b && py + h + pad > box.t) { hit = true; break; }
          }
          if (hit) continue;
          const dist = Math.hypot(px + w / 2 - sx, py + h / 2 - sy);
          if (!best || dist < best.dist) best = { px, py, dist };
        }
      }
      if (best) { chosen = [best.px, best.py]; break; }
    }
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
  const starR = 16;
  ctx.save();
  ctx.beginPath();
  ctx.rect(cam.rect.x, cam.rect.y, cam.rect.w, cam.rect.h);
  ctx.clip();
  for (let i = 0; i < list.length && i < 2; i++) {
    const [sx, sy] = cam.toScreen(list[i].x, list[i].y);
    drawStar(ctx, sx, sy, starR, String(i + 1));
    noteBox('main', { l: sx - starR - 3, t: sy - starR - 3, r: sx + starR + 3, b: sy + starR + 3, kind: 'impact' });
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

function findGuard(state, dry) {
  let guard = null;
  let best = Infinity;
  for (let i = 0; i < state.stones.length; i++) {
    const stone = state.stones[i];
    if (!stone.alive || stone.moving) continue;
    if (stone.x < SHEET.hogX || stone.x > SHEET.teeX - SHEET.houseR) continue;
    let dist = 0;
    if (dry && dry.length) {
      dist = Infinity;
      for (const point of dry) dist = Math.min(dist, Math.hypot(point.x - stone.x, point.y - stone.y));
    }
    if (dist < best) {
      best = dist;
      guard = stone;
    }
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

function placeTag(ctx, label, slots, size, boxes, rect, cam) {
  ctx.font = `700 ${size}px ${SANS}`;
  const w = labelWidth(size, label) + 12;
  const h = size + 8;
  const bounds = iceBounds(rect);
  let chosen = null;
  for (let i = 0; i < slots.length; i++) {
    const px = Math.max(bounds.x, Math.min(slots[i][0], bounds.x + bounds.w - w));
    const py = Math.max(bounds.y, Math.min(slots[i][1], bounds.y + bounds.h - h));
    let blocked = houseHit(cam, px, py, w, h);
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
    if (houseHit(cam, px, py, w, h)) return true;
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

function houseHit(cam, x, y, w, h) {
  if (!cam) return false;
  const [hx, hy] = cam.toScreen(SHEET.teeX, 0);
  const hr = SHEET.houseR * cam.ppm;
  const cx = Math.max(x, Math.min(hx, x + w));
  const cy = Math.max(y, Math.min(hy, y + h));
  return Math.hypot(cx - hx, cy - hy) < hr + 2;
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
