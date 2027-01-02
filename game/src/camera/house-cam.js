/** House camera: centimetre measures to the button, PiP projection and
 * clean tactical House Cam overlay (no % bubbles, FIX9 Part D). Extracted
 * verbatim from house-cam-measures-cm-distances.js (FIX9 Part A); every
 * FIX5 number is unchanged, including HOUSE_PIP_RECT {x:938,y:64,w:330,h:240}.
 * No imports: SHEET/PALETTE arrive through the createHouseCam binder. */

/** House Cam tactical rectangle in 1280x800 frame pixels (FIX4 item 0: about 330x240, top-right). Excluded from the opaque-UI gate. */
export const HOUSE_PIP_RECT = Object.freeze({ x: 938, y: 64, w: 330, h: 240 });

/**
 * Orthographic house frustum half-height in metres (spec section 5: 2.6 m).
 * The half-width is derived from the 330x240 PiP aspect instead of the
 * square 2.6 m in the spec table, so rendering into the PiP viewport
 * does not stretch the house rings horizontally. One uniform
 * pixels-per-metre scale then serves both axes, and the projection
 * helpers below line up exactly with the rendered PiP underneath the
 * tactical overlay.
 */
export const HOUSE_CAM_HALF_HEIGHT_M = 2.6;
export const HOUSE_CAM_HALF_WIDTH_M = HOUSE_CAM_HALF_HEIGHT_M * (HOUSE_PIP_RECT.w / HOUSE_PIP_RECT.h);

/** FIX4 item 0 plan-arrow colours: come-around/draw gold, takeout red, freeze jade. */
export const PLAN_ARROW_COLOURS = Object.freeze({
  come: '#E8A812', 'come-around': '#E8A812', draw: '#E8A812',
  takeout: '#E83A1E', double: '#E83A1E', freeze: '#0E9C7A',
});

/** FIX5 item 6: minimum visual gap (px) between a win % bubble and
 * everything else in the House Cam: other bubbles, stone discs,
 * arrow strokes, the footer pill and the outer ring. */
export const HOUSE_BUBBLE_GAP_PX = 6;
/**
 * Bind the house-cam code to the game's SHEET/PALETTE. Returns BUTTON
 * (derived from SHEET.teeX, as before) and every measure/project/bubble/
 * overlay function with its original signature and behaviour.
 */
export function createHouseCam(deps) {
  const { SHEET, PALETTE } = deps;

  /** Button position in sheet coordinates: x along the sheet, y across it (world Z). */
  const BUTTON = Object.freeze({ x: SHEET.teeX, y: 0 });

  const TEAM_COLOURS = { hong: PALETTE.cinnabar, bach: PALETTE.jade };

  // The renderer calls drawHouseCamOverlay(hudCtx, stones) with no plan
  // data, but the HUD (drawn just before the overlay) owns the real
  // planOutcomes, so it hands them over here each frame. Options.plans
  // on the overlay call wins when a caller supplies it directly.
  let houseCamPlans = null;
  let houseCamThrower = null;
  function setHouseCamPlans(plans, thrower) {
    houseCamPlans = Array.isArray(plans) && plans.length ? plans.slice(0, 3) : null;
    houseCamThrower = thrower || null;
  }

  function stoneRadius(stone) {
    return stone && Number.isFinite(stone.r) && stone.r > 0 ? stone.r : SHEET.stoneR;
  }

  /**
   * Centimetre measure for one stone: distance from its centre to the button
   * minus the stone radius, in centimetres, rounded. Negative means the stone
   * covers the button. This is the spec M3 formula, kept literal (no clamp).
   */
  function measureStoneCm(stone) {
    if (!stone || !Number.isFinite(stone.x) || !Number.isFinite(stone.y)) return null;
    const distM = Math.hypot(stone.x - BUTTON.x, stone.y - BUTTON.y);
    return Math.round((distM - stoneRadius(stone)) * 100);
  }

  /**
   * Every live stone measured to the button, nearest first. Deterministic
   * tie-break by team then id so equal distances never reorder between runs.
   * inHouse matches rules.js measureButtonDistances (dist <= houseR + r*0.92).
   */
  function measureHouseStones(stones) {
    const out = [];
    for (const stone of Array.isArray(stones) ? stones : []) {
      if (!stone || stone.alive === false) continue;
      if (!Number.isFinite(stone.x) || !Number.isFinite(stone.y)) continue;
      const distM = Math.hypot(stone.x - BUTTON.x, stone.y - BUTTON.y);
      const r = stoneRadius(stone);
      out.push({
        id: stone.id,
        team: stone.team,
        x: stone.x,
        y: stone.y,
        distM,
        cm: Math.round((distM - r) * 100),
        inHouse: distM <= SHEET.houseR + r * 0.92,
        stone,
      });
    }
    out.sort((a, b) => (a.distM - b.distM)
      || String(a.team).localeCompare(String(b.team))
      || String(a.id).localeCompare(String(b.id)));
    out.forEach((entry, i) => { entry.rank = i + 1; });
    return out;
  }

  /** The two nearest live stones to the button: shot rock first, then #2. */
  function nearestTwoStones(stones) {
    return measureHouseStones(stones).slice(0, 2);
  }

  /** Label for one measured entry, e.g. "SHOT ROCK 12 cm" or "#2 38 cm". */
  function measureLabel(entry) {
    if (!entry) return '';
    const head = entry.rank === 1 && entry.inHouse ? 'SHOT ROCK' : `#${entry.rank}`;
    return `${head} ${entry.cm} cm`;
  }

  /** One-line summary for the PiP, e.g. "SHOT ROCK 12 cm · #2 38 cm". */
  function houseMeasureSummary(stones) {
    const nearest = nearestTwoStones(stones);
    if (!nearest.length) return 'NO MEASURE';
    return nearest.map(measureLabel).join(' · ');
  }

  /** Uniform PiP scale in pixels per metre for a rect (default HOUSE_PIP_RECT). */
  function housePipPxPerMetre(rect = HOUSE_PIP_RECT) {
    return Math.min(rect.w / (2 * HOUSE_CAM_HALF_WIDTH_M), rect.h / (2 * HOUSE_CAM_HALF_HEIGHT_M));
  }

  /**
   * Project a sheet point (x along sheet, y across sheet = world Z) into PiP
   * frame pixels. The house camera looks straight down with sheet +X pointing
   * up in the PiP, so larger x is higher on screen and larger y is to the
   * right. Matches the orthographic rig in
   * broadcast-cameras-3d-follow-aim-house-pip-replay.js exactly.
   */
  function projectHousePip(x, y, rect = HOUSE_PIP_RECT) {
    const scale = housePipPxPerMetre(rect);
    const px = rect.x + rect.w / 2 + (y - BUTTON.y) * scale;
    const py = rect.y + rect.h / 2 - (x - BUTTON.x) * scale;
    return {
      x: px,
      y: py,
      inside: px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h,
    };
  }

  /** Radius in PiP pixels of a stone as rendered (visual radius, config scale). */
  function housePipStoneRadiusPx(rect = HOUSE_PIP_RECT) {
    return SHEET.stoneR * SHEET.stoneScale * housePipPxPerMetre(rect);
  }

  function roundedRectPath(g, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + rr, y);
    g.lineTo(x + w - rr, y);
    g.arcTo(x + w, y, x + w, y + rr, rr);
    g.lineTo(x + w, y + h - rr);
    g.arcTo(x + w, y + h, x + w - rr, y + h, rr);
    g.lineTo(x + rr, y + h);
    g.arcTo(x, y + h, x, y + h - rr, rr);
    g.lineTo(x, y + rr);
    g.arcTo(x, y, x + rr, y, rr);
    g.closePath();
  }

  /** Largest font size <= size at which the whole string fits maxW (no truncation). */
  function fitFont(g, str, size, maxW) {
    let fitted = size;
    g.font = `bold ${fitted}px system-ui, sans-serif`;
    while (fitted > 12 && g.measureText(str).width > maxW) {
      fitted -= 0.5;
      g.font = `bold ${fitted}px system-ui, sans-serif`;
    }
    return fitted;
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  /** Sheet-space target of one plan arrow: its real simulated stop point,
   * except a takeout, whose arrow ends on the shot rock it removes (the
   * nearest live stone of the other team), and a freeze with no stop
   * point, which bites the front of that same stone. */
  function planArrowTarget(plan, ranked, thrower) {
    const id = plan.id || plan.callId || '';
    const opp = thrower === 'bach' ? 'hong' : 'bach';
    const shotRock = ranked.find((entry) => entry.team === opp) || ranked[0] || null;
    if ((id === 'takeout' || id === 'double') && shotRock) {
      return { x: shotRock.x, y: shotRock.y };
    }
    if (Number.isFinite(plan.stopX) && Number.isFinite(plan.stopY)) {
      return { x: plan.stopX, y: plan.stopY };
    }
    if (id === 'freeze' && shotRock) {
      return { x: shotRock.x - SHEET.stoneR * 1.7, y: shotRock.y };
    }
    return { x: BUTTON.x, y: BUTTON.y };
  }

  function bubbleBox(cx, cy, w, h) {
    return { x: cx - w / 2, y: cy - h / 2, w, h, cx, cy };
  }

  /** Distance from a point to a rect (0 when inside). */
  function distPointRect(px, py, b) {
    const dx = Math.max(b.x - px, 0, px - (b.x + b.w));
    const dy = Math.max(b.y - py, 0, py - (b.y + b.h));
    return Math.hypot(dx, dy);
  }

  /** Separation between two rects (0 when they overlap or touch). */
  function rectGap(a, b) {
    const dx = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w), 0);
    const dy = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h), 0);
    return Math.hypot(dx, dy);
  }

  function distPointSegment(px, py, ax, ay, bx, by) {
    const vx = bx - ax; const vy = by - ay;
    const len2 = vx * vx + vy * vy;
    const t = len2 ? clamp(((px - ax) * vx + (py - ay) * vy) / len2, 0, 1) : 0;
    return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
  }

  /** Distance from a segment to a rect (0 when they cross/touch). */
  function distSegmentRect(ax, ay, bx, by, b) {
    if (distPointRect(ax, ay, b) === 0 || distPointRect(bx, by, b) === 0) return 0;
    let d = Math.min(distPointRect(ax, ay, b), distPointRect(bx, by, b));
    for (const [cx, cy] of [[b.x, b.y], [b.x + b.w, b.y],
      [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]]) {
      d = Math.min(d, distPointSegment(cx, cy, ax, ay, bx, by));
    }
    // A segment can cross the rect with both ends outside and every
    // corner far from it only by passing through; sample the middle.
    if (distPointRect((ax + bx) / 2, (ay + by) / 2, b) === 0) return 0;
    return d;
  }

  /** Sampled polyline of one plan arrow, exactly as drawn below. */
  function arrowCurvePoints(arrow) {
    const bend = 26 * (arrow.spin >= 0 ? 1 : -1);
    const cx = (arrow.from.x + arrow.tip.x) / 2 + bend;
    const cy = (arrow.from.y + arrow.tip.y) / 2;
    const pts = [];
    for (let i = 0; i <= 24; i += 1) {
      const t = i / 24; const u = 1 - t;
      pts.push({
        x: u * u * arrow.from.x + 2 * u * t * cx + t * t * arrow.tip.x,
        y: u * u * arrow.from.y + 2 * u * t * cy + t * t * arrow.tip.y,
      });
    }
    return pts;
  }

  /**
   * FIX5 item 6 declutter: place each plan win % bubble at its arrow
   * END, outside the rings, never overlapping another bubble, a stone
   * disc, an arrow stroke, a measure line, the footer/title pill or
   * the frame, with at least HOUSE_BUBBLE_GAP_PX of clear space.
   *
   * Search order per bubble (selected plan first, so the hero plan
   * keeps the prime spot): nudge along the arrow's own line (entry
   * point -> tip, extended past the tip) in 2 px steps until free;
   * then the same ray shifted sideways by growing offsets; then a
   * 4 px grid over the whole PiP ordered by distance to the ray's
   * exit point. The first fully-free candidate wins, so a free spot
   * is always found when one exists on the grid; if the PiP were so
   * crowded that none exists, the least-violating grid spot is used.
   *
   * env: { rect, button, ringRPx, stones:[{x,y,r}], arrows:[{from,
   * tip, spin, selected, win, label, w, h}], lines:[{from,to}],
   * pills:[{x,y,w,h}] }. Returns one box {x,y,w,h,cx,cy,label} (or
   * null for a plan with no win %) per arrow, in arrow order.
   */
  function placeHouseCamBubbles(env) {
    const { rect, button, ringRPx } = env;
    const gap = HOUSE_BUBBLE_GAP_PX;
    const curves = env.arrows.map(arrowCurvePoints);
    const placed = [];
    const boxes = env.arrows.map(() => null);

    // 0 when the box is fully clear; otherwise the summed shortfall
    // in px, used only to rank spots when nothing is fully clear.
    const violation = (box) => {
      let v = 0;
      const short = (need, have) => { if (have < need) v += need - have; };
      short(8, box.x - rect.x);
      short(8, box.y - rect.y);
      short(8, (rect.x + rect.w) - (box.x + box.w));
      short(8, (rect.y + rect.h) - (box.y + box.h));
      // Whole bubble outside the outer ring, plus the gap.
      short(ringRPx + gap, distPointRect(button.x, button.y, box));
      for (const stone of env.stones) {
        if (stone.x < rect.x - stone.r || stone.x > rect.x + rect.w + stone.r
          || stone.y < rect.y - stone.r || stone.y > rect.y + stone.h + stone.r) continue;
        short(stone.r + gap + 1, distPointRect(stone.x, stone.y, box));
      }
      env.arrows.forEach((arrow, ai) => {
        // Gap is measured from the stroke edge, not the centreline:
        // selected arrows paint an 8 px white under-stroke.
        const need = gap + (arrow.selected ? 4 : 2);
        const pts = curves[ai];
        for (let i = 0; i + 1 < pts.length; i += 1) {
          const d = distSegmentRect(pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y, box);
          if (d < need) { v += need - d; break; }
        }
      });
      for (const line of env.lines || []) {
        short(gap + 2, distSegmentRect(line.from.x, line.from.y, line.to.x, line.to.y, box));
      }
      for (const pill of env.pills || []) short(gap + 1, rectGap(box, pill));
      for (const other of placed) short(gap + 2, rectGap(box, other));
      return v;
    };

    const order = env.arrows.map((arrow, i) => i)
      .sort((a, b) => (env.arrows[b].selected ? 1 : 0) - (env.arrows[a].selected ? 1 : 0));
    for (const i of order) {
      const arrow = env.arrows[i];
      if (arrow.win == null) continue;
      // Direction of travel along the arrow: entry -> tip, extended
      // past the tip so the bubble lands beyond the arrow END. The
      // entry points are spread by aim line, so the three extensions
      // fan out to different sides of the house instead of stacking.
      let dx = arrow.tip.x - arrow.from.x;
      let dy = arrow.tip.y - arrow.from.y;
      if (Math.hypot(dx, dy) < 1) { dx = arrow.tip.x - button.x; dy = arrow.tip.y - button.y; }
      if (Math.hypot(dx, dy) < 1) { dx = 0; dy = -1; }
      const len = Math.hypot(dx, dy); dx /= len; dy /= len;

      let best = null;
      const tryAt = (cx, cy) => {
        const box = bubbleBox(cx, cy, arrow.w, arrow.h);
        const v = violation(box);
        if (!best || v < best.v) best = { box, v };
        return v === 0;
      };
      let done = false;
      // 1) Nudge along the arrow line until free.
      for (let t = 14; t <= 440 && !done; t += 2) {
        done = tryAt(arrow.tip.x + dx * t, arrow.tip.y + dy * t);
      }
      // 2) Same ray, shifted sideways by growing offsets.
      for (const off of [10, -10, 18, -18, 26, -26, 36, -36, 48, -48, 64, -64, 84, -84]) {
        if (done) break;
        for (let t = 14; t <= 440 && !done; t += 4) {
          done = tryAt(arrow.tip.x + dx * t - dy * off, arrow.tip.y + dy * t + dx * off);
        }
      }
      // 3) Whole-PiP grid, nearest the ray exit point first.
      if (!done) {
        const idealX = clamp(arrow.tip.x + dx * 150, rect.x + arrow.w / 2 + 8, rect.x + rect.w - arrow.w / 2 - 8);
        const idealY = clamp(arrow.tip.y + dy * 150, rect.y + arrow.h / 2 + 8, rect.y + rect.h - arrow.h / 2 - 8);
        const grid = [];
        for (let cy = rect.y + arrow.h / 2 + 8; cy <= rect.y + rect.h - arrow.h / 2 - 8; cy += 4) {
          for (let cx = rect.x + arrow.w / 2 + 8; cx <= rect.x + rect.w - arrow.w / 2 - 8; cx += 4) {
            grid.push([Math.hypot(cx - idealX, cy - idealY), cx, cy]);
          }
        }
        grid.sort((a, b) => a[0] - b[0]);
        for (const [, cx, cy] of grid) { if (tryAt(cx, cy)) break; }
      }
      best.box.label = arrow.label;
      boxes[i] = best.box;
      placed.push(best.box);
    }
    return boxes;
  }

  /**
   * Draw the FIX4 tactical House Cam on a 2D canvas context: a clean
   * top-down house (pale ice, blue/white/red rings, tee and centre
   * lines) painted over the WebGL PiP, every live stone as a
   * team-coloured disc with a dark outline, the three counting stones
   * numbered 1/2/3 on the disc, measure lines from the button to the
   * two nearest, the three plan paths as curved arrows (come-around
   * gold, takeout red, freeze jade) ending at their real stop/target
   * with no % bubbles (FIX9 Part D; one HOUSE CAM header label
   * top-left, options.title overrides it),
   * and the cm summary pill (shot rock, #2 and #3). Plans come from
   * options.plans or setHouseCamPlans (the HUD hands over the real
   * planOutcomes each frame; the renderer passes only stones).
   * Returns layout data for the sidecar: rect, summary, per-stone
   * measures (nearest two, the cm gate contract) and tactical
   * { stones: ranked discs with numbers, arrows: plan arrows drawn }.
   */
  function drawHouseCamOverlay(g, stones, options = {}) {
    const rect = options.rect || HOUSE_PIP_RECT;
    // FIX9 Part I: with a FORECAST line the panel is stacked rows
    // that never overlap: header (30px), house diagram, a 10px clear
    // gap, the FORECAST row (26px) on the plain light panel, then
    // the SHOT ROCK pill (34px incl. bottom margin). The caller
    // extends the panel downward (at most 20px past Part G) and the
    // diagram is drawn slightly smaller (92% scale), centred in its
    // own row and clipped to it, so the outer blue ring, every
    // stone and both trajectory lines end inside the diagram row,
    // at least 8px clear of the FORECAST text below.
    const forecastLine = options.forecastLine ? String(options.forecastLine) : '';
    let diagramRect = null;
    let forecastY = null;
    let viewRect = rect;
    if (forecastLine) {
      const headerH = 30;
      const gapH = 10;
      const forecastH = 26;
      const footerH = 34;
      diagramRect = {
        x: rect.x + 6,
        y: rect.y + headerH,
        w: rect.w - 12,
        h: rect.h - headerH - gapH - forecastH - footerH,
      };
      forecastY = diagramRect.y + diagramRect.h + gapH + forecastH / 2;
      const baseScale = housePipPxPerMetre({ w: rect.w, h: rect.h - 35 });
      const fitScale = (diagramRect.h / 2 - 6) / SHEET.houseR;
      const scale = Math.min(baseScale * 0.92, fitScale);
      const viewH = 2 * HOUSE_CAM_HALF_HEIGHT_M * scale;
      viewRect = {
        x: rect.x,
        y: diagramRect.y + diagramRect.h / 2 - viewH / 2,
        w: rect.w,
        h: viewH,
      };
    }
    // FIX9 Part D: clean House Cam — numbered stones, swept/unswept
    // mini-arcs and the cm measure bar only, no floating % bubbles
    // (they duplicated the forecast data). One crisp HOUSE CAM header
    // label top-left; options.title still overrides it.
    const title = options.title == null ? 'HOUSE CAM' : String(options.title);
    const ranked = measureHouseStones(stones);
    const nearest = ranked.slice(0, 2);
    const summary = ranked.length
      ? ranked.slice(0, 3).map(measureLabel).join(' · ')
      : 'NO MEASURE';
    const buttonPx = projectHousePip(BUTTON.x, BUTTON.y, viewRect);
    const stoneRPx = housePipStoneRadiusPx(viewRect);
    const scale = housePipPxPerMetre(viewRect);
    const plans = (Array.isArray(options.plans) && options.plans.length
      ? options.plans : houseCamPlans) || [];
    const thrower = options.thrower || houseCamThrower || 'hong';

    const measures = nearest.map((entry) => {
      const to = projectHousePip(entry.x, entry.y, viewRect);
      return {
        rank: entry.rank,
        id: entry.id,
        team: entry.team,
        cm: entry.cm,
        inHouse: entry.inHouse,
        label: measureLabel(entry),
        from: { x: buttonPx.x, y: buttonPx.y },
        to: { x: to.x, y: to.y },
      };
    });
    const tacticalStones = ranked.map((entry) => {
      const at = projectHousePip(entry.x, entry.y, viewRect);
      return {
        rank: entry.rank, id: entry.id, team: entry.team, cm: entry.cm,
        inHouse: entry.inHouse,
        number: entry.rank <= 3 && entry.inHouse ? entry.rank : null,
        x: at.x, y: at.y, r: stoneRPx,
      };
    });
    const arrows = plans.slice(0, 3).map((plan, i) => {
      const id = plan.id || plan.callId || '';
      const target = planArrowTarget(plan, ranked, thrower);
      const tip = projectHousePip(target.x, target.y, viewRect);
      // Entry at the front (bottom) edge of the tactical view, spread by
      // the plan's real aim line so the three paths stay separate.
      const aimY = Number.isFinite(plan.aimY) ? plan.aimY : (i - 1) * 0.8;
      const from = projectHousePip(BUTTON.x - HOUSE_CAM_HALF_HEIGHT_M + 0.12,
        clamp(aimY * 0.55, -1.6, 1.6), viewRect);
      const win = plan.win != null ? plan.win
        : plan.winPct != null ? plan.winPct : null;
      return {
        id,
        color: PLAN_ARROW_COLOURS[id] || PALETTE.gold,
        win: win == null ? null : Math.round(win),
        selected: !!plan.selected,
        stopCm: plan.stopCm == null ? null : plan.stopCm,
        from, tip,
        spin: Number.isFinite(plan.spin) ? plan.spin : (i === 0 ? -1 : 1),
      };
    });
    const tactical = { w: viewRect.w, h: viewRect.h, stones: tacticalStones, arrows };

    const footerRect = { x: rect.x + 8, y: rect.y + rect.h - 34, w: rect.w - 16, h: 26 };
    // FIX9 Part D: no % bubbles are placed or drawn; arrows carry no
    // bubble geometry in the sidecar either.
    arrows.forEach((arrow) => { arrow.bubble = null; });

    if (!g) return { rect: { ...rect }, title, summary, forecastLine: forecastLine || null, forecastY, diagramRect, button: buttonPx, measures, tactical };

    g.save();
    // Clean top-down ice + rings, clipped to the PiP interior. This
    // covers the WebGL PiP with the readable tactical drawing.
    g.save();
    roundedRectPath(g, rect.x + 3, rect.y + 3, rect.w - 6, rect.h - 6, 10);
    g.clip();
    // FIX9 Part M: dark-lacquer broadcast housing integrated with the
    // scoreboard; pale ice lives cleanly inside the house diagram inset.
    g.fillStyle = 'rgba(38,14,11,0.95)';
    g.fillRect(rect.x, rect.y, rect.w, rect.h);
    const inset = diagramRect || { x: rect.x + 8, y: rect.y + 28, w: rect.w - 16, h: rect.h - 66 };
    roundedRectPath(g, inset.x, inset.y, inset.w, inset.h, 8);
    const iceGrad = g.createLinearGradient
      ? g.createLinearGradient(inset.x, inset.y, inset.x, inset.y + inset.h) : null;
    if (iceGrad && iceGrad.addColorStop) {
      iceGrad.addColorStop(0, '#F5FAFF');
      iceGrad.addColorStop(1, '#DCEBF5');
      g.fillStyle = iceGrad;
    } else {
      g.fillStyle = PALETTE.ice;
    }
    g.fill();
    g.lineWidth = 1.5;
    g.strokeStyle = 'rgba(238,198,102,0.55)';
    g.stroke();
    // FIX9 Part I: everything diagrammatic (sheet lines, rings,
    // arrows, measure lines, stones) is clipped to the diagram row
    // so nothing can run through the FORECAST line below it.
    const clipRect = diagramRect || rect;
    if (diagramRect) {
      g.save();
      g.beginPath();
      g.rect(diagramRect.x, diagramRect.y, diagramRect.w, diagramRect.h);
      g.clip();
    }
    // Sheet lines: centre line (vertical, sheet +X is up), tee line and
    // back line (horizontal).
    g.strokeStyle = 'rgba(31,95,191,0.35)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(buttonPx.x, clipRect.y);
    g.lineTo(buttonPx.x, clipRect.y + clipRect.h);
    g.moveTo(clipRect.x, buttonPx.y);
    g.lineTo(clipRect.x + clipRect.w, buttonPx.y);
    const backY = projectHousePip(SHEET.backX, 0, viewRect).y;
    g.moveTo(clipRect.x, backY);
    g.lineTo(clipRect.x + clipRect.w, backY);
    g.stroke();
    // House rings, outside in: blue 12-ft, white 8-ft, red 4-ft, button.
    const ring = (radiusM, colour) => {
      g.beginPath();
      g.arc(buttonPx.x, buttonPx.y, radiusM * scale, 0, Math.PI * 2);
      g.fillStyle = colour;
      g.fill();
    };
    ring(SHEET.houseR, PALETTE.houseBlue);
    ring(SHEET.ring8, PALETTE.houseWhite);
    ring(SHEET.ring4, PALETTE.houseRed);
    ring(SHEET.buttonR, PALETTE.houseWhite);
    g.beginPath();
    g.arc(buttonPx.x, buttonPx.y, SHEET.houseR * scale, 0, Math.PI * 2);
    g.lineWidth = 2;
    g.strokeStyle = PALETTE.houseLine;
    g.stroke();

    // Plan arrows under the stones: curved path from the front edge to
    // the real stop/target, curling with the plan's spin, arrowhead at
    // the tip. Selected plan drawn thicker with a white under-stroke.
    for (const arrow of arrows) {
      const bend = 26 * (arrow.spin >= 0 ? 1 : -1);
      const cx = (arrow.from.x + arrow.tip.x) / 2 + bend;
      const cy = (arrow.from.y + arrow.tip.y) / 2;
      const path = () => {
        g.beginPath();
        g.moveTo(arrow.from.x, arrow.from.y);
        g.quadraticCurveTo(cx, cy, arrow.tip.x, arrow.tip.y);
      };
      g.lineCap = 'round';
      if (arrow.selected) {
        path();
        g.strokeStyle = 'rgba(255,255,255,0.9)';
        g.lineWidth = 8;
        g.stroke();
      }
      path();
      g.strokeStyle = arrow.color;
      g.lineWidth = arrow.selected ? 5 : 4;
      g.stroke();
      const ang = Math.atan2(arrow.tip.y - cy, arrow.tip.x - cx);
      g.beginPath();
      g.moveTo(arrow.tip.x, arrow.tip.y);
      g.lineTo(arrow.tip.x - 13 * Math.cos(ang - 0.42), arrow.tip.y - 13 * Math.sin(ang - 0.42));
      g.lineTo(arrow.tip.x - 13 * Math.cos(ang + 0.42), arrow.tip.y - 13 * Math.sin(ang + 0.42));
      g.closePath();
      g.fillStyle = arrow.color;
      g.fill();
      g.lineWidth = 1.5;
      g.strokeStyle = 'rgba(43,27,18,0.65)';
      g.stroke();
    }

    // Measure lines button -> two nearest, under the discs.
    for (const m of measures) {
      g.lineCap = 'round';
      g.strokeStyle = 'rgba(255,255,255,0.85)';
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(m.from.x, m.from.y);
      g.lineTo(m.to.x, m.to.y);
      g.stroke();
      g.strokeStyle = TEAM_COLOURS[m.team] || PALETTE.gold;
      g.lineWidth = 2.5;
      g.stroke();
    }

    // Stones: team-coloured discs, dark outline, white inner ring,
    // counting stones numbered 1/2/3 on the disc.
    for (const stone of tacticalStones) {
      if (stone.x < rect.x - stone.r || stone.x > rect.x + rect.w + stone.r
        || stone.y < rect.y - stone.r || stone.y > rect.y + rect.h + stone.r) continue;
      g.beginPath();
      g.arc(stone.x, stone.y, stone.r, 0, Math.PI * 2);
      g.fillStyle = TEAM_COLOURS[stone.team] || PALETTE.stone;
      g.fill();
      g.lineWidth = 2.5;
      g.strokeStyle = '#2B1B12';
      g.stroke();
      g.beginPath();
      g.arc(stone.x, stone.y, stone.r * 0.62, 0, Math.PI * 2);
      g.lineWidth = 2;
      g.strokeStyle = 'rgba(255,248,236,0.9)';
      g.stroke();
      if (stone.number != null) {
        g.font = 'bold 17px system-ui, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = '#FFFFFF';
        g.fillText(String(stone.number), stone.x, stone.y + 1);
      }
    }
    // Button marker.
    g.beginPath();
    g.arc(buttonPx.x, buttonPx.y, 4, 0, Math.PI * 2);
    g.fillStyle = PALETTE.goldBright;
    g.fill();
    g.lineWidth = 1.5;
    g.strokeStyle = PALETTE.deep;
    g.stroke();
    if (diagramRect) g.restore();
    g.restore();

    // HOUSE CAM header label, clean top-left corner of the white box:
    // bold 15px dark lacquer, no pill behind it.
    if (title) {
      g.font = 'bold 15px system-ui, sans-serif';
      g.textAlign = 'left';
      g.textBaseline = 'alphabetic';
      g.fillStyle = '#EEC666';
      g.fillText(title, rect.x + 12, rect.y + 21);
    }

    // FIX9 Part I/M FORECAST row: crisp ivory-gold text (>=15px) on
    // the dark lacquer strip between the clipped diagram inset
    // (10px clear above) and the SHOT ROCK pill, no diagram behind it.
    if (forecastLine) {
      fitFont(g, forecastLine, 16, rect.w - 28);
      g.fillStyle = '#FFF4D6';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(forecastLine, rect.x + rect.w / 2, forecastY);
    }

    // Cm summary pill along the bottom inside the frame; the whole
    // measure line always fits by shrinking, never by truncating.
    fitFont(g, summary, 17, rect.w - 36);
    roundedRectPath(g, footerRect.x, footerRect.y, footerRect.w, footerRect.h, 13);
    g.fillStyle = 'rgba(122,23,18,0.92)';
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = PALETTE.gold;
    g.stroke();
    g.fillStyle = '#FFFFFF';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(summary, rect.x + rect.w / 2, rect.y + rect.h - 20);

    // Rounded lacquer frame (4px) with gold border (2px), kept inside rect.
    roundedRectPath(g, rect.x + 2, rect.y + 2, rect.w - 4, rect.h - 4, 12);
    g.lineWidth = 4;
    g.strokeStyle = PALETTE.deep;
    g.stroke();
    roundedRectPath(g, rect.x + 5, rect.y + 5, rect.w - 10, rect.h - 10, 10);
    g.lineWidth = 2;
    g.strokeStyle = PALETTE.gold;
    g.stroke();

    g.restore();
    return { rect: { ...rect }, title, summary, forecastLine: forecastLine || null, forecastY, diagramRect, button: buttonPx, measures, tactical };
  }

  return {
    BUTTON,
    setHouseCamPlans,
    measureStoneCm,
    measureHouseStones,
    nearestTwoStones,
    measureLabel,
    houseMeasureSummary,
    housePipPxPerMetre,
    projectHousePip,
    housePipStoneRadiusPx,
    placeHouseCamBubbles,
    drawHouseCamOverlay,
  };
}
