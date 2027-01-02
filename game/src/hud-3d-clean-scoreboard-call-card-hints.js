import { drawMomentumBar, ensureMomentum } from './momentum-crowd-roar.js';
import { ICE_REPORT_RECT, drawIceReportChip, iceReportFor } from './ice-report-hall-weather.js';
import { MULTICAM_CHIP_RECT, drawMulticamChip, multicamInfoForState } from './replay.js';
import { simulatePlanOutcomes, simulateLandingForecast } from './landing-forecast-monte-carlo.js';
import { sweepDecisionLabel } from './sweep-decision-split.js';
import { noteBox } from './theme.js';
import { PALETTE, SHEET, TEAMS, otherTeam } from './config.js';
import { BUTTON, measureEndLines, measureHouseStones, setHouseCamPlans } from './camera/house-cam.js';
import { predictShotTrajectory, weightZoneBounds } from './physics-sim.js';
import { SHOP_PANEL_RECT, drawLiXiShopPanel, ensureShop, ensureDaily, ensureSkins, isSkinsMode, skinsAtStake, hotseatHudPrompt, isHotseat } from './li-xi-shop-cosmetics.js';
import { computeAiIntentPreview, drawAiIntentPill } from './khoi-ai-reads-your-habits.js';
import { CLUB_BOARD_RECT } from './ui/club-scoreboard.js';
import { GOLD_SEAM_RULE } from './gold-seam-lanes.js';
import { SHOT_CALL_TYPES } from './called-shot-plan.js';
import { TACTICAL_RAIL_RECT } from './ui/end-plan-ribbon.js';

/** Broadcast scoreboard: layout constants, shared HUD text helpers, */




export const HUD_LAYOUT = Object.freeze({
  frame: Object.freeze({ w: 1280, h: 800 }),
  grid: 8,
  topBar: Object.freeze({ x: 0, y: 0, w: 1280, h: 48 }),
  banner: Object.freeze({ y: 56, h: 36, minW: 400, maxW: 640 }),
  pip: Object.freeze({ x: 1040, y: 96, w: 228, h: 220 }),
  // FIX7 PART3: bottom strip is ONE compact row just above the hint
  // bar (call % + AI intent on cover, replay comparison on replay).
  callCard: Object.freeze({ x: 8, y: 724, w: 1264, h: 36, alpha: 0.75 }),
  legend: Object.freeze({ x: 12, w: 308, wInlays: 700, wReplay: 472, h: 36, hInlays: 36, hReplay: 30, bottomGap: 8, chipGap: 8 }),
  bubble: Object.freeze({ x: 12, y: 64, w: 240, h: 72 }),
  // FIX2 F2/G: two skip ability cards side by side top-left on the
  abilityCards: Object.freeze({ x: 12, y: 56, w: 150, h: 86, gap: 8 }),
  // FIX2 F3/G/H: ICE REPORT chip, max 150x40, icon + temperature +
  iceReport: ICE_REPORT_RECT,
  // FIX4 item 5: momentum is ONLY this 6 px bar inside the top score
  momentumBar: Object.freeze({ x: 408, y: 27, w: 464, h: 6 }),
  // FIX2 F5/G/H: replay multicam is ONLY this one 40 px chip
  multicamChip: MULTICAM_CHIP_RECT,
  hintBar: Object.freeze({ x: 0, y: 764, w: 1280, h: 36 }),
  colors: Object.freeze({
    lacquer: '#7A1712',
    lacquerDark: '#3A100C',
    gold: '#C9A227',
    goldBright: '#F2D16B',
    ivory: '#FFF8EC',
    hong: '#FF6B5E',
    bach: '#3ED6B5',
  }),
  fonts: Object.freeze({ label: 20, title: 19, winPct: 24, top: 22, topSmall: 20 }),
});

export const SANS = 'system-ui, Arial, Helvetica, sans-serif';
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const num = (v, fallback) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
export function roundRectPath(g, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + rr, y);
  g.arcTo(x + w, y, x + w, y + h, rr);
  g.arcTo(x + w, y + h, x, y + h, rr);
  g.arcTo(x, y + h, x, y, rr);
  g.arcTo(x, y, x + w, y, rr);
  g.closePath();
}

export function setFont(g, size, weight = 700) {
  g.font = `${weight} ${size}px ${SANS}`;
}

// Every string drawn by drawHud3D, for the no-truncation / overflow gate.
export let drawnTexts = [];
export function resetDrawnTexts() { drawnTexts = []; return drawnTexts; }
/** Largest size <= size (floor 12) at which the whole string fits maxW. */
export function fitSize(g, s, size, weight, maxW) {
  let fitted = size;
  setFont(g, fitted, weight);
  while (fitted > 12 && g.measureText(s).width > maxW) {
    fitted -= 0.5;
    setFont(g, fitted, weight);
  }
  return fitted;
}

export function text(g, s, x, y, size, color, align = 'left', weight = 700, maxW = Infinity) {
  const str = String(s == null ? '' : s);
  const fitted = maxW === Infinity ? size : fitSize(g, str, size, weight, maxW);
  setFont(g, fitted, weight);
  g.fillStyle = color;
  g.textAlign = align;
  g.textBaseline = 'alphabetic';
  const m = g.measureText(str);
  const w = m.width;
  // Measured glyph bbox (FIX3 text-spacing gate): actualBoundingBox*
  const hasBox = [m.actualBoundingBoxLeft, m.actualBoundingBoxRight,
    m.actualBoundingBoxAscent, m.actualBoundingBoxDescent]
    .every(Number.isFinite);
  const x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  const bbox = hasBox
    ? { l: x - m.actualBoundingBoxLeft, t: y - m.actualBoundingBoxAscent,
        r: x + m.actualBoundingBoxRight, b: y + m.actualBoundingBoxDescent }
    : { l: x0, t: y - fitted * 0.8, r: x0 + w, b: y + fitted * 0.25 };
  drawnTexts.push({ text: str, x, y, size: fitted, w, align, bbox,
    ...(maxW === Infinity ? {} : { maxW }) });
  g.fillText(str, x, y);
  return w;
}

export function rectsOverlap(a, b) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** First candidate rect that clears every avoid rect; else the first candidate. */
export function placeClear(candidates, avoid) {
  for (const cand of candidates) {
    if (!avoid.some((r) => rectsOverlap(cand, r))) return cand;
  }
  return candidates[0];
}

export function clockText(state, opts) {
  const raw = state.shotClock != null ? state.shotClock : opts.shotClock;
  if (typeof raw === 'string' && raw) return raw;
  const secs = Math.max(0, Math.round(num(raw, 73)));
  return `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
}

export function perEndTextOf(state, rows, totals, end) {
  const diff = totals.hong - totals.bach;
  const head = diff === 0 ? `END ${end} \u00b7 TIED ${totals.hong}\u2013${totals.bach}`
    : `END ${end} \u00b7 ${diff > 0 ? 'H\u1ed2NG' : 'B\u1ea0CH'} +${Math.abs(diff)}`;
  const scores = (rows || []).filter(Boolean)
    .map((r) => `${r.hong}\u2013${r.bach}`).join(' ');
  return scores ? `${head} \u00b7 ${scores}` : head;
}

export function drawScoreboard(h) {
  const { g, state, opts, C, hall, totals, end, momentum, momentumInfo, perEndText } = h;
  if (h.isCup) return;
g.fillStyle = C.lacquerDark;
g.fillRect(0, 0, 1280, 48);
g.fillStyle = C.gold;
g.fillRect(0, 46, 1280, 2);

text(g, 'SƠN MÀI CURLING', 16, 19, 19, C.goldBright, 'left', 800, 250);
if (hall.name) {
  const label = hall.name.toUpperCase();
  setFont(g, 16, 800);
  const bw = Math.min(300, g.measureText(label).width + 20);
  roundRectPath(g, 16, 27, bw, 18, 9);
  g.fillStyle = 'rgba(201,162,39,0.22)';
  g.fill();
  g.lineWidth = 1;
  g.strokeStyle = C.gold;
  g.stroke();
  text(g, label, 26, 41, 15, C.goldBright, 'left', 800, bw - 16);
}

const hammerBach = String(state.hammer || 'hong').toLowerCase().startsWith('b');
// Centred bug x 400..880, three stacked rows inside the top bar:
roundRectPath(g, 400, 3, 238, 21, 7);
g.fillStyle = '#C81E3A';
g.fill();
roundRectPath(g, 642, 3, 238, 21, 7);
g.fillStyle = '#0E7C6B';
g.fill();
g.lineWidth = 2;
g.strokeStyle = C.gold;
roundRectPath(g, 400, 3, 480, 43, 8);
g.stroke();
// F7 skins: bug digits are skins won, points move to the right.
const skinsBug = h.skinsBug;
text(g, 'HỒNG HẠC', 416, 22, 23, C.goldBright, 'left', 800, 140);
text(g, String(skinsBug ? skinsBug.hong : totals.hong), 624, 22, 28, '#FFFFFF', 'right', 800);
text(g, String(skinsBug ? skinsBug.bach : totals.bach), 656, 22, 28, '#FFFFFF', 'left', 800);
text(g, 'BẠCH NGỌC', 864, 22, 23, C.goldBright, 'right', 800, 140);
g.beginPath();
g.arc(hammerBach ? 695 : 560, 14, 4, 0, Math.PI * 2);
g.fillStyle = C.goldBright;
g.fill();
g.lineWidth = 1.5;
g.strokeStyle = '#2B1B12';
g.stroke();
roundRectPath(g, 892, 8, 96, 24, 8);
g.fillStyle = 'rgba(201,162,39,0.25)';
g.fill();
g.lineWidth = 1.5;
g.strokeStyle = C.gold;
g.stroke();
text(g, skinsBug ? `SKIN ×${h.skinsStake}` : `END ${end}`, 940, 25, 20, C.goldBright, 'center', 800, 88);

const hammerName = hammerBach ? 'BẠCH' : 'HỒNG';
text(g, `HAMMER: ${hammerName}`, 1264, 21, 23, C.goldBright, 'right', 800);
text(g, skinsBug
  ? `END ${end} · PTS ${totals.hong}–${totals.bach}`
  : `SHOT CLOCK ${clockText(state, opts)}`, 1264, 41, 16, C.goldBright, 'right', 700);
// FIX4 item 5 momentum bar: bright track border and team end caps
if (momentumInfo) {
  const mr = HUD_LAYOUT.momentumBar;
  g.fillStyle = '#C81E3A';
  g.fillRect(mr.x - 3, mr.y, 3, mr.h);
  g.fillStyle = '#0E7C6B';
  g.fillRect(mr.x + mr.w, mr.y, 3, mr.h);
  drawMomentumBar(g, momentum, mr);
  g.lineWidth = 1;
  g.strokeStyle = 'rgba(242,209,107,0.85)';
  g.strokeRect(mr.x - 0.5, mr.y - 0.5, mr.w + 1, mr.h + 1);
}
// FIX4 item 5b per-end score row, centred under the momentum bar.
text(g, perEndText, 640, 45, 14, C.ivory, 'center', 700, 464);
}

/** Call card: the three simulated plans (name, win %, real detail
 * and forecast lines), the rival read and the win-%-by-end graph. */



const PLAN_NAMES = {
  come: 'COME-AROUND', 'come-around': 'COME-AROUND', draw: 'DRAW',
  freeze: 'FREEZE', takeout: 'TAKEOUT', guard: 'GUARD',
  hitroll: 'HIT & ROLL', double: 'DOUBLE', raise: 'RAISE',
};
export function wrapLines(g, s, size, weight, maxW, maxLines = 2) {
  const words = String(s == null ? '' : s).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  setFont(g, size, weight);
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (line && g.measureText(trial).width > maxW && lines.length < maxLines - 1) {
      lines.push(line);
      line = word;
    } else {
      line = trial;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, maxLines);
}

function planDetailOf(plan, id) {
  let detail = plan.summary || plan.detail || plan.line || '';
  if (!detail && plan.stopCm != null) {
    detail = id === 'takeout' || id === 'double'
      ? plan.removes > 0
        ? `removes ${plan.removes} Bạch · ${plan.stopCm} cm`
        : `no removal · ${plan.stopCm} cm`
      : plan.lying > 0
        ? `${plan.stopCm} cm · lying ${plan.lying}`
        : `${plan.stopCm} cm · steal ${plan.stealPct == null ? 0 : plan.stealPct}%`;
  }
  if (!detail && plan.biteCm != null) {
    detail = `bite ${plan.biteCm} cm · steal ${plan.stealPct == null ? 0 : plan.stealPct}%`;
  }
  if (!detail && plan.removes != null) {
    detail = `removes ${plan.removes} Bạch · shot rock`;
  }
  return detail.replace(/ cm from tee/g, ' cm');
}

/** Forecast line under the detail: "90% IN HOUSE · 73% SHOT ROCK". */
function planForecastOf(plan) {
  const fc = plan.forecast && typeof plan.forecast === 'object' ? plan.forecast : null;
  const pct = (v) => (v == null ? null : Math.round(v <= 1 ? v * 100 : v));
  const inHouse = pct(plan.inHousePct != null ? plan.inHousePct
    : fc && fc.inHousePct != null ? fc.inHousePct : null);
  const shotRock = pct(plan.shotRockPct != null ? plan.shotRockPct
    : fc && fc.shotRockPct != null ? fc.shotRockPct : null);
  if (inHouse == null) return '';
  return shotRock == null
    ? `${inHouse}% IN HOUSE`
    : `${inHouse}% IN HOUSE · ${shotRock}% SHOT ROCK`;
}

export function plansOf(state, winPct, shot) {
  const fallback = [
    { id: 'come', name: 'COME-AROUND', win: winPct, summary: 'curl behind cover' },
    { id: 'takeout', name: 'TAKEOUT', win: clamp(winPct - 9, 1, 99), summary: 'remove the shot rock' },
    { id: 'freeze', name: 'FREEZE', win: clamp(winPct - 17, 1, 99), summary: 'sit on the shot rock' },
  ];
  let supplied = Array.isArray(state.planOutcomes) ? state.planOutcomes : [];
  let simulated = false;
  // FIX4 item 1: the replay state carries no planOutcomes, so price
  // the three calls on the real house with the same simulation the
  // cover cards use (cached in the forecast module; replay is frozen,
  // so this never runs per frame on a moving stone). The strip then
  // shows real detail/forecast lines on replay too, not filler.
  if (!supplied.length && (shot === 'replay' || state.phase === 'replay')
    && Array.isArray(state.stones) && state.stones.length) {
    try {
      supplied = simulatePlanOutcomes(state);
      simulated = supplied.length > 0;
    } catch (err) {
      supplied = [];
    }
  }
  const plans = supplied.slice(0, 3).map((plan) => {
    const id = plan.id || plan.callId || '';
    const win = plan.winPct != null ? plan.winPct : plan.win != null ? plan.win : winPct;
    return {
      id,
      name: PLAN_NAMES[id] || String(plan.name || id || 'CALL').toUpperCase(),
      win: clamp(Math.round(num(win, winPct)), 0, 100),
      summary: planDetailOf(plan, id)
        || (fallback.find((f) => f.id === id) || {}).summary || '',
      forecast: planForecastOf(plan),
      stopCm: plan.stopCm == null ? null : plan.stopCm,
      stopX: Number.isFinite(plan.stopX) ? plan.stopX : null,
      stopY: Number.isFinite(plan.stopY) ? plan.stopY : null,
      aimY: Number.isFinite(plan.aimY) ? plan.aimY : null,
      spin: Number.isFinite(plan.spin) ? plan.spin : null,
      selected: !!plan.selected || id === state.callId || id === state.selectedPlanId,
    };
  });
  for (const f of fallback) {
    if (plans.length >= 3) break;
    if (!plans.some((plan) => plan.id === f.id || plan.name === f.name)) {
      plans.push({ ...f, forecast: '', selected: false });
    }
  }
  if (!plans.some((plan) => plan.selected) && plans[0]) plans[0].selected = true;
  plans.simulated = simulated;
  return plans;
}

/**
 * FIX4 item 1 aim detail pill: the selected call's real detail line
 * under the "% IN HOUSE" forecast tag. drawHud3D draws it under
 * opts.forecastTagRect (default: the staged tag geometry); exported
 * so the staging/forecast owner can call it with the tag's real rect
 * if the tag moves beside the oval. `record` optionally receives the
 * drawn-text entry in the HUD text() shape.
 */
export function drawAimCallDetail(g, detail, tagRect, record) {
  if (!g || !detail || !tagRect) return null;
  // Pill hugs the measured detail text (centred under the tag) so it
  // never reaches the far house / counting stones on the aim shot.
  setFont(g, 15, 700);
  const w = Math.min(tagRect.w + 24, Math.ceil(g.measureText(detail).width) + 36);
  const rect = {
    name: 'aim-call-detail',
    x: Math.round(tagRect.x + tagRect.w / 2 - w / 2),
    y: Math.round(tagRect.y + tagRect.h + 4),
    w, h: 28, opaque: 0.94, label: detail,
  };
  roundRectPath(g, rect.x, rect.y, rect.w, rect.h, 8);
  g.fillStyle = 'rgba(58,16,12,0.94)';
  g.fill();
  g.lineWidth = 1.5;
  g.strokeStyle = HUD_LAYOUT.colors.gold;
  g.stroke();
  const cx = rect.x + rect.w / 2;
  const baseline = rect.y + 19;
  if (record) {
    text(g, detail, cx, baseline, 15, HUD_LAYOUT.colors.ivory, 'center', 700, rect.w - 16);
  } else {
    setFont(g, fitSize(g, detail, 15, 700, rect.w - 16), 700);
    g.fillStyle = HUD_LAYOUT.colors.ivory;
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.fillText(detail, cx, baseline);
  }
  return rect;
}

function rivalLineOf(state) {
  if (typeof state.readText === 'string' && state.readText) return state.readText;
  const r = state.rivalRead;
  if (typeof r === 'string' && r) return r;
  if (r && typeof r === 'object') {
    if (r.text || r.line) return r.text || r.line;
    if (r.pct != null || r.dominantTurn || r.turn || r.counterPlan) {
      const pct = Math.round(num(r.pct, 72));
      const turn = r.dominantTurn || r.turn || 'out-turn';
      return `${pct}% ${turn} · ${r.counterPlan || 'guards right lane'}`;
    }
  }
  return '72% out-turn · guards right lane';
}

/** Win % by end E1..E8: supplied series wins; otherwise priced from the running score diff. */
function winSeriesOf(state, rows, winPct) {
  const supplied = state.winByEnd || state.winHistory || state.winPctByEnd;
  if (Array.isArray(supplied) && supplied.length) {
    const values = supplied.slice(0, 8).map((v) => clamp(Math.round(num(
      v && typeof v === 'object' ? (v.winPct != null ? v.winPct : v.win) : v, winPct,
    )), 0, 100));
    while (values.length < 8) values.push(winPct);
    values[7] = winPct;
    return values;
  }
  const currentEnd = clamp(Math.round(num(state.end, (rows ? rows.length : 0) + 1)), 1, 8);
  const values = [];
  let diff = 0;
  for (let end = 1; end <= 8; end++) {
    if (end >= currentEnd || !rows || !rows[end - 1]) {
      values.push(winPct);
    } else {
      diff += rows[end - 1].hong - rows[end - 1].bach;
      values.push(clamp(Math.round(50 + diff * (4 + end * 0.8)), 15, 85));
    }
  }
  return values;
}


export function drawCallStrip(h) {
  const { g, state, C, callRect, plans, winPct, isReplay, decisionLabel } = h;
  if (!callRect) return;
  const { x, y, w, h: hh } = callRect;
  roundRectPath(g, x, y, w, hh, 10);
  g.fillStyle = `rgba(58,16,12,${HUD_LAYOUT.callCard.alpha})`;
  g.fill();
  g.lineWidth = 2;
  g.strokeStyle = C.gold;
  g.stroke();
  const baseline = y + 24;
  // FIX7 PART3 replay: compact actual-vs-unswept comparison with the
  // path legend in the strip (gold swept, slate dashed IF UNSWEPT).
  // No aim calls, no rival read, no win graph during replay.
  if (isReplay) {
    const label = decisionLabel || {};
    const delta = label.delta || '';
    const seg = (sx, dashed, colour, str, maxW) => {
      g.save();
      g.lineCap = 'round';
      g.strokeStyle = colour;
      g.lineWidth = 5;
      g.setLineDash(dashed ? [7, 5] : []);
      g.beginPath(); g.moveTo(sx, y + hh / 2); g.lineTo(sx + 34, y + hh / 2); g.stroke();
      g.restore();
      return text(g, str, sx + 42, baseline, 19, C.ivory, 'left', 800, maxW);
    };
    seg(x + 14, false, '#E39A00',
      `SWEPT \u00b7 ${label.sweep || 'ACTUAL'}`, 300);
    seg(x + 368, true, '#8FA6BC',
      `IF UNSWEPT \u00b7 ${label.noSweep || ''}`, 300);
    if (delta) {
      text(g, delta, x + w - 14, baseline, 18, C.goldBright, 'right', 800, 240);
    }
    return;
  }
  // FIX7 PART3 cover/live: ONE compact row, the key call percentages
  // plus the actual AI next-shot intent (the stored rival call from
  // chooseAiShot when staged, else the live rival read).
  let cx = x + 16;
  plans.forEach((plan, i) => {
    if (i > 0) {
      text(g, '\u00b7', cx, baseline, 20, 'rgba(255,248,236,0.6)', 'left', 800);
      cx += 18;
    }
    const str = `${plan.name} ${plan.win}%`;
    const used = text(g, str, cx, baseline, 20,
      plan.selected ? C.goldBright : C.ivory, 'left', 800, 250);
    if (plan.selected) {
      g.fillStyle = C.goldBright;
      g.fillRect(cx, y + hh - 5, Math.min(used, 250), 3);
    }
    cx += Math.min(used, 250) + 22;
  });
  const rivalName = String(state.rivalName || 'KH\u00d3I').toUpperCase();
  const intent = state.rivalCall
    ? `${rivalName} NEXT: ${String(state.rivalCall).toUpperCase()}`
    : `${rivalName} READS YOU \u00b7 ${rivalLineOf(state)}`;
  text(g, intent, x + w - 16, baseline, 20, C.goldBright, 'right', 800,
    Math.max(180, x + w - 16 - cx - 12));
  void winPct;
}

/** Sweep decision card: the NO SWEEP vs SWEEP HARD! cover card with */



export function decisionRectOf(h) {
  const { state, isCover, isReplay, uiRects } = h;
const decisionLabel = (isCover || isReplay)
  ? sweepDecisionLabel(state.sweepDecision) : null;
let decisionRect = null;
if (decisionLabel && isCover) {
  // FIX7 PART1/3: clearest element after the house, docked just
  // above the one-row bottom strip (y724).
  decisionRect = { name: 'sweep-decision-card', x: 84, y: 636, w: 510, h: 80,
    opaque: 0.94, label: `NO SWEEP UNSWEPT ${decisionLabel.noSweep} SWEEP HARD SWEPT ${decisionLabel.sweep} ${decisionLabel.delta}` };
  uiRects.push(decisionRect);
}
  return { decisionLabel, decisionRect };
}

export function hurryRectOf(h) {
  const { state, opts, isCup, isAimDecision, avoid, uiRects } = h;
const sweepingNow = !isCup && !isAimDecision
  && (state.sweeping || num(state.sweepHeat, 0) > 0.05);
let hurryRect = null;
if (sweepingNow) {
  const a = opts.sweepAnchor || { x: 340, y: 380 };
  const w = 308; const h = 52;
  const cands = [
    { x: 96, y: 496, w, h },
    { x: Math.round(a.x - 64), y: Math.round(a.y + 202), w, h },
    { x: 96, y: 560, w, h },
    { x: Math.round(a.x - 330), y: Math.round(a.y + 150), w, h },
    { x: Math.round(a.x + 40), y: Math.round(a.y + 190), w, h },
    { x: 96, y: 470, w, h },
  ].map((c) => ({ ...c,
    x: clamp(c.x, 84, 1280 - 8 - w), y: clamp(c.y, 60, 724 - 8 - h) }));
  hurryRect = { name: 'sweep-call', ...placeClear(cands,
    avoid.concat(uiRects)), opaque: 0, label: 'HURRY HARD!' };
}

  return { sweepingNow, hurryRect };
}

export function drawSweepDecisionCard(h) {
  const { g, C, decisionRect, decisionLabel, selected } = h;
  if (decisionRect && decisionLabel) {
    const r = decisionRect;
    roundRectPath(g, r.x, r.y, r.w, r.h, 12);
    g.fillStyle = 'rgba(22,16,14,0.94)'; g.fill();
    g.lineWidth = 3; g.strokeStyle = C.goldBright; g.stroke();
    // Legend inside the card: slate dashed = UNSWEPT (left),
    g.lineCap = 'round';
    g.strokeStyle = '#8FA6BC'; g.lineWidth = 4; g.setLineDash([7, 5]);
    g.beginPath(); g.moveTo(r.x + 16, r.y + 18); g.lineTo(r.x + 52, r.y + 18); g.stroke();
    g.setLineDash([]);
    text(g, 'UNSWEPT', r.x + 60, r.y + 24, 16, '#9FB4C7', 'left', 800);
    text(g, 'NO SWEEP', r.x + 152, r.y + 24, 16, '#9FB4C7', 'left', 800);
    text(g, decisionLabel.noSweep, r.x + 16, r.y + 52, 19, C.ivory, 'left', 800, 216);
    text(g, '\u2192', r.x + r.w / 2, r.y + 46, 26, C.goldBright, 'center', 900);
    g.strokeStyle = '#E39A00'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(r.x + 272, r.y + 18); g.lineTo(r.x + 308, r.y + 18); g.stroke();
    text(g, 'SWEPT', r.x + 316, r.y + 24, 16, C.goldBright, 'left', 800);
    text(g, 'SWEEP HARD!', r.x + 384, r.y + 24, 16, C.goldBright, 'left', 800);
    text(g, decisionLabel.sweep, r.x + 272, r.y + 52, 19, C.ivory, 'left', 800, 216);
    const pct = selected && selected.forecast && selected.forecast.inHousePct != null
      ? ` \u00b7 ${Math.round(selected.forecast.inHousePct)}% in house` : '';
    text(g, decisionLabel.delta + pct, r.x + 16, r.y + 72, 14, C.goldBright, 'left', 700, r.w - 32);
  }

}

export function drawHurryCall(h) {
  const { g, opts, C, hurryRect, isCover } = h;
  if (hurryRect) {
    const anchors = Array.isArray(opts.sweepStreakAnchors)
      && opts.sweepStreakAnchors.length
      ? opts.sweepStreakAnchors
      : [{ x: hurryRect.x + 60, y: hurryRect.y - 30 },
         { x: hurryRect.x + 150, y: hurryRect.y - 18 }];
    g.lineCap = 'round';
    // FIX7 PART1: no white shine streaks on the cover ice.
    (isCover ? [] : anchors).slice(0, 4).forEach((p, ai) => {
      for (let i = 0; i < 5; i++) {
        const sx = p.x - 34 + i * 16 + (ai % 2) * 6;
        const sy = p.y + ((i * 7 + ai * 11) % 17) - 8;
        g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + 26, sy - 7);
        g.strokeStyle = i % 2 ? 'rgba(242,209,107,0.85)'
          : 'rgba(255,255,255,0.9)';
        g.lineWidth = 3; g.stroke();
      }
    });
    const cx = hurryRect.x + hurryRect.w / 2;
    const baseline = hurryRect.y + 42;
    setFont(g, 44, 900);
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.lineJoin = 'round';
    g.lineWidth = 9; g.strokeStyle = '#2B1B12';
    g.strokeText('HURRY HARD!', cx, baseline);
    g.fillStyle = C.goldBright;
    g.fillText('HURRY HARD!', cx, baseline);
    h.texts.push({ text: 'HURRY HARD!', x: cx, y: baseline, size: 44,
      w: g.measureText('HURRY HARD!').width, align: 'center',
      bbox: { l: hurryRect.x, t: hurryRect.y,
        r: hurryRect.x + hurryRect.w, b: hurryRect.y + hurryRect.h } });
  }

}

/** Skip ability cards on the aim decision: one once-per-match card
 * per skip, drawn as pictogram + name. */



// FIX2 F2 skip abilities: one once-per-match ability per skip. The
// coordinator owns the state (state.abilities = { hong: {...},
// bach: {...} } with skipId/name/icon/color/used/armed); name, icon
// and colour resolve from skipId here when the state omits them, so
// a bare { skipId, used, armed } entry still draws a full card.
// Icons are drawn pictograms (no paragraph text, no extra HUD words).
const ABILITY_DEFS = {
  mai: { name: 'Lotus Draw', icon: 'lotus', color: '#F27DA9' },
  khoi: { name: 'Smoke Freeze', icon: 'smoke', color: '#9FB3C8' },
  lan: { name: 'Jade Raise', icon: 'jade', color: '#2EE6A8' },
  binh: { name: 'River Takeout', icon: 'river', color: '#38B6FF' },
  tung: { name: 'Pine Guard', icon: 'pine', color: '#3ECF6E' },
  ngoc: { name: 'Pearl Tick', icon: 'pearl', color: '#F2C6E8' },
  hung: { name: 'Drum Double', icon: 'drum', color: '#FF8A3D' },
  son: { name: 'Lacquer Corner', icon: 'lacquer', color: '#FFC93D' },
};
const ABILITY_ICON_WORDS = [
  ['lotus', 'lotus'], ['smoke', 'smoke'], ['freeze', 'smoke'],
  ['jade', 'jade'], ['raise', 'jade'], ['river', 'river'],
  ['takeout', 'river'], ['pine', 'pine'], ['guard', 'pine'],
  ['pearl', 'pearl'], ['tick', 'pearl'], ['drum', 'drum'],
  ['double', 'drum'], ['lacquer', 'lacquer'], ['corner', 'lacquer'],
];
const ABILITY_ICON_GLYPHS = {
  '\u{1FAB7}': 'lotus', '\u{1F338}': 'lotus', '\u{1F32B}': 'smoke',
  '\u{1F4A8}': 'smoke', '\u{1F49A}': 'jade', '\u{1F7E2}': 'jade',
  '\u{1F30A}': 'river', '\u{1F4A7}': 'river', '\u{1F332}': 'pine',
  '\u{1F384}': 'pine', '\u{1F9AA}': 'pearl', '\u26AA': 'pearl',
  '\u{1F941}': 'drum', '\u{1F3EE}': 'lacquer', '\u{1F536}': 'lacquer',
};

function abilityColorOf(raw, fallback) {
  const c = typeof raw === 'string' ? raw.trim() : '';
  return /^(#[0-9a-f]{3,8}|rgba?\(|hsla?\()/i.test(c) ? c : fallback;
}

/** Pictogram kind for an icon field (keyword, glyph or skip default). */
function abilityIconOf(icon, def) {
  if (typeof icon === 'string' && icon.trim()) {
    const raw = icon.trim();
    if (ABILITY_ICON_GLYPHS[raw]) return { kind: ABILITY_ICON_GLYPHS[raw] };
    const low = raw.toLowerCase();
    for (const [word, kind] of ABILITY_ICON_WORDS) {
      if (low.includes(word)) return { kind };
    }
    // Unknown short glyph (emoji/symbol): draw it as supplied.
    if (!/[a-z0-9]/i.test(raw) && raw.length <= 4) return { glyph: raw };
  }
  return { kind: def ? def.icon : 'star' };
}

/**
 * Normalised ability entries [{team, skipId, name, icon, color,
 * used, armed}] from state.abilities, Hong then Bach. Only teams
 * the state actually supplies produce a card: no state, no cards
 * (the renderer never fakes an ability the game did not set).
 */
export function abilitiesOf(state) {
  const raw = state && state.abilities;
  if (!raw || typeof raw !== 'object') return [];
  const out = [];
  for (const team of ['hong', 'bach']) {
    const entry = raw[team];
    if (!entry || typeof entry !== 'object') continue;
    const skipId = String(entry.skipId || entry.skip || entry.id || '')
      .toLowerCase().replace(/[^a-z]/g, '');
    const def = ABILITY_DEFS[skipId] || null;
    const name = String(entry.name || entry.abilityName
      || (def && def.name) || skipId || 'Ability');
    out.push({
      team,
      skipId: skipId || null,
      name,
      icon: abilityIconOf(entry.icon, def),
      color: abilityColorOf(entry.color || entry.colour,
        def ? def.color : (team === 'bach' ? '#3ED6B5' : '#FF6B5E')),
      used: !!entry.used,
      armed: !entry.used && !!(entry.armed || entry.active),
    });
  }
  return out;
}

/** One ability pictogram centred at (cx, cy) inside radius r. */
function drawAbilityIcon(g, icon, cx, cy, r, color, ivory) {
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = ivory;
  g.fillStyle = color;
  g.lineWidth = 3;
  const kind = icon && icon.kind;
  if (icon && icon.glyph) {
    text(g, icon.glyph, cx, cy + r * 0.42, Math.round(r * 1.25), ivory, 'center', 700);
  } else if (kind === 'lotus') {
    for (const rot of [-0.75, 0, 0.75]) {
      g.save();
      g.translate(cx, cy + r * 0.45);
      g.rotate(rot);
      g.beginPath();
      g.ellipse(0, -r * 0.42, r * 0.30, r * 0.55, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.restore();
    }
    g.beginPath();
    g.arc(cx, cy + r * 0.30, r * 0.72, Math.PI * 0.15, Math.PI * 0.85);
    g.stroke();
  } else if (kind === 'smoke') {
    for (const [dx, dy, rr] of [[-0.38, 0.28, 0.42], [0.05, -0.05, 0.52], [0.45, 0.30, 0.38]]) {
      g.beginPath();
      g.arc(cx + dx * r, cy + dy * r, rr * r, 0, Math.PI * 2);
      g.globalAlpha = 0.55;
      g.fill();
      g.globalAlpha = 1;
      g.stroke();
    }
  } else if (kind === 'jade') {
    g.beginPath();
    g.moveTo(cx, cy - r * 0.85);
    g.lineTo(cx + r * 0.62, cy);
    g.lineTo(cx, cy + r * 0.85);
    g.lineTo(cx - r * 0.62, cy);
    g.closePath();
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(cx - r * 0.62, cy);
    g.lineTo(cx + r * 0.62, cy);
    g.moveTo(cx, cy - r * 0.85);
    g.lineTo(cx, cy + r * 0.85);
    g.lineWidth = 2;
    g.stroke();
  } else if (kind === 'river') {
    for (const dy of [-0.45, 0, 0.45]) {
      g.beginPath();
      for (let i = 0; i <= 16; i++) {
        const px = cx - r * 0.85 + (i / 16) * r * 1.7;
        const py = cy + dy * r + Math.sin(i * 1.15) * r * 0.16;
        if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
      }
      g.stroke();
    }
  } else if (kind === 'pine') {
    for (const [dy, half] of [[-0.55, 0.42], [0.05, 0.62]]) {
      g.beginPath();
      g.moveTo(cx, cy + (dy - 0.35) * r);
      g.lineTo(cx + half * r, cy + (dy + 0.42) * r);
      g.lineTo(cx - half * r, cy + (dy + 0.42) * r);
      g.closePath();
      g.fill();
      g.stroke();
    }
    g.beginPath();
    g.moveTo(cx, cy + r * 0.47);
    g.lineTo(cx, cy + r * 0.88);
    g.lineWidth = 4;
    g.stroke();
  } else if (kind === 'pearl') {
    g.beginPath();
    g.arc(cx, cy - r * 0.12, r * 0.52, 0, Math.PI * 2);
    g.fillStyle = ivory;
    g.fill();
    g.strokeStyle = color;
    g.stroke();
    g.beginPath();
    g.arc(cx - r * 0.18, cy - r * 0.30, r * 0.13, 0, Math.PI * 2);
    g.fillStyle = color;
    g.fill();
    g.beginPath();
    g.arc(cx, cy + r * 0.18, r * 0.78, Math.PI * 0.12, Math.PI * 0.88);
    g.strokeStyle = ivory;
    g.stroke();
  } else if (kind === 'drum') {
    g.beginPath();
    g.ellipse(cx, cy - r * 0.42, r * 0.72, r * 0.30, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(cx - r * 0.72, cy - r * 0.42);
    g.lineTo(cx - r * 0.52, cy + r * 0.62);
    g.lineTo(cx + r * 0.52, cy + r * 0.62);
    g.lineTo(cx + r * 0.72, cy - r * 0.42);
    g.stroke();
    g.beginPath();
    g.moveTo(cx - r * 0.62, cy + r * 0.10);
    g.lineTo(cx, cy - r * 0.18);
    g.lineTo(cx + r * 0.62, cy + r * 0.10);
    g.lineWidth = 2;
    g.stroke();
  } else if (kind === 'lacquer') {
    g.save();
    g.translate(cx, cy);
    g.rotate(Math.PI / 4);
    g.strokeRect(-r * 0.55, -r * 0.55, r * 1.1, r * 1.1);
    g.restore();
    g.beginPath();
    g.moveTo(cx - r * 0.42, cy + r * 0.42);
    g.lineTo(cx - r * 0.42, cy - r * 0.42);
    g.lineTo(cx + r * 0.42, cy - r * 0.42);
    g.lineWidth = 4;
    g.strokeStyle = color;
    g.stroke();
  } else {
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 ? r * 0.42 : r * 0.85;
      const px = cx + Math.cos(a) * rr;
      const py = cy + Math.sin(a) * rr;
      if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
    }
    g.closePath();
    g.fill();
    g.stroke();
  }
  g.restore();
}

/**
 * One ability card: team colour bar, icon disc, ability name only
 * (two stacked words, no paragraph). Used = dimmed + USED stamp;
 * armed = glowing ability-colour border; unused = plain gold border.
 */
export function drawAbilityCard(g, rect, entry, C) {
  const { x, y, w, h } = rect;
  g.save();
  if (entry.armed) {
    g.shadowColor = entry.color;
    g.shadowBlur = 18;
  }
  roundRectPath(g, x + 2, y + 2, w - 4, h - 4, 10);
  g.fillStyle = 'rgba(58,16,12,0.94)';
  g.fill();
  g.shadowBlur = 0;
  g.lineWidth = entry.armed ? 4 : 2;
  g.strokeStyle = entry.used ? 'rgba(255,248,236,0.35)'
    : entry.armed ? entry.color : C.gold;
  g.stroke();
  if (entry.armed) {
    roundRectPath(g, x + 6, y + 6, w - 12, h - 12, 8);
    g.lineWidth = 1.5;
    g.strokeStyle = 'rgba(255,248,236,0.85)';
    g.stroke();
  }
  // Team bar (Hong left card / Bach right card, score-bug colours).
  g.fillStyle = entry.team === 'bach' ? C.bach : C.hong;
  g.fillRect(x + 2, y + 12, 6, h - 24);
  // Icon disc.
  const cx = x + 36;
  const cy = y + 40;
  g.beginPath();
  g.arc(cx, cy, 21, 0, Math.PI * 2);
  g.fillStyle = 'rgba(20,10,8,0.85)';
  g.fill();
  g.lineWidth = entry.armed ? 3.5 : 2.5;
  g.strokeStyle = entry.color;
  g.stroke();
  drawAbilityIcon(g, entry.icon, cx, cy, 15, entry.color, C.ivory);
  // Name only, one word per line.
  const words = entry.name.toUpperCase().split(/\s+/).filter(Boolean);
  const lines = words.length > 1
    ? [words[0], words.slice(1).join(' ')] : words;
  lines.forEach((line, i) => {
    text(g, line, x + 64, y + (lines.length > 1 ? 36 + i * 24 : 48),
      20, entry.armed ? C.goldBright : C.ivory, 'left', 800, w - 72);
  });
  if (entry.used) {
    roundRectPath(g, x + 2, y + 2, w - 4, h - 4, 10);
    g.fillStyle = 'rgba(18,14,12,0.48)';
    g.fill();
    const pillW = 54;
    roundRectPath(g, x + w - pillW - 8, y + h - 26, pillW, 19, 6);
    g.fillStyle = 'rgba(255,248,236,0.92)';
    g.fill();
    text(g, 'USED', x + w - pillW / 2 - 8, y + h - 12, 14,
      '#3A100C', 'center', 800);
  }
  g.restore();
}


export function abilityRectsOf(h) {
  const { state, isAimDecision, isCup, uiRects } = h;
const abilityRects = [];
if (isAimDecision && !isCup) {
  const A = HUD_LAYOUT.abilityCards;
  abilitiesOf(state).forEach((entry, i) => {
    const rect = {
      name: `ability-card-${entry.team}`,
      kind: 'ability-card',
      team: entry.team,
      skipId: entry.skipId,
      label: entry.name,
      used: entry.used,
      armed: entry.armed,
      color: entry.color,
      x: A.x + i * (A.w + A.gap), y: A.y, w: A.w, h: A.h,
      opaque: 0.94,
      entry,
    };
    abilityRects.push(rect);
    uiRects.push(rect);
    noteBox('main', { ...rect });
  });
}

  return abilityRects;
}

/** FIX6 PART4: live full-sheet minimap. Every dot is a real stone from
 * state.stones at its true normalized (x,y): sheet x (hack->back
 * board) maps bottom->top, lateral y maps across the strip. Hoglines,
 * FGZ shading, house rings and remembered lacquer lanes are drawn
 * from SHEET geometry and state.lanes; no static/fake dots. */


/** Far-left strip of the 1280x800 frame (PART6 layout). */
export const MINIMAP_RECT = Object.freeze({ x: 12, y: 62, w: 58, h: 260 });

const TEAM_COLOUR = { hong: PALETTE.cinnabar, bach: PALETTE.jade };

/** Project sheet metres to minimap pixels inside rect. */
export function minimapProject(x, y, rect = MINIMAP_RECT) {
  const top = rect.y + 16, bottom = rect.y + rect.h - 16;
  const span = SHEET.backBoard - SHEET.hackX;
  return {
    x: rect.x + rect.w / 2 + (y / SHEET.halfWidth) * (rect.w / 2 - 5),
    y: bottom - ((x - SHEET.hackX) / span) * (bottom - top),
  };
}

/* Paint; returns {drawn,stones:[{id,team,px,py,moving}]} for checks. */
export function drawLiveSheetMinimap(g, state, rect = MINIMAP_RECT) {
  if (!g || !rect) return { drawn: 0, stones: [] };
  const { x, y, w, h } = rect;
  const pxPerM_Y = (h - 32) / (SHEET.backBoard - SHEET.hackX);
  const pxPerM_X = (w - 10) / (2 * SHEET.halfWidth);
  g.save();
  g.beginPath();
  g.moveTo(x + 8, y);
  g.arcTo(x + w, y, x + w, y + h, 8);
  g.arcTo(x + w, y + h, x, y + h, 8);
  g.arcTo(x, y + h, x, y, 8);
  g.arcTo(x, y, x + w, y, 8);
  g.closePath();
  g.fillStyle = 'rgba(22,16,14,0.88)';
  g.fill();
  g.strokeStyle = 'rgba(201,151,63,0.75)';
  g.lineWidth = 1.2;
  g.stroke();
  g.clip();

  // Ice strip between the side lines.
  const iceL = minimapProject(SHEET.hackX, -SHEET.sideLine, rect).x;
  const iceR = minimapProject(SHEET.hackX, SHEET.sideLine, rect).x;
  g.fillStyle = PALETTE.ice;
  g.fillRect(iceL, y + 14, iceR - iceL, h - 28);

  // Free Guard Zone shading: far hogline to tee, house excluded below.
  const hogY = minimapProject(SHEET.hogX, 0, rect).y;
  const teeY = minimapProject(SHEET.teeX, 0, rect).y;
  g.fillStyle = 'rgba(31,95,191,0.16)';
  g.fillRect(iceL, teeY, iceR - iceL, hogY - teeY);

  // House rings as true ellipses under the anisotropic map.
  const tee = minimapProject(SHEET.teeX, 0, rect);
  const rings = [
    [SHEET.houseR, PALETTE.houseBlue], [SHEET.ring8, PALETTE.houseWhite],
    [SHEET.ring4, PALETTE.houseRed], [SHEET.buttonR, PALETTE.houseWhite],
  ];
  for (const [r, colour] of rings) {
    g.beginPath();
    g.ellipse(tee.x, tee.y, r * pxPerM_X, r * pxPerM_Y, 0, 0, Math.PI * 2);
    g.fillStyle = colour;
    g.fill();
  }

  // Centre line, hoglines (near + far), back line.
  g.strokeStyle = 'rgba(15,47,102,0.35)';
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(x + w / 2, y + 14);
  g.lineTo(x + w / 2, y + h - 14);
  g.stroke();
  g.strokeStyle = PALETTE.houseRed;
  g.lineWidth = 1.6;
  for (const lineX of [SHEET.nearHogX, SHEET.hogX, SHEET.backX]) {
    const ly = minimapProject(lineX, 0, rect).y;
    g.beginPath();
    g.moveTo(iceL, ly);
    g.lineTo(iceR, ly);
    g.stroke();
  }

  // Remembered lacquer lanes: real polylines, alpha from strength.
  for (const lane of (state && state.lanes) || []) {
    if (!lane || !Array.isArray(lane.points) || lane.points.length < 2) continue;
    const strength = Math.max(0, Math.min(1, lane.strength ?? lane.heat ?? 0.5));
    g.beginPath();
    lane.points.forEach((p, i) => {
      const q = minimapProject(p.x, p.y, rect);
      if (i === 0) g.moveTo(q.x, q.y); else g.lineTo(q.x, q.y);
    });
    g.strokeStyle = lane.team === 'bach'
      ? `rgba(31,168,139,${0.18 + strength * 0.4})`
      : `rgba(201,151,63,${0.18 + strength * 0.4})`;
    g.lineWidth = 1.6;
    g.stroke();
  }

  // Every live stone at its true position; moving stone gets a halo
  // pulsed by the real match clock.
  const clock = state && Number.isFinite(state.clock) ? state.clock : 0;
  const drawn = [];
  for (const s of (state && state.stones) || []) {
    if (!s || s.alive === false || !Number.isFinite(s.x) || !Number.isFinite(s.y)) continue;
    const p = minimapProject(s.x, s.y, rect);
    const rPx = Math.max(3, (s.r > 0 ? s.r : SHEET.stoneR) * pxPerM_X * 0.72);
    if (s.moving) {
      const pulse = 1 + 0.35 * (0.5 + 0.5 * Math.sin(clock * 7));
      g.beginPath();
      g.arc(p.x, p.y, rPx * 1.9 * pulse, 0, Math.PI * 2);
      g.strokeStyle = 'rgba(242,209,107,0.95)';
      g.lineWidth = 1.8;
      g.stroke();
    }
    g.beginPath();
    g.arc(p.x, p.y, rPx, 0, Math.PI * 2);
    g.fillStyle = TEAM_COLOUR[s.team] || '#5A646E';
    g.fill();
    g.strokeStyle = '#FFFFFF';
    g.lineWidth = 1.2;
    g.stroke();
    drawn.push({ id: s.id, team: s.team, px: p.x, py: p.y, moving: !!s.moving });
  }

  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = 'bold 8.5px system-ui, sans-serif';
  g.fillStyle = '#F2D16B';
  g.fillText('HOUSE', x + w / 2, y + 7.5);
  g.fillText('HACK', x + w / 2, y + h - 7.5);
  g.restore();
  return { drawn: drawn.length, stones: drawn };
}

/* FIX6 PART4: brass vernier caliper MEASURE CAM. Arms pivot from the
 * button pin to the inner rim of the measured pair; distances are the
 * real house-cam measure hypot(x-teeX,y)-stoneR,shown to 0.1 cm. */




/* FIX7 PART3: 190x190, clear of House Cam above and strip below. */
export const MEASURE_CAM_RECT = Object.freeze({ x: 1078,y: 518,w: 190,h: 190 });

const TEAM_COLOUR_aliper_measure_cam = { hong: PALETTE.cinnabar,bach: PALETTE.jade };
const BRASS = '#C9973F';
const BRASS_HI = '#F2D16B';

export function caliperMeasure(state) {
  const ranked = measureHouseStones(state && state.stones);
  // Pair: shot rock vs tight opposing stone,else two closest.
  const first = ranked[0];
  const opp = first && ranked.find((e) => e.inHouse && e.team !== first.team);
  const chosen = opp && Math.abs(opp.distM - first.distM) * 100 <= 15
    ? [first,opp] : ranked.slice(0,2);
  const pair = chosen.map((e) => ({
    ...e,
    cmExact: (e.distM - (e.stone.r > 0 ? e.stone.r : SHEET.stoneR)) * 100,
  }));
  const deltaCm = pair.length === 2 ? Math.abs(pair[1].cmExact - pair[0].cmExact) : null;
  return { pair,ranked,deltaCm };
}

/* M key,replay,or tight opposing measure <=15 cm. */
export function shouldShowMeasureCam(state) {
  if (!state) return false;
  if (state.measure || state.phase === 'replay' || state.shotName === 'replay') return true;
  const { ranked } = caliperMeasure(state);
  const first = ranked.find((e) => e.inHouse);
  if (!first) return false;
  const opp = ranked.find((e) => e.inHouse && e.team !== first.team);
  return !!opp && Math.abs(opp.distM - first.distM) * 100 <= 15;
}

function rr(g,x,y,w,h,r){g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath();}

function fitText(g,text,size,maxW){let s=size;g.font=`bold ${s}px system-ui,sans-serif`;while(s>9&&g.measureText(text).width>maxW){s-=0.5;g.font=`bold ${s}px system-ui,sans-serif`;}}

const fmt = (cm) => `${cm.toFixed(1)} cm`;
const teamShort = (t) => (TEAMS[t] ? TEAMS[t].short : String(t || '').toUpperCase());

/* Paint inset; returns {drawn,label,sub,deltaCm}. */
export function drawBrassCaliperMeasureCam(g,state,rect = MEASURE_CAM_RECT) {
  if (!g || !rect) return { drawn: false,label: '',deltaCm: null };
  const { pair,ranked,deltaCm } = caliperMeasure(state);
  const { x,y,w,h } = rect;
  g.save();
  rr(g,x,y,w,h,14);
  g.fillStyle = 'rgba(22,16,14,0.90)';
  g.fill();
  g.strokeStyle = BRASS;
  g.lineWidth = 1.6;
  g.stroke();

  g.textAlign = 'left';
  g.textBaseline = 'middle';
  fitText(g,'MEASURE CAM',15,w - 52);
  g.fillStyle = BRASS_HI;
  g.fillText('MEASURE CAM',x + 12,y + 18);
  g.textAlign = 'right';
  g.font = 'bold 11px system-ui,sans-serif';
  g.fillStyle = 'rgba(244,233,216,0.75)';
  g.fillText('M',x + w - 12,y + 18);

  const cx = x + w / 2;
  const cy = y + 28 + (h - 68) / 2;
  const viewRpx = Math.min(w,h - 68) / 2 - 2;
  const far = pair.length ? pair[pair.length - 1].distM + SHEET.stoneR : SHEET.ring4;
  const viewRm = Math.max(0.55,Math.min(SHEET.houseR + 0.25,far + 0.03));
  const scale = viewRpx / viewRm;
  const px = (sx,sy) => ({ x: cx + (sy - BUTTON.y) * scale,y: cy - (sx - BUTTON.x) * scale });

  g.save();
  g.beginPath();
  g.arc(cx,cy,viewRpx,0,Math.PI * 2);
  g.clip();
  g.fillStyle = PALETTE.ice;
  g.fillRect(cx - viewRpx,cy - viewRpx,viewRpx * 2,viewRpx * 2);
  const rings = [
    [SHEET.houseR,PALETTE.houseBlue],[SHEET.ring8,PALETTE.houseWhite],
    [SHEET.ring4,PALETTE.houseRed],[SHEET.buttonR,PALETTE.houseWhite],
  ];
  for (const [r,colour] of rings) {
    if (r > viewRm + 0.05) continue;
    g.beginPath();
    g.arc(cx,cy,r * scale,0,Math.PI * 2);
    g.fillStyle = colour;
    g.fill();
  }
  for (const e of ranked.slice(2)) {
    if (!e.inHouse) continue;
    const p = px(e.x,e.y);
    g.beginPath();
    g.arc(p.x,p.y,SHEET.stoneR * scale,0,Math.PI * 2);
    g.fillStyle = 'rgba(90,100,112,0.45)';
    g.fill();
  }
  if (pair.length === 2) {
    const a = pair.map((e) => Math.atan2(-(e.x - BUTTON.x),e.y - BUTTON.y));
    g.beginPath();
    g.arc(cx,cy,viewRpx * 0.86,a[0],a[1],false);
    g.strokeStyle = 'rgba(201,151,63,0.55)';
    g.lineWidth = 1.4;
    g.setLineDash([4,3]);
    g.stroke();
    g.setLineDash([]);
  }
  pair.forEach((e,i) => {
    const p = px(e.x,e.y);
    const rPx = (e.stone.r > 0 ? e.stone.r : SHEET.stoneR) * scale;
    g.beginPath();
    g.arc(p.x,p.y,rPx,0,Math.PI * 2);
    g.fillStyle = '#5A646E';
    g.fill();
    g.strokeStyle = BRASS_HI;
    g.lineWidth = 2;
    g.stroke();
    g.beginPath();
    g.arc(p.x,p.y,rPx * 0.58,0,Math.PI * 2);
    g.fillStyle = TEAM_COLOUR_aliper_measure_cam[e.team] || '#888';
    g.fill();
    g.font = `bold ${Math.max(10,rPx * 0.62)}px system-ui,sans-serif`;
    g.textAlign = 'center';
    g.fillStyle = '#FFFFFF';
    g.fillText(`#${e.rank}`,p.x,p.y + 0.5);
  });
  for (const e of pair) {
    const rimM = Math.max(0,e.distM - (e.stone.r > 0 ? e.stone.r : SHEET.stoneR));
    const ux = e.distM > 1e-6 ? (e.y - BUTTON.y) / e.distM : 0;
    const uy = e.distM > 1e-6 ? -(e.x - BUTTON.x) / e.distM : -1;
    const tip = { x: cx + ux * rimM * scale,y: cy + uy * rimM * scale };
    const grad = g.createLinearGradient(cx,cy,tip.x,tip.y);
    grad.addColorStop(0,BRASS);
    grad.addColorStop(1,BRASS_HI);
    g.strokeStyle = grad;
    g.lineWidth = 5.5;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(cx,cy);
    g.lineTo(tip.x,tip.y);
    g.stroke();
    g.strokeStyle = 'rgba(60,38,8,0.85)';
    for (let cm = 5; cm < rimM * 100; cm += 5) {
      const t = (cm / 100) * scale;
      const len = cm % 10 === 0 ? 5.5 : 3.5;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(cx + ux * t - uy * len,cy + uy * t + ux * len);
      g.lineTo(cx + ux * t + uy * len,cy + uy * t - ux * len);
      g.stroke();
    }
    g.strokeStyle = BRASS_HI;
    g.lineWidth = 2.4;
    g.beginPath();
    g.arc(tip.x,tip.y,4.2,0,Math.PI * 2);
    g.stroke();
  }
  g.beginPath();
  g.arc(cx,cy,6,0,Math.PI * 2);
  g.fillStyle = BRASS;
  g.fill();
  g.strokeStyle = '#5C3D08';
  g.lineWidth = 1.4;
  g.stroke();
  g.beginPath();
  g.moveTo(cx - 4,cy);
  g.lineTo(cx + 4,cy);
  g.stroke();
  g.restore();

  g.beginPath();
  g.arc(cx,cy,viewRpx,0,Math.PI * 2);
  g.strokeStyle = 'rgba(201,151,63,0.8)';
  g.lineWidth = 1.4;
  g.stroke();

  let label = 'NO MEASURE';
  let sub = 'house empty';
  if (pair.length === 1) {
    label = `#1 ${teamShort(pair[0].team)} ${fmt(pair[0].cmExact)}`;
    sub = `${teamShort(pair[0].team)} LIES 1`;
  } else if (pair.length === 2) {
    label = `#${pair[0].rank} ${teamShort(pair[0].team)} ${fmt(pair[0].cmExact)} · #${pair[1].rank} ${teamShort(pair[1].team)} ${fmt(pair[1].cmExact)}`;
    sub = `Δ ${deltaCm.toFixed(1)} cm · ${teamShort(pair[0].team)} LIES 1`;
  }
  // FIX7 PART3: every text fits with >=10px padding on all sides.
  g.textAlign = 'center';
  fitText(g,label,13.5,w - 20);
  g.fillStyle = PALETTE.ivory;
  g.fillText(label,cx,y + h - 32);
  fitText(g,sub,12.5,w - 20);
  g.fillStyle = BRASS_HI;
  g.fillText(sub,cx,y + h - 16);
  g.restore();
  return { drawn: true,label,sub,deltaCm };
}

/** Vertical weight meter: GUARD / DRAW / TAKEOUT / PEEL zones with a
 * moving needle while the throw is held, plus the same three zones as
 * glowing bands on the ice (guard blue, draw gold, takeout red) so the
 * needle, the band under it and the predicted stop all agree.
 *
 * Zone cuts come from the real physics (weightZoneBounds on the active
 * ice: draw starts at the 12-ft front, takeout passes the back line);
 * peel is the top slice of takeout weight. The meter face gives every
 * zone an equal band so DRAW — a narrow weight window — stays readable
 * and its label fits; the needle therefore crosses the draw band fast,
 * which is exactly the timing skill the hold mechanic asks for.
 */




export const WEIGHT_METER_RECT = Object.freeze({ x: 12, y: 150, w: 56, h: 360 });
export const WEIGHT_MIN = 0.06;
export const WEIGHT_MAX = 0.98;
export const NEEDLE_SPEED = 0.32; // weight units per second while held

const clamp_draw_takeout_zones = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const num_draw_takeout_zones = (v, fallback) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

/** The four zones in power order (bottom of the meter to the top). */
export function weightZones(state) {
  // F3: zones price the state's hall ice (drift + late-end included);
  // no state = the active hall the match loop last set.
  const bounds = state && (state.hallId || state.hall || state.end)
    ? weightZoneBounds(state.hallId || state.hall, state.end, state.stonesThrown)
    : weightZoneBounds();
  const draw = clamp_draw_takeout_zones(bounds.draw, WEIGHT_MIN + 0.05, 0.6);
  const take = clamp_draw_takeout_zones(bounds.take, draw + 0.03, 0.8);
  const peel = clamp_draw_takeout_zones(Math.max(take + 0.2, 0.85), take + 0.08, WEIGHT_MAX - 0.04);
  return [
    { id: 'guard', label: 'GUARD', lo: WEIGHT_MIN, hi: draw, color: '#2E7FE8', glow: '#7FC0FF' },
    { id: 'draw', label: 'DRAW', lo: draw, hi: take, color: '#E8A812', glow: '#FFD95E' },
    { id: 'takeout', label: 'TAKEOUT', lo: take, hi: peel, color: '#D7263D', glow: '#FF7A6B' },
    { id: 'peel', label: 'PEEL', lo: peel, hi: WEIGHT_MAX, color: '#8E1B6E', glow: '#FF6BD5' },
  ];
}

export function zoneForWeight(weight, zones = weightZones()) {
  const w = clamp_draw_takeout_zones(num_draw_takeout_zones(weight, 0.39), WEIGHT_MIN, WEIGHT_MAX);
  for (const zone of zones) if (w < zone.hi) return zone;
  return zones[zones.length - 1];
}

/** Meter-face fraction 0 (bottom) .. 1 (top), piecewise per equal band. */
export function needleFraction(weight, zones = weightZones()) {
  const w = clamp_draw_takeout_zones(num_draw_takeout_zones(weight, 0.39), WEIGHT_MIN, WEIGHT_MAX);
  const zone = zoneForWeight(w, zones);
  const index = zones.indexOf(zone);
  const within = clamp_draw_takeout_zones((w - zone.lo) / Math.max(1e-6, zone.hi - zone.lo), 0, 1);
  return (index + within) / zones.length;
}

/** Inverse of needleFraction, for clicking/dragging on the meter. */
export function weightAtFraction(fraction, zones = weightZones()) {
  const f = clamp_draw_takeout_zones(num_draw_takeout_zones(fraction, 0), 0, 1);
  const scaled = f * zones.length;
  const index = Math.min(zones.length - 1, Math.floor(scaled));
  const zone = zones[index];
  return clamp_draw_takeout_zones(zone.lo + (scaled - index) * (zone.hi - zone.lo), WEIGHT_MIN, WEIGHT_MAX);
}

/** Start the hold: needle begins on the called weight and sweeps away. */
export function beginWeightHold(state) {
  if (!state || state.phase !== 'aim') return null;
  const needle = clamp_draw_takeout_zones(num_draw_takeout_zones(state.weight, 0.39), WEIGHT_MIN, WEIGHT_MAX);
  state.weightNeedle = needle;
  state.weightNeedleDir = needle < 0.52 ? 1 : -1;
  state.weightZone = zoneForWeight(needle, weightZones(state)).id;
  return needle;
}

/**
 * Advance the needle while the throw is held (state.armThrow). The live
 * weight follows the needle, so releasing the hold delivers exactly the
 * weight the needle shows — through the real release physics.
 */
export function tickWeightMeter(state, dt) {
  if (!state || state.phase !== 'aim' || !state.armThrow) return null;
  if (!Number.isFinite(state.weightNeedle)) beginWeightHold(state);
  let needle = state.weightNeedle;
  let dir = state.weightNeedleDir < 0 ? -1 : 1;
  needle += dir * NEEDLE_SPEED * clamp_draw_takeout_zones(num_draw_takeout_zones(dt, 0), 0, 0.05);
  if (needle >= WEIGHT_MAX) { needle = WEIGHT_MAX; dir = -1; }
  if (needle <= WEIGHT_MIN) { needle = WEIGHT_MIN; dir = 1; }
  state.weightNeedle = needle;
  state.weightNeedleDir = dir;
  state.weight = needle;
  state.weightZone = zoneForWeight(needle, weightZones(state)).id;
  return needle;
}

/** Sync the needle display to a weight set by wheel, keys or click. */
export function syncWeightNeedle(state) {
  if (!state) return null;
  const needle = clamp_draw_takeout_zones(num_draw_takeout_zones(state.weight, 0.39), WEIGHT_MIN, WEIGHT_MAX);
  state.weightNeedle = needle;
  state.weightZone = zoneForWeight(needle, weightZones(state)).id;
  return needle;
}

/** Predicted no-sweep stop x for the current aim/weight (band marker). */
export function predictedStopX(state) {
  try {
    const pts = predictShotTrajectory({
      x: SHEET.hackX, y: 0,
      aimY: num_draw_takeout_zones(state && state.aimY, 0),
      weight: clamp_draw_takeout_zones(num_draw_takeout_zones(state && state.weight, 0.39), WEIGHT_MIN, WEIGHT_MAX),
      spin: state && state.spin < 0 ? -1 : 1,
      sweep: 0,
      lanes: state && state.lanes,
      seed: state && state.seed,
      hall: state && (state.hallId || state.hall),
      hallId: state && state.hallId,
      end: state && state.end,
      stonesThrown: state && state.stonesThrown,
      goldSeams: state && state.goldSeams,
      state,
    }) || [];
    const last = pts[pts.length - 1];
    if (last && Number.isFinite(last.x)) return clamp_draw_takeout_zones(last.x, SHEET.hogX, SHEET.backBoard);
  } catch (err) { void err; }
  return SHEET.teeX;
}

/** Ice bands matching the meter zones (peel shares the takeout band). */
export function weightBandSpans(state) {
  const zone = zoneForWeight(state && state.weight, weightZones(state));
  const front = SHEET.teeX - SHEET.houseR;
  return [
    { id: 'guard', label: 'GUARD', color: '#2E7FE8', x0: SHEET.hogX, x1: front },
    { id: 'draw', label: 'DRAW', color: '#E8A812', x0: front, x1: SHEET.backX },
    { id: 'takeout', label: 'TAKEOUT', color: '#D7263D', x0: SHEET.backX, x1: SHEET.backBoard },
  ].map((band) => ({
    ...band,
    active: band.id === zone.id || (zone.id === 'peel' && band.id === 'takeout'),
  }));
}

/**
 * Build/update the glowing ice bands + stop line + call-target ring.
 * THREE is passed in by the renderer so this module stays importable
 * from plain Node playthrough asserts.
 */
export function buildWeightZoneBands3D(THREE) {
  const group = new THREE.Group();
  group.name = 'weight-zone-bands';
  const bands = [];
  for (const span of weightBandSpans(null)) {
    const width = span.x1 - span.x0;
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(width, SHEET.sideLine * 2),
      new THREE.MeshBasicMaterial({
        color: span.color, transparent: true, opacity: 0.16,
        depthWrite: false, side: THREE.DoubleSide,
      }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(span.x0 + width / 2, 0.018, 0);
    mesh.name = `weight-band-${span.id}`;
    mesh.renderOrder = 1;
    group.add(mesh);
    // Bright edge lines so the band reads at thumbnail size.
    for (const edgeX of [span.x0, span.x1]) {
      const edge = new THREE.Mesh(
        new THREE.PlaneGeometry(0.09, SHEET.sideLine * 2),
        new THREE.MeshBasicMaterial({
          color: span.color, transparent: true, opacity: 0.85,
          depthWrite: false, side: THREE.DoubleSide,
        }),
      );
      edge.rotation.x = -Math.PI / 2;
      edge.position.set(edgeX, 0.022, 0);
      edge.name = `weight-band-edge-${span.id}`;
      edge.renderOrder = 2;
      group.add(edge);
      bands.push({ id: span.id, mesh: edge, edge: true });
    }
    bands.push({ id: span.id, mesh, edge: false });
  }
  const stopLine = new THREE.Mesh(
    new THREE.PlaneGeometry(0.16, SHEET.sideLine * 2),
    new THREE.MeshBasicMaterial({
      color: '#FFFFFF', transparent: true, opacity: 0.95,
      depthWrite: false, side: THREE.DoubleSide,
    }),
  );
  stopLine.rotation.x = -Math.PI / 2;
  stopLine.position.set(SHEET.teeX, 0.026, 0);
  stopLine.name = 'weight-stop-line';
  stopLine.renderOrder = 3;
  group.add(stopLine);
  const targetRing = new THREE.Mesh(
    new THREE.RingGeometry(0.34, 0.46, 40),
    new THREE.MeshBasicMaterial({
      color: '#FFD95E', transparent: true, opacity: 0.95,
      depthWrite: false, side: THREE.DoubleSide,
    }),
  );
  targetRing.rotation.x = -Math.PI / 2;
  targetRing.position.set(SHEET.teeX, 0.028, 0);
  targetRing.name = 'call-target-ring';
  targetRing.renderOrder = 3;
  group.add(targetRing);
  group.userData = { bands, stopLine, targetRing };
  // Layer 1: main camera only, so the bands never paint over the
  // House Cam PiP rings (the renderer enables layer 1 on the main rig).
  group.traverse((obj) => obj.layers.set(1));
  return group;
}

/** Show/hide + recolour the bands for the current needle and target. */
export function updateWeightZoneBands3D(group, state) {
  if (!group) return null;
  const show = !!state && (state.shotName === 'aim' || state.phase === 'aim');
  group.visible = show;
  if (!show) return { visible: false, bands: [] };
  const spans = weightBandSpans(state);
  const activeById = new Map(spans.map((span) => [span.id, span.active]));
  for (const band of group.userData.bands || []) {
    const active = !!activeById.get(band.id);
    band.mesh.material.opacity = band.edge ? (active ? 1 : 0.55) : (active ? 0.55 : 0.2);
  }
  const zone = zoneForWeight(state.weight, weightZones(state));
  const stopX = predictedStopX(state);
  const stopLine = group.userData.stopLine;
  if (stopLine) {
    stopLine.position.x = stopX;
    stopLine.material.color.set(zone.glow);
  }
  const target = state.callTarget;
  const ring = group.userData.targetRing;
  if (ring) {
    const hasTarget = target && Number.isFinite(target.x) && Number.isFinite(target.y);
    ring.visible = !!hasTarget;
    if (hasTarget) ring.position.set(target.x, 0.028, target.y);
  }
  return {
    visible: true,
    zone: zone.id,
    stopX,
    bands: spans.map((span) => ({ ...span })),
    target: target && Number.isFinite(target.x)
      ? { x: target.x, y: target.y, id: target.id || null } : null,
  };
}

/**
 * Draw the vertical meter on the HUD canvas. Returns the layout record
 * (rect, needle, zone, zones) and pushes label texts via `record`.
 */
export function drawWeightMeter(g, state, record) {
  const rect = { ...WEIGHT_METER_RECT };
  const zones = weightZones(state);
  const needle = clamp_draw_takeout_zones(
    num_draw_takeout_zones(state && state.weightNeedle, num_draw_takeout_zones(state && state.weight, 0.39)),
    WEIGHT_MIN, WEIGHT_MAX,
  );
  const active = zoneForWeight(needle, zones);
  const bandH = rect.h / zones.length;
  const info = {
    rect, needle, zone: active.id, holding: !!(state && state.armThrow),
    zones: zones.map((zone) => ({ id: zone.id, label: zone.label, lo: zone.lo, hi: zone.hi, color: zone.color })),
  };
  if (!g) return info;
  g.save();
  try {
    g.beginPath();
    g.roundRect(rect.x - 4, rect.y - 4, rect.w + 8, rect.h + 8, 12);
    g.fillStyle = 'rgba(58,16,12,0.94)';
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = '#C9A227';
    g.stroke();
    // Zones top (peel) to bottom (guard).
    for (let i = 0; i < zones.length; i++) {
      const zone = zones[zones.length - 1 - i];
      const y = rect.y + i * bandH;
      const isActive = zone.id === active.id;
      g.globalAlpha = isActive ? 1 : 0.55;
      g.fillStyle = zone.color;
      g.fillRect(rect.x, y + 1, rect.w, bandH - 2);
      g.globalAlpha = 1;
      if (isActive) {
        g.lineWidth = 3;
        g.strokeStyle = '#FFF8EC';
        g.strokeRect(rect.x + 1.5, y + 1.5, rect.w - 3, bandH - 3);
      }
      g.font = '800 15px "Arial Narrow", system-ui, Arial, sans-serif';
      const labelW = g.measureText(zone.label).width;
      const size = labelW > rect.w - 4 ? Math.max(12, 15 * (rect.w - 4) / labelW) : 15;
      g.font = `800 ${size}px "Arial Narrow", system-ui, Arial, sans-serif`;
      g.fillStyle = '#FFFFFF';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.shadowColor = 'rgba(0,0,0,0.55)';
      g.shadowBlur = 3;
      g.fillText(zone.label, rect.x + rect.w / 2, y + bandH * 0.34);
      g.shadowBlur = 0;
      if (record) {
        record({
          text: zone.label, x: rect.x + rect.w / 2, y: y + bandH * 0.34 + size / 2,
          size, w: g.measureText(zone.label).width, align: 'center', maxW: rect.w,
        });
      }
    }
    // Needle: bright line + side triangles at the exact weight.
    const ny = rect.y + rect.h - needleFraction(needle, zones) * rect.h;
    // Edge triangles + short ticks: a full-width line would strike
    // through the active zone label at needle height.
    g.strokeStyle = '#FFFFFF';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(rect.x - 2, ny);
    g.lineTo(rect.x + 6, ny);
    g.moveTo(rect.x + rect.w - 6, ny);
    g.lineTo(rect.x + rect.w + 2, ny);
    g.stroke();
    g.fillStyle = '#FFF8EC';
    for (const [tx, dir] of [[rect.x - 2, 1], [rect.x + rect.w + 2, -1]]) {
      g.beginPath();
      g.moveTo(tx + dir * 8, ny);
      g.lineTo(tx - dir * 6, ny - 10);
      g.lineTo(tx - dir * 6, ny + 10);
      g.closePath();
      g.fill();
      g.lineWidth = 1.5;
      g.strokeStyle = '#2B1B12';
      g.stroke();
    }
  } finally {
    g.restore();
  }
  return info;
}

/** Radial shot wheel: eight calls — DRAW, GUARD, FREEZE, TAP-BACK,
 * PEEL, RAISE, DOUBLE, RUNBACK — as icon + one-word segments.
 * Picking a call is real gameplay: it reads the stones actually lying,
 * solves aim/weight/spin against the physics trajectory predictor for
 * that call's target (button, guard spot, shot rock, own guard...),
 * sets the target ring on the ice and recomputes the Monte-Carlo
 * landing forecast fan for the solved shot.
 */






export const SHOT_WHEEL_RECT = Object.freeze({ x: 10, y: 540, w: 208, h: 208 });

export const WHEEL_CALLS = Object.freeze([
  { id: 'draw', label: 'DRAW', icon: 'target', legacy: 'draw' },
  { id: 'guard', label: 'GUARD', icon: 'shield', legacy: 'guard' },
  { id: 'freeze', label: 'FREEZE', icon: 'snow', legacy: 'freeze' },
  { id: 'tap-back', label: 'TAP-BACK', icon: 'tap', legacy: 'takeout' },
  { id: 'peel', label: 'PEEL', icon: 'blast', legacy: 'takeout' },
  { id: 'raise', label: 'RAISE', icon: 'lift', legacy: 'raise' },
  { id: 'double', label: 'DOUBLE', icon: 'double', legacy: 'double' },
  { id: 'runback', label: 'RUNBACK', icon: 'runback', legacy: 'raise' },
]);

const clamp__wheel_eight_calls = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const LEGACY_TO_WHEEL = {
  draw: 'draw', guard: 'guard', freeze: 'freeze', takeout: 'tap-back',
  hitroll: 'tap-back', double: 'double', raise: 'raise', come: 'draw',
};

export function wheelCallById(id) {
  return WHEEL_CALLS.find((call) => call.id === id) || WHEEL_CALLS[0];
}

/** Selected wheel call: explicit pick wins, else map the legacy call. */
export function selectedWheelCall(state) {
  if (state && WHEEL_CALLS.some((call) => call.id === state.wheelCallId)) {
    return wheelCallById(state.wheelCallId);
  }
  return wheelCallById(LEGACY_TO_WHEEL[state && state.callId] || 'draw');
}

function restingStones(state, team) {
  return ((state && state.stones) || []).filter((stone) => stone
    && stone.team === team && stone.alive !== false && !stone.moving && !stone.atHack
    && Number.isFinite(stone.x) && Number.isFinite(stone.y));
}

function closestToTee(stones) {
  let best = null;
  let bestD = Infinity;
  for (const stone of stones) {
    const d = Math.hypot(stone.x - SHEET.teeX, stone.y);
    if (d < bestD) { bestD = d; best = stone; }
  }
  return best;
}

function frontGuard(stones) {
  const front = SHEET.teeX - SHEET.houseR;
  const guards = stones.filter((stone) => stone.x >= SHEET.hogX - 0.5
    && stone.x <= front + 0.15
    && Math.hypot(stone.x - SHEET.teeX, stone.y) > SHEET.houseR);
  guards.sort((a, b) => Math.abs(a.y) - Math.abs(b.y));
  return guards[0] || null;
}

/**
 * The call's target on the ice, from the stones actually lying.
 * kind 'stop' = come to rest there; 'hit' = make contact there.
 */
export function wheelCallTarget(state, id) {
  const thrower = (state && state.thrower) || 'hong';
  const own = restingStones(state, thrower);
  const rival = restingStones(state, otherTeam(thrower));
  const shotRock = closestToTee(rival);
  const ownGuard = frontGuard(own);
  const rivalGuard = frontGuard(rival);
  const tee = { x: SHEET.teeX, y: 0, stoneId: null };
  switch (id) {
    case 'guard':
      return { id, kind: 'stop', x: SHEET.hogX + 3.1, y: 0, stoneId: null, weight: [0.16, 0.34] };
    case 'freeze':
      return shotRock
        ? { id, kind: 'stop', x: shotRock.x - SHEET.stoneR * 2, y: shotRock.y, stoneId: shotRock.id, weight: [0.3, 0.52] }
        : { id, kind: 'stop', ...tee, weight: [0.3, 0.48] };
    case 'tap-back':
      return shotRock
        ? { id, kind: 'hit', x: shotRock.x, y: shotRock.y, stoneId: shotRock.id, weight: [0.5, 0.66] }
        : { id, kind: 'stop', ...tee, weight: [0.3, 0.48] };
    case 'peel': {
      const victim = rivalGuard || shotRock;
      return victim
        ? { id, kind: 'hit', x: victim.x, y: victim.y, stoneId: victim.id, weight: [0.86, 0.97] }
        : { id, kind: 'hit', x: SHEET.teeX, y: 0, stoneId: null, weight: [0.86, 0.97] };
    }
    case 'raise':
      return ownGuard
        ? { id, kind: 'hit', x: ownGuard.x, y: ownGuard.y, stoneId: ownGuard.id, weight: [0.44, 0.62] }
        : { id, kind: 'stop', ...tee, weight: [0.3, 0.48] };
    case 'double': {
      const sorted = rival.slice().sort((a, b) => Math.hypot(a.x - SHEET.teeX, a.y)
        - Math.hypot(b.x - SHEET.teeX, b.y));
      const first = sorted[0];
      const second = sorted[1];
      if (!first) return { id, kind: 'hit', ...tee, weight: [0.9, 0.98] };
      // Aim at the first rock, offset toward the second so the roll
      // carries into it — the double window.
      const offset = second ? clamp__wheel_eight_calls((second.y - first.y) * 0.35, -0.3, 0.3) : 0;
      return {
        id, kind: 'hit', x: first.x, y: first.y + offset,
        stoneId: first.id, secondStoneId: second ? second.id : null, weight: [0.9, 0.98],
      };
    }
    case 'runback':
      return ownGuard
        ? { id, kind: 'hit', x: ownGuard.x, y: ownGuard.y, stoneId: ownGuard.id, weight: [0.78, 0.94] }
        : { id, kind: 'hit', ...tee, weight: [0.78, 0.94] };
    case 'draw':
    default:
      return { id: 'draw', kind: 'stop', ...tee, weight: [0.3, 0.5] };
  }
}

function trajectory(state, aimY, weight, spin) {
  try {
    return predictShotTrajectory({
      x: SHEET.hackX, y: 0, aimY, weight, spin, sweep: 0,
      lanes: state && state.lanes,
      seed: state && state.seed,
      hall: state && (state.hallId || state.hall),
      hallId: state && state.hallId,
      end: state && state.end,
      stonesThrown: state && state.stonesThrown,
      goldSeams: state && state.goldSeams,
      state,
    }) || [];
  } catch (err) {
    void err;
    return [];
  }
}

function scoreShot(state, target, aimY, weight, spin) {
  const pts = trajectory(state, aimY, weight, spin);
  if (!pts.length) return Infinity;
  const stop = pts[pts.length - 1];
  if (target.kind === 'stop') {
    return Math.hypot(stop.x - target.x, stop.y - target.y);
  }
  // Contact: lateral miss as the stone crosses the target x, plus a
  // heavy penalty for dying short of it.
  let miss = Infinity;
  for (const pt of pts) {
    if (pt.x >= target.x - SHEET.stoneR) {
      miss = Math.abs(pt.y - target.y);
      break;
    }
  }
  if (!Number.isFinite(miss)) miss = 2 + (target.x - stop.x);
  return miss + Math.max(0, target.x - stop.x) * 0.5;
}

/** Grid-solve aim/weight/spin for the target on the real predictor. */
export function solveWheelShot(state, target) {
  const [wLo, wHi] = target.weight;
  let best = null;
  const consider = (aimY, weight, spin) => {
    const score = scoreShot(state, target, aimY, weight, spin);
    if (!best || score < best.score) best = { aimY, weight, spin, score };
  };
  for (const spin of [1, -1]) {
    for (let wi = 0; wi <= 4; wi++) {
      const weight = wLo + (wHi - wLo) * (wi / 4);
      for (let ai = 0; ai <= 16; ai++) consider(-1.6 + ai * 0.2, weight, spin);
    }
  }
  // Refine around the winner.
  for (let round = 0; round < 2; round++) {
    const aimStep = round === 0 ? 0.05 : 0.0125;
    const weightStep = round === 0 ? 0.02 : 0.005;
    const centre = { ...best };
    for (const da of [-2, -1, 0, 1, 2]) {
      for (const dw of [-2, -1, 0, 1, 2]) {
        consider(
          clamp__wheel_eight_calls(centre.aimY + da * aimStep, -1.7, 1.7),
          clamp__wheel_eight_calls(centre.weight + dw * weightStep, wLo, wHi),
          centre.spin,
        );
      }
    }
  }
  return best;
}

/**
 * Pick a wheel call: sets target, solved aim/weight/spin, needle zone
 * and the forecast fan. Returns the applied shot for asserts/HUD.
 */
export function applyShotWheelCall(state, id) {
  if (!state || state.phase !== 'aim') return null;
  const call = wheelCallById(id);
  const target = wheelCallTarget(state, call.id);
  const solved = solveWheelShot(state, target);
  state.wheelCallId = call.id;
  state.callId = call.legacy;
  state.selectedPlanId = call.legacy;
  state.callTarget = {
    id: call.id, kind: target.kind, x: target.x, y: target.y,
    stoneId: target.stoneId != null ? target.stoneId : null,
  };
  state.aimY = solved.aimY;
  state.weight = solved.weight;
  state.spin = solved.spin;
  syncWeightNeedle(state);
  const forecast = simulateLandingForecast(state, {
    seed: state.seed != null ? state.seed : 7,
  });
  state.landingForecast = forecast;
  state.forecastFan = {
    callId: call.id,
    target: { ...state.callTarget },
    mean: forecast.mean,
    inHousePct: forecast.inHousePct,
    shotRockPct: forecast.shotRockPct,
    label: forecast.label,
  };
  state.message = `${call.label}.`;
  return {
    id: call.id, label: call.label, legacy: call.legacy,
    target: { ...state.callTarget },
    aimY: state.aimY, weight: state.weight, spin: state.spin,
    zone: zoneForWeight(state.weight, weightZones(state)).id,
    solveScore: solved.score,
    forecast: state.forecastFan,
  };
}

/** Segment centre angle (radians, canvas) for wheel index i. */
export function wheelSegmentAngle(index) {
  return -Math.PI / 2 + (index / WHEEL_CALLS.length) * Math.PI * 2;
}

/** Hit-test a screen point against the wheel; call id or null. */
export function wheelCallAtPoint(x, y, rect = SHOT_WHEEL_RECT) {
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  const dx = x - cx;
  const dy = y - cy;
  const dist = Math.hypot(dx, dy);
  if (dist > rect.w / 2 || dist < rect.w * 0.19) return null;
  let angle = Math.atan2(dy, dx) + Math.PI / 2;
  if (angle < 0) angle += Math.PI * 2;
  const index = Math.round(angle / (Math.PI * 2 / WHEEL_CALLS.length)) % WHEEL_CALLS.length;
  return WHEEL_CALLS[index].id;
}

function drawIcon(g, icon, x, y, size, color) {
  g.save();
  g.strokeStyle = color;
  g.fillStyle = color;
  g.lineWidth = Math.max(2, size * 0.12);
  g.lineCap = 'round';
  const s = size / 2;
  if (icon === 'target') {
    for (const r of [s, s * 0.62, s * 0.28]) {
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke();
    }
    g.beginPath(); g.arc(x, y, s * 0.14, 0, Math.PI * 2); g.fill();
  } else if (icon === 'shield') {
    g.beginPath();
    g.moveTo(x, y - s);
    g.lineTo(x + s * 0.85, y - s * 0.55);
    g.lineTo(x + s * 0.85, y + s * 0.25);
    g.quadraticCurveTo(x + s * 0.85, y + s * 0.9, x, y + s);
    g.quadraticCurveTo(x - s * 0.85, y + s * 0.9, x - s * 0.85, y + s * 0.25);
    g.lineTo(x - s * 0.85, y - s * 0.55);
    g.closePath(); g.stroke();
  } else if (icon === 'snow') {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI;
      g.beginPath();
      g.moveTo(x - Math.cos(a) * s, y - Math.sin(a) * s);
      g.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s);
      g.stroke();
    }
  } else if (icon === 'tap') {
    g.beginPath(); g.arc(x - s * 0.45, y, s * 0.55, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(x + s * 0.62, y, s * 0.42, 0, Math.PI * 2); g.fill();
    g.beginPath();
    g.moveTo(x - s * 0.05, y - s * 0.75); g.lineTo(x + s * 0.35, y - s * 0.75);
    g.stroke();
  } else if (icon === 'blast') {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.beginPath();
      g.moveTo(x + Math.cos(a) * s * 0.3, y + Math.sin(a) * s * 0.3);
      g.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s);
      g.stroke();
    }
    g.beginPath(); g.arc(x, y, s * 0.24, 0, Math.PI * 2); g.fill();
  } else if (icon === 'lift') {
    g.beginPath(); g.arc(x, y + s * 0.45, s * 0.5, 0, Math.PI * 2); g.stroke();
    g.beginPath();
    g.moveTo(x, y + s * 0.1); g.lineTo(x, y - s * 0.95);
    g.moveTo(x - s * 0.45, y - s * 0.5); g.lineTo(x, y - s * 0.95);
    g.lineTo(x + s * 0.45, y - s * 0.5);
    g.stroke();
  } else if (icon === 'double') {
    g.beginPath(); g.arc(x - s * 0.5, y, s * 0.52, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(x + s * 0.55, y, s * 0.52, 0, Math.PI * 2); g.stroke();
    g.beginPath();
    g.moveTo(x - s * 0.5, y - s * 0.85); g.lineTo(x + s * 0.55, y - s * 0.85);
    g.stroke();
  } else { // runback: own stone driven forward into the house ring
    g.beginPath(); g.arc(x + s * 0.45, y, s * 0.62, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(x - s * 0.68, y, s * 0.34, 0, Math.PI * 2); g.fill();
    g.beginPath();
    g.moveTo(x - s * 0.3, y); g.lineTo(x + s * 0.3, y);
    g.moveTo(x + s * 0.05, y - s * 0.28); g.lineTo(x + s * 0.32, y);
    g.lineTo(x + s * 0.05, y + s * 0.28);
    g.stroke();
  }
  g.restore();
}

/**
 * Draw the radial wheel (icon + 1-word label per segment, selected call
 * big in the hub). Returns the layout record; labels via `record`.
 */
export function drawShotWheel(g, state, record) {
  const rect = { ...SHOT_WHEEL_RECT };
  const selected = selectedWheelCall(state);
  const info = {
    rect, diameter: rect.w, selected: selected.id,
    calls: WHEEL_CALLS.map((call) => call.id),
    labels: WHEEL_CALLS.map((call) => call.label),
    target: state && state.callTarget
      ? { ...state.callTarget } : null,
  };
  if (!g) return info;
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  const radius = rect.w / 2;
  const hubR = radius * 0.34;
  g.save();
  try {
    g.beginPath();
    g.arc(cx, cy, radius, 0, Math.PI * 2);
    g.fillStyle = 'rgba(58,16,12,0.94)';
    g.fill();
    g.lineWidth = 2.5;
    g.strokeStyle = '#C9A227';
    g.stroke();
    const step = Math.PI * 2 / WHEEL_CALLS.length;
    WHEEL_CALLS.forEach((call, i) => {
      const mid = wheelSegmentAngle(i);
      const isSelected = call.id === selected.id;
      g.beginPath();
      g.moveTo(cx + Math.cos(mid - step / 2) * hubR, cy + Math.sin(mid - step / 2) * hubR);
      g.arc(cx, cy, radius - 3, mid - step / 2, mid + step / 2);
      g.arc(cx, cy, hubR, mid + step / 2, mid - step / 2, true);
      g.closePath();
      g.fillStyle = isSelected ? 'rgba(201,162,39,0.92)' : 'rgba(255,248,236,0.10)';
      g.fill();
      g.lineWidth = 1.5;
      g.strokeStyle = 'rgba(201,162,39,0.65)';
      g.stroke();
      const iconR = radius * 0.84;
      const ix = cx + Math.cos(mid) * iconR;
      const iy = cy + Math.sin(mid) * iconR;
      drawIcon(g, call.icon, ix, iy - 10, isSelected ? 28 : 24,
        isSelected ? '#2B1B12' : '#F2D16B');
      const labelR = radius * 0.68;
      const lx = cx + Math.cos(mid) * labelR;
      const ly = cy + Math.sin(mid) * labelR + 14;
      g.font = '800 14px "Arial Narrow", system-ui, Arial, sans-serif';
      const labelW = g.measureText(call.label).width;
      const size = labelW > 76 ? Math.max(11, 14 * 76 / labelW) : 14;
      g.font = `800 ${size}px "Arial Narrow", system-ui, Arial, sans-serif`;
      g.fillStyle = isSelected ? '#2B1B12' : '#FFF8EC';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(call.label, lx, ly);
      if (record) {
        record({
          text: call.label, x: lx, y: ly + size / 2, size,
          w: g.measureText(call.label).width, align: 'center', maxW: 84,
        });
      }
    });
    // Hub: selected call big icon + name only.
    g.beginPath();
    g.arc(cx, cy, hubR, 0, Math.PI * 2);
    g.fillStyle = '#7A1712';
    g.fill();
    g.lineWidth = 2.5;
    g.strokeStyle = '#F2D16B';
    g.stroke();
    drawIcon(g, selected.icon, cx, cy - 14, 38, '#F2D16B');
    g.font = '800 17px system-ui, Arial, sans-serif';
    const hubW = g.measureText(selected.label).width;
    const hubSize = hubW > hubR * 2 - 8 ? Math.max(12, 17 * (hubR * 2 - 8) / hubW) : 17;
    g.font = `800 ${hubSize}px system-ui, Arial, sans-serif`;
    g.fillStyle = '#FFF8EC';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(selected.label, cx, cy + 20);
    if (record) {
      record({
        text: selected.label, x: cx, y: cy + 20 + hubSize / 2, size: hubSize,
        w: g.measureText(selected.label).width, align: 'center', maxW: hubR * 2,
      });
    }
  } finally {
    g.restore();
  }
  return info;
}

/** HUD panels and geometry: banner, ice chip, multicam chip, legend,
 * commentator bubble, cover tags, minimap, measure/AI insets, aim
 * controls, shop panel and hint bar. Geometry first, so the returned
 * rects are exactly what is drawn. */






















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

/** Clean 3D HUD overlay entry: assembles the scoreboard, call card,
 * sweep decision card, ability cards and panels (each in its own
 * module) over the 1280x800 frame and reports every UI rect and text
 * drawn, so layout gates measure exactly what is painted. */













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


const CALLED_SHOT_BUTTONS = Object.freeze([
  ['draw', '1 DRAW'],
  ['guard', '2 GUARD'],
  ['take-out', '3 OUT'],
  ['freeze', '4 FREEZE'],
  ['hit-and-roll', '5 ROLL'],
]);

/** Top-left, under the scoreboard and the gold-seam rule. Drops when the detail cards are open. */
export function endPlanOrigin(state) {
  const detail = !!(state && state.hudDetail);
  return { x: 8, y: detail ? 156 : 118, w: 312, h: 128 };
}

export function calledShotButtonRects(state) {
  const origin = endPlanOrigin(state);
  const w = 58;
  return CALLED_SHOT_BUTTONS.filter((item) => SHOT_CALL_TYPES.indexOf(item[0]) >= 0).map((item, i) => ({
    id: `called:${item[0]}`,
    label: item[1],
    x: origin.x + 6 + i * (w + 3),
    y: origin.y + 46,
    w,
    h: 16,
  }));
}

function drawEndPlan(g, state, result) {
  if (!g || !state || state.phase === 'title' || state.shotName === 'cup') return null;
  const plan = state.endPlan;
  if (!plan || !Array.isArray(plan.steps) || !plan.steps[0] || plan.steps[0].stepNum == null) return null;
  const origin = endPlanOrigin(state);
  const call = state.calledShot;
  const active = plan.steps[plan.activeIndex] || plan.steps[0];
  const callLabel = (call && call.status === 'active' && call.label)
    || (active && active.label)
    || '';
  g.save();
  roundRectPath(g, origin.x, origin.y, origin.w, origin.h, 8);
  g.fillStyle = '#FFF8EC';
  g.fill();
  g.lineWidth = 1.5;
  g.strokeStyle = '#4A2C0A';
  g.stroke();
  text(g, 'END PLAN', origin.x + 10, origin.y + 18, 14, '#3A2410', 'left', 800, 120);
  text(g, callLabel ? `CALL: ${callLabel}` : 'CALL', origin.x + 118, origin.y + 18, 13, '#8A5E00', 'left', 800, origin.w - 128);
  const buttons = calledShotButtonRects(state);
  buttons.forEach((button) => {
    const on = call && call.callType === button.id.slice(7);
    g.fillStyle = on ? '#F5C542' : '#F4E4C4';
    g.fillRect(button.x, button.y, button.w, button.h);
    g.strokeStyle = '#4A2C0A';
    g.lineWidth = 1;
    g.strokeRect(button.x + 0.5, button.y + 0.5, button.w - 1, button.h - 1);
    text(g, button.label, button.x + 4, button.y + 12, 10, '#3A2410', 'left', 800, button.w - 6);
  });
  plan.steps.forEach((step, i) => {
    const y = origin.y + 78 + i * 16;
    const hit = step.status === 'hit';
    const miss = step.status === 'miss';
    const activeRow = step.status === 'active';
    const mark = hit || miss
      ? (step.resultText || (hit ? '✓' : '✗'))
      : (activeRow ? '▶' : '');
    const color = hit ? '#0E7C6B' : miss ? '#C81E3A' : activeRow ? '#8A5E00' : '#3A2410';
    const typeLabel = (SHOT_CALL_META_LABEL[step.callType] || step.label || '').toUpperCase();
    text(g, `${step.stepNum}. ${typeLabel}`, origin.x + 10, y, 13, '#3A2410', 'left', 800, 150);
    if (mark) text(g, mark, origin.x + origin.w - 10, y, 12, color, 'right', 800, 140);
  });
  g.restore();
  if (result && Array.isArray(result.uiRects)) {
    result.uiRects.push({ name: 'end-plan', x: origin.x, y: origin.y, w: origin.w, h: origin.h, opaque: 1 });
  }
  return origin;
}

const SHOT_CALL_META_LABEL = {
  draw: 'DRAW',
  guard: 'GUARD',
  'take-out': 'TAKE-OUT',
  freeze: 'FREEZE',
  'hit-and-roll': 'HIT & ROLL',
};

/** Closed end, the M key, or ?measure=1. Cup podium stays clear of the banner. */
export function measureViewActive(state) {
  if (!state || state.shotName === 'cup') return false;
  return state.phase === 'summary'
    || state.phase === 'end_summary'
    || state.measureMode === true
    || state.measure === true;
}

export function endMeasureSelection(state) {
  const view = measureEndLines(state && state.stones);
  const closest = view.lines[0] || view.ranked[0] || null;
  const teamName = view.team && TEAMS[view.team] ? TEAMS[view.team].short : 'BLANK';
  const scoreBit = view.blank || !view.points ? 'BLANK' : `${teamName} SCORES ${view.points}`;
  const closeBit = closest ? `CLOSEST ${closest.cm} cm` : 'NO STONES';
  return {
    ...view,
    closestCm: closest ? closest.cm : null,
    banner: `MEASURE · ${scoreBit} · ${closeBit}`,
  };
}

/** Right of the end plan, under the club board, left of the house cam. */
export const END_MEASURE_RECT = Object.freeze({ x: 340, y: 100, w: 560, h: 54 });

function drawEndMeasure(g, state, result) {
  if (!g || !measureViewActive(state)) return null;
  const view = endMeasureSelection(state);
  const rect = END_MEASURE_RECT;
  g.save();
  roundRectPath(g, rect.x, rect.y, rect.w, rect.h, 8);
  g.fillStyle = '#FFF8EC';
  g.fill();
  g.lineWidth = 1.5;
  g.strokeStyle = '#8A5E00';
  g.stroke();
  text(g, view.banner, rect.x + 12, rect.y + 18, 15, '#3A2410', 'left', 800, rect.w - 24);
  const chips = view.lines.map((entry) => `${entry.cm} cm`).join('   ');
  if (chips) text(g, chips, rect.x + 12, rect.y + 40, 16, '#8A1C14', 'left', 800, rect.w - 24);
  g.restore();
  if (result && Array.isArray(result.uiRects)) {
    result.uiRects.push({
      name: 'end-measure', x: rect.x, y: rect.y, w: rect.w, h: rect.h,
      opaque: 1, label: view.banner,
    });
  }
  return view;
}

function drawSweepOutcomeTags(g, state, opts, result) {
  if (!g || !state) return;
  // FIX8 item 2: tags render live and on the cover shot; aim/replay/cup
  // stay clear. The renderer only publishes sweepOutcomeScreen live
  // (it nulls it on shots), so on cover the anchors are derived here
  // from the real simulated rests shots.js staged in
  // sweepOutcomeWorld (computeSweepDecisionSplit on the moving stone,
  // backed by simulateSweepOutcomes), mapped through the house bbox
  // the renderer passes in avoidRects[0].
  const isCover = state.shotName === 'cover';
  if (state.shotName && !isCover) return;
  let screen = state.sweepOutcomeScreen;
  if (isCover && (!screen || !screen.swept || !screen.unswept)) {
    const world = state.sweepOutcomeWorld
      || (state.sweepOutcomes && {
        swept: { rest: state.sweepOutcomes.swept && state.sweepOutcomes.swept.restPos,
          tag: state.sweepOutcomes.swept && state.sweepOutcomes.swept.tag },
        unswept: { rest: state.sweepOutcomes.unswept && state.sweepOutcomes.unswept.restPos,
          tag: state.sweepOutcomes.unswept && state.sweepOutcomes.unswept.tag },
      });
    if (!world || !world.swept || !world.unswept) return;
    const house = (Array.isArray(opts && opts.avoidRects) && opts.avoidRects[0])
      || { x: 760, y: 180, w: 300, h: 220 };
    const anchorOf = (rest) => {
      if (!rest || !Number.isFinite(rest.x)) return null;
      return {
        x: house.x + house.w / 2 + ((rest.y || 0) / SHEET.houseR) * (house.w / 2),
        y: house.y + house.h / 2 - ((rest.x - SHEET.teeX) / SHEET.houseR) * (house.h / 2),
      };
    };
    screen = {
      swept: anchorOf(world.swept.rest),
      unswept: anchorOf(world.unswept.rest),
      sweptTag: world.swept.tag,
      unsweptTag: world.unswept.tag,
    };
    if (!screen.swept || !screen.unswept) return;
  }
  if (!screen) return;
  const avoid = []
    .concat(CLUB_BOARD_RECT)
    .concat({
      x: CLUB_BOARD_RECT.x,
      y: CLUB_BOARD_RECT.y + CLUB_BOARD_RECT.h + 3,
      w: 292,
      h: 20,
    })
    .concat(endPlanOrigin(state))
    .concat(measureViewActive(state) ? [END_MEASURE_RECT] : [])
    .concat(HUD_LAYOUT.pip)
    .concat(isCover ? [TACTICAL_RAIL_RECT, { x: 12, y: 736, w: 520, h: 52 }] : [])
    // Cover: avoidRects[0] is the whole house bbox (the anchor mapping
    // frame); tags may sit over the rings, just never over stones,
    // people, knots, scoreboard, END PLAN or the house cam.
    .concat(Array.isArray(opts && opts.avoidRects)
      ? (isCover ? opts.avoidRects.slice(1) : opts.avoidRects) : []);
  const placed = [];
  const drawOne = (anchor, label, border) => {
    if (!anchor || !label || anchor.behind) return;
    g.font = `800 24px ${SANS}`;
    const textW = g.measureText ? g.measureText(String(label)).width : String(label).length * 14;
    const w = Math.ceil(textW) + 20;
    const h = 36;
    const candidates = [
      [14, -h - 6], [14, 8], [-w - 14, -h - 6], [-w - 14, 8],
      [-w / 2, 56], [-w / 2, -h - 64], [14, -h - 46], [-w - 14, 44],
      [14, -h - 90], [-w - 14, 88], [14, 132], [-w - 14, -h - 134],
      [-w / 2, -h - 150], [-w / 2, 176],
    ].map(([dx, dy]) => ({
      x: clamp(anchor.x + dx, 4, HUD_LAYOUT.frame.w - w - 4),
      y: clamp(anchor.y + dy, 4, HUD_LAYOUT.frame.h - h - 4),
      w,
      h,
    }));
    const rect = placeClear(candidates, avoid.concat(placed));
    if (!rect) return;
    placed.push(rect);
    g.save();
    roundRectPath(g, rect.x, rect.y, rect.w, rect.h, 8);
    g.fillStyle = '#1A120C';
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = border;
    g.stroke();
    g.font = `800 24px ${SANS}`;
    g.fillStyle = '#FFF8EC';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText(String(label), rect.x + 10, rect.y + rect.h / 2);
    drawnTexts.push({
      text: String(label),
      x: rect.x + 10,
      y: rect.y + rect.h / 2,
      size: 24,
      w: textW,
      align: 'left',
    });
    g.restore();
    if (result && Array.isArray(result.uiRects)) {
      result.uiRects.push({
        name: border === '#F5C542' ? 'sweep-outcome' : 'nosweep-outcome',
        x: rect.x, y: rect.y, w: rect.w, h: rect.h, opaque: 1, label: String(label),
      });
    }
  };
  drawOne(screen.swept, screen.sweptTag, '#F5C542');
  drawOne(screen.unswept, screen.unsweptTag, '#8AA0B4');
}

/** One crisp line under the club board when the DOM scoreboard is not mounted. */
function drawGoldSeamRule(g) {
  if (!g || !g.fillRect) return;
  const line = GOLD_SEAM_RULE.ruleText;
  const x = CLUB_BOARD_RECT.x;
  const y = CLUB_BOARD_RECT.y + CLUB_BOARD_RECT.h + 3;
  const w = 292;
  const h = 20;
  g.save();
  g.fillStyle = '#FFE28A';
  g.fillRect(x, y, w, h);
  g.strokeStyle = '#4A2C0A';
  g.lineWidth = 1;
  g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  g.font = '800 13px "Segoe UI", sans-serif';
  g.fillStyle = '#3A2410';
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.fillText(line, x + 8, y + h / 2 + 0.5);
  g.restore();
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
    if (!opts.clubScoreboard && !isCup) drawGoldSeamRule(g);
    if (!isCup) {
      drawEndPlan(g, state, result);
      drawEndMeasure(g, state, result);
      drawSweepOutcomeTags(g, state, opts, result);
    }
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
