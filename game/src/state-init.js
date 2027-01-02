import { findLacquerKnots, laneOwnership, pathKnotHit, KNOT_ZONE_R, pathRidesKnot, INLAY_LEGEND, inlayTilesForState } from './lacquer-lanes-remember-every-path.js';
import { SANS, labelWidth, roundRect, noteBox, noteLabel, text } from './theme.js';
import { PALETTE, SHEET, TEAMS, otherTeam } from './config.js';
import { claimDailyReward, dailyChallengeForDate, ensureDaily, SHOP_ITEMS, buyOrEquip, cosmeticsForState, ensureShop, shopSummary, ensureHotseat, hotseatModeMessage, hotseatTurnPrompt, isHotseat, isHumanTurn, ensureSkins, isSkinsMode, skinOutcome, skinsAtStake, skinsLabel, skinsModeMessage } from './li-xi-shop-cosmetics.js';
import { broomById, hallById, skipById } from './data-skips.js';
import { iceReportFor, iceReportForState } from './ice-report-hall-weather.js';
import { ensureIceWear, iceWearSummary } from './ice-wear-end-evolution.js';
import { analyzePlayerHabits, selectAiPersonality, SKIP_ABILITIES, abilityForSkip, abilityStoneFlags, armAbility, createAbilityState } from './khoi-ai-reads-your-habits.js';
import { simulateLandingForecast, simulatePlanOutcomes } from './landing-forecast-monte-carlo.js';
import { applyShotToMomentum, crowdReactionFor, ensureMomentum, momentumPressureFor, playCrowdRoar } from './momentum-crowd-roar.js';
import { setActiveHall } from './physics-sim.js';
import { MULTICAM_CAMS, multicamInfoForState, multicamLabel, multicamPlan } from './replay.js';
import { evaluateEndObjective, snapshotStones } from './rules.js';
import { applyShotWheelCall, tickWeightMeter } from './hud-3d-clean-scoreboard-call-card-hints.js';
import { createMatch } from './shots.js';
import { cupHallId, cupSkipId, TOUR_ROUTE, tourSummary } from './tet-cup.js';
export { startPuzzle, getRealContentCounts, formatContentStrip, LAST_STONE_PUZZLES, notePuzzleResult, PLAY_MODES } from './tet-cup.js';

/** 18 Lacquer Feats: medals earned from real match, trial, cup and lane state. */



export function checkFeats(state) {
  if (!state) return [];
  const earned = [];
  for (let i = 0; i < FEATS.length; i++) {
    let ok = false;
    try { ok = !!FEATS[i].test(state); } catch (err) { ok = false; }
    if (ok) earned.push(FEATS[i].id);
  }
  return earned;
}

export const FEATS = [
  { id: 'knot-rider', name: 'Knot Rider', desc: 'Ride a Gold-Jade Knot into the house', test: (s) => stat(s, 'knotRides') >= 1 },
  { id: 'clean-double', name: 'Clean Double', desc: 'Remove 2 rival stones with one stone', test: (s) => stat(s, 'doubles') >= 1 },
  { id: 'steal-two', name: 'Steal Two', desc: 'Steal 2 points without the hammer', test: (s) => stat(s, 'stealTwo') >= 1 || endRows(s).some((r) => r.hong >= 2 && r.hammer === 'bach') },
  { id: 'freeze-15cm', name: 'Freeze Frame', desc: 'Freeze within 15 cm of the shot rock', test: (s) => stat(s, 'bestFreezeCm', 999) <= 15 },
  { id: 'resurface-flip', name: 'Resurface Flip', desc: 'Resurface the ice and win the end', test: (s) => stat(s, 'resurfaceFlips') >= 1 },
  { id: 'eight-skip-champ', name: 'Eight-Skip Champion', desc: 'Win the Tết Cup 2027 at Hội An', test: (s) => !!(s.cup && (s.cup.champion === 'hong' || (s.cup.results || []).filter((r) => r.winner === 'hong').length >= 8)) },
  { id: 'thirty-six-stars', name: 'Thirty-Six Stars', desc: 'Earn all 36 Tactical Trial stars', test: (s) => trialStars(s) >= 36 },
  { id: 'button-kisser', name: 'Button Kisser', desc: 'Stop within 10 cm of the button', test: (s) => stat(s, 'bestDrawCm', 999) <= 10 },
  { id: 'guard-wall', name: 'Guard Wall', desc: 'Hold 3 guards in front of the house at once', test: (s) => stat(s, 'maxGuards') >= 3 },
  { id: 'peel-master', name: 'Peel Master', desc: 'Peel 4 guards in one match', test: (s) => stat(s, 'peels') >= 4 },
  { id: 'come-around-king', name: 'Come-Around King', desc: 'Come around a guard to lie shot rock', test: (s) => stat(s, 'comeArounds') >= 1 },
  { id: 'blank-artist', name: 'Blank Artist', desc: 'Blank an end to keep the hammer', test: (s) => endRows(s).some((r) => r.blank) },
  { id: 'hammer-three', name: 'Hammer Three', desc: 'Score 3 or more with the hammer', test: (s) => endRows(s).some((r) => r.hong >= 3 && r.hammer === 'hong') },
  { id: 'sweep-marathon', name: 'Sweep Marathon', desc: 'Sweep 30 seconds in one match', test: (s) => (s.sweepClock || 0) >= 30 || stat(s, 'sweepSeconds') >= 30 },
  { id: 'lane-weaver', name: 'Lane Weaver', desc: 'Braid a Gold-Jade Knot on the sheet', test: (s) => findLacquerKnots(s.lanes || []).length >= 1 || stat(s, 'knotsMade') >= 1 },
  { id: 'five-end-memory', name: 'Five-End Memory', desc: 'Keep lacquer lanes alive into their 5th end', test: (s) => laneOwnership(s.lanes || []).depth >= 5 },
  { id: 'hall-tour', name: 'Hall Tour', desc: 'Win a cup match in all 4 lacquer halls', test: (s) => !!(s.cup && new Set((s.cup.results || []).filter((r) => r.winner === 'hong').map((r) => r.hall)).size >= 4) },
  { id: 'trial-master', name: 'Trial Master', desc: 'Earn 24 Tactical Trial stars', test: (s) => trialStars(s) >= 24 },
];

function stat(state, key, fallback) {
  const v = state.stats && state.stats[key];
  return typeof v === 'number' ? v : (fallback || 0);
}
function endRows(state) { return (state.endScores || []).filter(Boolean); }
function trialStars(state) {
  if (typeof state.trialStarsTotal === 'number') return state.trialStarsTotal;
  const t = state.trialStars;
  if (Array.isArray(t)) return t.reduce((a, b) => a + (b || 0), 0);
  if (t && typeof t === 'object') return Object.values(t).reduce((a, b) => a + (b || 0), 0);
  return 0;
}

/** 12 Tactical Trials, 36 stars: seeded houses in sheet metres (tee x=36.02, hog x=29.62). */



/**
 * Grade a trial throw. `opts` is optional so existing 3-argument callers keep
 * working; it carries the delivered stone's real path for path-based trials
 * (Trial 8): either the path points array itself, or
 * { path|pathPoints|points, lanes, knots, rodeKnot }. `knots` may be the knot
 * list snapshotted before the throw; without it knots braid from `lanes`
 * (default: the trial's seeded lanes). A null path entry separates throws.
 */
export function evaluateTrial(trial, beforeStones, afterStones, opts) {
  const before = (beforeStones || trial.stones || []).filter((s) => s && s.alive !== false);
  const after = (afterStones || []).filter((s) => s && s.alive !== false);
  const team = trial.team || 'hong';
  const rival = team === 'hong' ? 'bach' : 'hong';
  const removed = before.filter((s) => s.team === rival && !after.some((a) => a.id === s.id)).length;
  const guardsRemoved = before.filter((s) => s.team === rival && isGuard(s) && !after.some((a) => a.id === s.id)).length;
  const own = after.filter((s) => s.team === team);
  const bestCm = own.length ? Math.min.apply(null, own.map((s) => distToTee(s) * 100)) : 999;
  const ownInHouse = own.filter((s) => distToTee(s) <= HOUSE_R + STONE_R * 0.92).length;
  const guardOffsetCm = guardCoverCm(own);
  const freezeGapCm = freezeGap(own, after.filter((s) => s.team === rival));
  const points = countPoints(after, team);
  if (trial.metric === 'knot-ride') {
    return evaluateKnotRide(trial, own, bestCm, ownInHouse, removed, opts);
  }
  let value;
  let unit;
  switch (trial.metric) {
    case 'guard': value = guardOffsetCm; unit = 'cm off the centre line'; break;
    case 'freeze': value = freezeGapCm; unit = 'cm freeze gap'; break;
    case 'peel': value = guardsRemoved * 100 + (ownInHouse ? 0 : 20); unit = 'peel score'; break;
    case 'double':
    case 'takeout': value = removed * 100 + (ownInHouse ? 40 : 0) - Math.min(40, bestCm / 10); unit = 'takeout score'; break;
    case 'hit-roll': value = removed * 100 + (ownInHouse && guardOffsetCm < 70 ? 60 : ownInHouse ? 30 : 0); unit = 'hit-and-roll score'; break;
    case 'steal': value = points * 100 - Math.min(40, bestCm / 5); unit = 'steal score'; break;
    case 'come-around': value = bestCm + (guardsRemoved ? 200 : 0); unit = 'cm from the button'; break;
    default: value = bestCm; unit = 'cm from the button'; break;
  }
  const lower = trial.metric === 'guard' || trial.metric === 'freeze' || trial.metric === 'come-around' || trial.metric === 'button' || trial.metric === 'raise';
  let stars = 0;
  for (let i = 0; i < trial.stars.length; i++) {
    if (lower ? value <= trial.stars[i] : value >= trial.stars[i]) stars = i + 1;
  }
  const shown = Math.round(value);
  return {
    passed: stars >= 1,
    stars,
    value: shown,
    removed,
    summary: stars >= 1
      ? `${trial.name}: ${shown} ${unit} — ${stars}/3 stars.`
      : `${trial.name}: ${shown} ${unit} — not yet, goal is ${trial.goal}.`,
  };
}

/**
 * Trial 8 Gold-Jade Knot Ride: distance alone never scores. The stone path
 * must actually pass through the knot zone (lacquer-lanes hit-test), then
 * 1 star ride the knot, 2 stars ride + finish in the house,
 * 3 stars ride + finish within 30 cm of the button.
 */
function evaluateKnotRide(trial, own, bestCm, ownInHouse, removed, opts) {
  const options = Array.isArray(opts) ? { path: opts } : (opts || {});
  const path = options.path || options.pathPoints || options.points || null;
  const knot = path ? pathKnotHit(path, options.knots || options.lanes || trial.lanes || []) : null;
  const rodeKnot = !!knot || options.rodeKnot === true;
  let stars = 0;
  if (rodeKnot) {
    stars = 1;
    if (ownInHouse > 0) stars = 2;
    if (own.length && bestCm <= 30) stars = 3;
  }
  const shown = Math.round(bestCm);
  const finish = own.length ? `${shown} cm from the button` : 'no stone left in play';
  return {
    passed: stars >= 1,
    stars,
    value: stars,
    removed,
    rodeKnot,
    knot,
    bestCm: shown,
    ownInHouse,
    summary: rodeKnot
      ? `${trial.name}: rode the Gold-Jade Knot, ${finish} — ${stars}/3 stars.`
      : `${trial.name}: missed the Gold-Jade Knot (${finish}) — 0/3 stars, goal is ${trial.goal}.`,
  };
}

export const TRIALS = [
  { id: 'first-draw', n: 1, name: 'First Draw', hall: 'cuu-long', team: 'hong', throws: 1, goal: 'Draw inside the house, closest to the button', metric: 'button', stars: [150, 80, 30], hint: 'Draw weight, gentle curl.', stones: [{ id: 1, team: 'bach', x: 37.20, y: 0.90 }] },
  { id: 'guard-the-door', n: 2, name: 'Guard the Door', hall: 'cuu-long', team: 'hong', throws: 1, goal: 'Park a centre guard in front of the shot rock', metric: 'guard', stars: [70, 40, 20], hint: 'Guard weight, dead centre.', stones: [{ id: 1, team: 'bach', x: 36.02, y: 0.00 }] },
  { id: 'open-takeout', n: 3, name: 'Open Takeout', hall: 'ha-noi', team: 'hong', throws: 1, goal: 'Remove the Bạch stone and stay in the house', metric: 'takeout', stars: [80, 120, 135], hint: 'Hack weight, hit it square.', stones: [{ id: 1, team: 'bach', x: 35.85, y: 0.35 }] },
  { id: 'freeze-frame', n: 4, name: 'Freeze Frame', hall: 'da-lat', team: 'hong', throws: 1, goal: 'Freeze tight against the Bạch shot rock', metric: 'freeze', stars: [40, 20, 8], hint: 'Draw weight plus a whisper.', stones: [{ id: 1, team: 'bach', x: 35.70, y: 0.25 }] },
  { id: 'double-trouble', n: 5, name: 'Double Trouble', hall: 'hue', team: 'hong', throws: 1, goal: 'Remove 2 rival stones with one stone', metric: 'double', stars: [100, 200, 235], hint: 'Drive the front stone into the back one.', stones: [{ id: 1, team: 'bach', x: 35.55, y: 0.20 }, { id: 2, team: 'bach', x: 36.35, y: 0.55 }, { id: 3, team: 'hong', x: 34.60, y: -0.90 }] },
  { id: 'come-around-button', n: 6, name: 'Come-Around Button', hall: 'hue', team: 'hong', throws: 1, goal: 'Curl around the guard onto the button', metric: 'come-around', stars: [120, 60, 25], hint: 'Sweep late to hold the curl around.', stones: [{ id: 1, team: 'bach', x: 33.60, y: 0.10 }, { id: 2, team: 'bach', x: 36.30, y: -0.50 }] },
  { id: 'raise-the-guard', n: 7, name: 'Raise the Guard', hall: 'cuu-long', team: 'hong', throws: 1, goal: 'Raise your guard into the house, closest to the button', metric: 'raise', stars: [100, 50, 20], hint: 'Tap your own guard straight back.', stones: [{ id: 1, team: 'hong', x: 33.40, y: 0.55 }, { id: 2, team: 'bach', x: 36.10, y: -0.20 }] },
  { id: 'gold-jade-knot-ride', n: 8, name: 'Gold-Jade Knot Ride', hall: 'hue', team: 'hong', throws: 1, goal: 'Ride the Gold-Jade Knot, then finish in the house', metric: 'knot-ride', stars: [1, 2, 3], hint: 'Your path must pass through the knot: ride it, land in the house, then within 30 cm of the button.', stones: [{ id: 1, team: 'bach', x: 36.45, y: 0.75 }], lanes: [{ team: 'hong', points: [{ x: 30.60, y: -0.85 }, { x: 32.80, y: -0.30 }, { x: 35.10, y: 0.12 }] }, { team: 'bach', points: [{ x: 30.60, y: 0.85 }, { x: 32.80, y: 0.30 }, { x: 35.10, y: -0.18 }] }] },
  { id: 'hit-roll-cover', n: 9, name: 'Hit & Roll Cover', hall: 'ha-noi', team: 'hong', throws: 1, goal: 'Take out the Bạch stone and roll behind your guard', metric: 'hit-roll', stars: [100, 140, 160], hint: 'Thin hit, roll to the covered side.', stones: [{ id: 1, team: 'bach', x: 35.80, y: 0.60 }, { id: 2, team: 'hong', x: 33.80, y: -0.40 }] },
  { id: 'peel-the-wall', n: 10, name: 'Peel the Wall', hall: 'ha-noi', team: 'hong', throws: 2, goal: 'Peel both Bạch guards out of the Free Guard Zone', metric: 'peel', stars: [100, 200, 220], hint: 'Peel weight, shooter rolls out too.', stones: [{ id: 1, team: 'bach', x: 33.20, y: 0.45 }, { id: 2, team: 'bach', x: 33.90, y: -0.55 }, { id: 3, team: 'bach', x: 36.02, y: 0.00 }] },
  { id: 'steal-without-hammer', n: 11, name: 'Steal Without Hammer', hall: 'da-lat', team: 'hong', throws: 2, hammer: 'bach', goal: 'Score without the hammer', metric: 'steal', stars: [80, 95, 180], hint: 'Bury one behind cover and defend it.', stones: [{ id: 1, team: 'bach', x: 36.40, y: -0.60 }, { id: 2, team: 'bach', x: 33.70, y: 0.30 }] },
  { id: 'imperial-last-stone', n: 12, name: 'Imperial Last Stone', hall: 'hue', team: 'hong', throws: 1, hammer: 'hong', goal: 'Last stone: finish closest to the button in a crowded house', metric: 'button', stars: [100, 45, 15], hint: 'Everything you have learned, one stone.', stones: [{ id: 1, team: 'bach', x: 35.80, y: 0.30 }, { id: 2, team: 'bach', x: 36.35, y: -0.45 }, { id: 3, team: 'hong', x: 36.55, y: 0.65 }, { id: 4, team: 'bach', x: 33.80, y: -0.15 }, { id: 5, team: 'hong', x: 34.90, y: 1.05 }] },
];

const TEE_X = 36.02;
const HOG_X = 29.62;
const HOUSE_R = 1.829;
const STONE_R = 0.292;

function distToTee(s) { return Math.hypot(s.x - TEE_X, s.y); }
function isGuard(s) { return s.x >= HOG_X && distToTee(s) > HOUSE_R + STONE_R * 0.2 && s.x < TEE_X; }
function guardCoverCm(own) {
  const guards = own.filter(isGuard);
  if (!guards.length) return 999;
  return Math.min.apply(null, guards.map((s) => Math.abs(s.y) * 100));
}
function freezeGap(own, rivalStones) {
  if (!own.length || !rivalStones.length) return 999;
  let best = 999;
  for (let i = 0; i < own.length; i++) {
    for (let j = 0; j < rivalStones.length; j++) {
      const gap = (Math.hypot(own[i].x - rivalStones[j].x, own[i].y - rivalStones[j].y) - 2 * STONE_R) * 100;
      if (gap < best) best = gap;
    }
  }
  return Math.max(0, best);
}
function countPoints(stones, team) {
  const measured = stones
    .map((s) => ({ team: s.team, d: distToTee(s) }))
    .filter((m) => m.d <= HOUSE_R + STONE_R * 0.92)
    .sort((a, b) => a.d - b.d);
  if (!measured.length || measured[0].team !== team) return 0;
  let n = 0;
  while (n < measured.length && measured[n].team === team) n += 1;
  return n;
}

/** Bright per-hall backdrop art for the four lacquer halls (v7-M2 F2). */



/** Art direction per hall: badge, ice tint, light, crowd, border, accent and sky. */
export const HALL_ART = {
  'da-lat': {
    id: 'da-lat',
    name: 'Đà Lạt Pine Sheet',
    badge: 'ĐÀ LẠT · PINE SHEET',
    iceTint: '#DFF2F7',
    light: ['#BFE6F5', '#FFF3C4'],
    crowd: ['#2E7D5B', '#7FB069', '#A8DADC', '#F2D16B', '#457B9D', '#EAF6F6'],
    border: '#2E7D5B',
    accent: '#2E7D5B',
    sky: '#9FD3EA',
  },
  hue: {
    id: 'hue',
    name: 'Huế Imperial Rink',
    badge: 'HUẾ · IMPERIAL RINK',
    iceTint: '#F3E8F7',
    light: ['#FFD27A', '#C77DBB'],
    crowd: ['#D7263D', '#F2D16B', '#9D4EDD', '#FF8C42', '#FFF1D6', '#7A3E9D'],
    border: '#7A3E9D',
    accent: '#7A3E9D',
    sky: '#7B4B9E',
  },
  'hoi-an': {
    id: 'hoi-an',
    name: 'Hội An Lantern Sheet',
    badge: 'HỘI AN · LANTERN SHEET',
    iceTint: '#FFF1D6',
    light: ['#FFD98A', '#FF9E6B'],
    crowd: ['#F2C14E', '#E76F51', '#2A9D8F', '#D7263D', '#FFF3D6', '#F4A261'],
    border: '#C9A227',
    accent: '#E8B33C',
    sky: '#FFC98A',
  },
  'cuu-long': {
    id: 'cuu-long',
    name: 'Cửu Long Ice Hall',
    badge: 'CỬU LONG · RIVER HALL',
    iceTint: '#FFF1D6',
    light: ['#FFD98A', '#FF9E6B'],
    crowd: ['#F2C14E', '#E76F51', '#2A9D8F', '#D7263D', '#FFF3D6', '#F4A261'],
    border: '#C9A227',
    accent: '#C9A227',
    sky: '#FFB36B',
  },
  'ha-noi': {
    id: 'ha-noi',
    name: 'Hà Nội Red Pavilion',
    badge: 'HÀ NỘI · RED PAVILION',
    iceTint: '#FDECEC',
    light: ['#FFD9A0', '#FFB3A7'],
    crowd: ['#D7263D', '#B3261E', '#F2D16B', '#2A7F6F', '#FFF1D6', '#8C4A2F'],
    border: '#D7263D',
    accent: '#D7263D',
    sky: '#F6D9A8',
  },
};

/** Hall art for a screenshot shot: cover Đà Lạt, aim Hà Nội, replay Huế, cup Hội An. */
export function hallArtForShot(shot) {
  const raw = shot && typeof shot === 'object'
    ? (shot.kind || shot.shot || shot.id || shot.name || '')
    : shot;
  const key = String(raw || '').toLowerCase();
  if (key.includes('aim')) return HALL_ART['ha-noi'];
  if (key.includes('replay')) return HALL_ART.hue;
  if (key.includes('cup')) return HALL_ART['hoi-an'];
  return HALL_ART['da-lat'];
}

/** Paint the hall sky, border bands and motifs around the ice inside rect. */
export function paintHallBackdrop(ctx, art, rect) {
  if (!ctx) return;
  const a = resolveArt(art);
  const r = normRect(rect);
  const band = Math.min(64, Math.max(36, r.h * 0.08));
  const side = Math.min(28, Math.max(16, r.w * 0.022));
  const bottom = Math.min(34, Math.max(22, r.h * 0.04));
  const g = { x: r.x, y: r.y, w: r.w, h: r.h, band, side, bottom };
  ctx.save();
  ctx.beginPath();
  ctx.rect(r.x, r.y, r.w, r.h);
  ctx.clip();
  ctx.globalAlpha = 1;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // Faint ice tint only: the central ice stays readable whichever
  // order the caller paints backdrop and sheet in.
  ctx.fillStyle = alpha(a.iceTint, 0.08);
  ctx.fillRect(r.x, r.y, r.w, r.h);
  // Sky in the top band, brightening toward the ice.
  const sky = ctx.createLinearGradient(r.x, r.y, r.x, r.y + band);
  sky.addColorStop(0, a.sky);
  sky.addColorStop(1, mix(a.sky, '#FFFFFF', 0.45));
  ctx.fillStyle = sky;
  ctx.fillRect(r.x, r.y, r.w, band);
  // Border bands down both sides and along the bottom edge.
  const edge = ctx.createLinearGradient(r.x, r.y, r.x, r.y + r.h);
  edge.addColorStop(0, mix(a.border, '#FFFFFF', 0.14));
  edge.addColorStop(0.55, a.border);
  edge.addColorStop(1, mix(a.border, '#000000', 0.18));
  ctx.fillStyle = edge;
  ctx.fillRect(r.x, r.y + band, side, r.h - band);
  ctx.fillRect(r.x + r.w - side, r.y + band, side, r.h - band);
  ctx.fillRect(r.x, r.y + r.h - bottom, r.w, bottom);
  if (a.id === 'hue') paintHue(ctx, a, g);
  else if (a.id === 'cuu-long' || a.id === 'hoi-an') paintCuuLong(ctx, a, g);
  else if (a.id === 'ha-noi') paintHaNoi(ctx, a, g);
  else paintDaLat(ctx, a, g);
  paintTrim(ctx, a, g);
  crowdRow(ctx, a, g);
  ctx.restore();
}

/** Wash a subtle diagonal light gradient over rect, alpha at most 0.18. */
export function paintHallLight(ctx, art, rect) {
  if (!ctx) return;
  const a = resolveArt(art);
  const r = normRect(rect);
  ctx.save();
  ctx.beginPath();
  ctx.rect(r.x, r.y, r.w, r.h);
  ctx.clip();
  const grad = ctx.createLinearGradient(r.x, r.y, r.x + r.w, r.y + r.h);
  grad.addColorStop(0, a.light[0]);
  grad.addColorStop(0.55, mix(a.light[0], a.light[1], 0.5));
  grad.addColorStop(1, a.light[1]);
  ctx.globalAlpha = 0.15;
  ctx.fillStyle = grad;
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.restore();
}

/** Draw the hall name pill badge at x, y and return its box. */
export function paintHallBadge(ctx, art, x, y) {
  const a = resolveArt(art);
  const label = a.badge || a.name;
  const size = 15;
  const px = Number.isFinite(x) ? x : 0;
  const py = Number.isFinite(y) ? y : 0;
  if (!ctx) return { x: px, y: py, w: labelWidth(size, label) + 44, h: 30 };
  ctx.save();
  ctx.font = `800 ${size}px ${SANS}`;
  const measured = ctx.measureText ? ctx.measureText(label).width : labelWidth(size, label);
  const w = Math.ceil(measured) + 44;
  const h = 30;
  roundRect(ctx, px, py + 2, w, h, 15);
  ctx.fillStyle = 'rgba(43,27,18,0.18)';
  ctx.fill();
  roundRect(ctx, px, py, w, h, 15);
  ctx.fillStyle = '#FFF8EC';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = a.accent;
  ctx.stroke();
  circle(ctx, px + 16, py + h / 2, 6, a.accent);
  circle(ctx, px + 16, py + h / 2, 2.4, '#FFF8EC');
  ctx.font = `800 ${size}px ${SANS}`;
  ctx.fillStyle = '#2B1B12';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, px + 28, py + h / 2 + 1);
  ctx.restore();
  return { x: px, y: py, w, h };
}

/** Đà Lạt morning: pine silhouettes and mist under a cool blue sky. */
function paintDaLat(ctx, a, g) {
  const base = g.y + g.band;
  circle(ctx, g.x + g.w * 0.84, g.y + 22, 30, alpha('#FFF3C4', 0.45));
  circle(ctx, g.x + g.w * 0.84, g.y + 22, 15, '#FFF8DC');
  let i = 0;
  for (let x = g.x + 20; x < g.x + g.w; x += 44, i++) {
    pine(ctx, x, base, 30 + ((i * 29) % 20), 32, alpha('#4E8D7C', 0.6));
  }
  mist(ctx, g.x, g.y + 14, g.w, 11, 0.45);
  i = 0;
  for (let x = g.x + 34; x < g.x + g.w; x += 64, i++) {
    pine(ctx, x, base, 42 + ((i * 23) % 16), 38, i % 2 ? '#2E7D5B' : '#1E5B43');
  }
  mist(ctx, g.x, base - 15, g.w, 10, 0.38);
  for (let y = base + 58; y < g.y + g.h - g.bottom; y += 108) {
    pine(ctx, g.x + g.side / 2, y, 42, 22, '#1E5B43');
    pine(ctx, g.x + g.w - g.side / 2, y + 40, 42, 22, '#1E5B43');
    circle(ctx, g.x + g.side / 2, y - 52, 5, alpha('#FFFFFF', 0.5));
    circle(ctx, g.x + g.w - g.side / 2, y - 12, 5, alpha('#FFFFFF', 0.5));
  }
  ctx.fillStyle = '#256B4E';
  ctx.fillRect(g.x, g.y + g.h - g.bottom, g.w, g.bottom);
  i = 0;
  for (let x = g.x + 30; x < g.x + g.w; x += 72, i++) {
    pine(ctx, x, g.y + g.h - 2, g.bottom - 6, 26, alpha('#123D2B', 0.75));
  }
  mist(ctx, g.x, g.y + g.h - g.bottom + 2, g.w, 8, 0.35);
}

/** Huế night: red and gold lanterns glowing over a purple dusk gate. */
function paintHue(ctx, a, g) {
  const base = g.y + g.band;
  const cx = g.x + g.w / 2;
  circle(ctx, g.x + g.w * 0.1, g.y + 20, 22, alpha('#FFF1D6', 0.35));
  circle(ctx, g.x + g.w * 0.1, g.y + 20, 11, '#FFF6E0');
  // Imperial gate silhouette behind the lantern strings.
  const gw = Math.min(360, g.w * 0.32);
  ctx.fillStyle = '#4A2566';
  ctx.fillRect(cx - gw / 2, base - 26, gw, 26);
  ctx.fillStyle = '#C9A227';
  ctx.fillRect(cx - gw / 2, base - 28, gw, 3);
  ctx.beginPath();
  ctx.moveTo(cx - gw / 2 - 20, base - 24);
  ctx.quadraticCurveTo(cx - gw * 0.34, base - 40, cx - gw * 0.3, base - 48);
  ctx.lineTo(cx + gw * 0.3, base - 48);
  ctx.quadraticCurveTo(cx + gw * 0.34, base - 40, cx + gw / 2 + 20, base - 24);
  ctx.lineTo(cx + gw / 2 - 6, base - 18);
  ctx.lineTo(cx - gw / 2 + 6, base - 18);
  ctx.closePath();
  ctx.fillStyle = '#2E1A47';
  ctx.fill();
  ctx.strokeStyle = '#F2D16B';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(cx - gw * 0.3, base - 48);
  ctx.lineTo(cx + gw * 0.3, base - 48);
  ctx.stroke();
  circle(ctx, cx - gw * 0.3, base - 50, 4, '#F2D16B');
  circle(ctx, cx + gw * 0.3, base - 50, 4, '#F2D16B');
  ctx.fillStyle = '#D7263D';
  ctx.fillRect(cx - 17, base - 24, 34, 24);
  ctx.strokeStyle = '#F2D16B';
  ctx.lineWidth = 2;
  ctx.strokeRect(cx - 17, base - 24, 34, 24);
  const lanternColors = ['#D7263D', '#F2D16B', '#FF8C42', '#E75480'];
  lanternString(ctx, g.x + 8, g.y + 8, g.x + g.w - 8, g.y + 8, 13,
    Math.max(6, Math.floor(g.w / 96)), lanternColors, 8);
  lanternString(ctx, g.x + 30, g.y + 26, g.x + g.w - 30, g.y + 26, 9,
    Math.max(5, Math.floor(g.w / 118)), lanternColors.slice().reverse(), 7);
  let i = 0;
  for (let y = base + 52; y < g.y + g.h - g.bottom; y += 94, i++) {
    lantern(ctx, g.x + g.side / 2, y, 9, lanternColors[i % lanternColors.length]);
    lantern(ctx, g.x + g.w - g.side / 2, y + 42, 9, lanternColors[(i + 2) % lanternColors.length]);
  }
  ctx.fillStyle = '#3D2059';
  ctx.fillRect(g.x, g.y + g.h - g.bottom, g.w, g.bottom);
  reflections(ctx, g.x + 14, g.y + g.h - g.bottom + 3, g.w - 28, ['#F2D16B', '#D7263D', '#FF8C42']);
}

/** Cửu Long / Hội An sunset: yellow walls, lantern strings, river reflections. */
function paintCuuLong(ctx, a, g) {
  const base = g.y + g.band;
  circle(ctx, g.x + g.w * 0.5, g.y + 30, 34, alpha('#FF9E6B', 0.5));
  circle(ctx, g.x + g.w * 0.5, g.y + 30, 19, '#FFD98A');
  const walls = ['#F6C453', '#F2D16B', '#EFAF4A', '#F7D774'];
  const roofs = ['#B5522D', '#8C4A2F', '#2A7F6F', '#A63D2A'];
  let hx = g.x + 10;
  let i = 0;
  while (hx < g.x + g.w - 46) {
    const hw = 76 + ((i * 37) % 36);
    roofHouse(ctx, hx, base, Math.min(hw, g.x + g.w - hx - 6),
      36 + ((i * 19) % 14), walls[i % walls.length], roofs[i % roofs.length], '#2A7F6F');
    hx += hw + 8;
    i++;
  }
  const lanternColors = ['#D7263D', '#F2D16B', '#2A9D8F', '#FF8C42', '#E75480'];
  lanternString(ctx, g.x + 8, g.y + 7, g.x + g.w - 8, g.y + 7, 12,
    Math.max(6, Math.floor(g.w / 92)), lanternColors, 7.5);
  lanternString(ctx, g.x + 36, g.y + 24, g.x + g.w - 36, g.y + 24, 8,
    Math.max(5, Math.floor(g.w / 124)), lanternColors.slice().reverse(), 6.5);
  i = 0;
  for (let y = base + 50; y < g.y + g.h - g.bottom; y += 96, i++) {
    ctx.fillStyle = alpha('#FFF3D6', 0.55);
    ctx.fillRect(g.x + 4, y - 26, g.side - 8, 52);
    ctx.fillRect(g.x + g.w - g.side + 4, y + 16, g.side - 8, 52);
    lantern(ctx, g.x + g.side / 2, y, 8.5, lanternColors[i % lanternColors.length]);
    lantern(ctx, g.x + g.w - g.side / 2, y + 42, 8.5, lanternColors[(i + 3) % lanternColors.length]);
  }
  const river = ctx.createLinearGradient(g.x, g.y + g.h - g.bottom, g.x, g.y + g.h);
  river.addColorStop(0, '#2A9D8F');
  river.addColorStop(1, '#1F6F8B');
  ctx.fillStyle = river;
  ctx.fillRect(g.x, g.y + g.h - g.bottom, g.w, g.bottom);
  reflections(ctx, g.x + 14, g.y + g.h - g.bottom + 3, g.w - 28,
    ['#FFD98A', '#FF9E6B', '#FFF3D6', '#F2C14E']);
}

/** Hà Nội: lacquer red pillars framing old quarter rooftops. */
function paintHaNoi(ctx, a, g) {
  const base = g.y + g.band;
  const walls = ['#FFF1D6', '#F6D9A8', '#F2C14E', '#EFE3C8'];
  const roofs = ['#4A6572', '#B5522D', '#2A7F6F', '#6B4A2F'];
  let hx = g.x + 8;
  let i = 0;
  while (hx < g.x + g.w - 42) {
    const hw = 70 + ((i * 41) % 34);
    roofHouse(ctx, hx, base, Math.min(hw, g.x + g.w - hx - 6),
      38 + ((i * 17) % 14), walls[i % walls.length], roofs[i % roofs.length], '#B3261E');
    hx += hw + 6;
    i++;
  }
  for (let k = 1; k < 6; k++) {
    pillar(ctx, g.x + (g.w * k) / 6 - 5, g.y + 8, 10, g.band - 8, '#B3261E');
  }
  bunting(ctx, g.x + 10, g.y + 6, g.x + g.w - 10, g.y + 6, 12,
    Math.max(10, Math.floor(g.w / 64)), ['#D7263D', '#F2D16B', '#2A7F6F']);
  pillar(ctx, g.x + 5, base, g.side - 10, g.h - g.band - g.bottom, '#B3261E');
  pillar(ctx, g.x + g.w - g.side + 5, base, g.side - 10, g.h - g.band - g.bottom, '#B3261E');
  ctx.fillStyle = '#7A1712';
  ctx.fillRect(g.x, g.y + g.h - g.bottom, g.w, g.bottom);
  for (let x = g.x + 22; x < g.x + g.w - 10; x += 44) {
    diamond(ctx, x, g.y + g.h - g.bottom / 2, 6, alpha('#F2D16B', 0.85));
  }
}

/** Border trim: diamond band, crowd-colour side dots and the inner frame. */
function paintTrim(ctx, a, g) {
  let i = 0;
  for (let x = g.x + 18; x < g.x + g.w - 8; x += 28, i++) {
    diamond(ctx, x, g.y + g.band - 7, 5, i % 2 ? '#FFF8EC' : a.accent);
  }
  i = 0;
  for (let y = g.y + g.band + 20; y < g.y + g.h - g.bottom - 6; y += 30, i++) {
    circle(ctx, g.x + g.side - 6, y, 3, a.crowd[i % a.crowd.length]);
    circle(ctx, g.x + g.w - g.side + 6, y + 14, 3, a.crowd[(i + 3) % a.crowd.length]);
  }
  ctx.strokeStyle = alpha(a.accent, 0.75);
  ctx.lineWidth = 2;
  ctx.strokeRect(g.x + g.side, g.y + g.band, g.w - g.side * 2, g.h - g.band - g.bottom);
  ctx.strokeStyle = a.border;
  ctx.lineWidth = 3;
  ctx.strokeRect(g.x + 1.5, g.y + 1.5, g.w - 3, g.h - 3);
}

/** Audience heads and shoulders in the hall crowd palette along the bottom. */
function crowdRow(ctx, a, g) {
  let i = 0;
  for (let x = g.x + 14; x < g.x + g.w - 6; x += 21, i++) {
    const color = a.crowd[i % a.crowd.length];
    const lift = (i * 13) % 4;
    ctx.beginPath();
    ctx.arc(x, g.y + g.h - 1, 9, Math.PI, 0);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    circle(ctx, x, g.y + g.h - 13 - lift, 5.5, '#F2C49B');
    ctx.beginPath();
    ctx.arc(x, g.y + g.h - 14 - lift, 5.5, Math.PI, 0);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }
}

/** One layered pine silhouette standing on base. */
function pine(ctx, x, base, h, w, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x - 1.5, base - 6, 3, 6);
  for (let i = 0; i < 3; i++) {
    const tierW = w * (1 - i * 0.24);
    const tierBase = base - 4 - i * h * 0.27;
    ctx.beginPath();
    ctx.moveTo(x - tierW / 2, tierBase);
    ctx.lineTo(x, tierBase - h * 0.42);
    ctx.lineTo(x + tierW / 2, tierBase);
    ctx.closePath();
    ctx.fill();
  }
}

/** One wavy translucent mist band. */
function mist(ctx, x, y, w, h, a) {
  ctx.fillStyle = `rgba(255,255,255,${a})`;
  ctx.beginPath();
  ctx.moveTo(x, y + h * 0.5);
  const seg = 6;
  for (let i = 1; i <= seg; i++) {
    ctx.quadraticCurveTo(
      x + (w * (i - 0.5)) / seg, y + (i % 2 ? 0 : h),
      x + (w * i) / seg, y + h * 0.5);
  }
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x, y + h);
  ctx.closePath();
  ctx.fill();
}

/** One glowing round lantern with ribs, caps and a tassel. */
function lantern(ctx, x, y, r, body) {
  circle(ctx, x, y, r * 1.7, alpha('#FFD27A', 0.32));
  circle(ctx, x, y, r, body);
  ctx.strokeStyle = 'rgba(43,27,18,0.28)';
  ctx.lineWidth = 1;
  for (let k = -1; k <= 1; k++) {
    ctx.beginPath();
    ctx.moveTo(x + k * r * 0.45, y - r * 0.85);
    ctx.quadraticCurveTo(x + k * r * 0.78, y, x + k * r * 0.45, y + r * 0.85);
    ctx.stroke();
  }
  ctx.fillStyle = '#C9A227';
  ctx.fillRect(x - r * 0.45, y - r - 3, r * 0.9, 4);
  ctx.fillRect(x - r * 0.45, y + r - 1, r * 0.9, 4);
  ctx.strokeStyle = '#C9A227';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x, y + r + 3);
  ctx.lineTo(x, y + r + 9);
  ctx.stroke();
  circle(ctx, x - r * 0.35, y - r * 0.35, r * 0.22, 'rgba(255,255,255,0.55)');
}

/** Lanterns hanging from one sagging string between two points. */
function lanternString(ctx, x1, y1, x2, y2, sag, count, colors, r) {
  const cx = (x1 + x2) / 2;
  const cy = (y1 + y2) / 2 + sag * 2;
  ctx.strokeStyle = 'rgba(43,27,18,0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo(cx, cy, x2, y2);
  ctx.stroke();
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const px = (1 - t) * (1 - t) * x1 + 2 * (1 - t) * t * cx + t * t * x2;
    const py = (1 - t) * (1 - t) * y1 + 2 * (1 - t) * t * cy + t * t * y2;
    lantern(ctx, px, py + r + 4, r, colors[i % colors.length]);
  }
}

/** Triangle bunting flags hanging from one sagging string. */
function bunting(ctx, x1, y1, x2, y2, sag, count, colors) {
  const cx = (x1 + x2) / 2;
  const cy = (y1 + y2) / 2 + sag * 2;
  ctx.strokeStyle = 'rgba(43,27,18,0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo(cx, cy, x2, y2);
  ctx.stroke();
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const px = (1 - t) * (1 - t) * x1 + 2 * (1 - t) * t * cx + t * t * x2;
    const py = (1 - t) * (1 - t) * y1 + 2 * (1 - t) * t * cy + t * t * y2;
    ctx.beginPath();
    ctx.moveTo(px - 8, py);
    ctx.lineTo(px + 8, py);
    ctx.lineTo(px, py + 14);
    ctx.closePath();
    ctx.fillStyle = colors[i % colors.length];
    ctx.fill();
  }
}

/** One old-quarter house: wall, shuttered windows, tiled roof and door. */
function roofHouse(ctx, x, base, w, h, wall, roof, trim) {
  const wallH = h * 0.62;
  ctx.fillStyle = wall;
  ctx.fillRect(x, base - wallH, w, wallH);
  ctx.fillStyle = trim;
  const wins = Math.max(2, Math.floor(w / 30));
  for (let i = 0; i < wins; i++) {
    const wx = x + ((i + 0.5) * w) / wins - 6;
    ctx.fillRect(wx, base - wallH + 6, 12, 14);
    ctx.fillStyle = 'rgba(255,248,236,0.85)';
    ctx.fillRect(wx + 2, base - wallH + 8, 8, 10);
    ctx.fillStyle = trim;
  }
  ctx.fillStyle = '#5A3A28';
  ctx.fillRect(x + w / 2 - 7, base - 16, 14, 16);
  ctx.beginPath();
  ctx.moveTo(x - 5, base - wallH + 3);
  ctx.lineTo(x + w * 0.18, base - h);
  ctx.lineTo(x + w * 0.82, base - h);
  ctx.lineTo(x + w + 5, base - wallH + 3);
  ctx.lineTo(x + w - 2, base - wallH + 8);
  ctx.lineTo(x + 2, base - wallH + 8);
  ctx.closePath();
  ctx.fillStyle = roof;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,248,236,0.35)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 5; i++) {
    ctx.beginPath();
    ctx.moveTo(x + (w * i) / 5, base - h + 3);
    ctx.lineTo(x + (w * i) / 5, base - wallH + 6);
    ctx.stroke();
  }
  ctx.strokeStyle = '#C9A227';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + w * 0.18, base - h);
  ctx.lineTo(x + w * 0.82, base - h);
  ctx.stroke();
}

/** One lacquer pillar with gold capital, bands and base. */
function pillar(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(x + w * 0.18, y, Math.max(2, w * 0.2), h);
  ctx.fillStyle = '#C9A227';
  ctx.fillRect(x - 2, y, w + 4, 7);
  ctx.fillRect(x - 2, y + h - 7, w + 4, 7);
  for (let yy = y + 120; yy < y + h - 20; yy += 120) {
    ctx.fillRect(x - 2, yy, w + 4, 5);
  }
}

/** Shimmering horizontal reflection dashes on a river band. */
function reflections(ctx, x, y, w, colors) {
  ctx.lineWidth = 3;
  for (let row = 0; row < 3; row++) {
    let i = row;
    for (let dx = (row * 37) % 60; dx < w - 20; dx += 58 + ((i * 29) % 34), i++) {
      ctx.strokeStyle = alpha(colors[i % colors.length], 0.8);
      ctx.beginPath();
      ctx.moveTo(x + dx, y + row * 7);
      ctx.lineTo(x + dx + 18 + ((i * 17) % 24), y + row * 7);
      ctx.stroke();
    }
  }
}

/** One filled circle. */
function circle(ctx, x, y, r, fill) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

/** One filled diamond centred on x, y. */
function diamond(ctx, x, y, r, fill) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r, y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

/** Resolve an art object, hall id or null into a complete hall art record. */
function resolveArt(art) {
  if (typeof art === 'string' && HALL_ART[art]) return HALL_ART[art];
  if (art && typeof art === 'object') {
    const base = HALL_ART[art.id] || HALL_ART['da-lat'];
    return {
      ...base,
      ...art,
      light: art.light || base.light,
      crowd: art.crowd || base.crowd,
    };
  }
  return HALL_ART['da-lat'];
}

/** Normalise a rect, defaulting to the full 1280x800 frame. */
function normRect(rect) {
  const r = rect && typeof rect === 'object' ? rect : {};
  return {
    x: Number.isFinite(r.x) ? r.x : 0,
    y: Number.isFinite(r.y) ? r.y : 0,
    w: Number.isFinite(r.w) && r.w > 0 ? r.w : 1280,
    h: Number.isFinite(r.h) && r.h > 0 ? r.h : 800,
  };
}

/** Parse a #RRGGBB colour into red, green and blue channels. */
function hexRgb(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(String(hex || ''));
  if (!m) return [255, 248, 236];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Blend two hex colours by t into an rgb() string. */
function mix(a, b, t) {
  const A = hexRgb(a);
  const B = hexRgb(b);
  const c = A.map((v, i) => Math.round(v + (B[i] - v) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

/** A hex colour at the given alpha as an rgba() string. */
function alpha(hex, a) {
  const c = hexRgb(hex);
  return `rgba(${c[0]},${c[1]},${c[2]},${a})`;
}

/** HOUSE CAM: broadcast PiP that measures the button in centimetres.
 *
 * A rounded lacquer picture-in-picture (~260x170) for the top-right of
 * the ice on the cover and the replay: zoomed top view of the house
 * drawn from the real stone positions, a measuring line from the
 * button to the two nearest stones, and the label
 * "SHOT ROCK 12 cm · #2 38 cm".
 *
 * Centimetre convention (the measure-stick number): cm is the gap
 * between the tee and the nearest EDGE of the stone,
 *   cm = round(max(0, centreDistanceToTee - stone.r) * 100)
 * where stone.r is the physics radius (SHEET.stoneR = 0.292 m unless
 * the stone carries its own r). A stone covering the button reads
 * 0 cm. centreCm keeps the centre-to-tee distance for QA cross-checks
 * against physics (centreCm - r*100 ~= cm, before rounding/clamping).
 * "In the house" mirrors rules.js measureButtonDistances:
 * centreDistance <= SHEET.houseR + stone.r * 0.92.
 */





/** Canonical PiP size; paintHouseCam scales its insides to any rect. */
export const HOUSE_CAM = { w: 260, h: 170 };

/**
 * Every live stone measured to the button, nearest first.
 * Accepts the match state or a bare stones array (replay afterStones).
 * Returns [{ id, team, cm, centreCm, inHouse }] sorted by cm.
 */
export function houseCamMeasurements(state) {
  const stones = Array.isArray(state) ? state : (state && state.stones) || [];
  const out = [];
  for (let i = 0; i < stones.length; i++) {
    const stone = stones[i];
    if (!stone || stone.alive === false) continue;
    if (!Number.isFinite(stone.x) || !Number.isFinite(stone.y)) continue;
    const r = Number.isFinite(stone.r) && stone.r > 0 ? stone.r : SHEET.stoneR;
    const centre = Math.hypot(stone.x - SHEET.teeX, stone.y);
    out.push({
      id: stone.id,
      team: stone.team === 'bach' ? 'bach' : 'hong',
      cm: Math.round(Math.max(0, centre - r) * 100),
      centreCm: Math.round(centre * 100),
      inHouse: centre <= SHEET.houseR + r * 0.92,
      // Kept for the painter (line endpoints); harmless for QA readers.
      x: stone.x,
      y: stone.y,
      r,
      handle: stone.handle || 0,
    });
  }
  out.sort((a, b) => a.cm - b.cm || a.centreCm - b.centreCm);
  return out;
}

/** The footer measure label, e.g. "SHOT ROCK 12 cm · #2 38 cm". */
export function houseCamLabel(state) {
  const measured = houseCamMeasurements(state);
  return labelOf(measured);
}

function labelOf(measured) {
  const shot = measured.find((m) => m.inHouse) || null;
  if (!shot) {
    return measured.length
      ? `NEAREST ${measured[0].cm} cm · NO SHOT ROCK`
      : 'NO STONE IN HOUSE';
  }
  const second = measured.find((m) => m !== shot) || null;
  return second
    ? `SHOT ROCK ${shot.cm} cm · #2 ${second.cm} cm`
    : `SHOT ROCK ${shot.cm} cm`;
}

/** Top-right PiP rect inside an ice rect ({x,y,w,h} or {l,t,r,b}). */
export function houseCamRect(bounds, margin) {
  const b = normRect_se_cam_measures_cm(bounds, { x: 0, y: 0, w: 1280, h: 800 });
  const m = Number.isFinite(margin) ? margin : 10;
  return {
    x: b.x + b.w - HOUSE_CAM.w - m,
    y: b.y + m,
    w: HOUSE_CAM.w,
    h: HOUSE_CAM.h,
  };
}

/**
 * Paint the HOUSE CAM PiP into rect ({x,y,w,h}; defaults 260x170).
 * Records a 'house-cam' layout box (plus the footer label box) via
 * layout-log, and returns the normalized rect actually painted.
 * Stones in the PiP are deliberately NOT noteStone'd: they are a
 * second view of stones the main painter already recorded.
 */
export function paintHouseCam(ctx, state, rect) {
  const box = normRect_se_cam_measures_cm(rect, { x: 0, y: 0, w: HOUSE_CAM.w, h: HOUSE_CAM.h });
  if (!ctx) return box;
  const measured = houseCamMeasurements(state);
  const shot = measured.find((m) => m.inHouse) || null;
  const second = shot ? measured.find((m) => m !== shot) || null : measured[1] || null;
  const nearest = shot || measured[0] || null;

  const { x, y, w, h } = box;
  const headerH = Math.max(20, Math.round(h * 0.13));
  const footerH = Math.max(26, Math.round(h * 0.165));
  const viewH = h - headerH - footerH;
  const diameter = Math.min(viewH - 6, w * 0.46);
  const ppm = diameter / (SHEET.houseR * 2);
  const cx = x + 12 + diameter / 2;
  // Ice panel only under the house; the readout column sits on the
  // lacquer frame to its right, so ivory text never lands on ice.
  const colX = cx + diameter / 2 + 12;
  const view = { x: x + 5, y: y + headerH, w: colX - 6 - (x + 5), h: viewH };
  const cy = view.y + view.h / 2;
  const stoneR = Math.max(4, SHEET.stoneR * ppm);
  const toCam = (m) => [cx + (m.x - SHEET.teeX) * ppm, cy - m.y * ppm];

  noteBox('main', { l: x, t: y, r: x + w, b: y + h, kind: 'house-cam' });
  noteBox('main', {
    l: cx - diameter / 2, t: cy - diameter / 2,
    r: cx + diameter / 2, b: cy + diameter / 2, kind: 'house-cam-house',
  });

  ctx.save();
  // Drop shadow, then the rounded lacquer frame.
  roundRect(ctx, x + 3, y + 5, w, h, 14);
  ctx.fillStyle = 'rgba(20, 8, 4, 0.35)';
  ctx.fill();
  roundRect(ctx, x, y, w, h, 14);
  const frame = ctx.createLinearGradient(x, y, x, y + h);
  frame.addColorStop(0, '#8D1F16');
  frame.addColorStop(0.5, PALETTE.deep);
  frame.addColorStop(1, '#4A0E0A');
  ctx.fillStyle = frame;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = PALETTE.gold;
  ctx.stroke();
  roundRect(ctx, x + 4, y + 4, w - 8, h - 8, 11);
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(242, 209, 107, 0.55)';
  ctx.stroke();

  paintHeader(ctx, box, headerH);
  paintView(ctx, view, cx, cy, ppm, diameter);
  ctx.save();
  roundRect(ctx, view.x, view.y, view.w, view.h, 8);
  ctx.clip();
  paintMeasureLines(ctx, measured, shot, second, cx, cy, ppm, stoneR, toCam);
  paintCamStones(ctx, measured, shot, stoneR, toCam);
  paintRankBadges(ctx, shot, second, stoneR, toCam);
  ctx.restore();
  paintReadout(ctx, box, view, colX, nearest, shot, second, measured);
  paintFooter(ctx, box, footerH, labelOf(measured), shot);
  ctx.restore();
  return box;
}

function paintHeader(ctx, box, headerH) {
  const y = box.y + Math.max(3, (headerH - 14) / 2);
  ctx.save();
  ctx.beginPath();
  ctx.arc(box.x + 16, y + 7, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#FF3B30';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255, 248, 236, 0.9)';
  ctx.stroke();
  text(ctx, 'HOUSE CAM', box.x + 27, y, 14, PALETTE.ivory, 'left');
  text(ctx, 'MEASURE', box.x + box.w - 12, y + 2, 11, PALETTE.goldBright, 'right');
  ctx.restore();
}

/** Zoomed top view: ice, centre/tee lines, the four house rings. */
function paintView(ctx, view, cx, cy, ppm, diameter) {
  ctx.save();
  roundRect(ctx, view.x, view.y, view.w, view.h, 8);
  ctx.clip();
  const ice = ctx.createLinearGradient(view.x, view.y, view.x, view.y + view.h);
  ice.addColorStop(0, '#FFFFFF');
  ice.addColorStop(1, '#D9E7F2');
  ctx.fillStyle = ice;
  ctx.fillRect(view.x, view.y, view.w, view.h);
  // Centre line (along the sheet) and tee line, same axes as the
  // analysis mini-house: +x toward the back board, +y up-screen.
  ctx.strokeStyle = 'rgba(15, 47, 102, 0.4)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(view.x, cy);
  ctx.lineTo(view.x + view.w, cy);
  ctx.moveTo(cx, view.y);
  ctx.lineTo(cx, view.y + view.h);
  ctx.stroke();
  const rings = [
    [SHEET.houseR, PALETTE.houseBlue],
    [SHEET.ring8, PALETTE.houseWhite],
    [SHEET.ring4, PALETTE.houseRed],
    [SHEET.buttonR, PALETTE.white],
  ];
  for (let i = 0; i < rings.length; i++) {
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(2, rings[i][0] * ppm), 0, Math.PI * 2);
    ctx.fillStyle = rings[i][1];
    ctx.fill();
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = PALETTE.houseLine;
    ctx.stroke();
  }
  ctx.restore();
  roundRect(ctx, view.x, view.y, view.w, view.h, 8);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(201, 162, 39, 0.8)';
  ctx.stroke();
}

/** Gold line button -> shot rock, ivory dashed line button -> #2. */
function paintMeasureLines(ctx, measured, shot, second, cx, cy, ppm, stoneR, toCam) {
  const lines = [
    { m: shot || measured[0], color: PALETTE.goldBright, width: 3, dash: [] },
    { m: second, color: '#FFFFFF', width: 2, dash: [5, 4] },
  ];
  ctx.save();
  ctx.lineCap = 'round';
  for (const line of lines) {
    if (!line.m) continue;
    // A far guard would draw a line out of the cam; the footer still
    // reports its cm, the line is only for stones in/near the house.
    if (Math.hypot(line.m.x - SHEET.teeX, line.m.y) > SHEET.houseR + 0.45) continue;
    const [sx, sy] = toCam(line.m);
    const dx = sx - cx;
    const dy = sy - cy;
    const len = Math.hypot(dx, dy);
    const ex = len > stoneR ? sx - (dx / len) * stoneR : sx;
    const ey = len > stoneR ? sy - (dy / len) * stoneR : sy;
    for (const pass of [0, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(ex, ey);
      ctx.setLineDash(pass === 0 ? [] : line.dash);
      ctx.strokeStyle = pass === 0 ? 'rgba(43, 27, 18, 0.65)' : line.color;
      ctx.lineWidth = pass === 0 ? line.width + 2.5 : line.width;
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(ex, ey, 3, 0, Math.PI * 2);
    ctx.fillStyle = line.color;
    ctx.fill();
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = PALETTE.ink;
    ctx.stroke();
  }
  // Button pin the lines hang from.
  ctx.beginPath();
  ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.goldBright;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = PALETTE.ink;
  ctx.stroke();
  ctx.restore();
}

/** Compact granite stone for the PiP (was render-stones drawStone;
 * local since the dead 2D renderer was removed in FIX6 part 1). */
function drawStone(ctx, x, y, r, team, handle) {
  if (!(r > 0)) return;
  const hong = team !== 'bach';
  ctx.save();
  ctx.fillStyle = 'rgba(18, 20, 24, 0.38)';
  ctx.beginPath(); ctx.ellipse(x + r * 0.16, y + r * 0.30, r * 1.05, r * 0.62, 0, 0, Math.PI * 2); ctx.fill();
  const body = ctx.createRadialGradient(x - r * 0.38, y - r * 0.42, r * 0.08, x, y, r);
  body.addColorStop(0, '#8B9096'); body.addColorStop(0.55, '#3C4146'); body.addColorStop(1, '#15171A');
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = Math.max(1.5, r * 0.18); ctx.strokeStyle = '#07080A'; ctx.stroke();
  const top = ctx.createRadialGradient(x - r * 0.24, y - r * 0.28, r * 0.04, x, y, r * 0.72);
  if (hong) { top.addColorStop(0, '#FF6A45'); top.addColorStop(0.55, '#D7263D'); top.addColorStop(1, '#8D140E'); }
  else { top.addColorStop(0, '#5FE3D2'); top.addColorStop(0.55, '#1FA88B'); top.addColorStop(1, '#0B6B5C'); }
  ctx.fillStyle = top;
  ctx.beginPath(); ctx.arc(x, y, r * 0.72, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = Math.max(1.25, r * 0.10); ctx.strokeStyle = '#F5C542'; ctx.stroke();
  ctx.save(); ctx.translate(x, y); ctx.rotate(handle || 0);
  ctx.fillStyle = hong ? '#6E100C' : '#084E44';
  const barW = r * 0.5, barH = Math.max(2, r * 0.11);
  roundRect(ctx, -barW / 2, -r * 0.5, barW, barH, barH / 2); ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.beginPath(); ctx.ellipse(x - r * 0.28, y - r * 0.34, r * 0.15, r * 0.08, -0.7, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function paintCamStones(ctx, measured, shot, stoneR, toCam) {
  // Farthest first so the shot rock paints on top; clip keeps guards
  // outside the zoom window from spilling over the frame/readout.
  const ordered = measured.slice().reverse();
  for (const m of ordered) {
    const [sx, sy] = toCam(m);
    drawStone(ctx, sx, sy, Math.max(4, m.r * (stoneR / SHEET.stoneR)), m.team, m.handle, 1);
    if (shot && m === shot) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(sx, sy, stoneR + 3, 0, Math.PI * 2);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = PALETTE.goldBright;
      ctx.stroke();
      ctx.restore();
    }
  }
}

/** Small 1 / 2 badges tying each measured stone to the readout. */
function paintRankBadges(ctx, shot, second, stoneR, toCam) {
  const badges = [
    { m: shot, n: '1' },
    { m: second && Math.hypot(second.x - SHEET.teeX, second.y) <= SHEET.houseR + 0.45 ? second : null, n: '2' },
  ];
  ctx.save();
  for (const badge of badges) {
    if (!badge.m) continue;
    const [sx, sy] = toCam(badge.m);
    const bx = sx + stoneR * 0.85;
    const by = sy - stoneR * 0.85;
    ctx.beginPath();
    ctx.arc(bx, by, 8, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.goldBright;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = PALETTE.ink;
    ctx.stroke();
    text(ctx, badge.n, bx, by - 5.5, 11, PALETTE.ink, 'center');
  }
  ctx.restore();
}

/** Right column: SHOT ROCK, the big cm, team, then #2 / #3 rows. */
function paintReadout(ctx, box, view, colX, nearest, shot, second, measured) {
  const colW = box.x + box.w - 12 - colX;
  if (colW < 52) return;
  let y = view.y + 2;
  text(ctx, shot ? 'SHOT ROCK' : 'NEAREST', colX, y, 12, PALETTE.goldBright, 'left');
  y += 15;
  const big = nearest ? `${nearest.cm} cm` : '—';
  fitText(ctx, big, colX, y, 34, PALETTE.ivory, colW);
  y += 36;
  if (nearest) {
    const team = TEAMS[nearest.team];
    ctx.save();
    ctx.beginPath();
    ctx.arc(colX + 6, y + 7, 6, 0, Math.PI * 2);
    ctx.fillStyle = team.lacquer;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = PALETTE.ivory;
    ctx.stroke();
    ctx.restore();
    fitText(ctx, team.name, colX + 17, y, 13, PALETTE.ivory, colW - 17);
  } else {
    fitText(ctx, 'HOUSE EMPTY', colX, y, 13, PALETTE.ivory, colW);
  }
  y += 19;
  ctx.save();
  ctx.strokeStyle = 'rgba(242, 209, 107, 0.5)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(colX, y);
  ctx.lineTo(colX + colW, y);
  ctx.stroke();
  ctx.restore();
  y += 5;
  const rows = [];
  if (second) rows.push(`#2 ${TEAMS[second.team].short} ${second.cm} cm`);
  const third = measured.find((m) => m !== nearest && m !== second && m.inHouse);
  if (third) rows.push(`#3 ${TEAMS[third.team].short} ${third.cm} cm`);
  for (const row of rows) {
    if (y + 16 > view.y + view.h) break;
    fitText(ctx, row, colX, y, 14, PALETTE.ivory, colW);
    y += 18;
  }
}

function paintFooter(ctx, box, footerH, label, shot) {
  const y = box.y + box.h - footerH;
  ctx.save();
  ctx.strokeStyle = 'rgba(242, 209, 107, 0.5)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(box.x + 12, y + 1);
  ctx.lineTo(box.x + box.w - 12, y + 1);
  ctx.stroke();
  if (shot) {
    ctx.beginPath();
    ctx.arc(box.x + 18, y + footerH / 2 + 1, 6, 0, Math.PI * 2);
    ctx.fillStyle = TEAMS[shot.team].lacquer;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = PALETTE.ivory;
    ctx.stroke();
  }
  const labelX = box.x + (shot ? 30 : 12);
  fitText(ctx, label, labelX, y + (footerH - 16) / 2 + 1, 16, PALETTE.ivory, box.x + box.w - 12 - labelX);
  ctx.restore();
  noteLabel('main', { l: labelX, t: y + 3, r: box.x + box.w - 12, b: box.y + box.h - 3 });
}

/** One line, shrunk (never wrapped) to fit maxW, floor 10px. */
function fitText(ctx, value, x, y, size, color, maxW) {
  let s = size;
  while (s > 10 && labelWidth(s, value) > maxW) s -= 0.5;
  ctx.font = `700 ${s}px ${SANS}`;
  text(ctx, value, x, y, s, color, 'left');
  return s;
}

function normRect_se_cam_measures_cm(rect, fallback) {
  if (!rect || typeof rect !== 'object') return { ...fallback };
  let { x, y, w, h } = rect;
  if (![x, y, w, h].every(Number.isFinite)) {
    if ([rect.l, rect.t, rect.r, rect.b].every(Number.isFinite)) {
      x = rect.l; y = rect.t; w = rect.r - rect.l; h = rect.b - rect.t;
    } else {
      x = Number.isFinite(x) ? x : fallback.x;
      y = Number.isFinite(y) ? y : fallback.y;
      w = Number.isFinite(w) && w > 0 ? w : fallback.w;
      h = Number.isFinite(h) && h > 0 ? h : fallback.h;
    }
  }
  return { x, y, w: Math.max(80, w), h: Math.max(60, h) };
}

/** State bootstrap: ensureV61State wires every headline system (lanes, inlay, knot, house cam, tour, ice report, momentum, shop, daily, skins, hotseat, ability cards) onto a match, plus tactics refresh, fresh-match/trial setup and shared helpers. */




























/** Headline systems registry: inlay ice, Vietnam tour, hall art, house cam and the Gold-Jade Knot, wired into state by ensureV61State. */
export const SON_MAI_SYSTEMS = {
  inlayLegend: INLAY_LEGEND, inlayTilesForState, simulateLandingForecast, tourRoute: TOUR_ROUTE, tourSummary, hallArt: HALL_ART, hallArtForShot, houseCam: HOUSE_CAM, houseCamLabel, knotZoneR: KNOT_ZONE_R, pathRidesKnot, applyShotWheelCall, tickWeightMeter, skipAbilities: SKIP_ABILITIES, abilityForSkip, iceReportFor, iceReportForState, ensureIceWear, iceWearSummary, ensureMomentum, applyShotToMomentum, crowdReactionFor, momentumPressureFor, playCrowdRoar, multicamCams: MULTICAM_CAMS, multicamPlan, multicamLabel, multicamInfoForState, shopItems: SHOP_ITEMS, shopSummary, buyOrEquip, cosmeticsForState, dailyChallengeForDate, claimDailyReward, ensureSkins, skinOutcome, skinsAtStake, skinsLabel, isSkinsMode, ensureHotseat, isHotseat, hotseatTurnPrompt,
};


export function ensureV61State(state) {
  if (!state) return state;
  if (!state.gameMode) state.gameMode = state.mode === 'cup' ? 'cup' : state.mode === 'local' ? 'hotseat' : 'quick';
  if (state.cup && !state.tetCup) state.tetCup = state.cup;
  if (typeof state.resurfacesLeft !== 'number') state.resurfacesLeft = 2;
  if (typeof state.resurfacesUsed !== 'number') state.resurfacesUsed = 0;
  if (!state.habits) state.habits = emptyHabits();
  if (!state.stats) state.stats = {};
  if (!state.featsEarned) state.featsEarned = [];
  if (!state.trialStars) state.trialStars = {};
  if (typeof state.trialStarsTotal !== 'number') state.trialStarsTotal = trialStarsTotal(state);
  if (typeof state.trialIndex !== 'number') state.trialIndex = 0;
  if (typeof state.stonesThrownTotal !== 'number') state.stonesThrownTotal = state.stonesThrown || 0;
  if (typeof state.sweepStamina !== 'number') state.sweepStamina = 1;
  if (typeof state.broomHeat !== 'number') state.broomHeat = 0;
  if (!Array.isArray(state.log)) state.log = [];
  // FIX2 F6: wallet + daily on every state; equipped broom head is
  // the sweep rig (ensureShop syncs broomStyleId from the equip).
  ensureShop(state);
  ensureDaily(state);
  ensureSkins(state); // F7 skins ledger (stake shown in score bug)
  ensureHotseat(state); // F7 P1/P2 turn ledger, hotseat only
  if (!state.broomStyleId) state.broomStyleId = 'gold-leaf';
  state.broomStyle = broomById(state.broomStyleId);
  state.broom = state.broomStyleId;
  state.laneBoost = state.broomStyle.laneBoost;
  if (!state.playerSkipId) state.playerSkipId = 'mai';
  if (!state.abilities) {
    state.abilities = createAbilityState(state.playerSkipId, normalizeSkipId(state.personality));
    // Aim shot stages the real armed card (aura + glowing card); the
    // rival card stays unused so both states read in one frame.
    if (state.shotName === 'aim') armAbility(state.abilities, state.human || 'hong');
  }
  // Card identity follows the current skips until spent/armed (shot
  // staging sets personality after match creation).
  for (const [team, skipId] of [['hong', state.playerSkipId],
      ['bach', normalizeSkipId(state.personality)]]) {
    const card = state.abilities[team];
    if (card && !card.used && !card.armed && card.skipId !== skipId) card.skipId = skipId;
  }
  syncArmedAura(state);
  if (!state.hallId) {
    const profile = skipById(normalizeSkipId(state.personality));
    state.hallId = state.cup ? cupHallId(state.cup) : profile ? profile.hall : 'cuu-long';
  }
  state.hall = hallById(state.hallId);
  state.inlayLegend = INLAY_LEGEND;
  inlayTilesForState(state);
  state.tourRoute = TOUR_ROUTE;
  state.hallArt = HALL_ART[state.hallId] || hallArtForShot(state.shotName);
  state.houseCam = HOUSE_CAM;
  state.houseCamLabel = houseCamLabel(state);
  state.knotZoneR = KNOT_ZONE_R;
  state.iceReport = iceReportForState(state);
  ensureIceWear(state); // FIX6 PART3 pebble wear grid (hall baseline)
  state.iceWearSummary = iceWearSummary(state);
  ensureMomentum(state); // F4 needle (staged shots set it from their outcome)
  const activeKey = `${state.hallId}|${state.end || 1}|${state.stonesThrown || 0}`;
  if (!state.frozen && state._activeHallKey !== activeKey) {
    state._activeHallKey = activeKey;
    setActiveHall(state.hall, state.end || 1, state.stonesThrown || 0);
  }
  if (!state._v61Ready) {
    state._v61Ready = true;
    refreshTactics(state);
  }
  return state;
}

export function refreshTactics(state) {
  if (!state) return;
  state.rivalRead = analyzePlayerHabits(state);
  state.laneOwnership = laneOwnership(state.lanes || []);
  state.knots = findLacquerKnots(state.lanes || []);
  state.endObjective = evaluateEndObjective(state);
  if (state.phase === 'aim') state.planCards = simulatePlanOutcomes(state);
}

export function freshMatch(prev, gameMode) {
  const mode = gameMode === 'cup' ? 'cup' : gameMode === 'hotseat' ? 'local' : 'ai';
  const next = createMatch(prev.seed, mode);
  next.gameMode = gameMode;
  next.hold = !!prev.hold;
  next.difficulty = prev.difficulty || 'club';
  next.personality = normalizeSkipId(prev.personality);
  next.habits = prev.habits || emptyHabits();
  next.featsEarned = prev.featsEarned || [];
  next.trialStars = prev.trialStars || {};
  next.trialStarsTotal = trialStarsTotal(prev);
  next.trialIndex = prev.trialIndex || 0;
  next.stats = prev.stats || {};
  next.broomStyleId = prev.broomStyleId || 'gold-leaf';
  next.liXi = prev.liXi || null; // F6 wallet + cosmetics carry over
  next.dailyChallenge = prev.dailyChallenge || null;
  next.dailyDate = prev.dailyDate || null;
  if (gameMode === 'cup' && next.cup) {
    next.personality = cupSkipId(next.cup);
    next.hallId = cupHallId(next.cup);
  } else if (prev.hallId && gameMode !== 'cup') {
    next.hallId = prev.hallId;
  }
  ensureV61State(next);
  return next;
}

/** Armed card glows on the hack stone before release (H: in-world). */
export function syncArmedAura(state) {
  if (!state || !Array.isArray(state.stones) || !state.abilities) return;
  for (const stone of state.stones) {
    if (!stone.atHack) continue;
    const card = state.abilities[stone.team];
    if (card && card.armed && !card.used) {
      stone.ability = abilityStoneFlags(abilityForSkip(card.skipId));
    } else if (stone.ability && stone.ability.preview) {
      delete stone.ability;
    }
    if (stone.ability) stone.ability.preview = true;
  }
}

export function startTrial(state, index) {
  if (!state || state.frozen) return state;
  ensureV61State(state);
  const trialIndex = ((index || 0) % TRIALS.length + TRIALS.length) % TRIALS.length;
  const trial = TRIALS[trialIndex];
  const next = freshMatch(state, 'trial');
  next.trialIndex = trialIndex;
  next.trial = trial;
  next.trialThrowsLeft = trial.throws || 1;
  next.trialResult = null;
  next.hallId = trial.hall || next.hallId;
  next.hall = hallById(next.hallId);
  next.hammer = trial.hammer || otherTeam(trial.team || 'hong');
  next.thrower = trial.team || 'hong';
  next.human = trial.team || 'hong';
  next.phase = 'aim';
  next.end = 1;
  next.stones = (trial.stones || []).map((stone) => ({
    id: stone.id,
    team: stone.team,
    x: stone.x,
    y: stone.y,
    vx: 0,
    vy: 0,
    spin: 1,
    handle: 0,
    r: SHEET.stoneR,
    alive: true,
    moving: false,
    crossedHog: true,
    out: null,
  }));
  next.nextId = next.stones.reduce((max, stone) => Math.max(max, stone.id), 0) + 1;
  next.lanes = (trial.lanes || []).map((lane, i) => ({
    ownerId: -100 - i,
    team: lane.team,
    points: lane.points.map((point) => ({ x: point.x, y: point.y })),
    age: 0,
    strength: 0.92,
    heat: 0.92,
  }));
  next.lanesUsed = next.lanes.length;
  next.trialPath = [];
  next.trialKnots = findLacquerKnots(next.lanes);
  next.trialBefore = snapshotStones(next.stones);
  next.message = `Trial ${trial.n}/12 · ${trial.name}: ${trial.goal} (${next.trialThrowsLeft} throw${next.trialThrowsLeft > 1 ? 's' : ''}).`;
  setActiveHall(next.hall, next.end, next.stonesThrown || 0);
  refreshTactics(next);
  return next;
}

export function setBroomStyle(state, id) {
  state.broomStyleId = broomById(id).id;
  state.broomStyle = broomById(state.broomStyleId);
  state.broom = state.broomStyleId;
  state.laneBoost = state.broomStyle.laneBoost;
}

export function setHall(state, id) {
  state.hallId = hallById(id).id;
  state.hall = hallById(state.hallId);
  state.iceReport = iceReportForState(state);
  ensureIceWear(state); // new hall = new sheet, fresh pebble baseline
  const activeKey = `${state.hallId}|${state.end || 1}|${state.stonesThrown || 0}`;
  if (!state.frozen && state._activeHallKey !== activeKey) {
    state._activeHallKey = activeKey;
    setActiveHall(state.hall, state.end || 1, state.stonesThrown || 0);
  }
}

export function modeMessage(state) {
  if (state.gameMode === 'hotseat') return hotseatModeMessage(state);
  if (state.gameMode === 'skins') return skinsModeMessage(state);
  if (state.gameMode === 'cup') {
    return `Tết Cup 2027 · ${selectAiPersonality(state.personality).name} · ${state.hall.name}.`;
  }
  return `Quick match · ${selectAiPersonality(state.personality).name} at ${state.hall.name}. Broom ${state.broomStyle.name}.`;
}

export function aiPlanMessage(plan) {
  let message = `${plan.personality.name} plays ${plan.kind}.`;
  if (plan.counterPlan) message += ` Reads you: ${plan.counterPlan}.`;
  else if (plan.rideKnot) message += ' Rides the Gold-Jade Knot.';
  else if (plan.rideLane) message += ' Rides the lacquer lane.';
  return message;
}

export function normalizeGameMode(mode) {
  if (mode === 'cup' || mode === 'trial' || mode === 'quick' || mode === 'skins' || mode === 'hotseat') return mode;
  if (mode === 'local') return 'hotseat';
  return 'quick';
}

export function normalizeSkipId(id) {
  if (id === 'vang') return 'lan';
  return skipById(id) ? id : 'mai';
}

export function emptyHabits() {
  return {
    inTurnCount: 0,
    outTurnCount: 0,
    takeoutCount: 0,
    drawCount: 0,
    leftCount: 0,
    rightCount: 0,
    total: 0,
  };
}

export function trialStarsTotal(state) {
  const stars = (state && state.trialStars) || {};
  let total = 0;
  const ids = Object.keys(stars);
  for (let i = 0; i < ids.length; i++) total += stars[ids[i]] || 0;
  return total;
}

export function cloneLanes(lanes) {
  return (lanes || []).map((lane) => ({
    ...lane,
    points: (lane.points || []).map((point) => ({ x: point.x, y: point.y })),
  }));
}

export function restoreGuards(state, restored) {
  for (let i = 0; i < restored.length; i++) {
    const prev = restored[i];
    let now = null;
    for (let s = 0; s < state.stones.length; s++) if (state.stones[s].id === prev.id) now = state.stones[s];
    if (!now) continue;
    now.x = prev.x;
    now.y = prev.y;
    now.alive = true;
    now.vx = 0;
    now.vy = 0;
    now.moving = false;
    now.out = null;
  }
  if (state.delivery) {
    state.delivery.alive = false;
    state.delivery.moving = false;
    state.delivery.vx = 0;
    state.delivery.vy = 0;
    state.delivery.out = 'fgz';
  }
}

export function humanTurn(state) {
  return isHumanTurn(state);
}

export function someoneMoving(stones) {
  for (let i = 0; i < stones.length; i++) if (stones[i].alive && stones[i].moving) return true;
  return false;
}

export function clamp(value, lo, hi) {
  return Math.max(lo, Math.min(hi, value));
}

export function playSafe(fn) {
  try {
    fn();
  } catch (err) {
    void err;
  }
}
