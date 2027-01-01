/** State bootstrap: ensureV61State wires every headline system (lanes, inlay, knot, house cam, tour, ice report, momentum, shop, daily, skins, hotseat, ability cards) onto a match, plus tactics refresh, fresh-match/trial setup and shared helpers. */

import { SHEET, otherTeam } from './config.js';
import { claimDailyReward, dailyChallengeForDate, ensureDaily } from './daily-challenge-seeded.js';
import { broomById, hallById, skipById } from './data-skips.js';
import { TRIALS } from './data-trials.js';
import { KNOT_ZONE_R, pathRidesKnot } from './gold-jade-knot-bends-the-stone.js';
import { HALL_ART, hallArtForShot } from './halls-art.js';
import { HOUSE_CAM, houseCamLabel } from './house-cam-measures-cm.js';
import { iceReportFor, iceReportForState } from './ice-report-hall-weather.js';
import { ensureIceWear, iceWearSummary } from './ice-wear-end-evolution.js';
import { analyzePlayerHabits, selectAiPersonality } from './khoi-ai-reads-your-habits.js';
import { INLAY_LEGEND, inlayTilesForState } from './lacquer-inlay-ice.js';
import { findLacquerKnots, laneOwnership } from './lacquer-lanes-remember-every-path.js';
import { simulateLandingForecast, simulatePlanOutcomes } from './landing-forecast-monte-carlo.js';
import { SHOP_ITEMS, buyOrEquip, cosmeticsForState, ensureShop, shopSummary } from './li-xi-shop-cosmetics.js';
import { ensureHotseat, hotseatModeMessage, hotseatTurnPrompt, isHotseat, isHumanTurn } from './local-two-player-hotseat.js';
import { applyShotToMomentum, crowdReactionFor, ensureMomentum, momentumPressureFor, playCrowdRoar } from './momentum-crowd-roar.js';
import { setActiveHall } from './physics-sim.js';
import { MULTICAM_CAMS, multicamInfoForState, multicamLabel, multicamPlan } from './replay-multicam-slowmo.js';
import { evaluateEndObjective, snapshotStones } from './rules.js';
import { applyShotWheelCall } from './shot-wheel-eight-calls.js';
import { createMatch } from './shots.js';
import { ensureSkins, isSkinsMode, skinOutcome, skinsAtStake, skinsLabel, skinsModeMessage } from './skins-mode-carryover.js';
import { SKIP_ABILITIES, abilityForSkip, abilityStoneFlags, armAbility, createAbilityState } from './skip-ability-cards-once-per-match.js';
import { cupHallId, cupSkipId } from './tet-cup.js';
import { TOUR_ROUTE, tourSummary } from './vietnam-tour.js';
import { tickWeightMeter } from './weight-meter-guard-draw-takeout-zones.js';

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

