/** HUD panels and geometry: banner, ice chip, multicam chip, legend,
 * commentator bubble, cover tags, minimap, measure/AI insets, aim
 * controls, shop panel and hint bar. Geometry first, so the returned
 * rects are exactly what is drawn. */
import { wrapLines } from './hud-3d-call-card.js';
import { drawWeightMeter, WEIGHT_METER_RECT } from './weight-meter-guard-draw-takeout-zones.js';
import { drawShotWheel, SHOT_WHEEL_RECT } from './shot-wheel-eight-calls.js';
import { noteBox } from './layout-log.js';
import { drawIceReportChip } from './ice-report-hall-weather.js';
import { iceReportFor } from './ice-report-core.js';
import { ensureMomentum, drawMomentumBar } from './momentum-core.js';
import { drawMulticamChip } from './replay-multicam-slowmo.js';
import { MULTICAM_CHIP_RECT } from './replay-multicam-core.js';
import { multicamInfoForState } from './replay-multicam-slowmo.js';
import { SHOP_PANEL_RECT, drawLiXiShopPanel, ensureShop } from './li-xi-shop-cosmetics.js';
import { ensureDaily } from './daily-challenge-seeded.js';
import { ensureSkins, isSkinsMode, skinsAtStake } from './skins-mode-carryover.js';
import { hotseatHudPrompt, isHotseat } from './local-two-player-hotseat.js';
import { drawLiveSheetMinimap } from './minimap-live-stones.js';
import { drawBrassCaliperMeasureCam } from './brass-caliper-measure-cam.js';
import { computeAiIntentPreview, drawAiIntentPill } from './ai-intent-preview.js';
import {
  HUD_LAYOUT, clamp, num, roundRectPath, setFont, text, placeClear, perEndTextOf,
} from './hud-3d-scoreboard.js';
import { abilityRectsOf, drawAbilityCard } from './hud-3d-ability-cards.js';
import { decisionRectOf, hurryRectOf } from './hud-3d-sweep-decision-card.js';
import { drawAimCallDetail } from './hud-3d-call-card.js';

const HALL_IDS = {
  'đà lạt': 'da-lat', 'da lat': 'da-lat', 'hà nội': 'ha-noi', 'ha noi': 'ha-noi',
  'huế': 'hue', hue: 'hue', 'hội an': 'hoi-an', 'cửu long': 'cuu-long',
};

export function hallOf(state, opts) {
  const panel = state.panelProgress || {};
  const hallObj = state.hall && typeof state.hall === 'object' ? state.hall : null;
  const name = opts.hallName || state.hallName || panel.hall
    || (hallObj && hallObj.name) || (typeof state.hall === 'string' ? state.hall : null) || '';
  let id = opts.hallId || state.hallId || panel.hallId || (hallObj && hallObj.id) || null;
  if (!id && name) {
    const key = String(name).toLowerCase()
      .replace(/ ice hall| pine sheet| red pavilion| imperial rink/g, '').trim();
    id = HALL_IDS[key] || null;
  }
  return { name: String(name || ''), id };
}

/** Real detail line for one plan, from its simulated outcome data:
 * "69 cm · lying 1" / "removes 1 Bạch · 320 cm" / "161 cm · steal 43%"
 * (the 193edd3 wording, "from tee" trimmed so it fits at >= 13 px). */
export function progressTextOf(state) {
  const p = state.panelProgress;
  if (!p || typeof p !== 'object') return null;
  const parts = [];
  if (p.cup != null) parts.push(`CUP ${p.cup}/${p.cupTotal == null ? 8 : p.cupTotal}`);
  if (p.trials != null) parts.push(`TRIALS ${p.trials}/${p.trialsTotal == null ? 36 : p.trialsTotal}★`);
  // Feats count lives on the cup banner; the call-card progress line
  // keeps CUP + TRIALS so it never truncates at readable size.
  return parts.length ? parts.join(' · ') : null;
}

export function featureChipsOf(state, opts) {
  const raw = opts.features || opts.featureChips || state.features || state.featureChips;
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 4)
    .map((f) => String((f && typeof f === 'object' ? f.label || f.name || f.id : f) || '').toUpperCase())
    .filter(Boolean);
}

/** Commentator line for the replay bubble, from real v7 commentary state. */
export function commentaryTextOf(state, opts) {
  const raw = opts.commentary || state.commentaryCall || state.commentary;
  if (typeof raw === 'string' && raw) return raw;
  if (raw && typeof raw.text === 'string' && raw.text) return raw.text;
  const removed = (state.analysis && state.analysis.removed) || 0;
  if (removed >= 2) return 'Ăn trọn! Hai viên một cú! · Clean double!';
  if (removed === 1) return 'Tiễn viên kia đi! · Takeout nailed!';
  return '';
}

/**
 * Normalise opts.coverTags into [{text, anchor:{x,y}, prefer}] entries.
 * Accepts an array of {text,label, anchor|point|screen:{x,y}, prefer}
 * or an object {knot:{x,y}, swept:{x,y}, unswept:{x,y}} of screen
 * anchors (projected by the caller, who owns the camera). Tags are
 * placed on the ice beside their anchor with a leader line, clear of
 * opts.avoidRects (house / stone / knot / people screen rects).
 */
function coverTagsOf(opts) {
  const raw = opts.coverTags;
  if (!raw) return [];
  const entries = Array.isArray(raw) ? raw : [
    raw.knot && { text: 'LACQUER LANE: +GLIDE', anchor: raw.knot, prefer: 'above' },
    raw.swept && { text: 'SWEPT', anchor: raw.swept, prefer: 'below' },
    raw.unswept && { text: 'UNSWEPT', anchor: raw.unswept, prefer: 'below' },
  ].filter(Boolean);
  return entries.map((e) => {
    const a = e.anchor || e.point || e.screen || e;
    return {
      text: String(e.text || e.label || ''),
      anchor: { x: num(a.x, 0), y: num(a.y, 0) },
      prefer: e.prefer || 'above',
      fontSize: e.fontSize || null,
    };
  }).filter((e) => e.text);
}

/** Weighted union area of the UI rects (coordinate compression), so overlaps are never double-counted. */
export function coveredArea(rects) {
  const xs = [...new Set(rects.flatMap((r) => [r.x, r.x + r.w]))].sort((a, b) => a - b);
  const ys = [...new Set(rects.flatMap((r) => [r.y, r.y + r.h]))].sort((a, b) => a - b);
  let area = 0;
  for (let i = 0; i + 1 < xs.length; i++) {
    for (let j = 0; j + 1 < ys.length; j++) {
      const cx = (xs[i] + xs[i + 1]) / 2;
      const cy = (ys[j] + ys[j + 1]) / 2;
      let weight = 0;
      for (const r of rects) {
        if (cx >= r.x && cx < r.x + r.w && cy >= r.y && cy < r.y + r.h) {
          weight = Math.max(weight, r.opaque);
        }
      }
      area += (xs[i + 1] - xs[i]) * (ys[j + 1] - ys[j]) * weight;
    }
  }
  return area;
}

export function shopOpts(state, totals, isCup) {
  const modeNames = { quick: 'QUICK', cup: 'CUP', trial: 'TRIAL', skins: 'SKINS', hotseat: '2P' };
  return {
    totals,
    endScores: isCup || state.phase === 'over' ? state.endScores : null,
    daily: state.dailyChallenge || null,
    modes: ['QUICK', 'CUP', 'TRIAL', 'SKINS', '2P'],
    activeMode: isCup ? 'CUP' : modeNames[state.gameMode] || 'QUICK',
  };
}

/**
 * Draw the clean HUD on the 2D overlay canvas `g` (1280x800).
 * Call card is a horizontal strip x 8..1272, h 80, above the hint bar;
 * nothing sits in a right-hand column below the House Cam PiP.
 * opts: { cover|shot, hallName, hallId, pip, pipRect, banner, features,
 * shotClock, avoidRects, coverTags, commentary, forecastTagRect }.
 * forecastTagRect is the aim "% IN HOUSE" tag rect; the selected
 * call's detail pill is drawn under it (default: staged tag geometry).
 * avoidRects are screen rects UI must not cover (house polygon bbox,
 * stone, knot, sweepers); legend, bubble and cover tags move to the
 * first candidate clear of them. coverTags anchors are screen points
 * projected by the caller (see coverTagsOf).
 * Returns { uiRects, uiFreeFraction, texts,
 * hallId, winPct }; uiFreeFraction = 1 - weighted UI area / frame.
 * True ice fraction needs the camera ray test and is the caller's.
 */

export function hudGeometry(h) {
  const {
    g, state, opts, rows, totals, end, hall, plans, shot, isCover, isReplay,
    isCup, showBanner, pipRect, hasInlays, isAimDecision, showLegend, showCall,
    avoid, commentary, uiRects,
  } = h;
let bannerRect = null;
if (showBanner) {
  const label = typeof opts.banner === 'string' ? opts.banner
    : 'LAST STONE · COME-AROUND FOR THE CUP';
  let w = 456;
  if (g) {
    setFont(g, 21, 800);
    w = clamp(Math.ceil((g.measureText(label).width + 36) / 8) * 8,
      HUD_LAYOUT.banner.minW, HUD_LAYOUT.banner.maxW);
  }
  // Top-left, clear of the house (centre/right) and the PiP.
  bannerRect = {
    name: 'banner', x: 12, y: HUD_LAYOUT.banner.y,
    w, h: HUD_LAYOUT.banner.h, opaque: 1, label,
  };
  uiRects.push(bannerRect);
}

if (pipRect) {
  uiRects.push({
    name: 'house-cam-pip', x: pipRect.x, y: pipRect.y, w: pipRect.w, h: pipRect.h, opaque: 1,
  });
}

// FIX2 F3: ice report chip on the cover (G budget) and in live play;
// staged aim/replay/cup stay clean (their F budgets are spoken for).
const iceReport = (state.iceReport && state.iceReport.chipText)
  ? state.iceReport
  : iceReportFor(state.hallId || hall.id, state.end, state.stonesThrown);
let iceRect = null;
if (!isCup && (isCover || !shot)) {
  const base = isCover ? HUD_LAYOUT.iceReport
    : isAimDecision ? { x: 1114, y: 252, w: 150, h: 40 }
      : { x: 12, y: 56, w: 150, h: 40 };
  iceRect = {
    name: 'ice-report', kind: 'ice-report', ...base, opaque: 0.94,
    label: `ICE ${iceReport.chipText}`,
    hallId: iceReport.hallId, tempC: iceReport.tempC,
    friction: iceReport.friction, curl: iceReport.curl,
  };
  uiRects.push(iceRect);
  noteBox('main', { ...iceRect });
}

// FIX2 F4: thin momentum bar inside the score bug on cover + live
// play only; aim/replay/cup budgets stay spoken for (replay tells
// momentum with the standing crowd instead). Not a separate UI
// rect: it lives inside the scoreboard rect, zero extra opaque area.
const momentum = ensureMomentum(state);
const momentumInfo = (isCover || !shot)
  ? drawMomentumBar(null, momentum, HUD_LAYOUT.momentumBar) : null;

// FIX2 F5/G: one 40 px multicam chip on the replay only (staged
// shot frozen at impact = CAM 2 HOUSE 0.25x; live replay label
// follows the camera-switch state machine). Nothing on other shots.
const multicamInfo = (isReplay || state.phase === 'replay')
  ? multicamInfoForState(state) : null;
let multicamRect = null;
if (multicamInfo) {
  const sd = state.sweepDecision;
  if (sd && sd.isSweepSave) {
    const sg = (n) => `${n > 0 ? '+' : ''}${n}`;
    multicamInfo.label += ` \u00b7 SWEEP SAVE (${sg(sd.carryGainCm)} cm carry \u00b7 ${sg(sd.bendDeltaCm)} cm curl)`;
  }
  const sweepSaveBadge = multicamInfo.label.includes('SWEEP SAVE');
  multicamRect = {
    name: 'replay-multicam-chip', kind: 'replay-multicam',
    ...(sweepSaveBadge ? { x: 12, y: 140, w: 380, h: 52 } : MULTICAM_CHIP_RECT), opaque: 0.94,
    label: multicamInfo.label,
    cam: multicamInfo.cam, camId: multicamInfo.camId,
    speed: multicamInfo.speed, slowmo: multicamInfo.slowmo,
  };
  uiRects.push(multicamRect);
  noteBox('main', { ...multicamRect });
}

// FIX2 F6: li xi shop + daily + mode strip, ONE panel <=360x300.
// Cup shot always; live play when opened (S) or at match end.
const showShop = isCup || state.shopOpen || (!shot && state.phase === 'over');
let shopRect = null;
let shopInfo = null;
if (showShop) {
  ensureShop(state);
  ensureDaily(state);
  shopRect = { name: 'li-xi-shop', ...SHOP_PANEL_RECT, opaque: 1 };
  uiRects.push(shopRect);
  if (isCup) {
    // Final score + ends row live in the panel header (merged card).
    uiRects.push({ name: 'final-scoreboard', x: SHOP_PANEL_RECT.x,
      y: SHOP_PANEL_RECT.y, w: SHOP_PANEL_RECT.w, h: 52, opaque: 1 });
  }
}

let callRect = null;
if (showCall) {
  callRect = {
    // FIX7 PART3: replay bottom strip is a compact comparison, not
    // the aim call deck; cover/live keep the full-width call row.
    name: isReplay ? 'replay-comparison' : 'call-card',
    x: HUD_LAYOUT.callCard.x, y: HUD_LAYOUT.callCard.y,
    w: isReplay ? 980 : HUD_LAYOUT.callCard.w, h: HUD_LAYOUT.callCard.h,
    opaque: HUD_LAYOUT.callCard.alpha,
  };
  uiRects.push(callRect);
}

let meterRect = null;
let wheelRect = null;
if (isAimDecision && !isCup) {
  meterRect = { name: 'weight-meter', ...WEIGHT_METER_RECT, opaque: 0.94 };
  // Wheel is a circle in its rect: opaque share is the disc area.
  wheelRect = { name: 'shot-wheel', ...SHOT_WHEEL_RECT, opaque: 0.74 };
  uiRects.push(meterRect, wheelRect);
}

const abilityRects = abilityRectsOf({ state, isAimDecision, isCup, uiRects });
// FIX4 item 1: selected call's detail pill under the aim forecast
// tag ("% IN HOUSE"). The tag is drawn by staging after this HUD;
// its rect comes from opts.forecastTagRect when the caller knows it,
// else the staged tag geometry. Recorded as a UI rect so the text
// container and opaque gates see exactly what is drawn.
const selectedPlan = plans.find((plan) => plan.selected) || plans[0];
let aimDetailRect = null;
if (isAimDecision && !isCup && state.shotName !== 'aim' && selectedPlan && selectedPlan.summary) { // FIX7 PART4 staged aim: detail merges into the one compact forecast pill
  const tagRect = opts.forecastTagRect || { x: 496, y: 195, w: 196, h: 44 };
  let w = tagRect.w + 24;
  if (g) {
    setFont(g, 15, 700);
    w = Math.min(w, Math.ceil(g.measureText(selectedPlan.summary).width) + 36);
  }
  aimDetailRect = {
    name: 'aim-call-detail',
    x: Math.round(tagRect.x + tagRect.w / 2 - w / 2),
    y: Math.round(tagRect.y + tagRect.h + 4),
    w, h: 28, opaque: 0.94, label: selectedPlan.summary,
    tagRect: { ...tagRect },
  };
  uiRects.push(aimDetailRect);
}

const perEndText = perEndTextOf(state, rows, totals, end);
const stripTop = callRect ? callRect.y : HUD_LAYOUT.hintBar.y;
let legendRect = null;
let legendChips = null;
if (showLegend) {
  // FIX3 item 2: the swept/unswept chip and the inlay chip are two
  // separate chips with an 8 px gap, sized from measured text so
  // no label can touch the next chip's swatch or text. Chip A:
  // pad 12 + 30 line + 8 + SWEPT + 16 + 30 dashed + 8 + UNSWEPT
  // + pad 12. Chip B: pad 12 + 24 pearl + 8 + +GLIDE + 16
  // + 24 crackle + 8 + +CURL + pad 12.
  let chipA = HUD_LAYOUT.legend.w;
  let chipB = 0;
  if (!isReplay && g) {
    setFont(g, 20, 800);
    chipA = Math.ceil(116 + g.measureText('SWEPT').width
      + g.measureText('UNSWEPT').width);
    if (hasInlays) {
      // FIX4 item 5b: the inlay legend carries its words again,
      // XÀ CỪ +GLIDE · VỎ TRỨNG +CURL, measured into the chip.
      setFont(g, 16, 800);
      chipB = Math.ceil(104 + g.measureText('XÀ CỪ +GLIDE').width
        + g.measureText('VỎ TRỨNG +CURL').width);
    }
  } else if (!isReplay && hasInlays) {
    chipB = HUD_LAYOUT.legend.wInlays - HUD_LAYOUT.legend.w
      - HUD_LAYOUT.legend.chipGap;
  }
  const w = isReplay ? HUD_LAYOUT.legend.wReplay
    : chipA + (chipB ? HUD_LAYOUT.legend.chipGap + chipB : 0);
  const h = isReplay ? HUD_LAYOUT.legend.hReplay
    : hasInlays ? HUD_LAYOUT.legend.hInlays : HUD_LAYOUT.legend.h;
  const y = stripTop - HUD_LAYOUT.legend.bottomGap - h;
  // Prefer the stands/LED band at the top (non-ice) so the legend does
  // not eat actual ice; fall back to above the call strip.
  const topY = isCover ? 100 : isReplay ? 160 : 112;
  const topX = shot === 'aim' ? 444 : HUD_LAYOUT.legend.x;
  // FIX3 round2: on cover the chips sit centre-bottom above the call
  // strip (never the right column below the House Cam, which the
  // right-column gate forbids); left-bottom is the fallback. The
  // whole-person avoid bboxes include brooms, so a leg-corner touch
  // must not push the chips back to the right: placeClear falls back
  // to the first (centre) candidate when none is fully clear.
  const placed = placeClear(isCover ? [
    { x: Math.round((1280 - w) / 2), y, w, h },
    { x: HUD_LAYOUT.legend.x, y, w, h },
    { x: topX, y: topY, w, h },
  ] : [
    { x: topX, y: topY, w, h },
    { x: HUD_LAYOUT.legend.x, y, w, h },
    { x: Math.round((1280 - w) / 2), y, w, h },
  ], avoid.concat(uiRects.filter((r) => r.name === 'house-cam-pip' || r.name === 'banner' || r.name === 'ice-report')));
  legendRect = { name: isReplay ? 'replay-legend' : 'legend', ...placed, opaque: 1 };
  if (isReplay || !chipB) {
    uiRects.push(legendRect);
  } else {
    // Two opaque chips; the 8 px gap between them is not UI.
    legendChips = [
      { name: 'legend', x: placed.x, y: placed.y, w: chipA, h, opaque: 1 },
      { name: 'legend-inlays', x: placed.x + chipA + HUD_LAYOUT.legend.chipGap,
        y: placed.y, w: chipB, h, opaque: 1 },
    ];
    uiRects.push(...legendChips);
  }
}

let bubbleRect = null;
if (commentary) {
  const { w, h } = HUD_LAYOUT.bubble;
  const placed = placeClear([
    { x: 12, y: 64, w, h },
    { x: 12, y: (legendRect ? legendRect.y : stripTop) - 8 - h, w, h },
    { x: 1280 - 12 - w, y: (legendRect ? legendRect.y : stripTop) - 8 - h, w, h },
  ], avoid.concat(uiRects.filter((r) => r.name !== 'scoreboard')));
  bubbleRect = { name: 'commentator-bubble', ...placed, opaque: 1, label: commentary };
  uiRects.push(bubbleRect);
}

// FIX5 item 5: full-sheet minimap strip, left edge below the ICE
// pill (cover) / below the replay left column; never on aim (the
// shot wheel owns the left) or cup. 64x300, hack bottom, house top.
const showMinimap = !isCup && !isAimDecision
  && (isCover || isReplay || (!shot && state.delivery));
let minimapRect = null;
if (showMinimap) {
  minimapRect = { name: 'sheet-minimap', kind: 'sheet-minimap',
    x: 8, y: isReplay ? 200 : 148, w: 60, h: 220, opaque: 0.88,
    label: 'HOUSE / HACK minimap' };
  uiRects.push(minimapRect);
  noteBox('main', { ...minimapRect });
}
const { decisionLabel, decisionRect } = decisionRectOf({ state, isCover, isReplay, uiRects });
let measureRect = null;
if (isReplay || state.measure) {
  measureRect = { name: 'measure-cam', x: 1078, y: 518, w: 190, h: 190,
    opaque: 0.9, label: 'MEASURE CAM' };
  uiRects.push(measureRect);
}
let aiIntent = null; let aiPillRect = null;
if (isAimDecision && !isCup) {
  try { aiIntent = computeAiIntentPreview(state); } catch (e) { aiIntent = null; }
  if (aiIntent) {
    aiPillRect = { name: 'ai-intent-pill', x: 1028, y: 712, w: 240, h: 38,
      opaque: 0.88, label: `${aiIntent.skipName} NEXT: ${aiIntent.callLabel}` };
    uiRects.push(aiPillRect);
  }
}
const { sweepingNow, hurryRect } = hurryRectOf({ state, opts, isCup, isAimDecision, avoid, uiRects });
// Cover tags on the ice: beside their anchor, leader to the anchor,
// never over an avoid rect, another UI rect, or the anchor itself.
const tagRects = [];
for (const tag of coverTagsOf(opts)) {
  const fontSize = tag.fontSize || 17;
  let w = Math.ceil(tag.text.length * fontSize * 0.62) + 24;
  if (g) {
    setFont(g, fontSize, 800);
    w = Math.ceil(g.measureText(tag.text).width) + 24;
  }
  const h = tag.fontSize ? 28 : 32;
  const a = tag.anchor;
  const near = tag.prefer === 'below'
    ? [[-w - 24, 18], [24, 18], [-w / 2, 44], [-w - 24, -h - 18], [24, -h - 18], [-w / 2, -h - 44]]
    : [[-w - 24, -h - 18], [24, -h - 18], [-w / 2, -h - 44], [-w - 24, 18], [24, 18], [-w / 2, 44]];
  // Second ring, still a short leader, for anchors hemmed in by
  // house/people rects so the tag never has to sit over a person.
  const far = [
    [-w - 150, -h - 70], [-w - 150, 60], [150, -h - 70], [150, 60],
    [-w / 2, -h - 130], [-w / 2, 120], [-w - 220, -h / 2], [220, -h / 2],
  ];
  const offsets = near.concat(far);
  const candidates = offsets.map(([dx, dy]) => ({
    x: clamp(Math.round(a.x + dx), 8, 1280 - 8 - w),
    y: clamp(Math.round(a.y + dy), 60, HUD_LAYOUT.hintBar.y - 8 - h),
    w, h,
  })).filter((cand) => !(a.x >= cand.x && a.x <= cand.x + cand.w
    && a.y >= cand.y && a.y <= cand.y + cand.h));
  const placed = placeClear(candidates.length ? candidates : [{
    x: clamp(Math.round(a.x - w / 2), 8, 1280 - 8 - w),
    y: clamp(Math.round(a.y - h - 48), 60, HUD_LAYOUT.hintBar.y - 8 - h), w, h,
  }], avoid.concat(uiRects, tagRects, hurryRect ? [hurryRect] : []));
  const rect = {
    name: `cover-tag-${tag.text.toLowerCase().replace(/[^a-z]+/g, '-')}`,
    ...placed, opaque: 1, label: tag.text, anchor: a, fontSize,
  };
  tagRects.push(rect);
  uiRects.push(rect);
}

// FIX5 item 7: cover forecast tag beside the ghost stone. Values
// come from opts.coverForecast (selected plan Monte Carlo, built
// by the renderer from state.planOutcomes); pill placed clear of
// avoid rects (stones/badges/house), UI, tags, minimap, hurry call.
const coverForecast = isCover && opts.coverForecast
  && Array.isArray(opts.coverForecast.points)
  && opts.coverForecast.points.length > 1
  && opts.coverForecast.ghost ? opts.coverForecast : null;
let forecastTagRect = null;
if (coverForecast && coverForecast.label) {
  const label = String(coverForecast.label || '');
  let w = Math.ceil(label.length * 7.6) + 24;
  if (g) { setFont(g, 13, 800); w = Math.ceil(g.measureText(label).width) + 24; }
  const h = 26; const gh = coverForecast.ghost;
  const cands = [
    { x: Math.round(gh.x + 44), y: Math.round(gh.y - 40), w, h },
    { x: Math.round(gh.x + 44), y: Math.round(gh.y + 26), w, h },
    { x: Math.round(gh.x - w - 44), y: Math.round(gh.y - 40), w, h },
    { x: Math.round(gh.x - w / 2), y: Math.round(gh.y + 52), w, h },
    { x: Math.round(gh.x - w / 2), y: Math.round(gh.y - 84), w, h },
    { x: Math.round(gh.x + 70), y: Math.round(gh.y - 90), w, h },
    { x: Math.round(gh.x - 170), y: Math.round(gh.y - 132), w, h },
    { x: Math.round(gh.x - 320), y: Math.round(gh.y + 96), w, h },
    { x: Math.round(gh.x - 60), y: Math.round(gh.y + 150), w, h },
  ].map((c) => ({ ...c, x: clamp(c.x, 84, 1280 - 8 - w),
    y: clamp(c.y, 56, 676 - 8 - h) }));
  forecastTagRect = { name: 'cover-forecast-tag',
    ...placeClear(cands, avoid.concat(uiRects, tagRects,
      hurryRect ? [hurryRect] : [])), opaque: 0.94, label };
  uiRects.push(forecastTagRect);
}

  return {
    bannerRect, iceReport, iceRect, momentum, momentumInfo, multicamInfo,
    multicamRect, showShop, shopRect, shopInfo, callRect, meterRect, wheelRect,
    abilityRects, selectedPlan, aimDetailRect, perEndText, stripTop, legendRect,
    legendChips, bubbleRect, showMinimap, minimapRect, decisionLabel,
    decisionRect, measureRect, aiIntent, aiPillRect, sweepingNow, hurryRect,
    tagRects, coverForecast, forecastTagRect,
  };
}

export function drawBannerIceMulticam(h) {
  const { g, C, bannerRect, iceRect, iceReport, multicamRect, multicamInfo, texts } = h;
  // --- Cover story banner ---
  if (bannerRect) {
    roundRectPath(g, bannerRect.x, bannerRect.y, bannerRect.w, bannerRect.h, 8);
    g.fillStyle = C.lacquer;
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = C.gold;
    g.stroke();
    text(g, bannerRect.label, bannerRect.x + bannerRect.w / 2, bannerRect.y + 25, 21, C.ivory, 'center', 800, bannerRect.w - 24);
  }

  // --- FIX2 F3 ICE REPORT chip (icon + temperature + arrows) ---
  if (iceRect) {
    drawIceReportChip(g, iceReport, iceRect, (label, x, y, size, maxW, w) => {
      texts.push({
        text: label, x, y: y + size * 0.35, size, w, align: 'center', maxW,
        bbox: { l: x - w / 2, t: y - size * 0.5, r: x + w / 2, b: y + size * 0.5 },
      });
    });
  }

  // --- FIX2 F5 multicam chip (badge + CAM label, replay only) ---
  if (multicamRect && multicamInfo) {
    drawMulticamChip(g, multicamInfo, multicamRect,
      (label, x, y, size, maxW, w) => {
        texts.push({
          text: label, x, y: y + size * 0.35, size, w, align: 'left', maxW,
          bbox: { l: x, t: y - size * 0.5, r: x + w, b: y + size * 0.5 },
        });
      });
  }

}

export function drawLegendBubbleTagsForecast(h) {
  const { g, state, opts, C, legendRect, legendChips, bubbleRect, commentary, tagRects, coverForecast, forecastTagRect, isReplay, hasInlays, texts } = h;
  // --- Legend: two chips with an 8 px gap, or the single replay
  // legend. Gold line = SWEPT, dashed white = UNSWEPT, pearl tile
  // = XÀ CỪ +GLIDE, crackle tile = VỎ TRỨNG +CURL (FIX4 item 5b:
  // the words are back, not only icons). Every label is measured
  // into its chip width above, so text never touches the next
  // swatch, chip or label.
  if (legendRect) {
    const chipPath = (r) => {
      roundRectPath(g, r.x, r.y, r.w, r.h, 8);
      g.fillStyle = 'rgba(58,16,12,0.94)';
      g.fill();
      g.lineWidth = 1;
      g.strokeStyle = C.gold;
      g.stroke();
    };
    const { x, y, w, h } = legendRect;
    if (isReplay) {
      chipPath(legendRect);
      // Faded ghost stone, then solid stone, then the one legend line.
      g.beginPath();
      g.arc(x + 22, y + h / 2, 11, 0, Math.PI * 2);
      g.fillStyle = 'rgba(255,248,236,0.35)';
      g.fill();
      g.beginPath();
      g.arc(x + 50, y + h / 2, 11, 0, Math.PI * 2);
      g.fillStyle = C.ivory;
      g.fill();
      g.lineWidth = 2;
      g.strokeStyle = C.gold;
      g.stroke();
      text(g, 'BEFORE = faded ghost · AFTER = solid stone', x + 64, y + 21, 18,
        C.ivory, 'left', 700, w - 76);
    } else {
      const chipA = legendChips ? legendChips[0] : legendRect;
      const chipB = legendChips ? legendChips[1] : null;
      chipPath(chipA);
      const ly = y + 24;
      // Gold solid line = SWEPT.
      g.strokeStyle = C.goldBright;
      g.lineWidth = 4;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(chipA.x + 12, ly - 6);
      g.lineTo(chipA.x + 42, ly - 6);
      g.stroke();
      const sweptW = text(g, 'SWEPT', chipA.x + 50, ly, 20, C.ivory, 'left', 800);
      // Dashed white line = UNSWEPT, 16 px clear of the SWEPT text.
      const dashX = chipA.x + 50 + sweptW + 16;
      g.strokeStyle = C.ivory;
      g.lineWidth = 3;
      g.setLineDash([6, 5]);
      g.beginPath();
      g.moveTo(dashX, ly - 6);
      g.lineTo(dashX + 30, ly - 6);
      g.stroke();
      g.setLineDash([]);
      text(g, 'UNSWEPT', dashX + 38, ly, 20, C.ivory, 'left', 800);
      if (chipB) {
        chipPath(chipB);
        // Pearl tile (iridescent ellipse) = +GLIDE.
        const pearlCx = chipB.x + 24;
        const pearl = g.createLinearGradient(pearlCx - 12, y + 8, pearlCx + 12, y + 28);
        pearl.addColorStop(0, '#FFF3FA');
        pearl.addColorStop(0.55, '#F2A9C8');
        pearl.addColorStop(1, '#BFE3FF');
        g.beginPath();
        g.ellipse(pearlCx, y + 18, 12, 8, -0.35, 0, Math.PI * 2);
        g.fillStyle = pearl;
        g.fill();
        g.lineWidth = 2;
        g.strokeStyle = C.gold;
        g.stroke();
        const glideW = text(g, 'XÀ CỪ +GLIDE', chipB.x + 44, ly, 16,
          C.goldBright, 'left', 800);
        // Eggshell crackle tile = VỎ TRỨNG +CURL, 16 px clear of
        // the XÀ CỪ +GLIDE words.
        const crackCx = chipB.x + 44 + glideW + 16 + 12;
        g.beginPath();
        g.ellipse(crackCx, y + 18, 12, 8, 0.35, 0, Math.PI * 2);
        g.fillStyle = '#F7E3B0';
        g.fill();
        g.lineWidth = 2;
        g.strokeStyle = '#B3261E';
        g.stroke();
        g.lineWidth = 1.25;
        g.beginPath();
        g.moveTo(crackCx - 8, y + 13);
        g.lineTo(crackCx - 2, y + 18);
        g.lineTo(crackCx - 6, y + 23);
        g.moveTo(crackCx - 2, y + 18);
        g.lineTo(crackCx + 5, y + 15);
        g.lineTo(crackCx + 8, y + 21);
        g.stroke();
        text(g, 'VỎ TRỨNG +CURL', crackCx + 20, ly, 16, C.goldBright, 'left', 800);
      }
    }
  }

  // --- Replay commentator bubble in a free corner ---
  if (bubbleRect) {
    const { x, y, w, h } = bubbleRect;
    roundRectPath(g, x, y, w, h, 12);
    g.fillStyle = 'rgba(246,217,168,0.98)';
    g.fill();
    g.lineWidth = 2.5;
    g.strokeStyle = '#B3261E';
    g.stroke();
    const ax = x + 30;
    const ay = y + h / 2;
    g.beginPath();
    g.arc(ax, ay, 20, 0, Math.PI * 2);
    g.fillStyle = '#5A1410';
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = C.gold;
    g.stroke();
    g.beginPath();
    g.arc(ax, ay - 3, 9, 0, Math.PI * 2);
    g.fillStyle = '#F2C49B';
    g.fill();
    g.beginPath();
    g.arc(ax, ay - 6, 10, Math.PI, Math.PI * 2);
    g.strokeStyle = '#2B1B12';
    g.lineWidth = 3;
    g.stroke();
    g.beginPath();
    g.ellipse(ax, ay + 16, 13, 8, 0, 0, Math.PI * 2);
    g.fillStyle = '#B3261E';
    g.fill();
    text(g, 'BLV · CASTER', x + 58, y + 17, 13, '#B3261E', 'left', 800);
    wrapLines(g, bubbleRect.label, 14, 700, w - 68, 2).forEach((line, li) => {
      text(g, line, x + 58, y + 37 + li * 18, 14, '#2B1B12', 'left', 700, w - 68);
    });
  }

  // --- Cover tags on the ice, leader line to each anchor ---
  for (const tag of tagRects) {
    const cx = tag.x + tag.w / 2;
    const cy = tag.y + tag.h / 2;
    g.strokeStyle = C.goldBright;
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(tag.anchor.x, tag.anchor.y);
    g.stroke();
    g.beginPath();
    g.arc(tag.anchor.x, tag.anchor.y, 4, 0, Math.PI * 2);
    g.fillStyle = C.goldBright;
    g.fill();
    roundRectPath(g, tag.x, tag.y, tag.w, tag.h, 8);
    g.fillStyle = 'rgba(122,23,18,0.94)';
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = C.gold;
    g.stroke();
    text(g, tag.label, cx, tag.y + tag.h / 2 + 5, tag.fontSize || 17,
      C.goldBright, 'center', 800, tag.w - 16);
  }

  // --- FIX5 item 7 cover forecast: glowing gold curve from the
  // moving stone to a translucent ghost at the predicted rest ---
  if (coverForecast) {
    const pts = coverForecast.points;
    g.save();
    g.lineCap = 'round'; g.lineJoin = 'round';
    const trace = () => {
      g.beginPath();
      pts.forEach((p, i) => (i === 0 ? g.moveTo(p.x, p.y) : g.lineTo(p.x, p.y)));
    };
    g.shadowColor = 'rgba(242,193,78,0.95)'; g.shadowBlur = 12;
    trace(); g.strokeStyle = '#F2C14E'; g.lineWidth = 4; g.stroke();
    g.shadowBlur = 0;
    trace(); g.strokeStyle = 'rgba(255,248,220,0.95)';
    g.lineWidth = 1.5; g.stroke();
    // Ghost stone: translucent ellipse + handle bar + gold rim.
    const gh = coverForecast.ghost;
    g.beginPath();
    g.ellipse(gh.x, gh.y, 40, 30, 0, 0, Math.PI * 2);
    g.fillStyle = 'rgba(255,244,214,0.55)'; g.fill();
    g.lineWidth = 2.5; g.strokeStyle = 'rgba(242,209,107,0.95)'; g.stroke();
    g.beginPath();
    g.ellipse(gh.x, gh.y - 4, 17, 10, 0, 0, Math.PI * 2);
    g.fillStyle = 'rgba(215,38,61,0.45)'; g.fill();
    g.strokeStyle = 'rgba(43,27,18,0.55)'; g.lineWidth = 1.5; g.stroke();
    // Leader + tag pill (only when a label was supplied).
    const t = forecastTagRect;
    if (t) {
    g.beginPath();
    g.moveTo(gh.x, gh.y);
    g.lineTo(t.x + t.w / 2, t.y + t.h / 2);
    g.strokeStyle = C.goldBright; g.lineWidth = 2; g.stroke();
    roundRectPath(g, t.x, t.y, t.w, t.h, 8);
    g.fillStyle = 'rgba(58,16,12,0.94)'; g.fill();
    g.lineWidth = 1.5; g.strokeStyle = C.gold; g.stroke();
    text(g, t.label, t.x + t.w / 2, t.y + 18, 13, C.goldBright, 'center', 800);
    }
    g.restore();
  }

}

export function drawMinimapMeasureAi(h) {
  const { g, state, minimapRect, measureRect, aiPillRect, aiIntent, texts } = h;
  // --- FIX6 PART6 minimap: live stones via minimap-live-stones ---
  if (minimapRect) {
    drawLiveSheetMinimap(g, state, minimapRect);
    const r = minimapRect;
    texts.push(
      { text: 'HOUSE', x: r.x + r.w / 2, y: r.y + 11, size: 8.5, w: 34, align: 'center',
        bbox: { l: r.x + r.w / 2 - 17, t: r.y + 3, r: r.x + r.w / 2 + 17, b: r.y + 12 } },
      { text: 'HACK', x: r.x + r.w / 2, y: r.y + r.h - 4, size: 8.5, w: 28, align: 'center',
        bbox: { l: r.x + r.w / 2 - 14, t: r.y + r.h - 12, r: r.x + r.w / 2 + 14, b: r.y + r.h - 3 } });
  }
  if (measureRect) {
    const cal = drawBrassCaliperMeasureCam(g, state, measureRect);
    // Record caliper texts so container/padding gates see them.
    const r = measureRect;
    texts.push(
      { text: 'MEASURE CAM', x: r.x + 12, y: r.y + 18, size: 15, w: 118, align: 'left',
        bbox: { l: r.x + 12, t: r.y + 7, r: r.x + 130, b: r.y + 22 } },
      { text: cal.label, x: r.x + r.w / 2, y: r.y + r.h - 32, size: 13.5,
        w: Math.min(r.w - 20, String(cal.label).length * 7.4), align: 'center',
        bbox: { l: r.x + 10, t: r.y + r.h - 42, r: r.x + r.w - 10, b: r.y + r.h - 30 } },
      { text: cal.sub, x: r.x + r.w / 2, y: r.y + r.h - 16, size: 12.5,
        w: Math.min(r.w - 20, String(cal.sub).length * 6.8), align: 'center',
        bbox: { l: r.x + 10, t: r.y + r.h - 24, r: r.x + r.w - 10, b: r.y + r.h - 11 } });
  }
  if (aiPillRect && aiIntent) drawAiIntentPill(g, aiIntent, aiPillRect);
}

export function drawAimShopHint(h) {
  const { g, state, opts, C, result, texts, meterRect, wheelRect, abilityRects, aimDetailRect, showShop, shopOptsTotals, isCup, isReplay, isAimDecision, progress, chips, sweepingNow } = h;
  // --- FIX2 F1 aim decision: weight meter + shot wheel ---
  if (meterRect && wheelRect) {
    const record = (entry) => texts.push(entry);
    result.weightMeter = drawWeightMeter(g, state, record);
    result.shotWheel = drawShotWheel(g, state, record);
  }

  // --- FIX2 F2 aim decision: skip ability cards (icon + name) ---
  for (const rect of abilityRects) drawAbilityCard(g, rect, rect.entry, C);

  // --- FIX4 item 1 aim: selected call detail under "% IN HOUSE" ---
  if (aimDetailRect) {
    drawAimCallDetail(g, aimDetailRect.label, aimDetailRect.tagRect, true);
  }

  // --- FIX2 F6 shop panel (cup / live open / match end) ---
  if (showShop) {
    const panel = drawLiXiShopPanel(g, state, shopOpts(state, h.totals, isCup),
      (label, tx, ty, size, color, align, maxW) => text(g, label, tx,
        ty + size * 0.35, size, color, align, 800,
        maxW == null ? Infinity : maxW));
    result.liXiShop = panel.info;
    result.shopButtons = panel.buttons;
  }

  // --- Bottom hint bar: one row (cup roster footer replaces it) ---
  const hy = HUD_LAYOUT.hintBar.y;
  if (!isCup) {
  g.fillStyle = C.lacquerDark;
  g.fillRect(0, hy, 1280, HUD_LAYOUT.hintBar.h);
  g.fillStyle = C.gold;
  g.fillRect(0, hy, 1280, 2);
  if (!isCup) {
    text(g, isHotseat(state)
      ? hotseatHudPrompt(state)
      : isSkinsMode(state) && isAimDecision
        ? `SKIN ×${skinsAtStake(state)} · HOLD throw`
        : isAimDecision
          ? (abilityRects.length ? 'HOLD throw' : 'HOLD throw · 1–8 call')
          : isReplay
            ? 'REPLAY · R exit · CAM 2 HOUSE 0.25\u00d7'
            : 'AIM mouse · THROW hold · CURL A/D · SWEEP Space',
      16, hy + 25, 19, C.ivory, 'left', 700, 470);
    const middle = isAimDecision || isReplay
      ? '' : [progress, chips.join(' · ')].filter(Boolean).join(' · ');
    if (middle) {
      text(g, middle, 500, hy + 25, 17, C.goldBright, 'left', 700, 300);
    }
    const heatRaw = isAimDecision || isReplay ? null : num(state.sweepHeat, 0);
    const heat = heatRaw == null ? 0
      : clamp(heatRaw > 1 ? heatRaw / 100 : heatRaw, 0, 1);
    if (!isAimDecision && !isReplay) text(g, 'SWEEP', 812, hy + 25, 19, C.goldBright, 'left', 800);
    const meterX = 884;
    const meterW = 104;
    if (!isAimDecision && !isReplay) {
      roundRectPath(g, meterX, hy + 10, meterW, 16, 8);
      g.fillStyle = 'rgba(255,248,236,0.18)';
      g.fill();
    }
    if (!isAimDecision && !isReplay && heat > 0) {
      // FIX5 item 5: SWEEP bar glows while sweeping.
      g.save();
      if (sweepingNow) { g.shadowColor = C.goldBright; g.shadowBlur = 14; }
      roundRectPath(g, meterX, hy + 10, Math.max(16, meterW * heat), 16, 8);
      g.fillStyle = heat > 0.75 ? C.hong : C.goldBright;
      g.fill();
      if (sweepingNow) {
        g.lineWidth = 2; g.strokeStyle = '#FFF3C4';
        roundRectPath(g, meterX - 1, hy + 9, meterW + 2, 18, 9);
        g.stroke();
      }
      g.restore();
    }
    if (!isAimDecision && !isReplay) {
      text(g, `${Math.round(heat * 100)}%`, meterX + meterW + 8, hy + 25, 19, C.ivory, 'left', 800);
    }
    const resurfaces = num(
      state.resurfacesLeft != null ? state.resurfacesLeft
        : state.resurfaceCount != null ? state.resurfaceCount : state.resurfaces,
      2,
    );
    const pillW = isReplay ? 200 : 176;
    roundRectPath(g, 1280 - 16 - pillW, hy + 4, pillW, 28, 8);
    g.fillStyle = resurfaces > 0 ? C.goldBright : 'rgba(255,248,236,0.25)';
    g.fill();
    text(g, isReplay ? 'SWEEP SAVE REPLAY'
      : abilityRects.length ? `RESURFACE×${resurfaces}` : `RESURFACE ×${resurfaces}`,
      1280 - 16 - pillW / 2, hy + 24, 18,
      resurfaces > 0 ? '#2B1B12' : C.ivory, 'center', 800, pillW - 16);
  }
  }
}
