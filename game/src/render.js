/**
 * Broadcast frame: cover, aim deck, replay and the playable match.
 * v7-M0 G1/G2 layout: ice first. Top HUD 56px, ribbon 40px, cover
 * ice x 8..1272 y 104..752 (1264x648 = 80.0% of the 1280x800
 * frame, house 400px), calls card 224px semi-transparent lacquer
 * overlaid on the right ice edge (win graph merged in), 4 feature
 * chips on the bottom ice edge, bottom bar ONE slim 44px row.
 * G2: the moving stone rides through the Gold-Jade Knot on a
 * bright glossy red-gold lacquer lane near frame centre, SWEPT
 * gold 6px solid vs UNSWEPT white dashed 4px diverging, one
 * "LACQUER LANE: +GLIDE" tag (max 3 on-ice tags with the HURRY
 * HARD bubble and the speed/bend pill). This file owns WHERE every figure
 * stands; render-players.js owns how a figure looks (shoulder
 * S = 1.8x stoneD) and records tight partBoxes (arms, hands, whole
 * broom handle) that placement scores here.
 * Placement rules enforced by the search below:
 *  - sweeper bodies outside a +-1.2 stone-diameter corridor around
 *    the predicted path, one each side; brush heads 0.5-1.2
 *    diameters in front of the moving stone, oscillating +-0.15S;
 *  - skip centre outside the 12-ft ring (+ stone radius), beside/
 *    behind the house, pointing arm screen-left (never over a
 *    panel/board), broom planted beside the feet;
 *  - NO thrower on cover, exactly one on aim at the hack on the
 *    aim line, front hand on the hack stone's handle, no broom;
 *  - every figure part (body, arms, hands, handle, brush) >= 6px
 *    inside the visible ice and >= 6px clear of every stone;
 *  - figure boxes are reserved in `boxes` BEFORE any label painter
 *    runs, so tags route around people.
 * Cover clutter budget: stones + 3 figures + max 3 tags + lanes.
 */

import { paintCommentatorBubble, pathBend, shotPaths, travelReadout } from './commentary.js';
import { cameraShakeOffset, paintImpactJuice, paintMotionStreaks, paintShotGradeToast } from './impact-juice-gold-leaf.js';
import { SHEET } from './config.js';
import { paintCup } from './cup.js';
import { paintTetReplayBanner } from './tet-cup.js';
import { BOTTOM_BAR, COVER_PANEL, FEATURE_STRIP, RIBBON, paintAimPlanDeck, paintCoverPanel, paintFeatureStrip, paintHud, paintNextCard, paintReplayBar, paintSheetRibbon, paintTitle, paintTop } from './hud.js';
import { paintAnalysis, paintReplayHouseCam } from './analysis.js';
import { paintHouseCam } from './house-cam-measures-cm.js';
import * as players from './render-players.js';
import { hallArtForShot, paintHallBackdrop, paintHallBadge, paintHallLight } from './halls-art.js';
import { paintIceBed, paintLanes, paintSpray, paintVignette } from './render-sheet.js';
import { drawStone, paintBeforeGhosts, paintFlightArrows, paintFlights, paintMotion, paintPaths, paintReadout, paintStarbursts, paintStones, stoneScreenBoxes } from './render-stones.js';
import { SANS, labelWidth, ribbon, roundRect, text } from './theme.js';
import { beginLayout, finishLayout, noteBox, noteGame, noteLabel, notePath, noteSheet, noteStone, noteThrower } from './layout-log.js';
import { INLAY_LEGEND, inlayTilesForState } from './lacquer-inlay-ice.js';

export function renderFrame(ctx, state) {
  const kind = sceneKind(state);
  beginLayout(kind);
  noteThrower(state && state.thrower);
  ctx.clearRect(0, 0, 1280, 800);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (kind === 'title') {
    state.ui = { buttons: [], view: { sheet: null }, cam: null };
    paintTitle(ctx, state);
    state.layout = finishLayout();
    return;
  }
  if (kind === 'cup') {
    state.ui = { buttons: [], view: { sheet: null }, cam: null };
    // Hall backdrop band behind the cup panels (paintCup's opaque
    // ground covers it; the badge after paintCup is the visible
    // hall mark here, top-left corner clear of every recorded box).
    // No light wash on cup: paintCup is one monolith, so a late
    // overlay could only sit OVER its text.
    const cupArt = paintHallFrame(ctx, state, kind);
    paintCup(ctx, state);
    paintHallBadgeAt(ctx, cupArt, 8, 8);
    state.layout = finishLayout();
    return;
  }
  // v7-M5 F6 camera micro-shake: live game only (offset is zero
  // for staged screenshot scenes), restored before finishLayout.
  const shake = cameraShakeOffset(state);
  const shaking = shake.x !== 0 || shake.y !== 0;
  if (shaking) {
    ctx.save();
    ctx.translate(shake.x, shake.y);
  }
  const replay = kind === 'replay';
  const aim = kind === 'aim';
  const iceRect = replay ? REPLAY_ICE : aim ? AIM_ICE : ICE;
  const cam = replay ? replayZoomCamera(REPLAY_ICE) : aim ? aimCamera(AIM_ICE) : coverCamera(ICE);
  if (replay) cam.visibleIce = REPLAY_VISIBLE;
  noteGame(RIBBON.y, replay ? 792 : 800);
  state.ui = { buttons: [], view: { sheet: iceRect }, cam };
  const boxes = stoneScreenBoxes(cam, state);
  ctx.fillStyle = '#2A0E0A';
  ctx.fillRect(0, 0, 1280, 800);
  // v7-M2 hall art, keyed by scene (cover Đà Lạt, aim Hà Nội,
  // replay Huế, cup Cửu Long) regardless of the physics hall the
  // staged numbers were priced on. Backdrop paints first, full
  // frame behind the top HUD, ribbon, ice and panels, showing in
  // the frame margins around the play view.
  const art = paintHallFrame(ctx, state, kind);
  paintTop(ctx, state);
  // Full-sheet ribbon directly under the top HUD on cover/aim/replay,
  // viewport rectangle showing the span the main view is zoomed to.
  paintSheetRibbon(ctx, state, {
    x0: cam.xStart,
    x1: Math.min(cam.xEnd, SHEET.backBoard),
  });
  // Art rides as paintIceBed's optional 5th arg: iceTint tints the
  // bed, crowd recolours any crowd band, geometry unchanged.
  const markingBoxes = paintIceBed(ctx, cam, state, true, art || undefined) || [];
  // v7-M4 lacquer inlay (xà cừ pearl / vỏ trứng eggshell) patches on
  // the ice bed itself: under the markings, lanes, paths and stones
  // painted from here on, on cover/aim/replay alike (tiles outside
  // the zoomed view are skipped). `boxes` still holds only the stone
  // screen boxes at this point, which the painter clips around so a
  // patch never paints over a stone disc.
  paintInlayPatches(ctx, cam, state, boxes);
  // Sheet = the MAIN VIEW rect (cover x 12..968, replay x 12..800);
  // visible ice (inside the decorative sideboards/board) and the
  // board strip itself are recorded as their own boxes, and figure
  // parts are gated against visible-ice/board, not the main view.
  noteSheet({ l: iceRect.x, t: iceRect.y, r: iceRect.x + iceRect.w, b: iceRect.y + iceRect.h });
  // G1 gate boxes: ice rect (area ratio = w*h / 1280*800) and the
  // one-row bottom bar, recorded every frame that has an ice view.
  noteBox('main', {
    l: iceRect.x, t: iceRect.y,
    r: iceRect.x + iceRect.w, b: iceRect.y + iceRect.h, kind: 'ice-rect',
  });
  if (!aim && !replay) {
    noteBox('main', {
      l: BOTTOM_BAR.x, t: BOTTOM_BAR.y,
      r: BOTTOM_BAR.x + BOTTOM_BAR.w, b: BOTTOM_BAR.y + BOTTOM_BAR.h, kind: 'bottom-bar',
    });
  }
  noteBox('main', { ...cam.visibleIce, kind: 'visible-ice' });
  noteBox('main', {
    l: cam.visibleIce.r, t: iceRect.y,
    r: iceRect.x + iceRect.w, b: iceRect.y + iceRect.h, kind: 'board',
  });
  // Tag marking labels so placement reserves them (kind-less boxes
  // are filtered out of `reserved` in placePlayers, which let the
  // replay skip stand on the BACK label).
  for (const box of markingBoxes) boxes.push({ ...box, kind: 'label-marking' });
  if (!replay) paintExtraMarkings(ctx, cam, kind, boxes);
  // Reserve the board strip and every panel/banner so placement and
  // label painters stay inside the visible ice (spec A/D).
  boxes.push({
    l: cam.visibleIce.r, t: iceRect.y, r: iceRect.x + iceRect.w,
    b: iceRect.y + iceRect.h, kind: 'board-reserve',
  });
  const banner = replay ? replayBannerBox(ctx, state) : aim ? null : storyBannerBox(state);
  if (banner) boxes.push({ ...banner, kind: replay ? 'hud' : 'story-banner' });
  if (!aim && !replay) {
    boxes.push({
      l: COVER_PANEL.x, t: COVER_PANEL.y,
      r: COVER_PANEL.x + COVER_PANEL.w, b: COVER_PANEL.y + COVER_PANEL.h,
      kind: 'right-panel',
    });
    boxes.push({
      l: FEATURE_STRIP.x, t: FEATURE_STRIP.y,
      r: FEATURE_STRIP.x + FEATURE_STRIP.w, b: FEATURE_STRIP.y + FEATURE_STRIP.h,
      kind: 'feature-strip',
    });
    // HOUSE CAM PiP top-right ice corner: reserved before placement
    // so figures/tags never slide under it (gate: figure parts may
    // not intersect the house-cam box).
    boxes.push({
      l: COVER_HOUSE_CAM.x, t: COVER_HOUSE_CAM.y,
      r: COVER_HOUSE_CAM.x + COVER_HOUSE_CAM.w,
      b: COVER_HOUSE_CAM.y + COVER_HOUSE_CAM.h,
      kind: 'house-cam',
    });
  }
  if (replay) {
    boxes.push({
      l: REPLAY_PANEL.x, t: REPLAY_PANEL.y,
      r: REPLAY_PANEL.x + REPLAY_PANEL.w, b: REPLAY_PANEL.y + REPLAY_PANEL.h,
      kind: 'hud',
    });
    boxes.push({
      l: REPLAY_HOUSE_CAM.x, t: REPLAY_HOUSE_CAM.y,
      r: REPLAY_HOUSE_CAM.x + REPLAY_HOUSE_CAM.w,
      b: REPLAY_HOUSE_CAM.y + REPLAY_HOUSE_CAM.h,
      kind: 'house-cam',
    });
  }
  const paths = shotPaths(state);
  // v6.6 SWEPT/DRY legend, bottom-left of the cover play view.
  // Reserved before placement like the marking labels, so figures
  // and tags route around it; recorded as a marking label
  // (label-*) so it never counts against the max-3 on-ice tags.
  const legend = (!aim && !replay) ? sweptDryLegendBox(cam) : null;
  if (legend) boxes.push({ ...legend, kind: 'label-swept-dry-legend' });
  // v7-M4 inlay legend chip stacked directly above the SWEPT/DRY
  // legend (same left edge, bottom-left ice corner, clear of the
  // feature strip, stones, house and the max-3 on-ice tags).
  // Reserved before placement like the SWEPT/DRY legend; recorded
  // as kind 'inlay-legend' plus a label at the same coords, so the
  // shots-check legend exclusion keeps it out of the tag count.
  const inlayLegend = legend ? inlayLegendBox(ctx, cam, legend) : null;
  if (inlayLegend) boxes.push({ ...inlayLegend, kind: 'inlay-legend' });
  // Hall badge, top-left corner of the play view over the ice
  // border: a frame/HUD element, not an on-ice tag, so it never
  // counts against the cover max-3 tags and the ice rect (the
  // >= 72% gate) is untouched. Reserved before placement at a
  // generous 320x48 so figures and tags route around whatever
  // size paintHallBadge actually returns (labels run ~245-296px
  // wide, 30px tall); clear of the cover
  // story banner (l ~287), both house cams and every stone.
  // Replay drops below its headline banner (t 120..152, l ~49),
  // which owns the replay ice top-left corner.
  const badgeAt = replay
    ? { x: REPLAY_ICE.x + 4, y: 156 }
    : { x: iceRect.x + 4, y: iceRect.y + 4 };
  if (art) {
    boxes.push({
      l: badgeAt.x - 4, t: badgeAt.y - 4,
      r: badgeAt.x + 320, b: badgeAt.y + 48, kind: 'hall-badge-reserve',
    });
  }
  // Placement reserves figure body + part boxes before lanes/labels
  // paint, so every tag routes around people.
  const cast = placePlayers(cam, state, kind, paths, boxes);
  // Memory lanes under the stones, only when a lane actually enters
  // the zoomed view (off-view lanes would record off-sheet boxes).
  if (!replay && lanesInView(cam, state)) {
    // G2: cover lanes are the signature mechanic, painted here as a
    // bright glossy red-gold band with gold flecks and a glowing
    // knot (no knot label: the LACQUER LANE tag is the one callout).
    // Aim keeps the softer render-sheet lanes.
    if (aim) paintLanes(ctx, cam, state, boxes, []);
    else paintCoverLanes(ctx, cam, state, boxes);
  }
  let forecastFan = null;
  if (aim) {
    // v7-M1 landing forecast heat fan under the aim/dry lines and
    // the stones (stones paint over it, so it never covers a house
    // stone); its label pill paints after the cast below.
    forecastFan = paintForecastFan(ctx, cam, state);
    paintDryLine(ctx, cam, state, paths, false);
    paintHackStone(ctx, cam, state);
    // Cast boxes are already reserved by placePlayers, so STOPS
    // HERE still flips inside; the figures themselves draw AFTER
    // paintStones below, so the thrower's front hand and sleeve
    // sit visibly ON the hack stone's handle instead of the stone
    // painting over the hand (and over the head, v6.6 QA).
    if (typeof players.paintAimLine === 'function') players.paintAimLine(ctx, cam, paths, state, boxes);
    paintDryTag(ctx, cam, state, paths, boxes);
  } else if (!replay) {
    // Cover keeps the dry curve but NOT its tag (max 3 on-ice tags:
    // LACQUER LANE callout, HURRY HARD bubble, speed/bend pill).
    state.suppressDryTag = true;
    // cam.v6 selects the broadcast brush-swath / predicted-arc /
    // speed-pill painters in render-stones; the ice bed above is the
    // zoom bed, so the flag is only on for those painters.
    cam.v6 = true;
    paintPaths(ctx, cam, state, paths, boxes);
    cam.v6 = false;
    // G2 divergence, drawn over the swath/arc so the two lines read
    // at thumbnail size: SWEPT gold 6px solid, UNSWEPT white
    // dashed 4px (dark underlay so white reads on pale ice).
    paintCoverPaths(ctx, cam, state, paths);
  }
  if (replay) paintBeforeGhosts(ctx, cam, state);
  if (replay) {
    // flightPolys clips arrows to cam.rect inset 10px; handing it the
    // VISIBLE ice inset 2px more makes every arrow tip/path sit
    // >= 12px inside the visible ice (never onto the board strip),
    // arrowhead included.
    const vi = cam.visibleIce;
    const arrowCam = { ...cam, rect: { x: vi.l + 2, y: vi.t + 2, w: vi.r - vi.l - 4, h: vi.b - vi.t - 4 } };
    paintFlights(ctx, arrowCam, state.flights, state);
    paintStones(ctx, cam, state);
    paintMotion(ctx, cam, state);
    paintFlightArrows(ctx, arrowCam, state.flights, state);
    paintStarbursts(ctx, cam, state.marks, state);
    // v7-M5 collision moment: gold-leaf burst + motion streaks.
    paintMotionStreaks(ctx, cam, state);
    paintImpactJuice(ctx, cam, state);
  } else {
    paintStones(ctx, cam, state);
    if (!aim) cam.v6 = true;
    paintMotion(ctx, cam, state);
    cam.v6 = false;
    if (!aim) {
      paintMotionStreaks(ctx, cam, state);
      paintImpactJuice(ctx, cam, state);
    }
  }
  paintSpray(ctx, cam, state);
  // Cast over the stones: on aim this puts the thrower's grip
  // hand visibly on the hack stone handle (see above).
  drawCast(ctx, cam, state, kind, cast, boxes);
  // Hall light wash over ice, lanes, stones and cast, but under
  // every label, tag, banner and HUD panel painted from here on.
  if (art) paintHallLight(ctx, art, iceRect);
  // Forecast label last on the ice: placement reserves every stone,
  // figure (thrower/skip), marking and path box already in `boxes`,
  // so the pill never covers a house stone, the thrower or the HUD.
  if (aim && forecastFan) paintForecastLabel(ctx, cam, state, paths, boxes, forecastFan);
  if (!aim && !replay) {
    if (inlayLegend) paintInlayLegend(ctx, inlayLegend);
    if (legend) paintSweptDryLegend(ctx, legend);
    paintStoryBanner(ctx, state, banner);
    // Cover tags, max 3: LACQUER LANE callout first (the signature
    // mechanic, G2), HURRY HARD! bubble from the skip, speed/bend
    // pill last. Each pushes its box so the next routes around it.
    paintLacquerTag(ctx, cam, state, boxes);
    if (state.sweeping || state.lastStone) paintHurryBubble(ctx, cam, state, cast, boxes, paths);
    const readout = travelReadout(state);
    readout.bend = pathBend(paths.wet, paths.dry);
    cam.v6 = true;
    paintReadout(ctx, cam, state, readout, boxes);
    cam.v6 = false;
  }
  // Hall badge over the light wash and cover tags, under the
  // panels / house cams / HUD painted next (none reach its corner).
  paintHallBadgeAt(ctx, art, badgeAt.x, badgeAt.y);
  if (replay) {
    paintVignette(ctx, iceRect.x, iceRect.y, iceRect.w, iceRect.h);
    noteLabel('main', banner);
    ribbon(ctx, (banner.l + banner.r) / 2, banner.t, headline(state), 18);
    paintAnalysis(ctx, state, REPLAY_PANEL);
    // HOUSE CAM PiP top-right of the replay ice (x 532..792,
    // y 120..290): clear of the analysis panel (x 812..) and of
    // the banner, which now centres over the left ice.
    paintReplayHouseCam(ctx, state, REPLAY_HOUSE_CAM);
    paintReplayBar(ctx, state);
    // v7-M5 F6/F7: earned grade toast bottom-centre of the ice,
    // caster bubble top-left under the hall badge.
    if (state.shotToast) {
      paintShotGradeToast(ctx, state.shotToast, { x: 316, y: 634, w: 296, h: 48 });
    }
    if (state.commentaryCall) {
      paintCommentatorBubble(ctx, { x: 14, y: 190, w: 316, h: 40 }, state.commentaryCall);
    }
    // Tết Cup celebration banner riding the scrubber row.
    if (state.tetBanner || state.mode === 'cup') {
      paintTetReplayBanner(ctx, state, { x: 330, y: 766, w: 800, h: 26 });
    }
  } else if (aim) paintAimPlanDeck(ctx, state);
  else {
    paintCoverPanel(ctx, state);
    paintFeatureStrip(ctx, state);
    // HOUSE CAM PiP top-right ice corner, above the calls card.
    paintHouseCam(ctx, state, COVER_HOUSE_CAM);
    paintHud(ctx, state);
  }
  if (state.phase === 'summary' && !state.shotName) paintNextCard(ctx, state);
  // Live play (never staged shots): grade toast + caster bubble.
  if (!state.shotName && !replay) {
    if (state.shotToast) {
      paintShotGradeToast(ctx, state.shotToast, { x: 490, y: 118, w: 300, h: 48 });
    }
    if (state.commentaryCall) {
      paintCommentatorBubble(ctx, { x: 16, y: 664, w: 430, h: 44 }, state.commentaryCall);
    }
  }
  if (shaking) ctx.restore();
  state.layout = finishLayout();
}

// v7-M2 hall art: the backdrop paints the full frame behind the
// HUD/ribbon/ice/panels (sky band on top, border bands down the
// sides and along the bottom, showing in the frame margins); the
// recorded 'hall-art' box is its 64px top band.
const HALL_FRAME = { x: 0, y: 0, w: 1280, h: 800 };
const HALL_BAND = { x: 0, y: 0, w: 1280, h: 64 };

/** Resolve this scene's hall art and paint its backdrop.
 * Art is keyed by scene via hallArtForShot(kind), never by the
 * physics hall (state.hallId): the staged aim/replay numbers are
 * priced on Đà Lạt ice while their art is Hà Nội / Huế. Syncs
 * the art-only state fields to the art actually painted, so
 * shots and live play both carry them. Returns art, or null. */
function paintHallFrame(ctx, state, kind) {
  const art = hallArtForShot(kind);
  if (!art) return null;
  if (art.id) state.hallArtId = art.id;
  if (art.badge) state.hallBadge = art.badge;
  else if (!state.hallBadge) state.hallBadge = art.name || art.id;
  paintHallBackdrop(ctx, art, HALL_FRAME);
  noteBox('main', { ...HALL_BAND, kind: 'hall-art' });
  return art;
}

/** Paint the hall badge at (x, y) and record its returned box as
 * kind 'hall-badge'. Tolerates a { w, h }-only or missing return
 * so the recorded box never silently vanishes. */
function paintHallBadgeAt(ctx, art, x, y) {
  if (!art) return;
  const badge = paintHallBadge(ctx, art, x, y);
  let box = null;
  if (badge && Number.isFinite(badge.w) && Number.isFinite(badge.h)) {
    box = {
      x: Number.isFinite(badge.x) ? badge.x : x,
      y: Number.isFinite(badge.y) ? badge.y : y,
      w: badge.w, h: badge.h,
    };
  } else if (badge && [badge.l, badge.t, badge.r, badge.b].every(Number.isFinite)) {
    box = badge;
  }
  noteBox('main', { ...(box || { x, y, w: 180, h: 36 }), kind: 'hall-badge' });
}

// v7-M0 G1 geometry (1280x800, 8px grid). Top HUD 0..56, ribbon
// 56..96 (40px). Cover ice x 8..1272, y 104..752: 1264x648 =
// 819072px = 80.0% of the frame (>= 72% gate). Calls card
// x 1040..1264, y 290..714 overlaid on the right ice edge below
// the HOUSE CAM PiP (x 1004..1264, y 112..282), feature chips
// x 216..704, y 688..720 on the bottom ice edge, bottom bar 756..800
// (44px, one row). Aim: ice x 12..1268 y 108..638, plan deck
// 646..800. Replay: ice x 12..800 y 112..708, analysis panel
// x 812..1268 y 112..708, scrubber 716..800.
const ICE = { x: 8, y: 104, w: 1264, h: 648 };
const COVER_VISIBLE = { l: 8, t: 110, r: 1266, b: 746 };
const AIM_ICE = { x: 12, y: 108, w: 1256, h: 530 };
const AIM_VISIBLE = { l: 12, t: 114, r: 1234, b: 632 };
const REPLAY_ICE = { x: 12, y: 112, w: 788, h: 596 };
const REPLAY_VISIBLE = { l: 12, t: 118, r: 778, b: 702 };
const REPLAY_PANEL = { x: 812, y: 112, w: 456, h: 596 };
// HOUSE CAM PiPs (G3, 260x170): cover top-right ice corner above
// the calls card; replay top-right of the replay ice, left of the
// analysis panel and right of the shifted banner.
const COVER_HOUSE_CAM = { x: 1004, y: 112, w: 260, h: 170 };
const REPLAY_HOUSE_CAM = { x: 532, y: 120, w: 260, h: 170 };

export const SCENE = {
  ribbon: RIBBON,
  ice: ICE,
  visibleIce: COVER_VISIBLE,
  rightPanel: COVER_PANEL,
  featureStrip: FEATURE_STRIP,
  aimIce: AIM_ICE,
  aimVisibleIce: AIM_VISIBLE,
  replayIce: REPLAY_ICE,
  replayVisibleIce: REPLAY_VISIBLE,
  replayPanel: REPLAY_PANEL,
  houseCam: COVER_HOUSE_CAM,
  replayHouseCam: REPLAY_HOUSE_CAM,
  hud: { x: 0, y: 756, w: 1280, h: 44 },
  aimDeck: { x: 0, y: 646, w: 1280, h: 154 },
};

/** Piecewise-linear sheet-x map (approach compressed, house band at
 * the true circle scale), shared by the cover and aim cameras. */
function knotCamera(rect, ppm, midY, knots, board, visibleIce) {
  const map = (value, from, to) => {
    if (value <= knots[0][from]) {
      const a = knots[0];
      const b = knots[1];
      return a[to] + ((value - a[from]) * (b[to] - a[to])) / (b[from] - a[from]);
    }
    for (let i = 1; i < knots.length; i++) {
      if (value <= knots[i][from]) {
        const a = knots[i - 1];
        const b = knots[i];
        return a[to] + ((value - a[from]) * (b[to] - a[to])) / (b[from] - a[from]);
      }
    }
    const a = knots[knots.length - 2];
    const b = knots[knots.length - 1];
    return b[to] + ((value - b[from]) * (b[to] - a[to])) / (b[from] - a[from]);
  };
  return {
    ppm,
    ppmX: ppm,
    ppmY: ppm,
    x0: knots[0][1],
    midY,
    xStart: knots[0][0],
    xEnd: knots[knots.length - 1][0],
    rect,
    fillIce: true,
    board,
    stoneDraw: 0.95,
    visibleIce,
    toScreen(x, y) {
      return [map(x, 0, 1), midY - y * ppm];
    },
    toWorld(sx, sy) {
      return [map(sx, 1, 0), (midY - sy) / ppm];
    },
  };
}

/** Cover zoom (v7-M0 G1/G2): approach opened up so the moving
 * stone rides the lacquer lane/knot near frame centre (staged
 * delivery screen ~(523, 406), frame centre (640, 400), inside the
 * central third), house 400px diameter centred (812, 428) clear of
 * the calls card at x 1040, back board sliding under the card's
 * semi-transparent edge. Tee shifted 12px left at v7-M0
 * integration: with the HOUSE CAM PiP at x 1004..1264, that opens
 * the skip's clean slot left of the PiP (every part outside the
 * ring) and moves the guard clear of the lower sweeper's brush. */
function coverCamera(rect) {
  const ppm = 400 / (SHEET.houseR * 2);
  const teeCx = 812;
  const knots = [
    [28.7, 120],
    [SHEET.hogX, 320],
    [SHEET.teeX - SHEET.houseR, teeCx - SHEET.houseR * ppm],
    [SHEET.teeX, teeCx],
    [SHEET.teeX + SHEET.houseR, teeCx + SHEET.houseR * ppm],
    [SHEET.backBoard, 1108],
  ];
  return knotCamera(rect, ppm, rect.y + rect.h / 2, knots, 6, COVER_VISIBLE);
}

/** Aim full sheet: hack to back board across x 12..1268, house
 * 388px centred (990, 373). The hack sits at x=128 so the thrower
 * (centre within 0.6 stone diameters of the aim-line start, spec
 * C5) and the whole figure stay >= 6px inside the visible ice;
 * the smaller house lets the upright skip stand outside the ring
 * in the top corner with the ribbon taking the old crowd band. */
function aimCamera(rect) {
  const ppm = 388 / (SHEET.houseR * 2);
  const teeCx = 990;
  const knots = [
    [0.4, 40],
    [SHEET.hackX, 128],
    [SHEET.nearHogX, 300],
    [16, 470],
    [24, 600],
    [SHEET.hogX, 690],
    [SHEET.teeX - SHEET.houseR, teeCx - SHEET.houseR * ppm],
    [SHEET.teeX, teeCx],
    [SHEET.teeX + SHEET.houseR, teeCx + SHEET.houseR * ppm],
    [SHEET.backBoard, 1234],
  ];
  return knotCamera(rect, ppm, rect.y + rect.h / 2, knots, 34, AIM_VISIBLE);
}

/** Replay zoom: far hog to past the back board, house 470px centred
 * (406, 410). Smaller than the old 512px house so both sweepers'
 * whole handles stay >= 6px inside the visible ice under the ribbon
 * (spec B/C3: the old lower handle reached y=715). */
function replayZoomCamera(rect) {
  const ppm = 470 / (SHEET.houseR * 2);
  const teeCx = 406;
  const knots = [
    [SHEET.hogX, 12],
    [SHEET.teeX - SHEET.houseR, teeCx - SHEET.houseR * ppm],
    [SHEET.teeX, teeCx],
    [SHEET.teeX + SHEET.houseR, teeCx + SHEET.houseR * ppm],
    [SHEET.backBoard, 730],
    [SHEET.backX + 1.8, 778],
  ];
  const cam = knotCamera(rect, ppm, rect.y + rect.h / 2, knots, 22, REPLAY_VISIBLE);
  cam.stoneDraw = 1;
  return cam;
}

function lanesInView(cam, state) {
  for (const lane of state.lanes || []) {
    for (const point of lane.points || []) {
      if (point.x >= cam.xStart - 0.5 && point.x <= cam.xEnd + 0.5) return true;
    }
  }
  return false;
}

// ---------------------------------------------------------------------
// v7-M0 G2: signature mechanic as cover focal point. The lacquer
// memory lane is a bright glossy red-gold band with gold flecks, the
// Gold-Jade Knot glows where the jade lane crosses it, and the
// moving stone rides through both near frame centre (staging in
// shots.js buildSweep). One callout tag points at it.
// ---------------------------------------------------------------------

/** Cover lanes: jade lane thinner underneath, hong lane as a glossy
 * red-gold band (red body, gold core, white gloss streak, gold
 * flecks), knot glow at each hong/jade crossing. Recorded
 * lane-hong / lane-bach / knot boxes; NO knot label (the LACQUER
 * LANE tag is the single callout, max-3-tags budget). */
function paintCoverLanes(ctx, cam, state, boxes) {
  const drawn = [];
  ctx.save();
  ctx.beginPath();
  ctx.rect(cam.rect.x, cam.rect.y, cam.rect.w, cam.rect.h);
  ctx.clip();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Jade first so the red-gold band rides on top at the crossing.
  const lanes = [...(state.lanes || [])]
    .sort((a, b) => (a.team === 'bach' ? 0 : 1) - (b.team === 'bach' ? 0 : 1));
  for (const lane of lanes) {
    const points = lane.points || [];
    if (points.length < 2) continue;
    const team = lane.team === 'bach' ? 'bach' : 'hong';
    const screen = smoothLine(points.map((point) => cam.toScreen(point.x, point.y)));
    if (screen.length < 2) continue;
    drawn.push({ team, screen });
    const strength = Math.max(0.15, Math.min(1,
      lane.strength == null ? (lane.heat == null ? 0.9 : lane.heat) : lane.strength));
    const age = Math.max(0, lane.age || 0);
    const eff = Math.min(1, strength * Math.pow(0.92, age) + 0.35);
    const layers = team === 'hong'
      ? [[34, `rgba(179,38,30,${(0.38 * eff).toFixed(3)})`],
         [24, `rgba(215,38,61,${(0.72 * eff).toFixed(3)})`],
         [13, `rgba(230,120,40,${(0.85 * eff).toFixed(3)})`],
         [7, `rgba(242,209,107,${(0.96 * eff).toFixed(3)})`]]
      : [[26, `rgba(31,168,139,${(0.30 * eff).toFixed(3)})`],
         [16, `rgba(22,156,128,${(0.55 * eff).toFixed(3)})`],
         [7, `rgba(120,238,216,${(0.85 * eff).toFixed(3)})`]];
    for (const [width, color] of layers) {
      traceScreenLine(ctx, screen);
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    }
    if (team === 'hong') {
      // Gloss streak offset toward the top edge of the band.
      ctx.save();
      ctx.translate(0, -6);
      traceScreenLine(ctx, screen);
      ctx.strokeStyle = `rgba(255,248,220,${(0.55 * eff).toFixed(3)})`;
      ctx.lineWidth = 3.5;
      ctx.stroke();
      ctx.restore();
      // Gold flecks scattered deterministically in the band.
      for (let i = 2; i < screen.length - 2; i += 2) {
        const a = screen[i - 1];
        const b = screen[i + 1];
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const len = Math.hypot(dx, dy) || 1;
        const wobble = Math.sin(i * 12.9898) * 8;
        const fx = screen[i][0] + (-dy / len) * wobble;
        const fy = screen[i][1] + (dx / len) * wobble;
        ctx.fillStyle = `rgba(255,240,180,${(0.9 * eff).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(fx, fy, 4, 2, Math.atan2(dy, dx), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const xs = screen.map((pt) => pt[0]);
    const ys = screen.map((pt) => pt[1]);
    const laneBox = {
      l: Math.min(...xs) - 18, t: Math.min(...ys) - 18,
      r: Math.max(...xs) + 18, b: Math.max(...ys) + 18, kind: `lane-${team}`,
    };
    noteBox('main', laneBox);
    // Tags painted after the lanes (lacquer callout, hurry bubble,
    // speed pill) route around the focal red-gold band instead of
    // covering it. Placement already ran, so figures are unaffected.
    if (team === 'hong' && boxes) boxes.push({ ...laneBox, kind: 'lane-reserve' });
  }
  // Knot glow at hong/jade crossings (the staged crossing sits
  // under the moving stone, glow ring visible around it).
  const knots = [];
  for (const a of drawn.filter((lane) => lane.team === 'hong')) {
    for (const b of drawn.filter((lane) => lane.team === 'bach')) {
      for (let i = 1; i < a.screen.length; i++) {
        for (let j = 1; j < b.screen.length; j++) {
          const hit = segCrossPoint(a.screen[i - 1], a.screen[i], b.screen[j - 1], b.screen[j]);
          if (hit && !knots.some((k) => Math.hypot(k[0] - hit[0], k[1] - hit[1]) < 56)) knots.push(hit);
        }
      }
    }
  }
  for (const [kx, ky] of knots.slice(0, 4)) {
    const glow = ctx.createRadialGradient(kx, ky, 2, kx, ky, 58);
    glow.addColorStop(0, 'rgba(255,250,224,0.95)');
    glow.addColorStop(0.35, 'rgba(242,209,107,0.65)');
    glow.addColorStop(0.7, 'rgba(95,227,210,0.32)');
    glow.addColorStop(1, 'rgba(31,168,139,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(kx, ky, 58, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(201,162,39,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(kx, ky, 22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(31,168,139,0.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(kx, ky, 29, 0.4, 2.6);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(kx, ky, 29, Math.PI + 0.4, Math.PI + 2.6);
    ctx.stroke();
    noteBox('main', { l: kx - 20, t: ky - 20, r: kx + 20, b: ky + 20, kind: 'knot' });
    noteBox('main', { l: kx - 58, t: ky - 58, r: kx + 58, b: ky + 58, kind: 'knot-glow' });
  }
  ctx.restore();
}

function traceScreenLine(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
}

function segCrossPoint(a, b, c, d) {
  const den = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]);
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / den;
  const u = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / den;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/** G2 path divergence on the cover: SWEPT gold 6px solid along the
 * wet trajectory, UNSWEPT white dashed 4px along the dry curve to
 * the guard (dark dashed underlay so the white reads on pale ice).
 * Recorded as the swept / unswept paths, replacing the swath/arc
 * polylines paintPaths recorded. */
function paintCoverPaths(ctx, cam, state, paths) {
  const clipX = (pts) => {
    const lo = cam.rect.x - 4;
    const hi = cam.rect.x + cam.rect.w + 4;
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const pt = pts[i];
      if (pt[0] < lo || pt[0] > hi) {
        const prev = pts[i - 1];
        const next = pts[i + 1];
        const edge = pt[0] < lo ? lo : hi;
        const other = prev && prev[0] >= lo && prev[0] <= hi ? prev
          : next && next[0] >= lo && next[0] <= hi ? next : null;
        if (other) {
          const t = (edge - other[0]) / ((pt[0] - other[0]) || 1e-9);
          out.push([edge, other[1] + (pt[1] - other[1]) * t]);
        }
        continue;
      }
      out.push(pt);
    }
    return out;
  };
  const wet = clipX(smoothLine((paths.wet || []).map((pt) => cam.toScreen(pt.x, pt.y))));
  const dry = clipX(dryScreenPts(cam, state, paths, true));
  ctx.save();
  ctx.beginPath();
  ctx.rect(cam.rect.x, cam.rect.y, cam.rect.w, cam.rect.h);
  ctx.clip();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (dry.length >= 2) {
    traceScreenLine(ctx, dry);
    ctx.setLineDash([10, 7]);
    ctx.strokeStyle = 'rgba(42,52,68,0.85)';
    ctx.lineWidth = 7;
    ctx.stroke();
    traceScreenLine(ctx, dry);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.setLineDash([]);
    notePath('unswept', dry);
  }
  if (wet.length >= 2) {
    traceScreenLine(ctx, wet);
    ctx.strokeStyle = 'rgba(90,40,10,0.45)';
    ctx.lineWidth = 9;
    ctx.stroke();
    traceScreenLine(ctx, wet);
    ctx.strokeStyle = '#E6B83A';
    ctx.lineWidth = 6;
    ctx.stroke();
    notePath('swept', wet);
  }
  ctx.restore();
}

/** The one G2 callout: "LACQUER LANE: +GLIDE" with a leader line
 * pointing at the lane/knot under the moving stone. Grid search
 * near the stone: never over a stone (+6px), figure, panel, banner,
 * legend, chips or the house circle. Painted before the HURRY
 * bubble and speed pill so they route around it (max 3 tags). */
function paintLacquerTag(ctx, cam, state, boxes) {
  const stone = state.delivery;
  if (!stone || !stone.alive) return;
  const [sx, sy] = cam.toScreen(stone.x, stone.y);
  const label = 'LACQUER LANE: +GLIDE';
  const w = labelWidth(15, label) + 24;
  const h = 32;
  const discs = stoneDiscs(cam, state);
  const [teeSx, teeSy] = cam.toScreen(SHEET.teeX, 0);
  const houseR = SHEET.houseR * cam.ppm;
  let chosen = null;
  let bestScore = Infinity;
  for (let x = cam.visibleIce.l + 8; x <= cam.visibleIce.r - 8 - w; x += 8) {
    for (let y = cam.visibleIce.t + 8; y <= cam.visibleIce.b - 8 - h; y += 8) {
      const box = { l: x, t: y, r: x + w, b: y + h };
      const cx = Math.max(box.l, Math.min(teeSx, box.r));
      const cy = Math.max(box.t, Math.min(teeSy, box.b));
      if (Math.hypot(cx - teeSx, cy - teeSy) < houseR + 2) continue;
      if (discs.some((disc) => boxDiscGap(box, disc) < 6)) continue;
      if (boxes.some((other) => other && boxesOverlap(box, other))) continue;
      // Prefer below-left of the stone, close enough for a short
      // leader, clear of the banner band at the top.
      const score = Math.hypot(x + w / 2 - sx, y + h / 2 - sy)
        + (y + h / 2 < sy ? 90 : 0)
        + (x + w / 2 > sx ? 60 : 0);
      if (score < bestScore) { bestScore = score; chosen = box; }
    }
  }
  if (!chosen) return;
  // Leader from the tag edge nearest the stone to the lane point
  // just behind the stone (the knot glow centre).
  const anchorX = Math.max(chosen.l, Math.min(sx - 18, chosen.r));
  const anchorY = sy > chosen.b ? chosen.b : chosen.t;
  ctx.save();
  ctx.strokeStyle = '#B3261E';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(anchorX, anchorY);
  ctx.lineTo(sx - 20, sy + 14);
  ctx.stroke();
  ctx.fillStyle = '#F2D16B';
  ctx.beginPath();
  ctx.arc(sx - 20, sy + 14, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#B3261E';
  ctx.stroke();
  ctx.restore();
  roundRect(ctx, chosen.l, chosen.t, w, h, 8);
  ctx.fillStyle = 'rgba(179,38,30,0.95)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#F2D16B';
  ctx.stroke();
  text(ctx, label, chosen.l + 12, chosen.t + 7, 15, '#FFF8EC', 'left');
  boxes.push(chosen);
  noteLabel('main', chosen);
  noteBox('main', { ...chosen, kind: 'lacquer-lane-tag' });
}

/** Story banner centred at the top of the cover main view, clear of
 * the house (banner bottom 152, house top 164.5). */
function storyBannerBox(state) {
  const label = storyLabel(state);
  const w = labelWidth(18, label) + 32;
  // Centred over the approach (cx 512), clear of the skip's
  // top-right corner and the calls card; height 32px on the grid.
  return { l: 512 - w / 2, t: 112, r: 512 + w / 2, b: 144 };
}

function storyLabel(state) {
  if (state.lastStone || state.shotName) return 'LAST STONE · COME-AROUND FOR THE CUP';
  return `END ${state.end || 1} · ${String(state.callId || 'draw').toUpperCase()}`;
}

function paintStoryBanner(ctx, state, box) {
  noteBox('main', { ...box, kind: 'story-banner' });
  roundRect(ctx, box.l, box.t, box.r - box.l, box.b - box.t, 10);
  ctx.fillStyle = '#B3261E';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#F2D16B';
  ctx.stroke();
  text(ctx, storyLabel(state), (box.l + box.r) / 2, box.t + 6, 18, '#FFF8EC', 'center');
}

/** SWEPT/DRY legend box: bottom-left inside the cover play view,
 * above the HOG/FGZ marking labels along the bottom ice edge. */
function sweptDryLegendBox(cam) {
  return {
    l: cam.rect.x + 8,
    t: cam.rect.y + cam.rect.h - 64,
    r: cam.rect.x + 192,
    b: cam.rect.y + cam.rect.h - 20,
  };
}

/** Dark lacquer legend chip, bottom-left ice edge: the exact two
 * G2 marks painted on the ice -- SWEPT gold 6px solid, UNSWEPT
 * white dashed 4px. Labels 13px bold. */
function paintSweptDryLegend(ctx, box) {
  noteBox('main', { ...box, kind: 'label-swept-dry-legend' });
  noteLabel('main', box);
  roundRect(ctx, box.l, box.t, box.r - box.l, box.b - box.t, 8);
  ctx.fillStyle = 'rgba(42,14,10,0.86)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#C9A227';
  ctx.stroke();
  const sx0 = box.l + 10;
  const sx1 = box.l + 58;
  ctx.save();
  ctx.lineCap = 'round';
  // SWEPT: gold 6px solid.
  const sweptY = box.t + 13;
  ctx.strokeStyle = '#F2D16B';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(sx0, sweptY);
  ctx.lineTo(sx1, sweptY);
  ctx.stroke();
  // UNSWEPT: white dashed 4px.
  const dryY = box.t + 33;
  ctx.setLineDash([8, 6]);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(sx0, dryY);
  ctx.lineTo(sx1, dryY);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
  text(ctx, 'SWEPT', sx1 + 9, box.t + 6, 13, '#F2D16B', 'left');
  text(ctx, 'UNSWEPT', sx1 + 9, box.t + 26, 13, '#FFF8EC', 'left');
}

// ---------------------------------------------------------------------
// v7-M4 lacquer inlay ice: mother-of-pearl (xà cừ, +GLIDE) and
// eggshell (vỏ trứng, +CURL) patches inlaid in the sheet, from
// lacquer-inlay-ice.js tiles { kind, x, y, rx, ry, angle, strength }
// in sheet metres (x from the hack, y lateral, radii in metres,
// angle in radians). Painted on the ice bed under lanes, paths and
// stones; each patch is clipped to the visible ice and around every
// stone disc, so it never covers a stone. Recorded as
// 'inlay-patch-pearl' / 'inlay-patch-eggshell' boxes (not reserved
// in `boxes`: patches are ice decoration, figures/tags paint over).
// ---------------------------------------------------------------------

const INLAY_LEGEND_TEXT = 'XÀ CỪ +GLIDE · VỎ TRỨNG +CURL';

/** Inlay legend chip box: stacked 6px above the SWEPT/DRY legend,
 * same left edge, 30px tall, sized to the exact legend text plus a
 * pearl and an eggshell swatch. */
function inlayLegendBox(ctx, cam, legend) {
  ctx.font = `700 13px ${SANS}`;
  const label = INLAY_LEGEND === INLAY_LEGEND_TEXT ? INLAY_LEGEND : INLAY_LEGEND_TEXT;
  const w = Math.ceil(10 + 40 + ctx.measureText(label).width + 12);
  return {
    l: cam.rect.x + 8,
    t: legend.t - 36,
    r: cam.rect.x + 8 + w,
    b: legend.t - 6,
  };
}

/** Dark lacquer chip matching the SWEPT/DRY legend: pearl swatch,
 * eggshell swatch, then the exact legend text in one text call. */
function paintInlayLegend(ctx, box) {
  noteBox('main', { ...box, kind: 'inlay-legend' });
  noteLabel('main', box);
  roundRect(ctx, box.l, box.t, box.r - box.l, box.b - box.t, 8);
  ctx.fillStyle = 'rgba(42,14,10,0.86)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#C9A227';
  ctx.stroke();
  const cy = (box.t + box.b) / 2;
  // Pearl swatch: iridescent ellipse.
  const pearl = ctx.createLinearGradient(box.l + 6, cy - 7, box.l + 26, cy + 7);
  pearl.addColorStop(0, '#FFF4E6');
  pearl.addColorStop(0.38, '#F8C4D6');
  pearl.addColorStop(0.68, '#A8E6D6');
  pearl.addColorStop(1, '#FAE096');
  ctx.fillStyle = pearl;
  ctx.beginPath();
  ctx.ellipse(box.l + 16, cy, 10, 7, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(201,162,39,0.9)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // Eggshell swatch: cream ellipse with crackle lines.
  ctx.fillStyle = '#FFF6E2';
  ctx.beginPath();
  ctx.ellipse(box.l + 38, cy, 9, 7, 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(160,132,92,0.95)';
  ctx.stroke();
  ctx.strokeStyle = 'rgba(146,118,82,0.75)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(box.l + 32, cy - 4);
  ctx.lineTo(box.l + 37, cy);
  ctx.lineTo(box.l + 34, cy + 5);
  ctx.moveTo(box.l + 37, cy);
  ctx.lineTo(box.l + 44, cy - 3);
  ctx.stroke();
  const label = INLAY_LEGEND === INLAY_LEGEND_TEXT ? INLAY_LEGEND : INLAY_LEGEND_TEXT;
  text(ctx, label, box.l + 52, box.t + 8, 13, '#FFF8EC', 'left');
}

/** Deterministic per-tile RNG so crackle/shimmer never flickers
 * between frames. */
function inlayRng(tile) {
  let seed = Math.floor(Math.abs(Math.sin(tile.x * 127.1 + tile.y * 311.7) * 43758.5453)) >>> 0;
  if (tile.kind === 'eggshell') seed = (seed ^ 0x9e3779b9) >>> 0;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function paintInlayPatches(ctx, cam, state, stoneBoxes) {
  let tiles = [];
  try {
    tiles = inlayTilesForState(state) || [];
  } catch {
    tiles = [];
  }
  if (!Array.isArray(tiles) || !tiles.length) return;
  const vi = cam.visibleIce
    || { l: cam.rect.x, t: cam.rect.y, r: cam.rect.x + cam.rect.w, b: cam.rect.y + cam.rect.h };
  for (const tile of tiles) {
    if (!tile || (tile.kind !== 'pearl' && tile.kind !== 'eggshell')) continue;
    if (![tile.x, tile.y, tile.rx, tile.ry].every(Number.isFinite)) continue;
    if (tile.rx <= 0 || tile.ry <= 0) continue;
    // Sheet metres are the contract; values far outside the sheet
    // (screen px) are taken at face value so a px tile still paints.
    const screenTile = tile.x > 60 && tile.y > 60;
    const [cx, cy] = screenTile ? [tile.x, tile.y] : cam.toScreen(tile.x, tile.y);
    const rxPx = tile.rx > 4 ? tile.rx
      : Math.abs(cam.toScreen(tile.x + tile.rx, tile.y)[0] - cx);
    const ryPx = tile.ry > 4 ? tile.ry : tile.ry * (cam.ppmY || cam.ppm || 100);
    if (rxPx < 6 || ryPx < 5) continue;
    let angle = Number.isFinite(tile.angle) ? tile.angle : 0;
    if (Math.abs(angle) > Math.PI * 2) angle = (angle * Math.PI) / 180;
    const rot = screenTile ? angle : -angle;
    // Rotated-ellipse bounding box, for the view test and the record.
    const ex = Math.hypot(rxPx * Math.cos(rot), ryPx * Math.sin(rot));
    const ey = Math.hypot(rxPx * Math.sin(rot), ryPx * Math.cos(rot));
    if (cx + ex < vi.l || cx - ex > vi.r || cy + ey < vi.t || cy - ey > vi.b) continue;
    const strength = Math.max(0, Math.min(1,
      Number.isFinite(tile.strength) ? tile.strength : 0.7));
    const rng = inlayRng(tile);
    // Soft halo just outside the inlay edge, under everything else.
    ctx.save();
    ctx.beginPath();
    ctx.rect(vi.l, vi.t, vi.r - vi.l, vi.b - vi.t);
    ctx.clip();
    ctx.fillStyle = tile.kind === 'pearl'
      ? `rgba(190,230,214,${(0.10 + 0.10 * strength).toFixed(3)})`
      : `rgba(250,236,200,${(0.12 + 0.10 * strength).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rxPx * 1.07 + 3, ryPx * 1.07 + 3, rot, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Patch body, clipped to the ellipse minus every stone disc
    // (even-odd), so the inlay reads around a resting stone and
    // never paints over it; stones also paint over the patch later.
    ctx.save();
    ctx.beginPath();
    ctx.rect(vi.l, vi.t, vi.r - vi.l, vi.b - vi.t);
    ctx.clip();
    ctx.beginPath();
    ctx.ellipse(cx, cy, rxPx, ryPx, rot, 0, Math.PI * 2);
    for (const stone of stoneBoxes || []) {
      const sx = (stone.l + stone.r) / 2;
      const sy = (stone.t + stone.b) / 2;
      const sr = (stone.r - stone.l) / 2;
      if (Math.hypot(sx - cx, sy - cy) < ex + sr) {
        ctx.moveTo(sx + sr, sy);
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      }
    }
    ctx.clip('evenodd');
    if (tile.kind === 'pearl') paintPearlInlay(ctx, cx, cy, rxPx, ryPx, rot, strength, rng);
    else paintEggshellInlay(ctx, cx, cy, rxPx, ryPx, rot, strength, rng);
    ctx.restore();
    // Rim, with the same stone cut-outs.
    ctx.save();
    ctx.beginPath();
    ctx.rect(vi.l, vi.t, vi.r - vi.l, vi.b - vi.t);
    ctx.clip();
    ctx.beginPath();
    ctx.ellipse(cx, cy, rxPx, ryPx, rot, 0, Math.PI * 2);
    for (const stone of stoneBoxes || []) {
      const sx = (stone.l + stone.r) / 2;
      const sy = (stone.t + stone.b) / 2;
      const sr = (stone.r - stone.l) / 2;
      if (Math.hypot(sx - cx, sy - cy) < ex + sr) {
        ctx.moveTo(sx + sr, sy);
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      }
    }
    ctx.clip('evenodd');
    ctx.strokeStyle = tile.kind === 'pearl'
      ? `rgba(201,162,39,${(0.45 + 0.35 * strength).toFixed(3)})`
      : `rgba(160,132,92,${(0.5 + 0.35 * strength).toFixed(3)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rxPx - 1, ryPx - 1, rot, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.max(2, rxPx * 0.93), Math.max(2, ryPx * 0.9), rot, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    noteBox('main', {
      l: Math.max(vi.l, cx - ex),
      t: Math.max(vi.t, cy - ey),
      r: Math.min(vi.r, cx + ex),
      b: Math.min(vi.b, cy + ey),
      kind: `inlay-patch-${tile.kind}`,
    });
  }
}

/** Xà cừ: iridescent mother-of-pearl sheen along the major axis,
 * a soft top-left highlight and deterministic shimmer flecks. */
function paintPearlInlay(ctx, cx, cy, rx, ry, rot, strength, rng) {
  const a = 0.22 + 0.33 * strength;
  const dx = Math.cos(rot) * rx;
  const dy = Math.sin(rot) * rx;
  const grad = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
  grad.addColorStop(0, `rgba(255,244,230,${a.toFixed(3)})`);
  grad.addColorStop(0.30, `rgba(248,196,214,${a.toFixed(3)})`);
  grad.addColorStop(0.55, `rgba(168,230,214,${a.toFixed(3)})`);
  grad.addColorStop(0.78, `rgba(186,204,248,${a.toFixed(3)})`);
  grad.addColorStop(1, `rgba(250,224,150,${a.toFixed(3)})`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2);
  ctx.fill();
  // Glossy highlight, offset toward the top-left of the patch.
  const sheen = ctx.createRadialGradient(
    cx - rx * 0.32, cy - ry * 0.38, 2, cx - rx * 0.32, cy - ry * 0.38, rx * 0.85);
  sheen.addColorStop(0, `rgba(255,255,255,${(0.28 + 0.25 * strength).toFixed(3)})`);
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2);
  ctx.fill();
  // Shimmer flecks in pearl tints, seeded per tile.
  const tints = ['255,255,255', '248,196,214', '168,230,214', '250,224,150'];
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  for (let i = 0; i < 16; i++) {
    const t = rng() * Math.PI * 2;
    const rr = Math.sqrt(rng()) * 0.82;
    const lx = Math.cos(t) * rx * rr;
    const ly = Math.sin(t) * ry * rr;
    const fx = cx + lx * cos - ly * sin;
    const fy = cy + lx * sin + ly * cos;
    ctx.fillStyle = `rgba(${tints[i % tints.length]},${(0.35 + rng() * 0.45).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(fx, fy, 2 + rng() * 4, 1.2 + rng() * 2, rot + rng() * 0.9 - 0.45, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Vỏ trứng: warm cream shell with a fine deterministic crackle
 * network and speckles, clipped to the patch ellipse by the caller. */
function paintEggshellInlay(ctx, cx, cy, rx, ry, rot, strength, rng) {
  const a = 0.30 + 0.35 * strength;
  const grad = ctx.createLinearGradient(cx - rx, cy - ry, cx + rx, cy + ry);
  grad.addColorStop(0, `rgba(255,251,240,${a.toFixed(3)})`);
  grad.addColorStop(0.6, `rgba(250,240,218,${a.toFixed(3)})`);
  grad.addColorStop(1, `rgba(238,226,200,${a.toFixed(3)})`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2);
  ctx.fill();
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  const place = (lx, ly) => [cx + lx * cos - ly * sin, cy + lx * sin + ly * cos];
  // Crackle nodes scattered in the ellipse (local, unrotated space).
  const nodes = [];
  const count = Math.max(9, Math.min(18, Math.round(rx / 9)));
  for (let i = 0; i < count; i++) {
    const t = rng() * Math.PI * 2;
    const rr = Math.sqrt(rng()) * 0.86;
    nodes.push([Math.cos(t) * rx * rr, Math.sin(t) * ry * rr]);
  }
  nodes.push([(rng() - 0.5) * rx * 0.3, (rng() - 0.5) * ry * 0.3]);
  // Join each node to its two nearest neighbours with a bent line:
  // the classic eggshell crackle web, no straight spokes.
  ctx.strokeStyle = `rgba(146,118,82,${(0.35 + 0.35 * strength).toFixed(3)})`;
  ctx.lineWidth = 1.2;
  ctx.lineCap = 'round';
  const joined = new Set();
  for (let i = 0; i < nodes.length; i++) {
    const near = nodes
      .map((node, j) => [Math.hypot(node[0] - nodes[i][0], node[1] - nodes[i][1]), j])
      .filter((entry) => entry[1] !== i)
      .sort((p, q) => p[0] - q[0])
      .slice(0, 2);
    for (const [, j] of near) {
      const key = i < j ? `${i}-${j}` : `${j}-${i}`;
      if (joined.has(key)) continue;
      joined.add(key);
      const [x0, y0] = place(nodes[i][0], nodes[i][1]);
      const [x1, y1] = place(nodes[j][0], nodes[j][1]);
      const mx = (x0 + x1) / 2 + (rng() - 0.5) * 7;
      const my = (y0 + y1) / 2 + (rng() - 0.5) * 7;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(mx, my);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
  }
  // Shell speckles.
  for (let i = 0; i < 22; i++) {
    const t = rng() * Math.PI * 2;
    const rr = Math.sqrt(rng()) * 0.9;
    const [fx, fy] = place(Math.cos(t) * rx * rr, Math.sin(t) * ry * rr);
    ctx.fillStyle = `rgba(176,148,104,${(0.18 + rng() * 0.3).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(fx, fy, 0.8 + rng() * 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
}

function replayBannerBox(ctx, state) {
  const head = headline(state);
  ctx.font = `700 18px ${SANS}`;
  const tw = Math.min(ctx.measureText(head).width + 28, REPLAY_ICE.w - 8);
  // Centred over the ice left of the HOUSE CAM PiP (x 12..524),
  // not the whole replay ice, so banner and PiP never overlap.
  const hx = (REPLAY_ICE.x + REPLAY_HOUSE_CAM.x - 8) / 2 - tw / 2;
  return { l: hx, t: 120, r: hx + tw, b: 152 };
}

/** HOG / FGZ (cover) and HACK / HOG / FGZ (aim) marking labels along
 * the bottom ice edge, matching the TEE/BACK labels paintIceBed
 * already paints; reserved before placement like the bed markings. */
function paintExtraMarkings(ctx, cam, kind, boxes) {
  const marks = kind === 'aim'
    ? [['HACK', SHEET.hackX], ['HOG', SHEET.nearHogX], ['HOG', SHEET.hogX],
      ['FGZ', (SHEET.hogX + SHEET.teeX - SHEET.houseR) / 2]]
    : [['HOG', SHEET.hogX], ['FGZ', (SHEET.hogX + SHEET.teeX - SHEET.houseR) / 2]];
  const y = cam.rect.y + cam.rect.h - 22;
  ctx.save();
  ctx.font = `700 13px ${SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#1E2D46';
  for (const [label, wx] of marks) {
    const w = ctx.measureText(label).width;
    const sx = cam.toScreen(wx, 0)[0];
    const x = Math.max(cam.rect.x + 4, Math.min(sx - w / 2, cam.rect.x + cam.rect.w - w - 4));
    ctx.fillText(label, x + w / 2, y);
    const box = { l: x, t: y, r: x + w, b: y + 16 };
    noteLabel('main', box);
    noteBox('main', { ...box, kind: `label-${label.toLowerCase()}` });
    boxes.push({ ...box, kind: 'label-marking' });
  }
  ctx.restore();
  if (kind === 'aim') {
    // Hack footholds on the centre line.
    const [hackX, hackY] = cam.toScreen(SHEET.hackX, 0);
    ctx.fillStyle = '#3A2418';
    for (const sgn of [-1, 1]) {
      roundRect(ctx, hackX - 5, hackY + sgn * 16 - 11, 10, 22, 3);
      ctx.fill();
    }
    ctx.strokeStyle = '#C9A227';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(hackX - 5, hackY - 27, 10, 22);
    ctx.strokeRect(hackX - 5, hackY + 5, 10, 22);
    boxes.push({ l: hackX - 7, t: hackY - 29, r: hackX + 7, b: hackY + 29, kind: 'hack' });
  }
}

/** The stone at the hack at the start of the aim line (spec C5),
 * recorded as a delivered stone; the thrower's front hand holds
 * its handle. */
function paintHackStone(ctx, cam, state) {
  // Staged/live states may already carry the hack stone in
  // state.stones (paintStones paints + records it); only add it
  // when absent so it is never recorded twice.
  const staged = (state.stones || []).some((stone) => stone.alive
    && Math.hypot(stone.x - SHEET.hackX, stone.y) < 0.3);
  if (staged) return;
  const [sx, sy] = cam.toScreen(SHEET.hackX, 0);
  const r = SHEET.stoneR * cam.ppm * (cam.stoneDraw || 1);
  drawStone(ctx, sx, sy, r, state.thrower || 'hong', state.spin && state.spin < 0 ? 0.6 : -0.6, 1);
  noteStone('main', {
    team: state.thrower || 'hong', x: sx, y: sy, r, moving: false, delivered: true,
  });
}

function sceneKind(state) {
  const name = state.shotName;
  if (name === 'cover' || name === 'sweep') return 'cover';
  if (name === 'aim') return 'aim';
  if (name === 'replay' || name === 'takeout') return 'replay';
  if (name === 'cup' || name === 'summary') return 'cup';
  if (state.phase === 'title') return 'title';
  if (state.phase === 'over' || state.matchFinal) return 'cup';
  if (state.phase === 'replay') return 'replay';
  if (state.phase === 'aim') return 'aim';
  return 'cover';
}

function headline(state) {
  const speed = state.hitSpeed || 0;
  return `TRIAL 5/12 · DOUBLE TROUBLE · ${speed.toFixed(2)} m/s`;
}

// ---------------------------------------------------------------------
// v6.3 player placement. Candidate search scored with the REAL figure
// boxes from render-players playerBox(): body box (arms included, so
// it depends on the broom-head spot) and box.broomBox separately, the
// same boxes logged to the layout sidecar. A sprite rescale therefore
// re-solves placement instead of silently covering stones.
// Hard rules (huge penalty): clear of every stone disc +6px, clear of
// reserved boxes (marking labels, knot, HUD/top bar/board/panel, other
// figures), body outside the path corridor, and body + broom-head
// boxes FULLY inside the ice rect (fix2: ice overflow is a hard
// penalty on par with covering a stone, never a soft trade-off; the
// compact fix2 sprite fits inside on cover, aim and replay).
// ---------------------------------------------------------------------

// Fallback sprite extents only, used if render-players has no
// playerBox: v6.4 compact body, length 1.25S and shoulder width
// S = 1.80 stoneD, so length 2.25 stoneD.
const PLAYER_L = 2.25;
const PLAYER_W = 1.80;

function stoneDiameter(cam) {
  return 2 * SHEET.stoneR * cam.ppm * (cam.stoneDraw || 1);
}

function rotatedBox(cx, cy, angle, halfL, halfW) {
  const cos = Math.abs(Math.cos(angle));
  const sin = Math.abs(Math.sin(angle));
  const hw = halfL * cos + halfW * sin;
  const hh = halfL * sin + halfW * cos;
  return { l: cx - hw, t: cy - hh, r: cx + hw, b: cy + hh };
}

function stripBox(box, kind) {
  const out = { l: box.l, t: box.t, r: box.r, b: box.b, kind: kind || box.kind };
  // Keep the v6.3 measurement fields so the recorded body box also
  // carries shoulderW (layout-log preserves them into the sidecar).
  if (Number.isFinite(box.shoulderW) && box.shoulderW > 0) out.shoulderW = box.shoulderW;
  if (Number.isFinite(box.stoneD) && box.stoneD > 0) out.stoneD = box.stoneD;
  if (Number.isFinite(box.torsoLength) && box.torsoLength > 0) out.torsoLength = box.torsoLength;
  if (Number.isFinite(box.waist) && box.waist > 0) out.waist = box.waist;
  // Segment endpoints for exact stone clearance scoring (internal;
  // the recorded box stays the AABB).
  if (Array.isArray(box.from) && Array.isArray(box.to)) {
    out.from = box.from; out.to = box.to;
  }
  return out;
}

/** Approx body box for prefiltering (no broom, arms not grown). */
function figureBodyBox(kind, x, y, opts) {
  if (typeof players.playerBox === 'function') {
    const box = players.playerBox(kind, x, y, { ...opts, broom: false });
    if (box && [box.l, box.t, box.r, box.b].every(Number.isFinite)) {
      return stripBox(box, `figure-${kind}`);
    }
  }
  const D = opts.stoneD || 62;
  return stripBox(rotatedBox(x, y, opts.angle || 0, PLAYER_L * D / 2, PLAYER_W * D / 2),
    `figure-${kind}`);
}

/** Exact body + broom-head boxes for a chosen head spot, as drawn. */
function figureBoxesExact(kind, x, y, opts, head, broomAngle) {
  if (typeof players.playerBox === 'function') {
    // The renderer adds the +-0.15S sweep stroke to broomAt; pass the
    // same pre-offset makeSpot/drawPlayers use so the scored and
    // recorded broom-head box is the head as drawn at this phase,
    // not the stroke-shifted box a raw head would produce.
    let broomAt = head;
    if (kind === 'sweeper') {
      const swing = Math.sin(opts.phase || 0) * 0.15 * 1.8 * (opts.stoneD || 62);
      const angle = opts.angle || 0;
      broomAt = [head[0] + Math.sin(angle) * swing, head[1] - Math.cos(angle) * swing];
    }
    const box = players.playerBox(kind, x, y, { ...opts, broomAt, broomAngle });
    if (box && [box.l, box.t, box.r, box.b].every(Number.isFinite)) {
      return {
        bodyBox: stripBox(box, `figure-${kind}`),
        // Thrower never has a broom (spec C5): no fake broom box.
        broomBox: box.broomBox
          ? stripBox(box.broomBox, `figure-${kind}-broom-head`)
          : kind === 'thrower' ? null
            : broomHeadBox(head, broomAngle, opts.stoneD || 62, kind),
        shoulderBox: box.shoulderBox
          ? stripBox(box.shoulderBox, `figure-${kind}-shoulder`)
          : shoulderLineBox(kind, x, y, opts),
        // Tight arm/hand/handle segment boxes as drawn (spec C2/C3).
        partBoxes: (box.partBoxes || []).map((part) => stripBox(part, part.kind)),
        broomHead: box.broomHead || null,
        shoulderW: Number.isFinite(box.shoulderW) && box.shoulderW > 0
          ? box.shoulderW : PLAYER_W * (opts.stoneD || 62),
      };
    }
  }
  const D = opts.stoneD || 62;
  return {
    bodyBox: figureBodyBox(kind, x, y, opts),
    broomBox: kind === 'thrower' ? null : broomHeadBox(head, broomAngle, D, kind),
    shoulderBox: shoulderLineBox(kind, x, y, opts),
    partBoxes: [],
    shoulderW: PLAYER_W * D,
  };
}

/** Approx brush-head box for prefiltering: 1.0 x 0.4 stone diameters. */
function broomHeadBox(head, angle, D, kind) {
  return stripBox(rotatedBox(head[0], head[1], angle, 0.51 * D, 0.30 * D),
    `figure-${kind}-broom-head`);
}

/** Fallback shoulder-line box (only if render-players has no
 * shoulderBox): long side = fallback shoulder span, centred on the
 * fallback sprite's shoulder line, snapped to the facing's
 * dominant screen axis like render-players shoulderBox. */
function shoulderLineBox(kind, x, y, opts) {
  const D = opts.stoneD || 62;
  const angle = opts.angle || 0;
  const S = PLAYER_W * D;
  const thick = 0.39 * D;
  const cx = x + Math.cos(angle) * 0.36 * D;
  const cy = y + Math.sin(angle) * 0.36 * D;
  const facingHorizontal = Math.abs(Math.cos(angle)) >= Math.abs(Math.sin(angle));
  const w = facingHorizontal ? thick : S;
  const h = facingHorizontal ? S : thick;
  return {
    l: cx - w / 2, t: cy - h / 2, r: cx + w / 2, b: cy + h / 2,
    kind: `figure-${kind}-shoulder`, stoneD: D, shoulderW: S,
  };
}

function stoneDiscs(cam, state) {
  const discs = [];
  const list = (state && state.stones) || [];
  const r = SHEET.stoneR * cam.ppm * (cam.stoneDraw || 1);
  for (const stone of list) {
    if (!stone.alive) continue;
    const [sx, sy] = cam.toScreen(stone.x, stone.y);
    discs.push({ x: sx, y: sy, r });
  }
  const live = state && state.delivery;
  if (live && live.alive && list.indexOf(live) < 0) {
    const [sx, sy] = cam.toScreen(live.x, live.y);
    discs.push({ x: sx, y: sy, r });
  }
  // BEFORE ghosts on replay are stones too: never stand on them.
  for (const ghost of (state && state.analysis && state.analysis.beforeGhosts) || []) {
    const [sx, sy] = cam.toScreen(ghost.x, ghost.y);
    discs.push({ x: sx, y: sy, r: r + 3 });
  }
  return discs;
}

/** Gap from box to disc edge; negative when they overlap. */
function boxDiscGap(box, disc) {
  const cx = Math.max(box.l, Math.min(disc.x, box.r));
  const cy = Math.max(box.t, Math.min(disc.y, box.b));
  return Math.hypot(cx - disc.x, cy - disc.y) - disc.r;
}

function boxesOverlap(a, b) {
  return a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
}

/** Gap from box to a sampled polyline (0 when a point is inside). */
function boxPathGap(box, pts) {
  let best = Infinity;
  for (const pt of pts) {
    const dx = Math.max(box.l - pt[0], 0, pt[0] - box.r);
    const dy = Math.max(box.t - pt[1], 0, pt[1] - box.b);
    const gap = Math.hypot(dx, dy);
    if (gap < best) best = gap;
    if (best === 0) break;
  }
  return best;
}

function samplePts(pts, max) {
  if (pts.length <= max) return pts;
  const out = [];
  const step = (pts.length - 1) / (max - 1);
  for (let i = 0; i < max; i++) out.push(pts[Math.round(i * step)]);
  return out;
}

/** Hard-rule penalty for one box. corridor=null exempts the path test
 * (broom heads work the ice in front of the stone, on the line). */
function scoreBox(box, P, corridor, skipStones) {
  let penalty = 0;
  const b = P.bounds;
  // Fix2: outside-ice is HARD, on par with covering a stone. The
  // v6.2 player-outside-ice gate must never be traded away for a
  // label/HUD/ring preference, so overflow outranks those penalties.
  // 0.6px tolerance matches the gate slack, so an exact ice-edge
  // anchor (float dust past the edge) is not charged as overflow.
  if (box.l < b.l - 0.6) penalty += 400000 + (b.l - box.l) * 6000;
  if (box.t < b.t - 0.6) penalty += 400000 + (b.t - box.t) * 6000;
  if (box.r > b.r + 0.6) penalty += 400000 + (box.r - b.r) * 6000;
  if (box.b > b.b + 0.6) penalty += 400000 + (box.b - b.b) * 6000;
  for (const disc of skipStones ? [] : P.discs) {
    const gap = boxDiscGap(box, disc);
    // Stone/path are hard gates: they outrank label (42000) and
    // HUD/top-bar/scrubber (20000) reserved overlaps below, so the
    // search never trades a stone or path cover for a label cover.
    // The gate tests the stone's square box + 6px, which is
    // stricter at the corners than the disc gap, so test both.
    const ox = Math.min(box.r, disc.x + disc.r + 6) - Math.max(box.l, disc.x - disc.r - 6);
    const oy = Math.min(box.b, disc.y + disc.r + 6) - Math.max(box.t, disc.y - disc.r - 6);
    if (ox > 0 && oy > 0) penalty += 400000 + Math.min(ox, oy) * 6000;
    else if (gap < 6) penalty += 400000 + (6 - gap) * 6000; // stone + 6px gate
    else if (gap < 9) penalty += (9 - gap) * 700; // breathing room
  }
  for (const other of P.reserved) {
    if (boxesOverlap(box, other)) {
      const ox = Math.min(box.r, other.r) - Math.max(box.l, other.l);
      const oy = Math.min(box.b, other.b) - Math.max(box.t, other.t);
      // Hierarchy: stone/ice (400k) and corridor (80k) outrank
      // label/HUD/knot covers (70k, gated), which outrank figure-on-
      // figure overlap (60k, visual: two bodies must not merge into
      // one blob, but never at the cost of a gated cover).
      const kind = String(other.kind || '');
      // Figure body-on-body is a visual merge (60k); a diagonal
      // arm/handle AABB crossing another figure's part AABB is
      // usually empty ice, so it only breaks ties. Stone/ice hard
      // penalties must never be traded against part AABBs.
      const base = /^figure-(sweeper|skip|thrower)$/.test(kind) ? 60000
        : kind.startsWith('figure-') ? 2000 : 70000;
      penalty += base + ox * oy * (base === 2000 ? 0.05 : 0.5);
    }
  }
  if (corridor != null && P.pathPts.length) {
    const gap = boxPathGap(box, P.pathPts);
    if (gap < corridor) penalty += 80000 + (corridor - gap) * 300;
  }
  return penalty;
}

function reachPenalty(dist, maxReach, D) {
  let penalty = 0;
  if (dist > maxReach) penalty += (dist - maxReach) * 25;
  if (dist < 1.05 * D) penalty += (1.05 * D - dist) * 10;
  return penalty;
}

function makeSpot(kind, x, y, angle, side, pose, head, broomAngle, exact, P, phase) {
  // Sweeper sprites add a sine stroke (+-0.15S) perpendicular to
  // facing; offset broomAt so the drawn head lands on the scored
  // head centre (render-players must use the same amplitude/sign).
  let broomAt = head;
  if (kind === 'sweeper') {
    const swing = Math.sin(phase || 0) * 0.15 * 1.8 * P.D; // +-0.15S, S = 1.8D
    broomAt = [head[0] + Math.sin(angle) * swing, head[1] - Math.cos(angle) * swing];
  }
  const { bodyBox, broomBox, shoulderBox, partBoxes } = exact;
  const parts = partBoxes || [];
  const union = [bodyBox, broomBox, ...parts].filter(Boolean);
  return {
    kind, x, y, angle, side, pose, phase: phase || 0,
    team: P.team, stoneD: P.D, head, broomAt, broomAngle, bodyBox, broomBox, shoulderBox,
    partBoxes: parts,
    pointDir: kind === 'skip' ? 'left' : undefined,
    stoneAt: exact.stoneAt || undefined,
    box: {
      l: Math.min(...union.map((b) => b.l)), t: Math.min(...union.map((b) => b.t)),
      r: Math.max(...union.map((b) => b.r)), b: Math.max(...union.map((b) => b.b)),
    },
  };
}

/** Joint exact rescore of prefiltered body x broom candidates. Each
 * body: {x,y,angle,side,opts,soft}; each broomFor(body) returns
 * [{head,broomAngle,soft}]. Corridor applies to the body only. */
function pickJoint(P, kind, bodies, broomFor, corridor, pose, phase) {
  let best = null;
  for (const body of bodies) {
    for (const broom of broomFor(body)) {
      const exact = figureBoxesExact(kind, body.x, body.y, body.opts, broom.head, broom.broomAngle);
      // Skip target broom may plant up to ~4.4D from the anchor
      // (grip-end geometry); sweepers/thrower stay within handle reach.
      const maxReach = kind === 'skip' ? 2.6 * P.D : 2.2 * exact.shoulderW + 0.6 * P.D;
      const reach = Math.hypot(broom.head[0] - body.x, broom.head[1] - body.y);
      // Score the sweeper brush with its +-0.15S stroke envelope
      // (perpendicular to facing) so the oscillating head never
      // reaches a stone at either end of the stroke; the recorded
      // box stays the head as drawn.
      // Brush scored as drawn at this phase (the recorded box);
      // a stroke-envelope expansion would charge the shot for
      // positions the brush never occupies in the frame.
      const broomScoreBox = exact.broomBox;
      let total = body.soft + broom.soft
        + scoreBox(exact.bodyBox, P, corridor)
        + (broomScoreBox ? scoreBox(broomScoreBox, P, null)
          + brushStonePenalty(P, exact) : 0)
        + jointGatePenalty(P, kind, exact)
        + partBoxPenalty(P, kind, body, exact)
        + (exact.broomBox ? reachPenalty(reach, maxReach, P.D) : 0)
        + (exact.broomBox ? gripPenalty(P, kind, body, broom.head, exact.shoulderW) : 0);
      if (exact.broomBox) {
        for (const other of P.reserved) {
          if (String(other.kind || '').endsWith('-broom-head') && boxesOverlap(exact.broomBox, other)) {
            // Two brush heads stacked on the same ice reads as one
            // broom; separate them unless a hard stone/ice gate
            // (400k) forces the overlap.
            const ox = Math.min(exact.broomBox.r, other.r) - Math.max(exact.broomBox.l, other.l);
            const oy = Math.min(exact.broomBox.b, other.b) - Math.max(exact.broomBox.t, other.t);
            total += 90000 + ox * oy * 20;
          }
        }
      }
      if (body.extra) total += body.extra(exact.bodyBox);
      if (!best || total < best.total) best = { body, broom, exact, total };
    }
  }
  const { body, broom, exact } = best;
  exact.stoneAt = body.opts.stoneAt;
  return makeSpot(kind, body.x, body.y, body.angle, body.side, pose,
    broom.head, broom.broomAngle, exact, P, phase);
}

/** Gate-shaped penalties the body/broom/part scores do not cover:
 * - sweeper brush-head centre 0.5-1.2 stone diameters ahead of the
 *   delivery stone (box centre, travel projection; margin inside);
 * - sweeper parts not hugging the visible-ice edge (bodies read as
 *   clipped at the left edge when a part sits within ~25px of it);
 * - cover skip FULLY outside the 12-ft ring: every part box's
 *   closest point to the tee at/after the ring radius. */
function jointGatePenalty(P, kind, exact) {
  let penalty = 0;
  const boxes = [exact.bodyBox, exact.broomBox, exact.shoulderBox,
    ...(exact.partBoxes || [])].filter(Boolean);
  if (kind === 'sweeper' && exact.broomBox && P.aheadRef) {
    const cx = (exact.broomBox.l + exact.broomBox.r) / 2;
    const cy = (exact.broomBox.t + exact.broomBox.b) / 2;
    const ahead = ((cx - P.aheadRef.x) * P.aheadRef.ax
      + (cy - P.aheadRef.y) * P.aheadRef.ay) / P.D;
    if (ahead > 1.19) penalty += 400000 + (ahead - 1.19) * P.D * 6000;
    else if (ahead < 0.56) penalty += 400000 + (0.56 - ahead) * P.D * 6000;
    else if (ahead > 1.10) penalty += (ahead - 1.10) * P.D * 300;
  }
  if (kind === 'sweeper') {
    const b = P.bounds; // visible ice inset 7; want ~18px more
    for (const box of boxes) {
      const deficit = Math.max(0, (b.l + 18) - box.l)
        + Math.max(0, (b.t + 14) - box.t)
        + Math.max(0, box.b - (b.b - 14));
      penalty += deficit * 350;
    }
  }
  if (kind === 'skip' && P.kind === 'cover') {
    for (const box of boxes) {
      const px = Math.max(box.l, Math.min(P.tee[0], box.r));
      const py = Math.max(box.t, Math.min(P.tee[1], box.b));
      const dist = Math.hypot(px - P.tee[0], py - P.tee[1]);
      if (dist < P.houseR + 2) penalty += 400000 + (P.houseR + 2 - dist) * 6000;
    }
  }
  return penalty;
}

/** Distance from a point to a segment. */
function segPointDist(px, py, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / len2));
  return Math.hypot(px - (a[0] + dx * t), py - (a[1] + dy * t));
}

/** Brush stone clearance by the drawn rotated rect (extents mirror
 * render-players broomBox: x -0.27..0.30 SW, y +-0.17 SW local
 * units at stoneD 62), not its AABB: the AABB corners are empty
 * ice and no lower-brush spot between the delivery stone and the
 * guard could ever clear both stone squares. C2 is pixel-based. */
function brushStonePenalty(P, exact) {
  const head = exact.broomHead;
  if (!head) return 0;
  const u = P.D / 62;
  const SW = 111.6;
  const x0 = -0.27 * SW * u; const x1 = 0.30 * SW * u;
  const y1 = 0.17 * SW * u;
  const cos = Math.cos(head.angle);
  const sin = Math.sin(head.angle);
  let penalty = 0;
  for (const disc of P.discs) {
    const dx = disc.x - head.x;
    const dy = disc.y - head.y;
    const lx = dx * cos + dy * sin;
    const ly = -dx * sin + dy * cos;
    const cx = Math.max(x0, Math.min(x1, lx));
    const cy = Math.max(-y1, Math.min(y1, ly));
    const gap = Math.hypot(lx - cx, ly - cy) - disc.r;
    if (gap < 6) penalty += 400000 + (6 - gap) * 6000;
    else if (gap < 9) penalty += (9 - gap) * 700;
  }
  return penalty;
}

/** Figure-part clearance (spec C2/C3): every tight part box
 * render-players records (torso, head, legs, arms, hands, whole
 * handle) must stay >= 6px inside the visible ice (P.bounds is
 * visible ice inset 7px) and >= 6px clear of every stone edge.
 * Stone test is the recorded AABB's box-to-disc gap (the sidecar
 * carries AABBs only, so placement must clear what the gate reads;
 * segment boxes are segmented tight in render-players so the AABB
 * tracks the drawn capsule). Torso/head/leg additionally take the
 * square+6 and path-corridor tests the body box takes. Parts are
 * scored as drawn at the frame's phase. */
function partBoxPenalty(P, kind, body, exact) {
  let penalty = 0;
  for (const part of exact.partBoxes || []) {
    if (String(part.kind || '').endsWith('-broom-head')) continue; // scored above
    penalty += scorePartBox(part, P, kind);
  }
  return penalty;
}

function scorePartBox(box, P, role) {
  let penalty = 0;
  const b = P.bounds;
  if (box.l < b.l - 0.6) penalty += 400000 + (b.l - box.l) * 6000;
  if (box.t < b.t - 0.6) penalty += 400000 + (b.t - box.t) * 6000;
  if (box.r > b.r + 0.6) penalty += 400000 + (box.r - b.r) * 6000;
  if (box.b > b.b + 0.6) penalty += 400000 + (box.b - b.b) * 6000;
  const bodyPart = /-(torso|head|leg)$/.test(String(box.kind || ''));
  for (const disc of P.discs) {
    const gap = boxDiscGap(box, disc);
    if (gap < 6) penalty += 400000 + (6 - gap) * 6000;
    else if (gap < 9) penalty += (9 - gap) * 700;
    if (bodyPart) {
      const ox = Math.min(box.r, disc.x + disc.r + 6) - Math.max(box.l, disc.x - disc.r - 6);
      const oy = Math.min(box.b, disc.y + disc.r + 6) - Math.max(box.t, disc.y - disc.r - 6);
      if (ox > 0 && oy > 0) penalty += 400000 + Math.min(ox, oy) * 6000;
    }
  }
  if (bodyPart && role !== 'thrower' && P.pathPts.length) {
    const gap = boxPathGap(box, P.pathPts);
    const corridor = 0.6 * P.D + 4;
    if (gap < corridor) penalty += 80000 + (corridor - gap) * 300;
  }
  for (const other of P.reserved) {
    if (boxesOverlap(box, other)) {
      const ox = Math.min(box.r, other.r) - Math.max(box.l, other.l);
      const oy = Math.min(box.b, other.b) - Math.max(box.t, other.t);
      const kind = String(other.kind || '');
      const base = /^figure-(sweeper|skip|thrower)$/.test(kind) ? 60000
        : kind.startsWith('figure-') ? 2000 : 70000;
      penalty += base + ox * oy * (base === 2000 ? 0.05 : 0.5);
    }
  }
  return penalty;
}

/** Broom grip-end penalty: the drawn shaft is one handle length
 * (2.2 shoulder widths) back from the head toward the hip anchor
 * (render-players shaftGeometry). A head planted too close to the
 * body shoots the grip end off the ice / into the panel, so charge
 * for a grip end outside the ice bounds. Hip anchors in local
 * units at stoneD 62, scaled by D/62. */
function gripPenalty(P, kind, body, head, shoulderW) {
  const u = P.D / 62;
  const side = body.side || 1;
  // Hip anchors mirror render-players shaftGeometry (local units at
  // stoneD 62, S = 111.6): sweeper far hip, skip/thrower broom-side hip.
  const local = kind === 'sweeper' ? [-20, side * 36]
    : [-17, -side * 33];
  const cos = Math.cos(body.angle);
  const sin = Math.sin(body.angle);
  const hip = [
    body.x + (local[0] * cos - local[1] * sin) * u,
    body.y + (local[0] * sin + local[1] * cos) * u,
  ];
  const dx = head[0] - hip[0];
  const dy = head[1] - hip[1];
  const len = Math.hypot(dx, dy) || 1;
  const handle = (kind === 'sweeper' ? 2.2 : 1.35) * shoulderW;
  const gx = head[0] - (dx / len) * handle;
  const gy = head[1] - (dy / len) * handle;
  const b = P.bounds;
  const out = Math.max(0, b.l - gx) + Math.max(0, gx - b.r)
    + Math.max(0, b.t - gy) + Math.max(0, gy - b.b);
  // Handle end outside visible ice is a hard C3 failure.
  return out > 0 ? 400000 + out * 6000 : 0;
}

function topBy(list, n) {
  return list.sort((a, b) => a.approx - b.approx).slice(0, n);
}

/** One sweeper: body outside the +-1.2D path corridor on its side,
 * brush head 0.58-1.13D ahead of the stone (v6.4 spec 0.5-1.2D,
 * centre projected on the travel direction), angled ~43 degrees
 * across the path, within broom-handle reach. The stone+6px box
 * gate pushes the chosen brush toward the upper end of that range
 * and/or sideways clear of the guard, never onto a stone. */
function pickSweeper(P, stone, sign, phase) {
  const D = P.D;
  const [sx, sy] = P.cam.toScreen(stone.x, stone.y);
  const speed = Math.hypot(stone.vx || 0, stone.vy || 0);
  let ax = speed > 0.05 ? stone.vx / speed : 1;
  let ay = speed > 0.05 ? -stone.vy / speed : 0;
  if (ax < 0.25) { ax = 1; ay = 0; }
  const len = Math.hypot(ax, ay) || 1;
  ax /= len; ay /= len;
  const px = -ay;
  const py = ax;
  const angle = Math.atan2(ay, ax);
  // Brush-ahead gate reference (box centre projection, jointGatePenalty):
  // +x, matching the gate's tangent (predicted path's first segment
  // on cover, +x on replay at rest).
  P.aheadRef = { x: sx, y: sy, ax: 1, ay: 0 };
  const opts = { team: P.team, stoneD: D, angle, side: sign, phase, pose: 'sweep' };

  const bodies = [];
  // Along range extends past the stone: on replay the stone sits
  // near the left ice edge, so the anchor may need to sit ahead of
  // the stone's x for the body to fit inside. Soft target is the
  // compact reference pose: anchor beside/slightly behind the stone
  // (along -0.75D) with the S-wide body just outside the +-1.2D
  // corridor (lat 2.2D, inner edge ~1.3D off the line). Hard
  // stone/path/ice penalties still decide every candidate.
  for (let along = -3.0; along <= 2.41; along += P.fast ? 0.44 : 0.2) {
    for (let lat = 1.8; lat <= 3.81; lat += P.fast ? 0.3 : 0.15) {
      const x = sx + (ax * along + px * lat * sign) * D;
      const y = sy + (ay * along + py * lat * sign) * D;
      const soft = Math.hypot(along + 0.55, (lat - 2.2) * 1.4) * D * 0.55;
      const bodyBox = figureBodyBox('sweeper', x, y, opts);
      // Prefilter ranking only: corridor is soft here so bodies just
      // inside it (whose brush/handle can still clear every stone)
      // are not ranked out by the 80k joint corridor penalty before
      // the exact part-box scoring ever sees them. The joint score
      // below still charges the full corridor penalty.
      const corridorGap = P.pathPts.length ? boxPathGap(bodyBox, P.pathPts) : Infinity;
      bodies.push({
        x, y, angle, side: sign, opts, soft, along,
        approx: soft + scoreBox(bodyBox, P, null)
          + Math.max(0, 1.2 * D + 4 - corridorGap) * 30,
      });
    }
  }
  const broomAngle = angle + sign * 0.68;
  const brooms = [];
  for (const along of [0.56, 0.66, 0.76, 0.86, 0.94, 1.00, 1.06, 1.11, 1.15, 1.17, 1.19]) {
    for (let lat = -0.65; lat <= 1.31; lat += 0.08) {
      const head = [
        sx + (ax * along + px * lat * sign) * D,
        sy + (ay * along + py * lat * sign) * D,
      ];
      const soft = Math.hypot(along - 0.98, (lat - 0.45) * 1.2) * D * 0.55;
      brooms.push({
        head, broomAngle, soft, lat,
        approx: soft + scoreBox(broomHeadBox(head, broomAngle, D, 'sweeper'), P, null),
      });
    }
  }
  // Diverse prefilter (v7-M0): when a guard sits just ahead of the
  // delivery stone, the only clean joint spots can be a body well
  // ahead of the stone with the brush across the line; a plain
  // approx top-N is all soft-target bodies/brushes whose exact
  // handle then crosses the guard. Keep the best of each family.
  const diverse = (list, n, preds) => {
    const picked = topBy([...list], n);
    for (const pred of preds) {
      for (const item of topBy(list.filter(pred), n)) {
        if (!picked.includes(item)) picked.push(item);
      }
    }
    return picked;
  };
  const topBroooms = P.fast ? topBy(brooms, 12)
    : diverse(brooms, 48, [(broom) => broom.lat < 0]);
  const topBodies = P.fast ? topBy(bodies, 24)
    : diverse(bodies, 48, [
      (body) => body.along >= 0.6,
      (body) => body.along >= 1.6,
    ]);
  return pickJoint(P, 'sweeper', topBodies, () => topBroooms,
    1.2 * D + 4, 'sweep', phase);
}

/** Skip beside/behind the house, upright vertical (fix2: body axis
 * vertical on screen, head north, angle -PI/2 on every shot):
 * body-box centre outside the 12-ft ring plus a stone radius, target
 * broom head planted toward the tee with its face pointing at it.
 * Cover/aim prefer the top-right corner (bubble room to its left);
 * replay prefers the right side lower down (clear of the banner,
 * the flight arrows and the scrubber). The compact standing-skip
 * footprint is what lets vertical + inside-ice + inside-board +
 * centre-outside-ring hold at once in that corner. */
function pickSkip(P) {
  const D = P.D;
  // Gate is centre outside houseR + stone radius; +0.5px margin
  // (recorded boxes round to 0.1px, gate slack is 0.6px). The
  // upright skip's ice-corner centre sits ~1px past the gate on
  // aim, so a larger margin would push it back inside the ring.
  const minCentre = P.houseR + D / 2 + 0.5;
  const angles = [-Math.PI / 2]; // upright vertical, head north
  // Candidate anchors span the visible ice; hard bounds/stone/part
  // penalties decide. Cover main view ends x=968, so the skip must
  // solve inside the visible ice, never over the right panel (spec C3/C4).
  const x0 = P.bounds.l;
  const x1 = P.bounds.r;
  const y0 = P.bounds.t;
  const y1 = P.bounds.b;
  const corner = P.kind === 'replay'
    ? [P.bounds.r - 95, P.tee[1] + 150]
    : [P.bounds.r - 95, P.bounds.t + 75];
  const bodies = [];
  for (const angle of angles) {
    // Candidate rows that put the body edge just clear of the top
    // bar (cover/aim, bar ends y=56) or just above the BACK label /
    // scrubber (replay, label t=694, scrubber t=724). The plain
    // grid steps over the narrow cover window between the bar and
    // the top house stone's +6px box, so without these rows the
    // skip body overlaps the bar by ~4px. Scoring still decides:
    // stone/path/ring penalties outrank these edges.
    const ys = [];
    for (let y = y0; y <= y1; y += P.fast ? 26 : (y < y0 + 110 ? 6.5 : 13)) ys.push(y);
    const xs = [];
    for (let x = x0; x <= x1; x += P.fast ? 40 : 10) xs.push(x);
    if (!P.fast) {
      // Exact ice-edge anchors: the upright skip's clean corner sits
      // flush against the top ice edge and the end board (cover/aim)
      // or the right ice edge (replay); the plain grid steps over
      // that narrow window and would strand the centre inside the
      // ring or the body across the board. Scoring still decides.
      const probe = figureBodyBox('skip', 0, 0, { team: P.team, stoneD: D, angle, side: 1, pose: 'target', pointDir: 'left' });
      for (const y of [P.bounds.t - probe.t, P.bounds.b - probe.b]) {
        if (y >= y0 - 60 && y <= y1 + 60) ys.push(y);
      }
      for (const x of [P.bounds.r - probe.r, P.bounds.l - probe.l]) {
        if (x >= x0 - 60 && x <= x1 + 60) xs.push(x);
      }
      if (P.kind === 'cover') {
        // v7-M0: with the HOUSE CAM PiP owning the top-right ice
        // corner (x 1004..1264) and the calls card below it, the
        // skip's only clean cover window is the narrow slot left
        // of the PiP, above the house ring: anchor x ~951, y ~171
        // (body x 900..1003, y 117..245, every part outside the
        // ring and clear of banner/PiP/stones; tee at x 812). The plain grid
        // steps over it, so add those exact anchors; scoring
        // still decides.
        xs.push(951, 952);
        ys.push(171);
      }
    }
    for (const x of xs) {
      for (const y of ys) {
       for (const side of [1, -1]) {
        // Pointing arm screen-left toward the hack, never over a
        // panel/board (spec C4); part boxes are scored in pickJoint.
        const opts = { team: P.team, stoneD: D, angle, side, pose: 'target', pointDir: 'left' };
        const bodyBox = figureBodyBox('skip', x, y, opts);
        const cx = (bodyBox.l + bodyBox.r) / 2;
        const cy = (bodyBox.t + bodyBox.b) / 2;
        const centreDist = Math.hypot(cx - P.tee[0], cy - P.tee[1]);
        let soft = (side === (y <= P.tee[1] ? 1 : -1) ? 0 : 6)
          + Math.abs(centreDist - (P.houseR + 0.8 * D)) * 0.4
          + Math.hypot(cx - corner[0], cy - corner[1]) * 0.12
          + (P.kind === 'replay' ? (cy < P.tee[1] ? 70 : 0) : (cy > P.tee[1] ? 40000 : 0))
          + (cx < P.tee[0] ? 90000 + (P.tee[0] - cx) * 200 : 0); // body centre behind the tee (gated)
        if (centreDist <= minCentre) soft += 90000 + (minCentre - centreDist) * 400;
        // Approx must carry the ring rule (jointGatePenalty charges
        // 400k per part inside the ring): without it the prefilter
        // fills with cheap top-strip bodies whose exact score then
        // blows up, and the one clean slot ranks out (v7-M0 PiP).
        const ringPx = Math.max(bodyBox.l, Math.min(P.tee[0], bodyBox.r));
        const ringPy = Math.max(bodyBox.t, Math.min(P.tee[1], bodyBox.b));
        const ringDist = Math.hypot(ringPx - P.tee[0], ringPy - P.tee[1]);
        const ringApprox = P.kind === 'cover' && ringDist < P.houseR + 2
          ? 400000 + (P.houseR + 2 - ringDist) * 6000 : 0;
        bodies.push({
          x, y, angle, side, opts, soft,
          approx: soft + ringApprox + scoreBox(bodyBox, P, 0.6 * D + 4),
          extra: (exactBox) => {
            const ex = (exactBox.l + exactBox.r) / 2;
            const ey = (exactBox.t + exactBox.b) / 2;
            const dist = Math.hypot(ex - P.tee[0], ey - P.tee[1]);
            let penalty = dist <= minCentre ? 90000 + (minCentre - dist) * 400 : 0;
            if (ex < P.tee[0]) penalty += 90000 + (P.tee[0] - ex) * 200;
            return penalty;
          },
        });
       }
      }
    }
  }
  const broomFor = (body) => {
    // Reference skip (sprite 3): upright, one arm pointing, the
    // other holding the broom planted beside the feet on the
    // broom-hand side, brush flat on the ice. Head candidates are
    // in the skip's local frame (facing +x local, angle -PI/2 on
    // screen): behind the hem and to the broom-hand side, never a
    // long reach toward the tee that stretches the arm across the
    // house. The skip stands outside the ring beside/behind the
    // house, so the planted brush sits at the ring edge.
    const S = 1.8 * D;
    const out = [];
    for (const backS of [0.30, 0.45, 0.60, 0.75, 0.90, 1.05]) {
      for (const sideS of [0.22, 0.32, 0.42, 0.52, 0.62, 0.72, 0.82, 0.92]) {
        const lx = -backS * S;
        const ly = -body.side * sideS * S;
        const cos = Math.cos(body.angle);
        const sin = Math.sin(body.angle);
        const head = [body.x + lx * cos - ly * sin, body.y + lx * sin + ly * cos];
        out.push({
          head,
          broomAngle: 0, // brush long axis horizontal, as in the ref
          soft: Math.hypot(backS - 0.55, sideS - 0.72) * D,
        });
      }
    }
    return out;
  };
  // Wider prefilter than the other roles: the skip's clean spots
  // can rank below many approx-cheap bodies whose exact broom /
  // ring score then blows up, which used to strand the replay
  // skip under the scrubber.
  return pickJoint(P, 'skip', topBy(bodies, P.fast ? 60 : 320), broomFor, 0.6 * D + 4, 'target', 0);
}

/** Thrower, aim only: stone at the hack ON the aim line, body
 * crouched behind-and-below it (anchor ~0.61 D back, ~1.45 D to
 * the side) so the stone disc clears the head and torso entirely
 * and the whole body sits inside the ice; front hand on the
 * stone's handle via stoneAt, drawn over the stone, NO broom.
 * Exactly one. The hack stone is painted/recorded by
 * paintHackStone and is not a placement disc for the arm/hand,
 * but torso/head/leg boxes must clear it by 6px like any stone:
 * exempting the whole figure is what let the stone cover the
 * head/torso in v6.6 QA. Body-centre distance to the hack is
 * deliberately not capped: grip + no-cover + inside-ice win. */
function pickThrower(P) {
  const D = P.D;
  const [hackSx, hackSy] = P.cam.toScreen(SHEET.hackX, 0);
  const hackDisc = { x: hackSx, y: hackSy, r: D / 2 };
  const bodies = [];
  // sign = which side of the aim line the body crouches on
  // (+1 below, preferred: the knot lanes sit above); the front
  // arm reaches from the shoulder nearest the line, so the
  // sprite side is the opposite sign.
  for (const sign of [1, -1]) {
    const opts = {
      team: P.team, stoneD: D, angle: 0, side: -sign, pose: 'slide',
      broom: false, stoneAt: [hackSx, hackSy],
    };
    for (const dx of [-0.85, -0.74, -0.63, -0.61, -0.52, -0.41, -0.30]) {
      for (const dyAbs of [0.95, 1.08, 1.20, 1.33, 1.45, 1.58]) {
        const dy = sign * dyAbs;
        const x = hackSx + dx * D;
        const y = hackSy + dy * D;
        const bodyBox = figureBodyBox('thrower', x, y, opts);
        let soft = Math.hypot(dx + 0.61, (dyAbs - 1.45) * 1.3) * D * 0.55
          + (sign < 0 ? 20 : 0);
        // Torso/head/leg must clear the hack stone disc + 6px
        // (arm/hand exempt: they grip the handle). playerBox part
        // boxes are the exact drawn geometry.
        if (typeof players.playerBox === 'function') {
          const exact = players.playerBox('thrower', x, y, opts);
          for (const part of exact.partBoxes || []) {
            if (!/-(torso|head|leg)$/.test(String(part.kind || ''))) continue;
            const gap = boxDiscGap(part, hackDisc);
            if (gap < 6) soft += 400000 + (6 - gap) * 6000;
          }
        }
        bodies.push({
          x, y, angle: 0, side: -sign, opts, soft,
          approx: soft + scoreBox(bodyBox, P, null),
        });
      }
    }
  }
  // No broom head to place: one dummy candidate at the hack stone.
  const broomFor = () => [{ head: [hackSx, hackSy], broomAngle: 0, soft: 0 }];
  return pickJoint(P, 'thrower', topBy(bodies, 40), broomFor, null, 'slide', 0);
}

const castCache = new Map();

function placePlayers(cam, state, kind, paths, boxes) {
  const delivery = state.delivery;
  const cacheKey = [
    kind, cam.rect.x, cam.rect.y, cam.rect.w, cam.rect.h,
    state.thrower || 'hong', state.sweeping ? 1 : 0,
    delivery && delivery.alive
      ? Math.round(delivery.x / 0.35) + ':' + Math.round(delivery.y / 0.35) : '-',
    (state.stones || []).map((st) => st.id + ':' + st.x.toFixed(2) + ':' + st.y.toFixed(2) + ':' + (st.alive ? 1 : 0)).join(','),
    (state.knots || []).map((k) => k.x + ':' + k.y).join(','),
  ].join('|');
  const cached = castCache.get(cacheKey);
  if (cached) {
    // Thrower broomBox is null (no broom, C5): pushing it poisoned
    // `boxes` and the next frame crashed reading null.r in the label
    // painters (aim sheet empty, no stones/deck). Reserve the same
    // body + broom + part boxes the uncached path reserves.
    for (const spot of cached) {
      boxes.push(spot.bodyBox, ...(spot.broomBox ? [spot.broomBox] : []),
        ...(spot.partBoxes || []));
    }
    return cached;
  }
  const D = stoneDiameter(cam);
  // Reserved before figures: marking labels, hack/board marks. The
  // house AABB and lane ribbons are not obstacles (figures stand beside
  // the house; ribbons paint under people), the knot point is.
  const reserved = boxes.filter((box) => box && typeof box.kind === 'string'
    && box.kind !== 'house' && !box.kind.startsWith('lane-') && box.kind !== 'ghost'
    && box.kind !== 'hack'); // thrower stands in the hack by design (C5)
  for (const knot of state.knots || []) {
    // G2: the knot box is reserved even when the delivery stone
    // rides through it: the gate bans a brush head covering the
    // knot box, and the stone disc alone is smaller than the box,
    // so brushes must clear the box corners too.
    const [kx, ky] = cam.toScreen(knot.x, knot.y);
    reserved.push({ l: kx - 20, t: ky - 20, r: kx + 20, b: ky + 20, kind: 'knot' });
  }
  // HUD / ribbon / panel / banner / deck / scrubber: hard obstacles.
  // (Right panel, feature strip, story banner and replay panel are
  // already in `boxes` from renderFrame and filtered in above.)
  reserved.push({ l: 0, t: 0, r: 1280, b: 56, kind: 'hud' });
  reserved.push({
    l: RIBBON.x, t: RIBBON.y, r: RIBBON.x + RIBBON.w, b: RIBBON.y + RIBBON.h, kind: 'ribbon',
  });
  if (kind === 'cover') {
    reserved.push({ l: 0, t: 756, r: 1280, b: 800, kind: 'hud' });
  } else if (kind === 'aim') {
    reserved.push({ l: 0, t: 646, r: 1280, b: 800, kind: 'hud' });
  } else if (kind === 'replay') {
    reserved.push({ l: 0, t: 716, r: 1280, b: 800, kind: 'hud' });
  }
  let discs = stoneDiscs(cam, state);
  if (kind === 'aim') {
    // The thrower's front hand holds the hack stone (spec C5); it
    // is not an obstacle disc for placement.
    const [hackSx, hackSy] = cam.toScreen(SHEET.hackX, 0);
    discs = discs.filter((disc) => Math.hypot(disc.x - hackSx, disc.y - hackSy) > 2);
  }
  let pathPts = [];
  if (kind === 'replay') {
    for (const flight of state.flights || []) {
      if (flight.team !== 'bach') continue;
      for (const pt of flight.points || []) pathPts.push(cam.toScreen(pt.x, pt.y));
    }
  } else {
    pathPts = (paths.wet || []).map((pt) => cam.toScreen(pt.x, pt.y));
    const end = (paths.wet || [])[(paths.wet || []).length - 1];
    if (end) {
      const [gx, gy] = cam.toScreen(end.x, end.y);
      discs.push({ x: gx, y: gy, r: D / 2 }); // ghost on the button
    }
  }
  const P = {
    cam, state, kind, D,
    team: state.thrower || 'hong',
    discs,
    reserved,
    pathPts: samplePts(pathPts, 72),
    fast: !state.shotName,
    tee: cam.toScreen(SHEET.teeX, 0),
    houseR: SHEET.houseR * cam.ppm,
    // Every figure part >= 6px inside the visible ice (spec C3):
    // bounds are the visible-ice rect inset 7px for rounding slack.
    bounds: {
      l: cam.visibleIce.l + 7, t: cam.visibleIce.t + 7,
      r: cam.visibleIce.r - 7, b: cam.visibleIce.b - 7,
    },
  };
  const cast = [];
  const add = (spot) => {
    if (!spot) return;
    cast.push(spot);
    // Reserve body + brush + arm/hand/handle parts before any label
    // painter runs, and against the next figure placed.
    const spotBoxes = [spot.bodyBox, ...(spot.broomBox ? [spot.broomBox] : []),
      ...(spot.partBoxes || [])];
    boxes.push(...spotBoxes);
    P.reserved.push(...spotBoxes);
  };
  const phase = state.broomPhase || 0;
  if (kind === 'aim') {
    add(pickThrower(P)); // exactly one thrower, aim only
    add(pickSkip(P));
    if (castCache.size > 8) castCache.clear();
    castCache.set(cacheKey, cast);
    return cast;
  }
  const stone = state.delivery;
  const stoneSx = stone && stone.alive ? cam.toScreen(stone.x, stone.y)[0] : -999;
  const stoneInView = stoneSx >= cam.rect.x - 20 && stoneSx <= cam.rect.x + cam.rect.w + 20;
  if (stone && stone.alive && stoneInView
    && (kind === 'replay' || stone.moving || state.sweeping)) {
    // Cover: lower sweeper first (guard below the line constrains
    // it), so the upper sweeper separates its brush instead of
    // stacking both on the line. Replay: upper first (its brush
    // window above the rested stone is the narrow one).
    if (kind === 'cover') {
      add(pickSweeper(P, stone, 1, phase + 1.2));
      add(pickSweeper(P, stone, -1, phase));
    } else {
      add(pickSweeper(P, stone, -1, phase));
      add(pickSweeper(P, stone, 1, phase + 1.2));
    }
  }
  add(pickSkip(P));
  // Cover/replay: NO thrower. After release the hack area stays clean.
  if (castCache.size > 8) castCache.clear();
  castCache.set(cacheKey, cast);
  return cast;
}

function drawCast(ctx, cam, state, kind, cast, boxes) {
  drawPlayers(ctx, cam, state, cast);
}

function drawPlayers(ctx, cam, state, cast) {
  for (const spot of cast) {
    const phase = spot.kind === 'sweeper'
      ? (state.broomPhase || 0) + (spot.side < 0 ? 0 : 1.2) : spot.phase;
    let broomAt = spot.broomAt;
    if (spot.kind === 'sweeper') {
      const swing = Math.sin(phase) * 0.15 * 1.8 * spot.stoneD; // +-0.15S
      broomAt = [spot.head[0] + Math.sin(spot.angle) * swing,
        spot.head[1] - Math.cos(spot.angle) * swing];
    }
    const opts = {
      team: spot.team,
      stoneD: spot.stoneD,
      angle: spot.angle,
      phase,
      side: spot.side,
      pose: spot.pose,
      broom: spot.kind !== 'thrower',
      broomAt,
      broomAngle: spot.broomAngle,
      pointDir: spot.pointDir,
      stoneAt: spot.stoneAt,
    };
    const fn = spot.kind === 'sweeper' ? players.drawSweeper
      : spot.kind === 'skip' ? players.drawSkip
        : players.drawThrower;
    if (typeof fn === 'function') {
      fn(ctx, spot.x, spot.y, opts); // draw* logs part boxes + shoulder
    } else {
      drawFigureFallback(ctx, spot, phase);
      if (spot.broomBox) noteBox('main', spot.broomBox);
      if (spot.shoulderBox) noteBox('main', spot.shoulderBox);
    }
    // Log the body box placement actually used (broom head separate).
    noteBox('main', spot.bodyBox);
  }
}

/** HURRY HARD! as the skip's speech bubble, tail to the skip. Grid
 * search near the skip: never over a stone (+6px), figure, tag, knot
 * label, marking, the house circle, or the dashed path corridor. */
function paintHurryBubble(ctx, cam, state, cast, boxes, paths) {
  const skip = cast.find((spot) => spot.kind === 'skip');
  if (!skip) return;
  const label = 'HURRY HARD!';
  const w = labelWidth(20, label) + 18;
  const h = 36;
  const D = skip.stoneD;
  const discs = stoneDiscs(cam, state);
  const [teeSx, teeSy] = cam.toScreen(SHEET.teeX, 0);
  const houseR = SHEET.houseR * cam.ppm;
  const pathPts = samplePts(((paths && paths.wet) || []).map((pt) => cam.toScreen(pt.x, pt.y)), 140);
  let chosen = null;
  let bestScore = Infinity;
  for (let x = Math.max(cam.visibleIce.l + 4, skip.box.l - w - 240); x <= Math.min(cam.visibleIce.r - 4 - w, skip.box.r); x += 16) {
    // Bubble fully inside the visible ice.
    for (let y = cam.visibleIce.t + 4; y <= cam.visibleIce.b - h - 4; y += 16) {
      const box = { l: x, t: y, r: x + w, b: y + h };
      const cx = Math.max(box.l, Math.min(teeSx, box.r));
      const cy = Math.max(box.t, Math.min(teeSy, box.b));
      if (Math.hypot(cx - teeSx, cy - teeSy) < houseR + 2) continue;
      if (discs.some((disc) => boxDiscGap(box, disc) < 6)) continue;
      if (boxes.some((other) => boxesOverlap(box, other))) continue;
      if (pathPts.length && boxPathGap(box, pathPts) < 0.6 * D) continue;
      const score = Math.hypot(x + w / 2 - skip.x, y + h / 2 - skip.y)
        + (y + h / 2 > teeSy ? 30 : 0);
      if (score < bestScore) { bestScore = score; chosen = box; }
    }
  }
  if (!chosen) {
    const x = Math.max(cam.visibleIce.l + 4, Math.min(skip.box.l - w - 12, cam.visibleIce.r - 4 - w));
    const y = Math.max(cam.visibleIce.t + 4, skip.box.t + 8);
    chosen = { l: x, t: y, r: x + w, b: y + h };
  }
  // Tail from the bubble edge nearest the skip to the skip's head.
  const headX = skip.x + Math.cos(skip.angle) * spotHeadOffset(skip);
  const headY = skip.y + Math.sin(skip.angle) * spotHeadOffset(skip);
  const tailX = headX < chosen.l ? chosen.l + 4 : chosen.r - 4;
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#B3261E';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(tailX, chosen.t + 10);
  ctx.lineTo(headX, headY);
  ctx.lineTo(tailX, chosen.b - 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  roundRect(ctx, chosen.l, chosen.t, w, h, 10);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.stroke();
  text(ctx, label, chosen.l + 9, chosen.t + 6, 20, '#B3261E', 'left');
  boxes.push(chosen);
  noteLabel('main', chosen);
}

function spotHeadOffset(spot) {
  // Skip head centre is 0.30 S ahead of the anchor (render-players
  // drawHead), i.e. 0.54 stone diameters.
  return 0.54 * spot.stoneD;
}

// ---------------------------------------------------------------------
// Dry (unswept) curve. Cover: curve only, no tag (F2). Aim: curve plus
// the DRY -> GUARD tag beside the split, inside the sheet (F2/F4).
// ---------------------------------------------------------------------

function dryScreenPts(cam, state, paths, toGuard) {
  const dry = paths.dry || [];
  if (dry.length < 2) return [];
  let guard = null;
  if (toGuard) {
    const end = dry[dry.length - 1];
    let best = Infinity;
    for (const stone of state.stones || []) {
      if (!stone.alive || stone.team === (state.thrower || 'hong')) continue;
      const d = Math.hypot(stone.x - end.x, stone.y - end.y);
      if (d < best) { best = d; guard = stone; }
    }
    if (best > 2.5) guard = null;
  }
  const world = dry.filter((pt) => !guard || pt.x <= guard.x + 0.02);
  if (guard) world.push({ x: guard.x, y: guard.y });
  let pts = world.map((pt) => cam.toScreen(pt.x, pt.y));
  pts = smoothLine(pts);
  if (guard) pts = trimLineEnd(pts, SHEET.stoneR * cam.ppm * (cam.stoneDraw || 1));
  return pts;
}

/** v7-M1 landing forecast (aim only): smooth probability heat fan
 * from state.landingForecast (Worker A contract:
 * { samples:[{x,y}], n:48, inHousePct, shotRockPct, mean,
 *   contours:[{level,points}], label }). One gaussian radial-
 * gradient splat per sample, red core -> orange -> yellow edge,
 * accumulated offscreen and composited at alpha ~0.55 so the rings
 * read through it, clipped to the visible ice. 50/80% contours and
 * a mean marker ride on top; stones paint over the fan. Records
 * the 'forecast-fan' layout box; returns { box, fc } or null. */
function paintForecastFan(ctx, cam, state) {
  const fc = state && state.landingForecast;
  if (!fc || !Array.isArray(fc.samples) || !fc.samples.length) return null;
  const pts = [];
  for (const sample of fc.samples) {
    const wx = Array.isArray(sample) ? sample[0] : sample && sample.x;
    const wy = Array.isArray(sample) ? sample[1] : sample && sample.y;
    if (!Number.isFinite(wx) || !Number.isFinite(wy)) continue;
    pts.push(cam.toScreen(wx, wy));
  }
  if (pts.length < 3) return null;
  const cx = pts.reduce((sum, pt) => sum + pt[0], 0) / pts.length;
  const cy = pts.reduce((sum, pt) => sum + pt[1], 0) / pts.length;
  const spread = Math.sqrt(
    pts.reduce((sum, pt) => sum + (pt[0] - cx) ** 2 + (pt[1] - cy) ** 2, 0) / pts.length,
  );
  // Splat radius tracks the sample spread (tight forecast = tight
  // fan), floored near a stone radius so single samples stay smooth.
  const radius = Math.max(30, Math.min(68, spread * 0.6, SHEET.stoneR * cam.ppm * 2.2));
  const vi = cam.visibleIce;
  const box = {
    l: Math.max(vi.l, Math.min(...pts.map((pt) => pt[0])) - radius),
    t: Math.max(vi.t, Math.min(...pts.map((pt) => pt[1])) - radius),
    r: Math.min(vi.r, Math.max(...pts.map((pt) => pt[0])) + radius),
    b: Math.min(vi.b, Math.max(...pts.map((pt) => pt[1])) + radius),
  };
  if (box.r - box.l < 8 || box.b - box.t < 8) return null;
  const splat = (g, x, y) => {
    const grad = g.createRadialGradient(x, y, 0, x, y, radius);
    grad.addColorStop(0, 'rgba(198,26,18,0.62)');
    grad.addColorStop(0.38, 'rgba(238,102,20,0.42)');
    grad.addColorStop(0.68, 'rgba(249,183,38,0.22)');
    grad.addColorStop(1, 'rgba(252,214,80,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(x, y, radius, 0, Math.PI * 2);
    g.fill();
  };
  ctx.save();
  ctx.beginPath();
  ctx.rect(vi.l, vi.t, vi.r - vi.l, vi.b - vi.t);
  ctx.clip();
  // Accumulate offscreen so 48 overlapping splats composite onto
  // the ice at one controlled alpha (~0.55) instead of saturating
  // to opaque red where samples cluster.
  let layer = null;
  try {
    const doc = (ctx.canvas && ctx.canvas.ownerDocument)
      || (typeof document !== 'undefined' ? document : null);
    if (doc && doc.createElement) layer = doc.createElement('canvas');
    else if (typeof OffscreenCanvas !== 'undefined') {
      layer = new OffscreenCanvas(Math.ceil(box.r - box.l), Math.ceil(box.b - box.t));
    }
  } catch (err) { layer = null; }
  if (layer) {
    layer.width = Math.ceil(box.r - box.l);
    layer.height = Math.ceil(box.b - box.t);
    const g = layer.getContext('2d');
    for (const pt of pts) splat(g, pt[0] - box.l, pt[1] - box.t);
    ctx.globalAlpha = 0.55;
    ctx.drawImage(layer, box.l, box.t);
    ctx.globalAlpha = 1;
  } else {
    ctx.globalAlpha = 0.2;
    for (const pt of pts) splat(ctx, pt[0], pt[1]);
    ctx.globalAlpha = 1;
  }
  // Contours: 50% dashed amber under 80% solid lacquer, each with a
  // pale underlay so the line reads over rings and heat alike.
  const contours = (Array.isArray(fc.contours) ? fc.contours : [])
    .map((contour) => ({
      level: contour && contour.level <= 1 ? contour.level * 100 : contour && contour.level,
      pts: ((contour && contour.points) || [])
        .map((pt) => {
          const wx = Array.isArray(pt) ? pt[0] : pt && pt.x;
          const wy = Array.isArray(pt) ? pt[1] : pt && pt.y;
          return Number.isFinite(wx) && Number.isFinite(wy) ? cam.toScreen(wx, wy) : null;
        })
        .filter(Boolean),
    }))
    .filter((contour) => contour.pts.length >= 3)
    .sort((a, b) => a.level - b.level);
  for (const contour of contours) {
    const inner = contour.level >= 80;
    for (const [width, style, dash] of [
      [inner ? 5 : 4.5, 'rgba(255,248,236,0.6)', []],
      [inner ? 2.6 : 2.2, inner ? 'rgba(179,38,30,0.95)' : 'rgba(201,106,18,0.95)',
        inner ? [] : [7, 5]],
    ]) {
      ctx.beginPath();
      const ring = contour.pts;
      let mx = (ring[ring.length - 1][0] + ring[0][0]) / 2;
      let my = (ring[ring.length - 1][1] + ring[0][1]) / 2;
      ctx.moveTo(mx, my);
      for (let i = 0; i < ring.length; i++) {
        const next = ring[(i + 1) % ring.length];
        mx = (ring[i][0] + next[0]) / 2;
        my = (ring[i][1] + next[1]) / 2;
        ctx.quadraticCurveTo(ring[i][0], ring[i][1], mx, my);
      }
      ctx.closePath();
      ctx.setLineDash(dash);
      ctx.lineWidth = width;
      ctx.strokeStyle = style;
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }
  // Mean marker: pale ring + lacquer centre dot.
  const mean = fc.mean;
  const meanWx = Array.isArray(mean) ? mean[0] : mean && mean.x;
  const meanWy = Array.isArray(mean) ? mean[1] : mean && mean.y;
  const [meanX, meanY] = Number.isFinite(meanWx) && Number.isFinite(meanWy)
    ? cam.toScreen(meanWx, meanWy) : [cx, cy];
  ctx.beginPath();
  ctx.arc(meanX, meanY, 7, 0, Math.PI * 2);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = 'rgba(255,248,236,0.95)';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(meanX, meanY, 3, 0, Math.PI * 2);
  ctx.fillStyle = '#B3261E';
  ctx.fill();
  ctx.restore();
  noteBox('main', { ...box, kind: 'forecast-fan' });
  return { box, fc };
}

/** Forecast label pill: forecast.label (fallback built from the %),
 * placed by search so it clears the house circle, every stone disc,
 * every reserved box (figures incl. thrower/skip, markings, board,
 * dry tag, ghost), the fan itself and both aim paths, inside the
 * visible ice. Records 'forecast-label' box + label. */
function paintForecastLabel(ctx, cam, state, paths, boxes, fan) {
  const fc = fan.fc;
  const pct = (value) => (value == null || !Number.isFinite(value)
    ? null
    : Math.round(value <= 1 ? value * 100 : value));
  let label = typeof fc.label === 'string' && fc.label.trim() ? fc.label.trim() : '';
  if (!label) {
    const parts = ['FORECAST'];
    if (pct(fc.inHousePct) != null) parts.push(`IN HOUSE ${pct(fc.inHousePct)}%`);
    if (pct(fc.shotRockPct) != null) parts.push(`SHOT ${pct(fc.shotRockPct)}%`);
    label = parts.join(' · ');
  }
  let size = 15;
  while (size > 12 && labelWidth(size, label) + 36 > 430) size -= 1;
  const w = labelWidth(size, label) + 36;
  const h = size + 12;
  const vi = cam.visibleIce;
  const [teeSx, teeSy] = cam.toScreen(SHEET.teeX, 0);
  const houseR = SHEET.houseR * cam.ppm;
  const discs = stoneDiscs(cam, state);
  const pathPts = [
    ...(paths.wet || []).map((pt) => cam.toScreen(pt.x, pt.y)),
    ...dryScreenPts(cam, state, paths, false),
  ];
  const fanCx = (fan.box.l + fan.box.r) / 2;
  const valid = (box, relaxHouse, relaxPath) => {
    if (box.l < vi.l + 6 || box.t < vi.t + 6 || box.r > vi.r - 6 || box.b > vi.b - 6) return false;
    if (!relaxHouse) {
      const nx = Math.max(box.l, Math.min(teeSx, box.r));
      const ny = Math.max(box.t, Math.min(teeSy, box.b));
      if (Math.hypot(nx - teeSx, ny - teeSy) < houseR + 4) return false;
    }
    if (discs.some((disc) => boxDiscGap(box, disc) < 4)) return false;
    if (boxesOverlap(box, fan.box)) return false;
    if (boxes.some((other) => other && boxesOverlap(box, other))) return false;
    if (pathPts.length && boxPathGap(box, pathPts) < (relaxPath ? 0 : 6)) return false;
    return true;
  };
  // Grid search nearest the fan, above the house preferred, centred
  // on the fan; relax house/path clearance only if nothing fits.
  let chosen = null;
  for (const [relaxHouse, relaxPath] of [[false, false], [true, false], [true, true]]) {
    let bestScore = Infinity;
    for (let y = vi.t + 6; y + h <= vi.b - 6; y += 8) {
      for (let x = vi.l + 6; x + w <= vi.r - 6; x += 8) {
        const box = { l: x, t: y, r: x + w, b: y + h };
        if (!valid(box, relaxHouse, relaxPath)) continue;
        const dx = Math.max(fan.box.l - box.r, box.l - fan.box.r, 0);
        const dy = Math.max(fan.box.t - box.b, box.t - fan.box.b, 0);
        const score = Math.hypot(dx, dy)
          + Math.abs((box.l + box.r) / 2 - fanCx) * 0.35
          + (box.b <= teeSy ? 0 : 40);
        if (score < bestScore) { bestScore = score; chosen = box; }
      }
    }
    if (chosen) break;
  }
  if (!chosen) return;
  roundRect(ctx, chosen.l, chosen.t, w, h, h / 2);
  ctx.fillStyle = 'rgba(42,10,8,0.92)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#C9A227';
  ctx.stroke();
  // Heat dot: red core, yellow rim, echoing the fan.
  const dotX = chosen.l + 16;
  const dotY = chosen.t + h / 2;
  const dot = ctx.createRadialGradient(dotX, dotY, 0, dotX, dotY, 7);
  dot.addColorStop(0, '#E03428');
  dot.addColorStop(0.6, '#F06E14');
  dot.addColorStop(1, '#F9B726');
  ctx.beginPath();
  ctx.arc(dotX, dotY, 7, 0, Math.PI * 2);
  ctx.fillStyle = dot;
  ctx.fill();
  text(ctx, label, chosen.l + 29, chosen.t + (h - size) / 2, size, '#FFF8EC', 'left');
  boxes.push({ ...chosen, kind: 'forecast-label' });
  noteBox('main', { ...chosen, kind: 'forecast-label' });
  noteLabel('main', chosen);
}

function paintDryLine(ctx, cam, state, paths, toGuard) {
  const pts = dryScreenPts(cam, state, paths, toGuard);
  if (pts.length < 2) return;
  if (!toGuard) {
    // Aim with no sweep heat: wet == dry, the aim line already is the
    // dry line; drawing both only muddies the dash. Tag still paints.
    const wet = (paths.wet || []).map((pt) => cam.toScreen(pt.x, pt.y));
    let separated = false;
    for (const pt of pts) {
      let gap = Infinity;
      for (const other of wet) gap = Math.min(gap, Math.hypot(other[0] - pt[0], other[1] - pt[1]));
      if (gap > 6) { separated = true; break; }
    }
    if (!separated) return;
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(cam.rect.x, cam.rect.y, cam.rect.w, cam.rect.h);
  ctx.clip();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.setLineDash([10, 7]);
  ctx.strokeStyle = 'rgba(42,52,68,0.82)';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
  notePath('unswept', pts);
}

function paintDryTag(ctx, cam, state, paths, boxes) {
  const pts = dryScreenPts(cam, state, paths, false);
  if (pts.length < 3) return;
  const label = 'DRY → GUARD';
  const size = 13;
  const w = labelWidth(size, label) + 14;
  const h = size + 9;
  const discs = stoneDiscs(cam, state);
  const [teeSx, teeSy] = cam.toScreen(SHEET.teeX, 0);
  const houseR = SHEET.houseR * cam.ppm;
  // Anchor where the dry line has split away from the aim line.
  const wet = (paths.wet || []).map((pt) => cam.toScreen(pt.x, pt.y));
  let anchor = pts[Math.floor(pts.length * 0.62)];
  let bestGap = -1;
  for (let i = 0; i < pts.length; i++) {
    if (pts[i][0] < 300 || pts[i][0] > 900) continue;
    let gap = Infinity;
    for (const pt of wet) gap = Math.min(gap, Math.hypot(pt[0] - pts[i][0], pt[1] - pts[i][1]));
    if (gap > bestGap) { bestGap = gap; anchor = pts[i]; }
  }
  const slots = [
    [anchor[0] - w / 2, anchor[1] + 18],
    [anchor[0] - w / 2, anchor[1] - h - 18],
    [anchor[0] + 18, anchor[1] - h / 2],
    [anchor[0] - w - 18, anchor[1] - h / 2],
    [anchor[0] - w / 2 - 60, anchor[1] + 22],
    [anchor[0] - w / 2 + 60, anchor[1] + 22],
    [anchor[0] - w / 2 - 60, anchor[1] - h - 22],
    [anchor[0] - w / 2 + 60, anchor[1] - h - 22],
  ];
  for (const [x, y] of slots) {
    const box = { l: x, t: y, r: x + w, b: y + h };
    if (box.l < cam.visibleIce.l + 4 || box.t < cam.visibleIce.t + 4
      || box.r > cam.visibleIce.r - 4 || box.b > cam.visibleIce.b - 4) continue;
    const cx = Math.max(box.l, Math.min(teeSx, box.r));
    const cy = Math.max(box.t, Math.min(teeSy, box.b));
    if (Math.hypot(cx - teeSx, cy - teeSy) < houseR + 2) continue;
    if (discs.some((disc) => boxDiscGap(box, disc) < 0)) continue;
    if (boxes.some((other) => boxesOverlap(box, other))) continue;
    roundRect(ctx, x, y, w, h, 7);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(42,52,68,0.76)';
    ctx.stroke();
    text(ctx, label, x + 7, y + 4, size, '#2A3444', 'left');
    boxes.push(box);
    noteLabel('main', box);
    return;
  }
}

function smoothLine(pts) {
  let out = pts;
  for (let pass = 0; pass < 2; pass++) {
    const next = [out[0]];
    for (let i = 1; i < out.length - 1; i++) {
      next.push([
        (out[i - 1][0] + out[i][0] * 2 + out[i + 1][0]) / 4,
        (out[i - 1][1] + out[i][1] * 2 + out[i + 1][1]) / 4,
      ]);
    }
    next.push(out[out.length - 1]);
    out = next;
  }
  return out;
}

function trimLineEnd(pts, trim) {
  const out = pts.slice();
  let left = trim;
  while (out.length > 2 && left > 0) {
    const a = out[out.length - 2];
    const b = out[out.length - 1];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len <= left) {
      left -= len;
      out.pop();
    } else {
      const t = (len - left) / len;
      out[out.length - 1] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      left = 0;
    }
  }
  return out;
}

// ---------------------------------------------------------------------
// Fallback figure (only if render-players.js lacks drawSweeper /
// drawSkip / drawThrower). Slim elongated person in stoneD units:
// shoulder span 1.75 stoneD, torso length ~1.5x shoulder width, legs
// in stride, both arms to the broom head placement chose.
// Hồng Hạc red-lacquer, Bạch Ngọc jade/teal, both gold trim.
// ---------------------------------------------------------------------

function drawFigureFallback(ctx, spot, phase) {
  const d = spot.stoneD;
  const hong = spot.team !== 'bach';
  const jacket = hong ? '#B3261E' : '#0E7A66';
  const jacketDark = hong ? '#7A1712' : '#084C40';
  const bob = spot.pose === 'sweep' ? Math.sin(phase || 0) * 0.03 : 0;
  // Broom head in local (facing +x) stoneD units.
  const dx = (spot.head[0] - spot.x) / d;
  const dy = (spot.head[1] - spot.y) / d;
  const cos = Math.cos(-spot.angle);
  const sin = Math.sin(-spot.angle);
  const broom = [dx * cos - dy * sin, dx * sin + dy * cos];
  ctx.save();
  ctx.translate(spot.x, spot.y);
  ctx.rotate(spot.angle || 0);
  ctx.scale(d, d);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.fillStyle = 'rgba(43,27,18,0.30)';
  ctx.beginPath();
  ctx.ellipse(-0.05, 0.12, 1.05, 0.72, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.translate(0, bob);
  // Legs in stride, shoes at the tail; setup = crouch stance.
  ctx.strokeStyle = '#2E1D16';
  ctx.lineWidth = 0.17;
  const legs = spot.pose === 'setup'
    ? [[-0.3, 0.26, -0.85, 0.55], [-0.3, -0.26, -0.85, -0.55]]
    : [[-0.3, 0.24, -1.05, 0.42], [-0.3, -0.24, -0.95, -0.5]];
  for (const [x0, y0, x1, y1] of legs) {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo((x0 + x1) / 2, (y0 + y1) / 2 + 0.05);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    ctx.fillStyle = '#FFF8EC';
    ctx.strokeStyle = '#C9A227';
    ctx.lineWidth = 0.04;
    ctx.beginPath();
    ctx.ellipse(x1 - 0.05, y1, 0.15, 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#2E1D16';
    ctx.lineWidth = 0.17;
  }
  // Elongated torso: lacquer jacket, gold trim, centre stripe.
  roundRect(ctx, -0.55, -0.62, 1.1, 1.24, 0.3);
  ctx.fillStyle = jacket;
  ctx.fill();
  ctx.lineWidth = 0.05;
  ctx.strokeStyle = '#C9A227';
  ctx.stroke();
  roundRect(ctx, -0.43, -0.5, 0.86, 1.0, 0.24);
  ctx.fillStyle = jacketDark;
  ctx.fill();
  ctx.strokeStyle = '#F2D16B';
  ctx.lineWidth = 0.06;
  ctx.beginPath();
  ctx.moveTo(-0.4, 0);
  ctx.lineTo(0.42, 0);
  ctx.stroke();
  // Shoulders at +-0.68 with caps: span 1.75 stoneD.
  for (const sgn of [-1, 1]) {
    ctx.fillStyle = jacket;
    ctx.beginPath();
    ctx.arc(0.36, sgn * 0.68, 0.195, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 0.045;
    ctx.strokeStyle = '#C9A227';
    ctx.stroke();
  }
  // Both arms to hands on the broom shaft, head where placement put it.
  const hands = [
    [broom[0] * 0.55, broom[1] * 0.55 + 0.12],
    [broom[0] * 0.78, broom[1] * 0.78 - 0.08],
  ];
  ctx.strokeStyle = jacket;
  ctx.lineWidth = 0.16;
  hands.forEach(([hx, hy], i) => {
    ctx.beginPath();
    ctx.moveTo(0.36, (i === 0 ? 1 : -1) * 0.68);
    ctx.lineTo(hx, hy);
    ctx.stroke();
  });
  ctx.strokeStyle = '#8A6A12';
  ctx.lineWidth = 0.06;
  ctx.beginPath();
  ctx.moveTo(hands[0][0], hands[0][1]);
  ctx.lineTo(broom[0], broom[1]);
  ctx.stroke();
  ctx.save();
  ctx.translate(broom[0], broom[1]);
  ctx.rotate((spot.broomAngle || 0) - (spot.angle || 0));
  roundRect(ctx, -0.5, -0.2, 1.0, 0.4, 0.08);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 0.04;
  ctx.strokeStyle = '#2B1B12';
  ctx.stroke();
  ctx.fillStyle = jacket;
  ctx.fillRect(-0.5, -0.07, 1.0, 0.14);
  ctx.restore();
  ctx.fillStyle = '#F4D2B0';
  for (const [hx, hy] of hands) {
    ctx.beginPath();
    ctx.arc(hx, hy, 0.1, 0, Math.PI * 2);
    ctx.fill();
  }
  // Small head: skin, dark hair, gold headband; never hides shoulders.
  ctx.fillStyle = '#2B1B12';
  ctx.beginPath();
  ctx.ellipse(0.58, 0, 0.2, 0.24, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#F4D2B0';
  ctx.beginPath();
  ctx.arc(0.72, 0, 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 0.03;
  ctx.strokeStyle = '#2B1B12';
  ctx.stroke();
  ctx.strokeStyle = '#F2D16B';
  ctx.lineWidth = 0.08;
  ctx.beginPath();
  ctx.arc(0.7, 0, 0.21, -1.15, 1.15);
  ctx.stroke();
  ctx.restore();
}
