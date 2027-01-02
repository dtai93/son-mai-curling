/** Clean 3D HUD overlay entry: assembles the scoreboard, call card,
 * sweep decision card, ability cards and panels (each in its own
 * module) over the 1280x800 frame and reports every UI rect and text
 * drawn, so layout gates measure exactly what is painted. */
import { setHouseCamPlans } from './camera/house-cam.js';
import { CLUB_BOARD_RECT } from './ui/club-scoreboard.js';
import { TACTICAL_RAIL_RECT } from './ui/end-plan-ribbon.js';
import { ensureSkins, isSkinsMode, skinsAtStake } from './skins-mode-carryover.js';
import { hotseatHudPrompt, isHotseat } from './local-two-player-hotseat.js';
import { drawLiXiShopPanel } from './li-xi-shop-cosmetics.js';
import { MULTICAM_CHIP_RECT } from './replay-multicam-core.js';
import {
  HUD_LAYOUT, clamp, num, resetDrawnTexts, drawScoreboard,
} from './hud-3d-scoreboard.js';
import { drawSweepDecisionCard, drawHurryCall } from './hud-3d-sweep-decision-card.js';
import { plansOf, drawCallStrip, drawAimCallDetail } from './hud-3d-call-card.js';
import {
  hallOf, progressTextOf, featureChipsOf, commentaryTextOf, coveredArea,
  shopOpts, hudGeometry, drawBannerIceMulticam, drawLegendBubbleTagsForecast,
  drawMinimapMeasureAi, drawAimShopHint,
} from './hud-3d-panels.js';

export { HUD_LAYOUT, coveredArea, drawAimCallDetail };
export { drawHud3D };

/** Per-end rows as [{hong, bach}] from endScores or scoreByEnd in any of their shapes. */
function endRows(state) {
  const raw = state.endScores || state.scoreByEnd;
  if (!raw) return null;
  let rows = null;
  if (Array.isArray(raw)) {
    rows = raw.map((r) => {
      if (!r) return null;
      if (Array.isArray(r)) return { hong: num(r[0], 0), bach: num(r[1], 0) };
      return { hong: num(r.hong, 0), bach: num(r.bach, 0) };
    });
  } else if (Array.isArray(raw.hong) || Array.isArray(raw.bach)) {
    const n = Math.max((raw.hong || []).length, (raw.bach || []).length);
    rows = Array.from({ length: n }, (_, i) => ({
      hong: num((raw.hong || [])[i], 0),
      bach: num((raw.bach || [])[i], 0),
    }));
  }
  return rows && rows.some(Boolean) ? rows : null;
}

function totalsOf(state, rows) {
  const t = state.totals || state.score || {};
  if (typeof t.hong === 'number' || typeof t.bach === 'number') {
    return { hong: num(t.hong, 0), bach: num(t.bach, 0) };
  }
  if (rows) {
    return rows.reduce(
      (acc, r) => (r ? { hong: acc.hong + r.hong, bach: acc.bach + r.bach } : acc),
      { hong: 0, bach: 0 },
    );
  }
  return { hong: num(state.hongScore, 0), bach: num(state.bachScore, 0) };
}


function drawHud3D(g, state = {}, opts = {}) {
  const C = HUD_LAYOUT.colors;
  const rows = endRows(state);
  const totals = totalsOf(state, rows);
  const end = clamp(Math.round(num(state.end, 1)), 1, 99);
  const hall = hallOf(state, opts);
  const suppliedPlans = Array.isArray(state.planOutcomes) ? state.planOutcomes : [];
  const selected = suppliedPlans.find((p) => p.selected || (p.id || p.callId) === state.callId)
    || suppliedPlans[0];
  let winPct = clamp(Math.round(num(
    state.winPct != null ? state.winPct
      : selected ? (selected.winPct != null ? selected.winPct : selected.win) : null,
    50,
  )), 0, 100);
  const shot = opts.shot || state.shotName || state.shot || state.scene || '';
  const plans = plansOf(state, winPct, shot);
  // Replay plans are simulated here (no supplied planOutcomes), so the
  // win graph's last point follows the selected simulated plan and the
  // strip, graph and House Cam arrows all read the same win %.
  if (plans.simulated) {
    const simSelected = plans.find((plan) => plan.selected) || plans[0];
    if (simSelected) winPct = simSelected.win;
  }
  // FIX4 item 0: hand the real plans to the tactical House Cam, which
  // the renderer draws right after this HUD with only the stones.
  // FIX7 PART3: no plan arrows (aiming controls) on replay or cup.
  // Clean captures show the house inset without the three plan arrows.
  // Tab (state.hudDetail) brings the full tactical overlay back.
  setHouseCamPlans(
    state.hudDetail && shot !== 'cup' && shot !== 'replay' ? plans : null,
    state.thrower,
  );
  const isCover = opts.cover != null ? !!opts.cover : shot === 'cover';
  const isReplay = shot === 'replay';
  const isCup = shot === 'cup';
  const showBanner = isCover && opts.banner !== false;
  const pipRect = opts.pipRect || (opts.pip ? { ...HUD_LAYOUT.pip } : null);
  const chips = featureChipsOf(state, opts);
  const progress = progressTextOf(state);
  const hasInlays = !!(
    (Array.isArray(state.inlayTiles) && state.inlayTiles.length)
    || (state.inlays && (!Array.isArray(state.inlays) || state.inlays.length))
    || opts.inlays
  );
  // Cup keeps one celebratory footer (staging roster): no gameplay
  // call strip, sweep legend or control hints from this HUD.
  // FIX2 F1: on the aim decision the weight meter (left, <=60px) and
  // shot wheel (bottom-left, <=220px) replace the call strip + legend,
  // keeping opaque UI and HUD words inside the anti-clutter budget.
  const isAimDecision = shot === 'aim' || state.phase === 'aim';
  const showLegend = false; // FIX6 PART6: legend bar deleted, decision card carries the story
  const showCall = opts.callCard !== false && !isCup && !isAimDecision;
  const avoid = Array.isArray(opts.avoidRects) ? opts.avoidRects.filter(Boolean) : [];
  const commentary = isReplay && opts.commentary !== false
    ? commentaryTextOf(state, opts) : '';

  // --- Geometry first, so the returned rects are exactly what is drawn. ---
  // FIX2 F6/G: the cup celebration consolidates scoreboard + hint bar
  // + final card into the banner, roster footer and ONE shop panel, so
  // total opaque UI (incl. shop+daily+modes) stays <=26% of frame.
  const uiRects = isCup ? [] : [{ name: 'scoreboard', ...HUD_LAYOUT.topBar, opaque: 1 }];
  const geo = hudGeometry({
    g, state, opts, rows, totals, end, hall, plans, shot, isCover, isReplay,
    isCup, showBanner, pipRect, hasInlays, isAimDecision, showLegend, showCall,
    avoid, commentary, uiRects,
  });
  const {
    bannerRect, iceReport, iceRect, momentum, momentumInfo, multicamInfo,
    multicamRect, showShop, shopRect, shopInfo, callRect, meterRect, wheelRect,
    abilityRects, selectedPlan, aimDetailRect, perEndText, stripTop, legendRect,
    legendChips, bubbleRect, showMinimap, minimapRect, decisionLabel,
    decisionRect, measureRect, aiIntent, aiPillRect, sweepingNow, hurryRect,
    tagRects, coverForecast, forecastTagRect,
  } = geo;
  const detail = !!state.hudDetail;
  if (!isCup && detail) uiRects.push({ name: 'hint-bar', ...HUD_LAYOUT.hintBar, opaque: 1 });
  if (!detail) {
    const pip = uiRects.find((r) => r.name === 'house-cam-pip');
    const showMeter = state.phase === 'aim' || shot === 'aim';
    const showCard = shot === 'cover' || shot === 'replay' || shot === 'aim' || shot === 'cup'
      || state.phase === 'aim' || state.phase === 'summary' || state.phase === 'slide'
      || state.phase === 'over';
    uiRects.length = 0;
    uiRects.push({ name: 'scoreboard', ...CLUB_BOARD_RECT, opaque: 1 });
    if (pip) uiRects.push(pip);
    if (showCard) {
      uiRects.push({ name: 'decision-card', x: 12, y: 736, w: 520, h: 52, opaque: 0.94 });
    }
    if (showMeter) {
      uiRects.push({ name: 'weight-meter', x: 1028, y: 736, w: 240, h: 52, opaque: 1 });
    }
    if (shot === 'cover' || shot === 'aim' || shot === 'replay') {
      uiRects.push({ name: 'tactical-rail', ...TACTICAL_RAIL_RECT, opaque: 1 });
      if (state.lacquerTagRect && state.lacquerTag) {
        uiRects.push({ name: 'lacquer-tag', ...state.lacquerTagRect, opaque: 1 });
      }
    }
  }

  const uiFreeFraction = 1 - coveredArea(uiRects) / (HUD_LAYOUT.frame.w * HUD_LAYOUT.frame.h);
  const texts = resetDrawnTexts();
  const result = {
    uiRects: uiRects.map((r) => ({
      name: r.name, x: r.x, y: r.y, w: r.w, h: r.h, opaque: r.opaque,
      ...(r.label ? { label: r.label } : {}),
      ...(r.kind === 'ability-card'
        ? { kind: r.kind, team: r.team, skipId: r.skipId, used: r.used, armed: r.armed, color: r.color }
        : r.kind === 'replay-multicam'
          ? { kind: r.kind, cam: r.cam, camId: r.camId, speed: r.speed, slowmo: r.slowmo }
          : r.kind ? { kind: r.kind, hallId: r.hallId, tempC: r.tempC, friction: r.friction, curl: r.curl } : {}),
    })),
    uiFreeFraction,
    texts,
    hallId: hall.id,
    winPct,
    weightMeter: null,
    shotWheel: null,
    iceReport: iceRect ? { ...iceReport, rect: { x: iceRect.x, y: iceRect.y, w: iceRect.w, h: iceRect.h } } : null,
    momentum: momentumInfo,
    plans: plans.map((plan) => ({
      id: plan.id, name: plan.name, win: plan.win, detail: plan.summary,
      forecast: plan.forecast, selected: plan.selected,
    })),
    plansSimulated: !!plans.simulated,
    perEnd: isCup ? null : perEndText,
    aimCallDetail: aimDetailRect
      ? { detail: aimDetailRect.label, rect: { x: aimDetailRect.x, y: aimDetailRect.y, w: aimDetailRect.w, h: aimDetailRect.h } }
      : null,
    minimap: minimapRect ? { rect: { x: minimapRect.x, y: minimapRect.y,
      w: minimapRect.w, h: minimapRect.h },
      stones: (Array.isArray(state.stones) ? state.stones : [])
        .filter((st) => st && st.alive !== false).length,
      trailPoints: ((state.activeTrail && state.activeTrail.points) || []).length,
    } : null,
    coverForecast: coverForecast ? { label: coverForecast.label,
      stopCm: coverForecast.stopCm, inHousePct: coverForecast.inHousePct,
      points: coverForecast.points.length, ghost: coverForecast.ghost,
      tagRect: forecastTagRect ? { x: forecastTagRect.x, y: forecastTagRect.y,
        w: forecastTagRect.w, h: forecastTagRect.h } : null } : null,
    sweepDecisionCard: decisionRect ? { ...decisionLabel,
      rect: { x: decisionRect.x, y: decisionRect.y, w: decisionRect.w, h: decisionRect.h } } : null,
    replayComparison: isReplay && decisionLabel ? { ...decisionLabel,
      rect: callRect ? { x: callRect.x, y: callRect.y, w: callRect.w, h: callRect.h } : null } : null,
    measureCam: measureRect ? { rect: { x: measureRect.x, y: measureRect.y,
      w: measureRect.w, h: measureRect.h } } : null,
    aiIntent: aiIntent ? { skipName: aiIntent.skipName, callLabel: aiIntent.callLabel,
      winSwingPct: aiIntent.winSwingPct, habitRead: aiIntent.habitRead,
      rect: aiPillRect ? { x: aiPillRect.x, y: aiPillRect.y, w: aiPillRect.w, h: aiPillRect.h } : null } : null,
    sweepCall: hurryRect ? { label: 'HURRY HARD!',
      rect: { x: hurryRect.x, y: hurryRect.y, w: hurryRect.w, h: hurryRect.h } } : null,
    replayMulticam: multicamInfo
      ? { ...multicamInfo, rect: multicamRect ? { x: multicamRect.x, y: multicamRect.y, w: multicamRect.w, h: multicamRect.h } : { ...MULTICAM_CHIP_RECT } } : null,
    liXiShop: shopInfo,
    skins: isSkinsMode(state)
      ? { ...ensureSkins(state), stake: skinsAtStake(state) } : null,
    hotseat: isHotseat(state)
      ? { prompt: hotseatHudPrompt(state), thrower: state.thrower } : null,
    shopButtons: [],
    abilityCards: abilityRects.map((r) => ({
      name: r.name, kind: r.kind, team: r.team, skipId: r.skipId,
      ability: r.label, color: r.color, used: r.used, armed: r.armed,
      x: r.x, y: r.y, w: r.w, h: r.h, opaque: r.opaque,
    })),
  };
  if (!detail) {
    result.liXiShop = null;
    result.shopButtons = [];
    result.minimap = null;
    result.iceReport = null;
    result.sweepCall = null;
    result.aimCallDetail = null;
    result.aiIntent = null;
    result.momentum = null;
    result.replayMulticam = null;
    result.weightMeter = null;
    result.shotWheel = null;
  }
  if (!g) {
    if (showShop && detail) {
      const panel = drawLiXiShopPanel(null, state, shopOpts(state, totals, isCup));
      result.liXiShop = panel.info;
      result.shopButtons = panel.buttons;
    }
    return result;
  }

  g.save();
  const skinsBug = !isCup && isSkinsMode(state) ? ensureSkins(state) : null;
  const h = {
    g, state, opts, C, rows, totals, end, hall, plans, selected, shot, isCover,
    isReplay, isCup, chips, progress, hasInlays, isAimDecision, avoid,
    commentary, uiRects, result, texts, winPct, skinsBug,
    skinsStake: skinsBug ? skinsAtStake(state) : null, ...geo,
  };
  g.save();
  try {
    if (detail) {
      if (!opts.clubScoreboard) drawScoreboard(h);
      drawBannerIceMulticam(h);
      drawCallStrip(h);
      drawLegendBubbleTagsForecast(h);
      drawMinimapMeasureAi(h);
      drawSweepDecisionCard(h);
      drawHurryCall(h);
      drawAimShopHint(h);
    }
  } finally {
    g.restore();
  }
  return result;
}
