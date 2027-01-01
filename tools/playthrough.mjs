/** Headless match: vs AI through the final summary, then one local end. Not part of the dossier. */

import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { assertShotScenes } from './shots-check.mjs';
import { TRIALS, evaluateTrial } from '../game/src/data-trials.js';
import { findLacquerKnots, pathRidesKnot } from '../game/src/lacquer-lanes-remember-every-path.js';
import { RIVAL_SKIPS } from '../game/src/data-skips.js';
import { chooseAiShot, evaluateSignatureShot, selectAiPersonality } from '../game/src/khoi-ai-reads-your-habits.js';
import { TOUR_ROUTE, tourSummary } from '../game/src/vietnam-tour.js';
import { celebrationFrame, createLacquerCup, playDrumHit, recordMatchResult } from '../game/src/tet-cup.js';
import { buildShotScene } from '../game/src/shots.js';
import { computeSweepDecisionSplit, sweepDecisionLabel } from '../game/src/sweep-decision-split.js';
import { drawHouseCamOverlay } from '../game/src/house-cam-measures-cm-distances.js';
import { mulberry32 } from '../game/src/random.js';
import { generateInlayTiles, inlayBiasAt, inlayTilesForState } from '../game/src/lacquer-inlay-ice.js';
import { predictShotTrajectory } from '../game/src/physics-sim.js';
import { simulateLandingForecast } from '../game/src/landing-forecast-monte-carlo.js';
import { SHEET } from '../game/src/config.js';
import { COMMENTARY_LINES, commentaryForEvent } from '../game/src/commentary.js';
import { cameraShakeOffset, gradeShotToast, spawnGoldLeafBurst } from '../game/src/impact-juice-gold-leaf.js';
import { resolveStoneCollisions, spawnImpactBurst } from '../game/src/collisions.js';
import {
  SKIP_ABILITIES, abilityForSkip, abilityStoneFlags, applyAbilityError,
  armAbility, consumeArmedAbility, createAbilityState,
} from '../game/src/skip-ability-cards-once-per-match.js';
import {
  WEIGHT_METER_RECT, beginWeightHold, needleFraction, predictedStopX,
  tickWeightMeter, weightAtFraction, weightBandSpans, weightZones, zoneForWeight,
} from '../game/src/weight-meter-guard-draw-takeout-zones.js';
import {
  SHOT_WHEEL_RECT, WHEEL_CALLS, applyShotWheelCall, wheelCallAtPoint,
} from '../game/src/shot-wheel-eight-calls.js';
import {
  ICE_REPORT_RECT, frostSparklePoints, iceReportFor,
} from '../game/src/ice-report-hall-weather.js';
import { hallIceProfile } from '../game/src/physics-sim.js';
import {
  MOMENTUM_BAR_RECT, applyMomentumToAiPlan, applyShotToMomentum,
  createMomentumState, crowdReactionFor, drawMomentumBar,
  momentumPressureFor, playCrowdRoar, shotQuality, tickMomentum,
} from '../game/src/momentum-crowd-roar.js';
import {
  MULTICAM_CHIP_RECT, advanceMulticam, arrivalFrame, beginMulticamRecording,
  finalizeMulticam, multicamInfoForState, multicamLabel, multicamPlan,
  multicamSegmentAt, noteMulticamImpact, setMulticamCursor,
} from '../game/src/replay-multicam-slowmo.js';
import { startShotReplay, stepShotReplay, stopShotReplay } from '../game/src/replay.js';
import {
  SHOP_ITEMS, SHOP_PANEL_RECT, awardMatchReward, buyOrEquip,
  cosmeticsForState, ensureShop, shopSummary,
} from '../game/src/li-xi-shop-cosmetics.js';
import {
  claimDailyReward, dailyChallengeForDate, ensureDaily, recordDailyShot,
} from '../game/src/daily-challenge-seeded.js';
import { broomById } from '../game/src/data-skips.js';
import { drawLiXiShopPanel } from '../game/src/li-xi-shop-cosmetics.js';
import {
  awardSkinForEnd, ensureSkins, skinOutcome, skinsAtStake, skinsEndMessage,
  skinsLabel, skinsMatchOver, skinsWinner,
} from '../game/src/skins-mode-carryover.js';
import {
  aiEnabled, ensureHotseat, hotseatHudPrompt, hotseatTurnPrompt,
  isHotseat, isHumanTurn, noteHotseatThrow,
} from '../game/src/local-two-player-hotseat.js';

// Inlay first: its INLAY_OK / failure is readable even while the cover
// sidecar is still waiting on the inlay painter + recapture.
assertInlayIce();
assertJuiceCommentary();
assertShotScenes();
assertCoverSweepSave();
assertReplaySweepSave();
assertHouseCamFooter();
assertWeightMeterShotWheel();
assertSkipAbilityCards();
assertIceReportHallWeather();
assertMomentumCrowdRoar();
assertReplayMulticamSlowmo();
assertLiXiShopDaily();
assertSkinsHotseat();
assertTrial8KnotRide();
assertTourTetSignatures();


/** FIX7 PART1 + stage 2C: cover decision must actually decide. Tied 5-5,
 * End 8, Bạch has the hammer and throws last. No sweep lets Hồng steal,
 * sweeping hard scores for Bạch. Same rests as the searched shot;
 * team labels follow the hammer rule. */
function assertCoverSweepSave() {
  const cover = buildShotScene('cover', 1);
  if (cover.end !== 8 || cover.totals.hong !== 5 || cover.totals.bach !== 5
    || !cover.lastStone || cover.stonesThrown !== 15
    || cover.hammer !== 'bach' || cover.thrower !== 'bach')
    throw new Error(`cover staging end=${cover.end} totals=${JSON.stringify(cover.totals)} last=${cover.lastStone} thrown=${cover.stonesThrown} hammer=${cover.hammer} thrower=${cover.thrower}`);
  const split = computeSweepDecisionSplit(cover, null);
  const label = sweepDecisionLabel(split);
  if (!split || split.isSweepSave !== true || !split.isLastStone
    || label.noSweep === label.sweep
    || split.unsweptOutcome.team !== 'hong' || split.sweptOutcome.team !== 'bach')
    throw new Error(`cover sweep decision ${JSON.stringify({ label, dry: split && split.unsweptOutcome, wet: split && split.sweptOutcome })}`);
  console.log('COVER_SWEEP_SAVE_OK', JSON.stringify({
    noSweep: label.noSweep, sweep: label.sweep, delta: label.delta,
    dryCm: split.unsweptOutcome.deliveryCm, wetCm: split.sweptOutcome.deliveryCm,
  }));
}

/**
 * FIX5 item 1: House Cam footer distances. Three stones at known
 * radii must list three distinct ascending cm values in badge order
 * (1 = closest), and every staged shot footer (cover/aim/replay)
 * must do the same instead of repeating one number.
 */
/** FIX7 PART3: replay is a real sweep save. The staged split is
 * computed on the pre-shot house; swept removes the double and
 * sticks close, unswept leaves BACH lying, and the final opposing
 * pair measures within 10 cm for the brass caliper. */
function assertReplaySweepSave() {
  const scene = buildShotScene('replay', 1);
  const split = scene.sweepDecision;
  const label = sweepDecisionLabel(split);
  if (!split || split.isSweepSave !== true
    || split.unsweptOutcome.team !== 'bach'
    || split.sweptOutcome.team !== 'hong'
    || label.noSweep === label.sweep
    || scene.analysis.removed < 2
    || scene.analysis.beforeGhosts.length !== 2)
    throw new Error(`replay sweep save ${JSON.stringify({ label, removed: scene.analysis.removed })}`);
  const alive = scene.stones.filter((st) => st.alive)
    .map((st) => ({ team: st.team, cm: Math.hypot(st.x - SHEET.teeX, st.y) * 100 }))
    .sort((a, b) => a.cm - b.cm);
  const pair = alive.slice(0, 2);
  if (pair.length !== 2 || pair[0].team === pair[1].team
    || Math.abs(pair[1].cm - pair[0].cm) > 10)
    throw new Error(`replay close measure ${JSON.stringify(pair)} want opposing delta<=10cm`);
  console.log('REPLAY_SWEEP_SAVE_OK', JSON.stringify({
    noSweep: label.noSweep, sweep: label.sweep, delta: label.delta,
    dryCm: split.unsweptOutcome.deliveryCm,
    wetCm: split.sweptOutcome.deliveryCm,
    measurePairCm: pair.map((e) => Math.round(e.cm)),
  }));
}

function assertHouseCamFooter() {
  const known = [
    { id: 13, team: 'hong', x: SHEET.teeX - 1.3, y: 0, r: SHEET.stoneR, alive: true },
    { id: 11, team: 'hong', x: SHEET.teeX + 0.5, y: 0, r: SHEET.stoneR, alive: true },
    { id: 12, team: 'bach', x: SHEET.teeX, y: 0.9, r: SHEET.stoneR, alive: true },
  ];
  const pip = drawHouseCamOverlay(null, known);
  const want = 'SHOT ROCK 21 cm \u00b7 #2 61 cm \u00b7 #3 101 cm';
  if (pip.summary !== want) {
    throw new Error(`house cam footer "${pip.summary}" want "${want}"`);
  }
  const numbered = pip.tactical.stones.filter((st) => st.number != null);
  if (JSON.stringify(numbered.map((st) => [st.number, st.id, st.cm]))
    !== JSON.stringify([[1, 11, 21], [2, 12, 61], [3, 13, 101]])) {
    throw new Error(`house cam badges ${JSON.stringify(numbered)} want 1/2/3 = ids 11/12/13 at 21/61/101 cm`);
  }
  for (const shot of ['cover', 'aim', 'replay']) {
    const summary = drawHouseCamOverlay(null, buildShotScene(shot, 1).stones).summary;
    const cms = [...summary.matchAll(/(\d+) cm/g)].map((m) => Number(m[1]));
    const distinctAscending = cms.length >= 2
      && cms.every((cm, i) => i === 0 || cm > cms[i - 1]);
    if (!distinctAscending) {
      throw new Error(`${shot} house cam footer "${summary}" want distinct ascending cm values`);
    }
  }
}

/**
 * FIX2 F1: weight meter zones + held needle, eight-call shot wheel
 * solving real targets/forecasts, and ice bands matching the needle.
 */
function assertWeightMeterShotWheel() {
  const zones = weightZones();
  const wantZones = ['GUARD', 'DRAW', 'TAKEOUT', 'PEEL'];
  if (JSON.stringify(zones.map((z) => z.label)) !== JSON.stringify(wantZones)) {
    throw new Error(`weight zones ${zones.map((z) => z.label)} want ${wantZones}`);
  }
  for (let i = 1; i < zones.length; i++) {
    if (!(zones[i].lo > zones[i - 1].lo && zones[i].hi > zones[i].lo)) {
      throw new Error(`weight zone bounds not increasing: ${JSON.stringify(zones)}`);
    }
  }
  if (zoneForWeight(0.39).id !== 'draw') throw new Error('needle 0.39 not in DRAW zone');
  if (Math.abs(weightAtFraction(needleFraction(0.39)) - 0.39) > 0.01) {
    throw new Error('meter fraction round-trip drifted');
  }
  if (WEIGHT_METER_RECT.w > 60 || WEIGHT_METER_RECT.x > 24) {
    throw new Error(`weight meter rect ${JSON.stringify(WEIGHT_METER_RECT)} want <=60px left`);
  }
  if (SHOT_WHEEL_RECT.w > 220 || SHOT_WHEEL_RECT.x > 24
    || SHOT_WHEEL_RECT.y + SHOT_WHEEL_RECT.h < 700) {
    throw new Error(`shot wheel rect ${JSON.stringify(SHOT_WHEEL_RECT)} want <=220px bottom-left`);
  }
  // Held needle moves and drives the live weight through zones.
  const held = buildShotScene('aim', 1);
  held.frozen = false;
  held.armThrow = true;
  beginWeightHold(held);
  const startNeedle = held.weightNeedle;
  for (let i = 0; i < 20; i++) tickWeightMeter(held, 0.05);
  if (!(held.weightNeedle > startNeedle + 0.25) || held.weight !== held.weightNeedle
    || held.weightZone !== 'takeout') {
    throw new Error(`held needle ${startNeedle} -> ${held.weightNeedle} zone ${held.weightZone}`);
  }
  held.weightNeedle = 0.97;
  held.weightNeedleDir = 1;
  tickWeightMeter(held, 0.05);
  if (held.weightNeedle !== 0.98 || held.weightNeedleDir !== -1) {
    throw new Error(`needle ping-pong failed: ${held.weightNeedle} dir ${held.weightNeedleDir}`);
  }
  // Wheel: exact eight one-word calls in spec order.
  const wantCalls = ['DRAW', 'GUARD', 'FREEZE', 'TAP-BACK', 'PEEL', 'RAISE', 'DOUBLE', 'RUNBACK'];
  if (JSON.stringify(WHEEL_CALLS.map((c) => c.label)) !== JSON.stringify(wantCalls)) {
    throw new Error(`wheel calls ${WHEEL_CALLS.map((c) => c.label)} want ${wantCalls}`);
  }
  if (WHEEL_CALLS.some((c) => /\s/.test(c.label) || !c.icon)) {
    throw new Error('wheel label not one word or icon missing');
  }
  const cx = SHOT_WHEEL_RECT.x + SHOT_WHEEL_RECT.w / 2;
  const cy = SHOT_WHEEL_RECT.y + SHOT_WHEEL_RECT.h / 2;
  if (wheelCallAtPoint(cx, cy - 84) !== 'draw'
    || wheelCallAtPoint(cx + 84, cy) !== 'freeze'
    || wheelCallAtPoint(cx, cy + 84) !== 'peel'
    || wheelCallAtPoint(cx, cy) !== null) {
    throw new Error('wheel hit-test segments wrong');
  }
  // Every pick solves a real target + forecast on the staged house.
  const applied = {};
  for (const call of WHEEL_CALLS) {
    const state = buildShotScene('aim', 1);
    state.frozen = false;
    // Give RAISE/RUNBACK a real own guard to promote/drive.
    state.stones.push({
      id: 21, team: 'hong', x: 32.8, y: 0.3, vx: 0, vy: 0, spin: 1,
      handle: 0, r: SHEET.stoneR, alive: true, moving: false, crossedHog: true, out: null,
    });
    const result = applyShotWheelCall(state, call.id);
    if (!result || state.wheelCallId !== call.id || !state.callTarget
      || state.callTarget.id !== call.id
      || !Number.isFinite(result.target.x) || !Number.isFinite(result.target.y)
      || !Number.isFinite(state.aimY) || !Number.isFinite(state.weight)
      || (state.spin !== 1 && state.spin !== -1)
      || !state.forecastFan || state.forecastFan.callId !== call.id
      || !state.landingForecast || !state.landingForecast.label.includes('IN HOUSE')
      || result.solveScore > 0.12) {
      throw new Error(`wheel pick ${call.id} not wired: ${JSON.stringify(result)}`);
    }
    applied[call.id] = result;
  }
  if (applied.peel.target.stoneId !== 6 || applied.peel.zone !== 'peel') {
    throw new Error(`peel target/zone ${JSON.stringify(applied.peel)} want rival guard 6 in PEEL`);
  }
  if (applied.raise.target.stoneId !== 21 || applied.runback.target.stoneId !== 21) {
    throw new Error('raise/runback did not target the own guard');
  }
  if (applied.guard.zone !== 'guard' || applied.draw.zone !== 'draw'
    || applied['tap-back'].zone !== 'takeout' || applied.double.zone !== 'peel') {
    throw new Error(`wheel zones guard=${applied.guard.zone} draw=${applied.draw.zone} tap=${applied['tap-back'].zone} double=${applied.double.zone}`);
  }
  if (!(applied.peel.forecast.mean.x > applied.draw.forecast.mean.x + 1)) {
    throw new Error('forecast fan did not move with the wheel pick');
  }
  // Ice bands: guard blue / draw gold / takeout red, active = needle zone,
  // predicted stop inside the active band.
  const bandState = buildShotScene('aim', 1);
  const spans = weightBandSpans(bandState);
  if (JSON.stringify(spans.map((b) => b.color)) !== JSON.stringify(['#2E7FE8', '#E8A812', '#D7263D'])) {
    throw new Error(`band colours ${spans.map((b) => b.color)} want blue/gold/red`);
  }
  const active = spans.filter((b) => b.active);
  const stopX = predictedStopX(bandState);
  if (active.length !== 1 || active[0].id !== 'draw'
    || stopX < active[0].x0 || stopX > active[0].x1) {
    throw new Error(`aim bands active ${JSON.stringify(active)} stopX ${stopX}`);
  }
  console.log('WEIGHT_METER_SHOT_WHEEL_OK', JSON.stringify({
    zones: zones.map((z) => `${z.label}@${z.lo.toFixed(2)}`),
    calls: WHEEL_CALLS.map((c) => c.label),
    drawWeight: Number(applied.draw.weight.toFixed(3)),
    peelWeight: Number(applied.peel.weight.toFixed(3)),
    stopX: Number(stopX.toFixed(2)),
  }));
}

/**
 * FIX2 F2: 8 once-per-match skip ability cards with real physics
 * (freeze gap, momentum, pine guard, curl, error scales) + AI intent.
 */
function assertSkipAbilityCards() {
  const ids = ['mai', 'khoi', 'lan', 'binh', 'tung', 'ngoc', 'hung', 'son'];
  for (const id of ids) {
    const card = abilityForSkip(id);
    if (!card || card !== SKIP_ABILITIES[id] || !card.name || !card.icon)
      throw new Error(`ability card missing for ${id}`);
  }
  // Once per match: arm + consume spends it; second arm fails.
  const abilities = createAbilityState('mai', 'khoi');
  if (!armAbility(abilities, 'hong')) throw new Error('arm mai failed');
  const spent = consumeArmedAbility(abilities, 'hong');
  if (!spent || spent.name !== 'Lotus Draw' || armAbility(abilities, 'hong'))
    throw new Error('ability not once-per-match');
  // Error scales: Mai -30% weight, Ngoc precise aim.
  const maiErr = applyAbilityError(abilityForSkip('mai'), { weightError: 0.1, aimError: 0.1 });
  const ngocErr = applyAbilityError(abilityForSkip('ngoc'), { weightError: 0.1, aimError: 0.2 });
  if (Math.abs(maiErr.weightError - 0.07) > 1e-9 || !(ngocErr.aimError < 0.1))
    throw new Error(`ability error scales ${JSON.stringify({ maiErr, ngocErr })}`);
  const rock = (x, y, vx, vy, team, ability) => ({
    id: x * 10 + y, x, y, vx, vy, team, r: SHEET.stoneR,
    alive: true, moving: vx !== 0 || vy !== 0, spin: 0, ability: ability || null,
  });
  // Smoke Freeze: stops dead 10 cm surface gap short, target unmoved.
  const frozen = rock(30, 0, 0.8, 0, 'hong', abilityStoneFlags(abilityForSkip('khoi')));
  const frozenTarget = rock(30.5, 0, 0, 0, 'bach');
  for (let i = 0; i < 200 && frozen.moving; i++) {
    frozen.x += frozen.vx * 0.01; frozen.y += frozen.vy * 0.01;
    resolveStoneCollisions([frozen, frozenTarget]);
    if (frozen.vx === 0) frozen.moving = false;
  }
  const gap = (frozenTarget.x - frozen.x) - 2 * SHEET.stoneR;
  if (Math.abs(gap - 0.10) > 0.02 || frozenTarget.vx !== 0)
    throw new Error(`smoke freeze gap ${gap} target vx ${frozenTarget.vx}`);
  // Jade Raise: +20% momentum to the target vs plain contact.
  const hit = (ability) => {
    const a = rock(30, 0, 1, 0, 'hong', ability);
    const b = rock(30 + 2 * SHEET.stoneR - 0.01, 0, 0, 0, 'bach');
    resolveStoneCollisions([a, b]);
    return b.vx;
  };
  const plainV = hit(null);
  const jadeV = hit(abilityStoneFlags(abilityForSkip('lan')));
  if (Math.abs(jadeV / plainV - 1.2) > 0.02)
    throw new Error(`jade momentum ${plainV} -> ${jadeV}`);
  // Pine Guard: tap cannot move it, peel can.
  const tap = (vx) => {
    const a = rock(30, 0, vx, 0, 'bach');
    const g = rock(30 + 2 * SHEET.stoneR - 0.01, 0, 0, 0, 'hong',
      abilityStoneFlags(abilityForSkip('tung')));
    resolveStoneCollisions([a, g]);
    return g.vx;
  };
  if (tap(0.45) !== 0 || !(tap(1.4) > 0.5))
    throw new Error(`pine guard tap ${tap(0.45)} peel ${tap(1.4)}`);
  // AI spends its card at a good moment (intent only, not consumed).
  const aiState = buildShotScene('aim', 1);
  aiState.thrower = 'bach'; // rival to throw: its card is the AI's
  aiState.end = 8; aiState.stonesThrown = 14; // late pressure: card moment
  aiState.abilities = createAbilityState('mai', aiState.personality);
  const plan = chooseAiShot(aiState, mulberry32(7));
  if (!plan.abilityIntent || !plan.ability || aiState.abilities.bach.used)
    throw new Error(`AI ability intent ${JSON.stringify(plan.ability)}`);
  console.log('SKIP_ABILITY_CARDS_OK', JSON.stringify({
    cards: ids.map((id) => SKIP_ABILITIES[id].name),
    freezeGapCm: Math.round(gap * 100),
    jadeMomentum: Number((jadeV / plainV).toFixed(2)),
    aiCard: plan.ability.name,
  }));
}
/**
 * FIX2 F3: per-hall ice report changing real physics (Đà Lạt -8%
 * friction fast, Hà Nội normal, Huế +10% friction/+20% curl frost,
 * Hội An straight + slow late in the end), deterministic per-end
 * drift, forecast priced on the reported ice, chip within budget.
 */
function assertIceReportHallWeather() {
  const dalat = iceReportFor('da-lat', 1, 0);
  const hanoi = iceReportFor('ha-noi', 1, 0);
  const hue = iceReportFor('hue', 1, 0);
  const hoianEarly = iceReportFor('hoi-an', 1, 0);
  const hoianLate = iceReportFor('hoi-an', 1, 15);
  if (Math.abs(dalat.friction - 0.92) > 1e-9 || dalat.tempC !== -6.5
    || hanoi.friction !== 1 || hanoi.curl !== 1
    || Math.abs(hue.friction - 1.10) > 1e-9 || Math.abs(hue.curl - 1.20) > 1e-9
    || !(hoianEarly.curl < 0.9) || !(hoianLate.friction > hoianEarly.friction + 0.05)
    || !(hoianLate.curl < hoianEarly.curl))
    throw new Error(`ice conditions ${JSON.stringify({ dalat, hanoi, hue, hoianEarly, hoianLate })}`);
  // Drift per end, deterministic: End 8 != End 1, repeat identical.
  for (const hall of ['da-lat', 'ha-noi', 'hue', 'hoi-an']) {
    const e1 = iceReportFor(hall, 1, 0);
    const e8 = iceReportFor(hall, 8, 0);
    const e8again = iceReportFor(hall, 8, 0);
    if (JSON.stringify(e8) !== JSON.stringify(e8again)
      || (e8.tempC === e1.tempC && e8.friction === e1.friction && e8.curl === e1.curl))
      throw new Error(`ice drift ${hall} e1=${JSON.stringify(e1)} e8=${JSON.stringify(e8)}`);
  }
  if (!(iceReportFor('hue', 8, 0).friction > hue.friction)
    || !(iceReportFor('da-lat', 8, 0).tempC > dalat.tempC))
    throw new Error('ice drift direction wrong (Huế frost builds, Đà Lạt warms)');
  // Real physics: same draw stops farthest on fast Đà Lạt, shortest on
  // heavy Huế, and curls most on Huế / straightest on Hội An.
  const draw = (hall, stonesThrown) => {
    const pts = predictShotTrajectory({
      x: SHEET.hackX, y: 0, aimY: -0.9, weight: 0.36, spin: 1, sweep: 0,
      hall, hallId: hall, end: 1, stonesThrown: stonesThrown || 0, lanes: [], inlayTiles: [],
    });
    return pts[pts.length - 1];
  };
  const stopDalat = draw('da-lat');
  const stopHanoi = draw('ha-noi');
  const stopHue = draw('hue');
  const stopHoian = draw('hoi-an', 15);
  if (!(stopDalat.x > stopHanoi.x + 0.5) || !(stopHue.x < stopHanoi.x - 0.5)
    || !(stopHue.y > stopHanoi.y + 0.05) || !(stopHoian.y < stopHanoi.y - 0.05))
    throw new Error(`ice physics stops dalat=${JSON.stringify(stopDalat)} hanoi=${JSON.stringify(stopHanoi)} hue=${JSON.stringify(stopHue)} hoianLate=${JSON.stringify(stopHoian)}`);
  // Hội An late-end slowdown is physics, not a label: same draw late
  // in the end stops shorter than early.
  const hoianEarlyStop = draw('hoi-an', 0);
  if (!(stopHoian.x < hoianEarlyStop.x - 0.2))
    throw new Error(`hoi-an late stop ${stopHoian.x} vs early ${hoianEarlyStop.x}`);
  // Profile + forecast use the report: profile friction/curl match,
  // forecast mean moves with the hall on identical aim/weight.
  const profile = hallIceProfile('hue', 1, 0);
  if (profile.friction !== hue.friction || profile.curlFactor !== hue.curl
    || profile.iceReport.chipText !== hue.chipText)
    throw new Error(`hall profile not on ice report ${JSON.stringify(profile)}`);
  const forecastFor = (hall) => simulateLandingForecast({
    seed: 7, end: 1, stonesThrown: 0, aimY: -0.9, weight: 0.36, spin: 1,
    thrower: 'hong', stones: [], lanes: [], hallId: hall, hall,
  }, { seed: 7 });
  const fcDalat = forecastFor('da-lat');
  const fcHue = forecastFor('hue');
  if (!(fcDalat.mean.x > fcHue.mean.x + 1))
    throw new Error(`forecast ignores ice: dalat mean ${JSON.stringify(fcDalat.mean)} hue ${JSON.stringify(fcHue.mean)}`);
  // Chip budget + world dressing data.
  if (ICE_REPORT_RECT.w > 150 || ICE_REPORT_RECT.h > 40)
    throw new Error(`ice chip rect ${JSON.stringify(ICE_REPORT_RECT)} want <=150x40`);
  const cover = buildShotScene('cover', 1);
  if (!cover.iceReport || cover.iceReport.hallId !== 'da-lat'
    || !cover.iceReport.chipText.includes('°C'))
    throw new Error(`cover ice report ${JSON.stringify(cover.iceReport)}`);
  const sparkleA = frostSparklePoints(42, 50);
  if (JSON.stringify(sparkleA) !== JSON.stringify(frostSparklePoints(42, 50))
    || sparkleA.length !== 50 || hue.frost < 0.5 || dalat.gloss < 0.8)
    throw new Error('frost sparkle / gloss data wrong');
  console.log('ICE_REPORT_OK', JSON.stringify({
    dalat: `${dalat.tempC}C f${dalat.friction}`,
    hanoi: `${hanoi.tempC}C f${hanoi.friction}`,
    hue: `${hue.tempC}C f${hue.friction} c${hue.curl}`,
    hoianLate: `f${hoianLate.friction} c${hoianLate.curl}`,
    stops: {
      dalat: Number(stopDalat.x.toFixed(2)), hanoi: Number(stopHanoi.x.toFixed(2)),
      hue: Number(stopHue.x.toFixed(2)), hoianLate: Number(stopHoian.x.toFixed(2)),
    },
    forecastMeanX: { dalat: Number(fcDalat.mean.x.toFixed(2)), hue: Number(fcHue.mean.x.toFixed(2)) },
    coverChip: cover.iceReport.chipText,
  }));
}


/**
 * FIX2 F4: momentum from real shot quality, crowd standing/wave/
 * flags/phones, WebAudio roar, thin bar inside the score bug only.
 */
function assertMomentumCrowdRoar() {
  // Quality ordering from real outcomes.
  const double = shotQuality({ grade: 'S', removed: 2, hits: 2, bestCm: 40, lying: true });
  const draw = shotQuality({ grade: 'B', bestCm: 64, lying: true });
  const hog = shotQuality({ grade: 'D', bestCm: 900, out: 'hog' });
  if (!(double > 0.9 && draw > 0.6 && draw < double && hog < 0.2))
    throw new Error(`shot quality double=${double} draw=${draw} hog=${hog}`);
  // Good Hong shot swings Hong, poor Bach shot also swings Hong,
  // good Bach shot swings it back; late pressure swings harder.
  const m = createMomentumState();
  const r1 = applyShotToMomentum(m, { team: 'hong', grade: 'A', bestCm: 27, lying: true, rodeKnot: true, end: 8, stonesThrown: 15, lastStone: true, scoreDiff: 0 });
  if (!(r1.value > 18 && r1.leader === 'hong' && r1.excitement > 0.55 && r1.roar > 0.5))
    throw new Error(`momentum cover swing ${JSON.stringify(r1)}`);
  const early = applyShotToMomentum(createMomentumState(), { team: 'hong', grade: 'A', bestCm: 27, lying: true, end: 1, stonesThrown: 2 });
  if (!(r1.delta > early.delta + 4))
    throw new Error(`late pressure delta ${r1.delta} vs early ${early.delta}`);
  const r2 = applyShotToMomentum(m, { team: 'bach', grade: 'D', bestCm: 900, out: 'hog', end: 8, stonesThrown: 15 });
  if (!(r2.delta > 0 && r2.value > r1.value * 0.8))
    throw new Error(`poor bach shot should aid hong ${JSON.stringify(r2)}`);
  const r3 = applyShotToMomentum(m, { team: 'bach', grade: 'S', removed: 2, hits: 2, lying: true, end: 7, stonesThrown: 10 });
  if (!(r3.delta < -18 && r3.value < r2.value))
    throw new Error(`bach double should swing back ${JSON.stringify(r3)}`);
  if (m.history.length !== 3 || m.streak.bach !== 1)
    throw new Error(`momentum history/streak ${JSON.stringify(m)}`);
  // Decay settles excitement, cools needle slowly.
  const before = { ...m };
  tickMomentum({ momentum: m }, 6);
  if (!(m.excitement < before.excitement && Math.abs(m.value) < Math.abs(before.value)))
    throw new Error(`momentum decay ${JSON.stringify({ before, after: m })}`);
  // Wired into play: hot team sweeps stronger, trailing AI heavier.
  const hot = { thrower: 'hong', momentum: { ...createMomentumState(), value: 60, excitement: 0.8 } };
  const cold = { thrower: 'bach', momentum: hot.momentum };
  const pHot = momentumPressureFor(hot, 'hong');
  const pCold = momentumPressureFor(cold, 'bach');
  if (!(pHot.sweepBoost > 1.02 && pCold.sweepBoost < 0.98 && pCold.aggression > 0.75))
    throw new Error(`momentum pressure ${JSON.stringify({ pHot, pCold })}`);
  const plan = applyMomentumToAiPlan(cold, { kind: 'double', weight: 0.8, sweepPower: 1 });
  if (!(plan.weight > 0.8 && plan.sweepPower > 1 && plan.momentum.aggression > 0.75))
    throw new Error(`AI momentum plan ${JSON.stringify(plan)}`);
  const calmPlan = applyMomentumToAiPlan({ thrower: 'bach', momentum: createMomentumState() }, { kind: 'double', weight: 0.8, sweepPower: 1 });
  if (!(plan.weight > calmPlan.weight))
    throw new Error(`trailing AI not heavier ${plan.weight} vs ${calmPlan.weight}`);
  // Crowd: replay roar moment stands, cover stays mostly seated.
  const replay = buildShotScene('replay', 1);
  const cover = buildShotScene('cover', 1);
  const rcReplay = crowdReactionFor(replay, 1.7);
  const rcCover = crowdReactionFor(cover, 1.7);
  if (!(replay.momentum.value > 18 && rcReplay.standing >= 0.55
    && rcReplay.flags > 0.4 && rcReplay.phones > 0.35 && rcReplay.flash > 0.6))
    throw new Error(`replay crowd ${JSON.stringify({ m: replay.momentum, rcReplay })}`);
  if (!(cover.momentum.value < -18 && cover.momentum.leader === 'bach'
    && rcCover.standing <= 0.14 && rcCover.excitement > 0.5))
    throw new Error(`cover momentum ${JSON.stringify({ m: cover.momentum, rcCover })}`);
  // Bar geometry: thin, inside the score bug (x400..880 y5..43).
  const bar = drawMomentumBar(null, cover.momentum);
  if (!(MOMENTUM_BAR_RECT.h <= 6 && MOMENTUM_BAR_RECT.x >= 400
    && MOMENTUM_BAR_RECT.x + MOMENTUM_BAR_RECT.w <= 880
    && MOMENTUM_BAR_RECT.y >= 5 && MOMENTUM_BAR_RECT.y + MOMENTUM_BAR_RECT.h <= 43
    && bar.fill > 0.15 && bar.leader === 'bach'))
    throw new Error(`momentum bar ${JSON.stringify(bar)}`);
  // Roar: mock WebAudio records real nodes/envelopes; locked = silent.
  if (playCrowdRoar(0.9) !== 0) throw new Error('roar played while audio locked');
  const made = { sources: 0, filters: 0, gains: 0, oscs: 0, starts: 0 };
  const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} });
  const mockCtx = {
    sampleRate: 8000, currentTime: 0, destination: {}, state: 'running',
    createBuffer: (ch, len, rate) => ({ sampleRate: rate, getChannelData: () => new Float32Array(len) }),
    createBufferSource: () => { made.sources += 1; return { connect() {}, start() { made.starts += 1; }, stop() {} }; },
    createBiquadFilter: () => { made.filters += 1; return { type: '', Q: param(), frequency: param(), connect() {} }; },
    createGain: () => { made.gains += 1; return { gain: param(), connect() {} }; },
    createOscillator: () => { made.oscs += 1; return { type: '', frequency: param(), connect() {}, start() { made.starts += 1; }, stop() {} }; },
  };
  const peak = playCrowdRoar(0.92, { ctx: mockCtx });
  if (!(peak > 0.15 && made.sources === 2 && made.filters === 2 && made.oscs === 3 && made.starts === 5))
    throw new Error(`roar synth peak=${peak} made=${JSON.stringify(made)}`);
  console.log('MOMENTUM_CROWD_ROAR_OK', JSON.stringify({
    coverValue: cover.momentum.value, replayValue: replay.momentum.value,
    replayStanding: rcReplay.standing, coverStanding: rcCover.standing,
    excitement: rcReplay.excitement, roarPeak: peak,
    aiWeight: plan.weight, sweepBoostHot: pHot.sweepBoost,
  }));
}

/**
 * FIX2 F5: multi-angle slow-mo replay. Three cameras over the
 * recorded last throw, 0.25x through the real impact window, one
 * 40 px chip with the exact switch label on the replay shot.
 */
function assertReplayMulticamSlowmo() {
  // Staged replay: plan built from the simulated double's own marks.
  const staged = buildShotScene('replay', 1);
  const info = multicamInfoForState(staged);
  if (!info || info.label !== 'CAM 2 \u00b7 HOUSE \u00b7 0.25\u00d7'
    || info.cam !== 2 || info.speed !== 0.25 || !info.slowmo
    || !info.hasImpact || info.impacts < 2 || !(info.impactPower > 1))
    throw new Error(`staged multicam ${JSON.stringify(info)}`);
  const plan = info.plan;
  const labels = plan.map((seg) => seg.label);
  const wantLabels = ['CAM 1 \u00b7 BROADCAST \u00b7 2.00\u00d7',
    'CAM 2 \u00b7 HOUSE \u00b7 0.25\u00d7', 'CAM 3 \u00b7 STONE \u00b7 0.50\u00d7'];
  if (JSON.stringify(labels) !== JSON.stringify(wantLabels))
    throw new Error(`multicam labels ${JSON.stringify(labels)}`);
  for (let i = 1; i < plan.length; i++) {
    if (plan[i].from !== plan[i - 1].to)
      throw new Error(`multicam plan not contiguous ${JSON.stringify(plan)}`);
  }
  const slow = plan[1];
  if (!(slow.from <= info.impactFrame && info.impactFrame < slow.to
    && slow.speed === 0.25 && slow.seconds > 2.5 && slow.seconds < 4))
    throw new Error(`slow window ${JSON.stringify(slow)} impact ${info.impactFrame}`);
  const totalSeconds = plan.reduce((sum, seg) => sum + seg.seconds, 0);
  if (!(totalSeconds > 6 && totalSeconds < 12))
    throw new Error(`multicam edit ${totalSeconds}s want broadcast-length replay`);
  if (MULTICAM_CHIP_RECT.h !== 40 || MULTICAM_CHIP_RECT.w > 280)
    throw new Error(`multicam chip ${JSON.stringify(MULTICAM_CHIP_RECT)} want one 40px chip`);
  if (multicamLabel('house') !== wantLabels[1])
    throw new Error('multicamLabel house drifted');
  // Off-replay shots carry no chip info (G budget).
  for (const shot of ['cover', 'aim', 'cup']) {
    if (multicamInfoForState(buildShotScene(shot, 1)) !== null)
      throw new Error(`multicam chip leaked onto ${shot}`);
  }
  // Speeds really drive the cursor: 1 screen-second at CAM 2 moves
  // 15 recorded frames, at CAM 1 it moves 120.
  const rec = beginMulticamRecording({}, { deliveryId: 7, team: 'hong' });
  const holder = { replay: { frames: [], multicam: rec }, replayMulticam: rec };
  noteMulticamImpact(holder, { x: 35.5, y: 0.1, power: 1.8 }, 400);
  finalizeMulticam(holder, { totalFrames: 700 });
  setMulticamCursor(rec, 400);
  if (rec.cam !== 'house' || rec.speed !== 0.25) throw new Error('cursor at impact not CAM 2');
  advanceMulticam(rec, 1);
  if (Math.abs(rec.cursor - 415) > 0.01)
    throw new Error(`slow-mo advance cursor ${rec.cursor} want 415 after 1s at 0.25x`);
  setMulticamCursor(rec, rec.plan[0].from);
  const cam1From = rec.cursor;
  advanceMulticam(rec, 1);
  if (rec.cam !== 'broadcast' || Math.abs(rec.cursor - cam1From - 120) > 0.01)
    throw new Error(`broadcast advance ${rec.cursor - cam1From} want 120 frames in 1s at 2x`);
  // No-contact draw: slow window centres on house arrival instead.
  const drawFrames = [];
  for (let i = 0; i < 500; i++) {
    const x = Math.min(36.0, i * 0.09);
    drawFrames.push({ stones: [{ id: 3, team: 'hong', x, y: 0.2, alive: true }] });
  }
  const arrival = arrivalFrame(drawFrames, 3);
  if (!(arrival > 350 && arrival < 450))
    throw new Error(`draw arrival frame ${arrival}`);
  const drawPlan = multicamPlan(500, arrival);
  if (multicamSegmentAt(drawPlan, arrival).camId !== 'house'
    || drawPlan[1].speed !== 0.25)
    throw new Error(`draw plan ${JSON.stringify(drawPlan)}`);
  // Real playback state machine over recorded frames: camera rigs
  // switch broadcast -> house -> stone-follow, poses interpolate,
  // and stopping restores the live stones/phase/camera.
  const frames = [];
  for (let i = 0; i < 700; i++) {
    frames.push({
      stones: [{ id: 7, team: 'hong', x: i * 0.05, y: 0, vx: 3, vy: 0, spin: 1, handle: -0.7, r: 0.145, alive: true, moving: i < 650 }],
      sweeping: false, heat: 0, trailLength: 0,
    });
  }
  const liveStones = [{ id: 7, team: 'hong', x: 35.9, y: 0.1, alive: true }];
  const state = {
    phase: 'aim', cameraId: 'broadcast', stones: liveStones,
    trails: [], sweepHeat: 0, sweeping: false, particles: [], impacts: [],
    replay: { frames, cursor: 0, playing: false, trail: null },
  };
  beginMulticamRecording(state, { deliveryId: 7, team: 'hong', callId: 'double' });
  noteMulticamImpact(state, { x: 20, y: 0, power: 2.1 }, 400);
  finalizeMulticam(state, { totalFrames: frames.length });
  if (!startShotReplay(state) || state.phase !== 'replay'
    || state.cameraId !== 'broadcast' || state.replayMulticam.cam !== 'broadcast')
    throw new Error('replay did not start on CAM 1 broadcast');
  const seen = ['broadcast'];
  let interpolated = false;
  let guard = 0;
  while (state.phase === 'replay' && guard < 2000) {
    const beforeX = state.stones[0].x;
    stepShotReplay(state, 0.05);
    guard += 1;
    const cam = state.replayMulticam.cam;
    if (cam && seen[seen.length - 1] !== cam) seen.push(cam);
    if (state.phase === 'replay' && state.replayMulticam.cam === 'house') {
      // 0.05s at 0.25x = 0.75 frames: pose lands between recordings.
      const frac = state.replay.cursor % 1;
      if (frac > 0.05 && frac < 0.95
        && Math.abs(state.stones[0].x - state.replay.cursor * 0.05) < 0.001
        && state.stones[0].x > beforeX) interpolated = true;
      if (state.cameraId !== 'replay' || state.replay.speed !== 0.25)
        throw new Error(`CAM 2 rig/speed ${state.cameraId}/${state.replay.speed}`);
    }
    if (state.phase === 'replay' && state.replayMulticam.cam === 'stone'
      && state.cameraId !== 'live-follow')
      throw new Error(`CAM 3 rig ${state.cameraId} want live-follow`);
  }
  if (JSON.stringify(seen) !== JSON.stringify(['broadcast', 'house', 'stone']))
    throw new Error(`camera switches ${JSON.stringify(seen)}`);
  if (!interpolated) throw new Error('slow-mo poses did not interpolate between frames');
  if (state.phase !== 'aim' || state.cameraId !== 'broadcast'
    || state.stones !== liveStones || state.replayMulticam.switches < 2)
    throw new Error(`replay restore phase=${state.phase} cam=${state.cameraId} switches=${state.replayMulticam.switches}`);
  // Early stop also restores.
  startShotReplay(state);
  stepShotReplay(state, 0.05);
  stopShotReplay(state);
  if (state.phase !== 'aim' || state.stones !== liveStones)
    throw new Error('early replay stop did not restore live state');
  console.log('REPLAY_MULTICAM_SLOWMO_OK', JSON.stringify({
    label: info.label, impacts: info.impacts, impactFrame: info.impactFrame,
    plan: plan.map((seg) => `${seg.label} ${seg.from}-${seg.to} ${seg.seconds}s`),
    totalSeconds: Number(totalSeconds.toFixed(2)),
    switches: seen.join('>'), drawArrival: arrival,
  }));
}

/**
 * FIX2 F6: li xi shop + daily seeded challenge. Match rewards earn
 * currency, buying deducts and equips (broom head = real sweep rig,
 * jacket pattern + handle colour resolve for the 3D models), daily
 * seed is deterministic with a real goal/reward tracked from shots.
 */
function assertLiXiShopDaily() {
  const kinds = ['broom', 'jacket', 'handle'].map((kind) =>
    SHOP_ITEMS.filter((item) => item.kind === kind));
  if (SHOP_ITEMS.length !== 9 || kinds.some((row) => row.length !== 3))
    throw new Error('shop catalogue ' + SHOP_ITEMS.length + ' want 3 broom + 3 jacket + 3 handle');
  if (SHOP_PANEL_RECT.w > 360 || SHOP_PANEL_RECT.h > 300)
    throw new Error('shop panel ' + JSON.stringify(SHOP_PANEL_RECT) + ' want <=360x300 (G)');
  // Broom heads are the real sweep rigs with distinct trade-offs.
  const rigs = kinds[0].map((item) => broomById(item.equipId));
  if (rigs[0].laneBoost <= 1.1 || rigs[1].carryBoost <= 1.1 || rigs[2].curlHold <= 1.1)
    throw new Error('broom rigs ' + JSON.stringify(rigs) + ' want lane/carry/curl trade-offs');
  // Earn: win reward with breakdown, once per match; loss pays less.
  const state = { human: 'hong', mode: 'ai', totals: { hong: 7, bach: 4 } };
  ensureShop(state);
  const startBalance = state.liXi.balance;
  const reward = awardMatchReward(state, { winner: 'hong', hong: 7, bach: 4 });
  if (reward.total !== 165 || reward.base !== 150 || reward.marginBonus !== 15
    || state.liXi.balance !== startBalance + 165 || state.liXi.earned !== 165)
    throw new Error('win reward ' + JSON.stringify(reward) + ' balance ' + state.liXi.balance);
  const again = awardMatchReward(state, { winner: 'hong', hong: 7, bach: 4 });
  if (again.total !== 165 || state.liXi.balance !== startBalance + 165)
    throw new Error('match reward paid twice');
  const loser = { human: 'hong', mode: 'ai', totals: { hong: 3, bach: 8 } };
  const lossReward = awardMatchReward(loser, { winner: 'bach', hong: 3, bach: 8 });
  if (!(lossReward.total < reward.total && lossReward.base === 60))
    throw new Error('loss reward ' + JSON.stringify(lossReward));
  // Spend: insufficient funds change nothing; a buy deducts + equips.
  const poor = { human: 'hong' };
  ensureShop(poor);
  const denied = buyOrEquip(poor, 'broom-jade');
  if (denied.ok || denied.reason !== 'insufficient'
    || poor.liXi.balance !== startBalance || poor.liXi.owned.length !== 3)
    throw new Error('insufficient buy ' + JSON.stringify(denied));
  const bought = buyOrEquip(state, 'broom-bamboo');
  if (!bought.ok || !bought.bought || state.liXi.balance !== startBalance + 165 - 140
    || state.liXi.spent !== 140 || state.broomStyleId !== 'bamboo'
    || cosmeticsForState(state).broom.id !== 'bamboo')
    throw new Error('buy bamboo ' + JSON.stringify(bought));
  // Equip owned free, jacket pattern + handle colour resolve to models.
  state.liXi.balance += 500;
  buyOrEquip(state, 'jacket-jade-green');
  buyOrEquip(state, 'handle-imperial-gold');
  const cosmetics = cosmeticsForState(state);
  if (cosmetics.jacket.id !== 'jade-green' || cosmetics.jacket.accent !== '#2EE6A8'
    || cosmetics.handle.color !== '#F2C14E')
    throw new Error('equipped cosmetics ' + JSON.stringify(cosmetics));
  const spentBefore = state.liXi.spent;
  const reequip = buyOrEquip(state, 'jacket-lacquer-red');
  if (!reequip.ok || reequip.bought || state.liXi.spent !== spentBefore
    || cosmeticsForState(state).jacket.id !== 'lacquer-red')
    throw new Error('re-equip owned ' + JSON.stringify(reequip));
  // Staged cup: wallet earned over 5 stage wins, 3 items bought+equipped.
  const cup = buildShotScene('cup', 1);
  const summary = shopSummary(cup);
  if (summary.earned !== 1315 || summary.spent !== 540 || summary.balance !== 835
    || summary.owned.length !== 6
    || summary.equipped.broom !== 'jade'
    || summary.equipped.jacket !== 'jade-green'
    || summary.equipped.handle !== 'imperial-gold'
    || cup.broomStyleId !== 'jade')
    throw new Error('staged cup wallet ' + JSON.stringify(summary));
  for (const shot of ['cover', 'aim', 'replay']) {
    const scene = buildShotScene(shot, 1);
    const c = cosmeticsForState(scene);
    if (c.broom.id !== 'gold-leaf' || c.jacket.id !== 'lacquer-red' || c.handle.id !== 'ruby')
      throw new Error(shot + ' cosmetics not starter kit ' + JSON.stringify(c));
  }
  // Daily: same date same challenge, dates vary, goal tracks real shots.
  const d1 = dailyChallengeForDate('2027-01-01');
  const d1again = dailyChallengeForDate('2027-01-01');
  if (JSON.stringify(d1) !== JSON.stringify(d1again) || !d1.goal || !(d1.reward > 0))
    throw new Error('daily not deterministic ' + JSON.stringify(d1));
  const seen = new Set();
  for (let day = 1; day <= 28; day++) {
    const date = '2027-02-' + String(day).padStart(2, '0');
    seen.add(dailyChallengeForDate(date).id);
  }
  if (seen.size < 4) throw new Error('daily variety ' + [...seen] + ' want >=4 goals in Feb');
  const dailyState = { human: 'hong', dailyDate: '2027-01-01' };
  const challenge = ensureDaily(dailyState);
  const rivalShot = recordDailyShot(dailyState,
    { team: 'bach', removed: 2, bestCm: 5, lying: true, guard: true, freezeGapCm: 1, rodeKnot: true });
  if (rivalShot.gained !== 0 || challenge.progress !== 0)
    throw new Error('rival shot counted toward daily');
  const beforeBalance = ensureShop(dailyState).balance;
  const goodShot = recordDailyShot(dailyState,
    { team: 'hong', removed: 2, bestCm: 5, lying: true, guard: true, freezeGapCm: 1, rodeKnot: true });
  if (!goodShot.completedNow || !challenge.complete)
    throw new Error('daily goal not completed by qualifying shot ' + JSON.stringify(challenge));
  const claim = claimDailyReward(dailyState);
  const claimAgain = claimDailyReward(dailyState);
  if (!claim.ok || claim.reward !== challenge.reward
    || dailyState.liXi.balance !== beforeBalance + challenge.reward
    || claimAgain.ok)
    throw new Error('daily claim ' + JSON.stringify({ claim, claimAgain }));
  console.log('LI_XI_SHOP_DAILY_OK', JSON.stringify({
    items: SHOP_ITEMS.map((item) => item.id + ':' + item.price),
    winReward: reward.total, lossReward: lossReward.total,
    cupBalance: summary.balance, cupEarned: summary.earned, cupSpent: summary.spent,
    equipped: summary.equipped,
    daily: d1.date + ' ' + d1.short + ' +' + d1.reward,
    dailyVarietyFeb: [...seen],
  }));
}

/**
 * FIX2 F7: skins carry-over + local two-player hotseat. Hammer needs
 * 2, a steal takes the skin, blank / hammer-1 carry the stake on;
 * hotseat is both-human with P1/P2 prompts and the AI off; the cup
 * mode strip carries SKINS and 2P inside the one shop panel.
 */
function assertSkinsHotseat() {
  // Pure ruling matrix.
  const blank = skinOutcome({ team: null, points: 0, blank: true }, 'hong', 0);
  const hammerOne = skinOutcome({ team: 'hong', points: 1, blank: false }, 'hong', 1);
  const hammerTwo = skinOutcome({ team: 'hong', points: 2, blank: false }, 'hong', 2);
  const steal = skinOutcome({ team: 'bach', points: 1, blank: false }, 'hong', 2);
  if (blank.winner || blank.carry !== 1 || hammerOne.winner || hammerOne.carry !== 2
    || hammerTwo.winner !== 'hong' || hammerTwo.amount !== 3 || hammerTwo.carry !== 0
    || steal.winner !== 'bach' || steal.amount !== 3 || steal.reason !== 'steal')
    throw new Error('skin outcomes ' + JSON.stringify({ blank, hammerOne, hammerTwo, steal }));
  // Ledger over ends: blank, hammer-1 (carry x3), steal takes 3,
  // hammer-2 takes 1. Awarding an end twice pays once.
  const state = { gameMode: 'skins', mode: 'ai', human: 'hong', hammer: 'hong', end: 1, totals: { hong: 0, bach: 0 } };
  ensureSkins(state);
  if (skinsAtStake(state) !== 1) throw new Error('opening stake ' + skinsAtStake(state));
  awardSkinForEnd(state, { team: null, points: 0, blank: true }, 'hong', 1);
  awardSkinForEnd(state, { team: 'hong', points: 1, blank: false }, 'hong', 2);
  if (state.skins.carry !== 2 || skinsAtStake(state) !== 3)
    throw new Error('carry after blank+hammer1 ' + JSON.stringify(state.skins));
  const stealRow = awardSkinForEnd(state, { team: 'bach', points: 1, blank: false }, 'hong', 3);
  const again = awardSkinForEnd(state, { team: 'bach', points: 1, blank: false }, 'hong', 3);
  if (stealRow.amount !== 3 || again !== stealRow || state.skins.bach !== 3 || state.skins.carry !== 0)
    throw new Error('steal award ' + JSON.stringify(state.skins));
  awardSkinForEnd(state, { team: 'hong', points: 3, blank: false }, 'hong', 4);
  if (state.skins.hong !== 1 || skinsLabel(state) !== 'SKINS 1\u20133 \u00b7 \u00d71'
    || !skinsEndMessage(stealRow).includes('takes 3 skins'))
    throw new Error('skins ledger ' + JSON.stringify(state.skins) + ' ' + skinsLabel(state));
  // Match end: regulation 8, extra while level or a live carry can
  // flip it, hard cap 11; points break a skins tie.
  const over = (hong, bach, carry, played) => skinsMatchOver(
    { gameMode: 'skins', skins: { hong, bach, carry, history: [] } }, played);
  if (over(5, 0, 0, 7) || !over(5, 2, 0, 8) || over(4, 4, 0, 8)
    || over(4, 3, 1, 8) || !over(5, 2, 1, 8) || !over(4, 4, 2, 11))
    throw new Error('skins match-over rules');
  if (skinsWinner({ skins: { hong: 3, bach: 3, carry: 0, history: [] } }, { hong: 9, bach: 7 }) !== 'hong'
    || skinsWinner(state, { hong: 9, bach: 7 }) !== 'bach')
    throw new Error('skins winner / points tiebreak');
  // Hotseat: both sides human, AI off, prompts name P1/P2, turns count.
  const local = { gameMode: 'hotseat', mode: 'local', human: 'hong', thrower: 'bach', phase: 'aim' };
  ensureHotseat(local);
  if (!isHotseat(local) || !isHumanTurn(local) || aiEnabled(local)
    || !hotseatTurnPrompt(local).startsWith('P2')
    || hotseatHudPrompt(local) !== 'P2 BẠCH THROW')
    throw new Error('hotseat turn state ' + JSON.stringify(local.hotseat));
  noteHotseatThrow(local, 'hong');
  noteHotseatThrow(local, 'bach');
  local.thrower = 'hong';
  if (local.hotseat.turns.hong !== 1 || local.hotseat.turns.bach !== 1
    || !hotseatTurnPrompt(local).startsWith('P1'))
    throw new Error('hotseat turns ' + JSON.stringify(local.hotseat));
  if (aiEnabled({ gameMode: 'quick', mode: 'ai', human: 'hong', thrower: 'hong' })
    || !aiEnabled({ gameMode: 'quick', mode: 'ai', human: 'hong', thrower: 'bach' }))
    throw new Error('aiEnabled outside hotseat');
  // Daily counts both hotseat players (F6 wiring, F7 mode).
  const dailyLocal = { gameMode: 'hotseat', mode: 'local', human: 'hong', dailyDate: '2027-01-01' };
  const daily = ensureDaily(dailyLocal);
  const gained = recordDailyShot(dailyLocal,
    { team: 'bach', removed: 1, bestCm: 5, lying: true, guard: true, freezeGapCm: 1, rodeKnot: true });
  if (!(gained.gained > 0) || daily.progress <= 0)
    throw new Error('hotseat daily ignored P2 shot ' + JSON.stringify(daily));
  // Cup mode strip: five real switches inside the one <=360x300 panel.
  const cup = buildShotScene('cup', 1);
  const panel = drawLiXiShopPanel(null, cup, { daily: cup.dailyChallenge });
  const modes = panel.info.modes;
  const modeButtons = panel.buttons.filter((b) => b.id.startsWith('shopMode:')).map((b) => b.id);
  if (JSON.stringify(modes) !== JSON.stringify(['QUICK', 'CUP', 'TRIAL', 'SKINS', '2P'])
    || !modeButtons.includes('shopMode:SKINS') || !modeButtons.includes('shopMode:2P')
    || panel.rect.w > 360 || panel.rect.h > 300)
    throw new Error('cup mode strip ' + JSON.stringify({ modes, modeButtons, rect: panel.rect }));
  console.log('SKINS_HOTSEAT_OK', JSON.stringify({
    outcomes: [blank.reason, hammerOne.reason, hammerTwo.reason, steal.reason],
    ledger: state.skins.history.map((row) => `E${row.end}:${row.reason}:${row.winner || 'carry'}x${row.stake}`),
    skins: { hong: state.skins.hong, bach: state.skins.bach, carry: state.skins.carry },
    hotseatTurns: local.hotseat.turns, modes,
  }));
}

/**
 * v7-M5 F6/F7: gold-leaf burst (20-30 flakes, deterministic),
 * collision wiring, camera shake live-only, earned grade toasts,
 * >= 40 bilingual commentary lines picked from real events, and
 * the staged replay earning S \u00b7 CLEAN DOUBLE.
 */
function assertJuiceCommentary() {
  if (COMMENTARY_LINES.length < 40) {
    throw new Error(`commentary bank ${COMMENTARY_LINES.length} lines, want >= 40`);
  }
  for (const line of COMMENTARY_LINES) {
    if (!line.kind || !line.vi || !line.en) {
      throw new Error(`commentary line not bilingual: ${JSON.stringify(line)}`);
    }
  }
  const kinds = new Set(COMMENTARY_LINES.map((line) => line.kind));
  for (const kind of ['double', 'takeout', 'draw', 'guard', 'freeze', 'come-around', 'steal', 'sweep', 'knot', 'miss']) {
    if (!kinds.has(kind)) throw new Error(`commentary bank missing kind ${kind}`);
  }
  const callA = commentaryForEvent({ callId: 'double', removed: 2, seed: 7 });
  const callB = commentaryForEvent({ callId: 'double', removed: 2, seed: 7 });
  if (callA.kind !== 'double' || JSON.stringify(callA) !== JSON.stringify(callB)) {
    throw new Error(`commentary pick not deterministic double: ${JSON.stringify(callA)}`);
  }
  if (commentaryForEvent({ callId: 'guard', seed: 1 }).kind !== 'guard') {
    throw new Error('commentary guard event misrouted');
  }
  if (commentaryForEvent({ sweep: true, seed: 1 }).kind !== 'sweep') {
    throw new Error('commentary sweep event misrouted');
  }
  const grades = [
    [{ callId: 'double', removed: 2 }, 'S \u00b7 CLEAN DOUBLE'],
    [{ callId: 'double', removed: 1 }, 'B \u00b7 HALF THE DOUBLE'],
    [{ callId: 'draw', bestCm: 8, lying: true }, 'S \u00b7 PERFECT WEIGHT'],
    [{ callId: 'takeout', removed: 1, bestCm: 60 }, 'A \u00b7 HIT AND STICK'],
    [{ callId: 'guard', centreGuard: true }, 'A \u00b7 GUARD HOLDS'],
    [{ callId: 'freeze', freezeGapCm: 4 }, 'S \u00b7 FROZEN SOLID'],
    [{ callId: 'draw', bestCm: 400, lying: false }, 'C \u00b7 HEAVY HANDED'],
  ];
  for (const [event, want] of grades) {
    const got = gradeShotToast(event).text;
    if (got !== want) throw new Error(`grade toast ${JSON.stringify(event)} = "${got}", want "${want}"`);
  }
  // Burst: 20-30 flakes + sparks + ring, deterministic per seed.
  const mk = () => {
    const state = { rng: mulberry32(42), particles: [], impacts: [] };
    spawnGoldLeafBurst(state, { x: 35.5, y: 0.2, power: 1.8 });
    return state.juice;
  };
  const burstA = mk();
  const burstB = mk();
  if (burstA.flakes.length < 20 || burstA.flakes.length > 30) {
    throw new Error(`gold flakes ${burstA.flakes.length}, want 20-30`);
  }
  if (!burstA.sparks.length || !(burstA.ringLife > 0) || !(burstA.shake > 0)) {
    throw new Error(`burst missing sparks/ring/shake: ${JSON.stringify({ sparks: burstA.sparks.length, ring: burstA.ringLife, shake: burstA.shake })}`);
  }
  if (JSON.stringify(burstA.flakes) !== JSON.stringify(burstB.flakes)) {
    throw new Error('gold-leaf burst not deterministic for same seed');
  }
  // Real collision wiring: resolve + spawnImpactBurst bursts gold.
  const a = { id: 1, team: 'hong', x: 35.0, y: 0, vx: 2.2, vy: 0, spin: 1, handle: 0, r: SHEET.stoneR, alive: true, moving: true };
  const b = { id: 2, team: 'bach', x: 35.5, y: 0.05, vx: 0, vy: 0, spin: -1, handle: 0, r: SHEET.stoneR, alive: true, moving: false };
  const hits = resolveStoneCollisions([a, b]);
  if (!hits.length) throw new Error('staged collision produced no hit');
  const live = { rng: mulberry32(3), particles: [], impacts: [] };
  spawnImpactBurst(live, hits[0]);
  if (!live.juice || live.juice.flakes.length < 20) {
    throw new Error('collision did not spawn gold-leaf burst');
  }
  // Camera shake: live only, never on staged screenshot scenes.
  const stagedShake = cameraShakeOffset({ shotName: 'replay', juice: { age: 0.05, shake: 4 } });
  const liveShake = cameraShakeOffset({ juice: { age: 0.05, shake: 4 } });
  if (stagedShake.x !== 0 || stagedShake.y !== 0) {
    throw new Error(`staged shake ${JSON.stringify(stagedShake)}, want zero`);
  }
  if (liveShake.x === 0 && liveShake.y === 0) throw new Error('live shake is zero');
  // Staged replay earns its toast/call from the simulation.
  const scene = buildShotScene('replay', 1);
  const again = buildShotScene('replay', 1);
  if (scene.analysis.removed < 2 || scene.shotToast.text !== 'S \u00b7 CLEAN DOUBLE') {
    throw new Error(`replay toast "${scene.shotToast && scene.shotToast.text}" removed ${scene.analysis.removed}`);
  }
  if (scene.commentaryCall.kind !== 'double' || !scene.commentaryCall.vi || !scene.commentaryCall.en) {
    throw new Error(`replay commentary ${JSON.stringify(scene.commentaryCall)}`);
  }
  if (scene.juice.flakes.length < 20 || scene.juice.flakes.length > 30 || scene.streaks.length < 2) {
    throw new Error(`replay juice flakes ${scene.juice.flakes.length} streaks ${scene.streaks.length}`);
  }
  if (JSON.stringify(scene.juice.flakes) !== JSON.stringify(again.juice.flakes)
    || scene.shotToast.text !== again.shotToast.text
    || scene.commentaryCall.text !== again.commentaryCall.text) {
    throw new Error('replay juice/toast/call not deterministic for seed 1');
  }
  console.log('JUICE_OK', JSON.stringify({
    lines: COMMENTARY_LINES.length,
    kinds: [...kinds].length,
    flakes: scene.juice.flakes.length,
    streaks: scene.streaks.length,
    toast: scene.shotToast.text,
    call: scene.commentaryCall.text,
  }));
}

/**
 * F5: Trial 8 Gold-Jade Knot Ride must require the stone path to actually
 * pass through the knot zone. Riding it scores by finish (1 ride, 2 ride +
 * in house, 3 ride + within 30 cm of the button); missing it scores 0 stars
 * even with the stone sitting on the button.
 */
function assertTrial8KnotRide() {
  const trial = TRIALS.find((entry) => entry.n === 8);
  if (!trial || trial.id !== 'gold-jade-knot-ride') throw new Error('trial 8 missing');
  const knots = findLacquerKnots(trial.lanes || []);
  if (!knots.length) throw new Error('trial 8 seeded lanes braid no knot');
  const knot = knots[0];
  const onButton = [...trial.stones, { id: 99, team: 'hong', x: 36.02, y: 0, alive: true }];
  const inHouse = [...trial.stones, { id: 99, team: 'hong', x: 35.0, y: 1.2, alive: true }];
  const outside = [...trial.stones, { id: 99, team: 'hong', x: 33.0, y: 0, alive: true }];
  const ridePath = [{ x: 29.62, y: knot.y }, { x: knot.x, y: knot.y }, { x: 36.02, y: 0 }];
  const missPath = [
    { x: 29.62, y: knot.y + 1.3 },
    { x: knot.x, y: knot.y + 1.3 },
    { x: 36.02, y: 0 },
  ];
  if (!pathRidesKnot(ridePath, trial.lanes)) throw new Error('trial 8 ride path does not hit the knot zone');
  if (pathRidesKnot(missPath, trial.lanes)) throw new Error('trial 8 miss path wrongly hits the knot zone');
  const cases = [
    ['ride + button = 3 stars', evaluateTrial(trial, trial.stones, onButton, { path: ridePath }), 3],
    ['ride + in house = 2 stars', evaluateTrial(trial, trial.stones, inHouse, { path: ridePath }), 2],
    ['ride only = 1 star', evaluateTrial(trial, trial.stones, outside, { path: ridePath }), 1],
    ['miss knot, on button = 0 stars', evaluateTrial(trial, trial.stones, onButton, { path: missPath }), 0],
    ['no path, on button = 0 stars', evaluateTrial(trial, trial.stones, onButton), 0],
  ];
  for (const [label, result, stars] of cases) {
    if (result.stars !== stars) {
      throw new Error(`trial 8 ${label}: got ${result.stars} stars (${result.summary})`);
    }
  }
  if (!cases[0][1].rodeKnot || cases[3][1].rodeKnot) throw new Error('trial 8 rodeKnot flag wrong');
  console.log('TRIAL8_KNOT_OK', JSON.stringify({
    knot: { x: Number(knot.x.toFixed(2)), y: Number(knot.y.toFixed(2)) },
    stars: cases.map((entry) => entry[1].stars),
  }));
}


/**
 * v7-M3: tour route order, Tết Cup 5-stage bracket completing with
 * all 9 lì xì unlocks, every skip's signature shot evaluating
 * deterministically, celebration particles deterministic, drum synth
 * present (silent headless). 
 */
function assertTourTetSignatures() {
  const wantRoute = ['Cửu Long', 'Hà Nội', 'Đà Lạt', 'Huế', 'Hội An'];
  if (JSON.stringify(TOUR_ROUTE) !== JSON.stringify(wantRoute)) {
    throw new Error(`tour route ${TOUR_ROUTE.join('>')} != ${wantRoute.join('>')}`);
  }
  const cup = createLacquerCup(1);
  let freshTotal = 0;
  for (let stage = 0; stage < 5; stage++) {
    freshTotal += recordMatchResult(cup, { winner: 'hong', hong: 6, bach: 4 }).length;
  }
  if (!cup.complete || cup.champion !== 'hong' || cup.results.length !== 5) {
    throw new Error(`tet cup did not complete: ${JSON.stringify({ complete: cup.complete, champion: cup.champion, results: cup.results.length })}`);
  }
  if (cup.unlocks.length !== 9 || freshTotal !== 9) {
    throw new Error(`li xi unlocks ${cup.unlocks.length} fresh ${freshTotal}, want 9/9`);
  }
  const scene = buildShotScene('cup', 1);
  const sum = tourSummary(scene);
  if (sum.starsTotal !== 14 || sum.unlocks !== 8 || sum.feats !== 12) {
    throw new Error(`tour summary ${JSON.stringify(sum)}`);
  }
  // Signature shots: a mid-end state with stones to freeze/raise/tick.
  const base = buildShotScene('aim', 1);
  const signatures = [];
  for (const skip of RIVAL_SKIPS) {
    const state = {
      ...base, personality: skip.id, thrower: 'bach', stonesThrown: 8,
      stones: [
        { id: 1, team: 'hong', x: 36.1, y: 0.2, vx: 0, vy: 0, alive: true, moving: false, r: 0.292 },
        { id: 2, team: 'hong', x: 35.4, y: -0.7, vx: 0, vy: 0, alive: true, moving: false, r: 0.292 },
        { id: 3, team: 'hong', x: 32.4, y: 0.5, vx: 0, vy: 0, alive: true, moving: false, r: 0.292 },
        { id: 4, team: 'bach', x: 32.8, y: -0.4, vx: 0, vy: 0, alive: true, moving: false, r: 0.292 },
      ],
    };
    const profile = selectAiPersonality(skip.id);
    const first = evaluateSignatureShot(state, profile);
    const second = evaluateSignatureShot(state, profile);
    if (!first || JSON.stringify(first) !== JSON.stringify(second)) {
      throw new Error(`signature ${skip.id} not deterministic: ${JSON.stringify(first)}`);
    }
    if (first.signature !== skip.signature.name || first.kind !== skip.signature.kind) {
      throw new Error(`signature ${skip.id} wired wrong: ${first.signature}/${first.kind}`);
    }
    const shot = chooseAiShot(state, mulberry32(7));
    if (!shot || !Number.isFinite(shot.aimY) || !Number.isFinite(shot.weight)) {
      throw new Error(`chooseAiShot ${skip.id} invalid`);
    }
    signatures.push(`${skip.name}:${first.kind}@${first.weight.toFixed(2)}`);
  }
  const frameA = celebrationFrame(1, 26, 844, 196);
  const frameB = celebrationFrame(1, 26, 844, 196);
  if (!frameA.length || JSON.stringify(frameA) !== JSON.stringify(frameB)) {
    throw new Error('celebration frame not deterministic');
  }
  if (playDrumHit(1) !== false) throw new Error('drum should be silent without window');
  console.log('TOUR_TET_OK', JSON.stringify({
    route: TOUR_ROUTE.join('>'), unlocks: cup.unlocks.length,
    stars: `${sum.starsTotal}/${sum.starsMax}`, signatures,
    particles: frameA.length,
  }));
}

/**
 * v7-M4 lacquer inlay ice: mother-of-pearl patches carry the stone
 * farther (less drag), eggshell patches bite harder (more curl).
 * Tiles appear from end 3 on, never in end 2, and generation is
 * deterministic per seed/end/wear. The explicit-tile physics and
 * forecast gates clone the generator's own tile shape (kind field,
 * radius/rect fields) and blanket the predicted path with one kind
 * at a time, so the gate does not hard-code the tile record layout.
 */
function assertInlayIce() {
  // Wear scale is the generator's business (0..1 fraction, stones
  // thrown, ...): probe for a wear that satisfies the whole contract
  // (end 2 empty, ends 3 and 8 carrying both kinds) and gate on it.
  // No such wear = the feature is absent or broken; fail with counts.
  const wearCandidates = [1, undefined, 0.85, 0.5, 8, 16, 128];
  const probed = [];
  let wear = null;
  let end3 = null;
  let end8 = null;
  for (const candidate of wearCandidates) {
    const e2 = asInlayTiles(generateInlayTiles(1, 2, candidate));
    const e3 = asInlayTiles(generateInlayTiles(1, 3, candidate));
    const e8 = asInlayTiles(generateInlayTiles(1, 8, candidate));
    probed.push(`wear=${candidate} end2=${e2 && e2.length} end3=${e3 && e3.length} end8=${e8 && e8.length}`);
    if (e2 && e3 && e8 && e2.length === 0 && hasBothInlayKinds(e3) && hasBothInlayKinds(e8)) {
      wear = candidate;
      end3 = e3;
      end8 = e8;
      break;
    }
  }
  if (!end8) {
    throw new Error(`inlay generation contract unmet (want end2 empty, end3+ both pearl+eggshell): ${probed.join('; ')}`);
  }
  // Deterministic: same seed/end/wear, byte-identical tiles.
  const again = asInlayTiles(generateInlayTiles(1, 8, wear));
  if (JSON.stringify(again) !== JSON.stringify(end8)) {
    throw new Error('inlay tiles not deterministic for same seed/end/wear');
  }
  const again3 = asInlayTiles(generateInlayTiles(1, 3, wear));
  if (JSON.stringify(again3) !== JSON.stringify(end3)) {
    throw new Error('inlay tiles not deterministic at end 3');
  }
  for (const tile of end8) {
    const x = Number.isFinite(tile.x) ? tile.x : tile.cx;
    const y = Number.isFinite(tile.y) ? tile.y : tile.cy;
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > SHEET.backBoard + 1 || Math.abs(y) > SHEET.halfWidth + 1) {
      throw new Error(`inlay tile off sheet: ${JSON.stringify(tile)}`);
    }
    if (!inlayKindOf(tile)) throw new Error(`inlay tile kind unreadable: ${JSON.stringify(tile)}`);
  }

  // State derivation: end 2 clean, end 8 both kinds, deterministic.
  const stateFor = (end) => ({
    seed: 1, end, aimY: -0.6, weight: 0.36, spin: 1, sweep: 0,
    thrower: 'hong', hammer: 'bach', stones: [], lanes: [],
    stonesThrown: 15, stonesThrownTotal: end * 16 - 1, wear: 1,
    hallId: 'cuu-long', rng: mulberry32(1),
  });
  const stateEnd2 = asInlayTiles(inlayTilesForState(stateFor(2)));
  if (!stateEnd2 || stateEnd2.length !== 0) {
    throw new Error(`inlayTilesForState end2 ${stateEnd2 && stateEnd2.length} tiles, want 0`);
  }
  const stateEnd8 = asInlayTiles(inlayTilesForState(stateFor(8)));
  const stateEnd8Again = asInlayTiles(inlayTilesForState(stateFor(8)));
  if (!stateEnd8 || !hasBothInlayKinds(stateEnd8)) {
    throw new Error(`inlayTilesForState end8 kinds ${stateEnd8 && stateEnd8.map(inlayKindOf).join(',')}, want pearl+eggshell`);
  }
  if (JSON.stringify(stateEnd8) !== JSON.stringify(stateEnd8Again)) {
    throw new Error('inlayTilesForState not deterministic at end 8');
  }

  // Physics effect: one draw, no inlay vs the path blanketed in
  // pearl vs blanketed in eggshell. Baseline stops ~34.9 m, so pearl
  // carry has headroom before the back board; eggshell curl is read
  // as y at a fixed x both stones reach, so extra drag cannot mask it.
  const shot = { x: SHEET.hackX, y: 0, aimY: -0.6, weight: 0.36, spin: 1, sweep: 0, lanes: [] };
  const nonePath = predictShotTrajectory({ ...shot, inlayTiles: [] });
  const noneStop = nonePath[nonePath.length - 1];
  const pearlTemplate = end8.find((tile) => inlayKindOf(tile) === 'pearl');
  const eggTemplate = end8.find((tile) => inlayKindOf(tile) === 'eggshell');
  const pearlTiles = inlayTilesAlongPath(pearlTemplate, nonePath);
  const eggTiles = inlayTilesAlongPath(eggTemplate, nonePath);
  const pearlPath = predictShotTrajectory({ ...shot, inlayTiles: pearlTiles });
  const eggPath = predictShotTrajectory({ ...shot, inlayTiles: eggTiles });
  const pearlStop = pearlPath[pearlPath.length - 1];
  const eggStop = eggPath[eggPath.length - 1];
  if (!(pearlStop.x > noneStop.x + 0.05)) {
    throw new Error(`inlay pearl carry stop x ${pearlStop.x.toFixed(2)} vs none ${noneStop.x.toFixed(2)}, want > +0.05 m farther`);
  }
  const readX = Math.min(32, noneStop.x - 1, eggStop.x - 0.5);
  const noneY = yOnInlayPath(nonePath, readX);
  const eggY = yOnInlayPath(eggPath, readX);
  if (noneY == null || eggY == null || !(eggY > noneY + 0.03)) {
    throw new Error(`inlay eggshell curl y@${readX.toFixed(1)} ${eggY && eggY.toFixed(2)} vs none ${noneY && noneY.toFixed(2)}, want > +0.03 m more curl (spin +1)`);
  }

  // Bias readout at a covered point: pearl drag below neutral,
  // eggshell curl above neutral, whichever fields the bias carries.
  const probe = nonePath.reduce((best, pt) => (Math.abs(pt.x - 20) < Math.abs(best.x - 20) ? pt : best), nonePath[0]);
  const bias = readInlayBias(pearlTiles, eggTiles, probe.x, probe.y);

  // Forecast accounts for inlay: end 8 on pearl-blanketed ice vs
  // end 2 clean (explicit tiles in state and options, so either
  // wiring is exercised), same seed; and the forecast stays
  // deterministic on the inlaid ice.
  const forecastFor = (end, tiles) => simulateLandingForecast(
    { ...stateFor(end), inlayTiles: tiles },
    { seed: 7, inlayTiles: tiles },
  );
  const fcNone = forecastFor(2, []);
  const fcPearl = forecastFor(8, pearlTiles);
  const fcPearlAgain = forecastFor(8, pearlTiles);
  if (JSON.stringify(fcPearl.samples) !== JSON.stringify(fcPearlAgain.samples)) {
    throw new Error('inlay forecast not deterministic on inlaid ice');
  }
  let maxDisp = 0;
  for (let i = 0; i < Math.min(fcNone.samples.length, fcPearl.samples.length); i++) {
    maxDisp = Math.max(maxDisp, Math.hypot(
      fcPearl.samples[i].x - fcNone.samples[i].x,
      fcPearl.samples[i].y - fcNone.samples[i].y,
    ));
  }
  const meanShift = Math.hypot(fcPearl.mean.x - fcNone.mean.x, fcPearl.mean.y - fcNone.mean.y);
  if (!(maxDisp > 0.01)) {
    throw new Error(`inlay forecast ignores inlay: end8/pearl vs end2/clean max sample shift ${maxDisp.toFixed(4)} m, mean shift ${meanShift.toFixed(4)} m`);
  }

  const countKind = (tiles, kind) => tiles.filter((tile) => inlayKindOf(tile) === kind).length;
  const round2 = (n) => Number(n.toFixed(2));
  console.log('INLAY_OK', JSON.stringify({
    wear: wear == null ? 'default' : wear,
    end3: { pearl: countKind(end3, 'pearl'), eggshell: countKind(end3, 'eggshell') },
    end8: { pearl: countKind(end8, 'pearl'), eggshell: countKind(end8, 'eggshell') },
    stopNone: { x: round2(noneStop.x), y: round2(noneStop.y) },
    stopPearl: { x: round2(pearlStop.x), y: round2(pearlStop.y) },
    stopEggshell: { x: round2(eggStop.x), y: round2(eggStop.y) },
    curlYatReadX: { x: round2(readX), none: round2(noneY), eggshell: round2(eggY) },
    bias,
    forecastMeanNone: { x: round2(fcNone.mean.x), y: round2(fcNone.mean.y) },
    forecastMeanPearl: { x: round2(fcPearl.mean.x), y: round2(fcPearl.mean.y) },
    forecastMaxShift: round2(maxDisp),
  }));
}

function asInlayTiles(raw) {
  if (Array.isArray(raw)) return raw;
  if (raw && Array.isArray(raw.tiles)) return raw.tiles;
  return null;
}

function inlayKindOf(tile) {
  if (!tile || typeof tile !== 'object') return null;
  const fields = ['kind', 'type', 'material', 'inlay', 'surface', 'name', 'id'];
  const values = fields.map((field) => tile[field]).concat(Object.values(tile));
  for (const value of values) {
    if (typeof value !== 'string') continue;
    const text = value.toLowerCase();
    if (text.includes('pearl')) return 'pearl';
    if (text.includes('egg')) return 'eggshell';
  }
  return null;
}

function hasBothInlayKinds(tiles) {
  const kinds = new Set(tiles.map(inlayKindOf));
  return kinds.has('pearl') && kinds.has('eggshell');
}

// Clone the generator's tile of the wanted kind onto centres spaced
// ~0.8 m along the baseline path (plus a run-out past its stop, for
// the pearl stone that carries beyond it), widening whatever size
// fields the tile carries to ~0.8 m radii so coverage along the path
// is continuous without stacking many tiles on one point (the bias
// stacks multiplicatively where tiles overlap).
function inlayTilesAlongPath(template, path) {
  const tiles = [];
  let last = null;
  for (const pt of path) {
    if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < 0.8) continue;
    tiles.push(inlayTileAt(template, pt.x, pt.y));
    last = pt;
  }
  const stop = path[path.length - 1];
  for (let x = stop.x + 0.7; x <= SHEET.backBoard; x += 0.7) {
    tiles.push(inlayTileAt(template, x, stop.y));
  }
  return tiles;
}

function inlayTileAt(template, x, y) {
  const tile = JSON.parse(JSON.stringify(template));
  const R = 0.9;
  tile.x = x;
  tile.y = y;
  if ('cx' in tile) tile.cx = x;
  if ('cy' in tile) tile.cy = y;
  if (tile.center && typeof tile.center === 'object') tile.center = { ...tile.center, x, y };
  if (tile.centre && typeof tile.centre === 'object') tile.centre = { ...tile.centre, x, y };
  if (['l', 't', 'r', 'b'].every((field) => Number.isFinite(tile[field]))) {
    tile.l = x - R;
    tile.t = y - R;
    tile.r = x + R;
    tile.b = y + R;
  } else {
    let sized = false;
    for (const field of ['rx', 'ry']) {
      if (Number.isFinite(tile[field])) {
        tile[field] = Math.max(tile[field], 0.8);
        sized = true;
      }
    }
    for (const field of ['r', 'radius', 'rad', 'half', 'halfW', 'halfH', 'extent']) {
      if (Number.isFinite(tile[field]) && tile[field] < 5) {
        tile[field] = Math.max(tile[field], R);
        sized = true;
      }
    }
    for (const field of ['w', 'h', 'width', 'height']) {
      if (Number.isFinite(tile[field])) {
        tile[field] = Math.max(tile[field], 2 * R);
        sized = true;
      }
    }
    if (!sized) tile.radius = R;
  }
  return tile;
}

function yOnInlayPath(path, x) {
  for (let i = 1; i < path.length; i++) {
    if (path[i].x >= x && path[i - 1].x <= x) {
      const span = path[i].x - path[i - 1].x || 1e-6;
      const t = (x - path[i - 1].x) / span;
      return path[i - 1].y + (path[i].y - path[i - 1].y) * t;
    }
  }
  return null;
}

// inlayBiasAt signature is the inlay module's to choose; accept the
// plausible shapes and gate on the numbers it returns. No shape
// yielding drag/curl numbers fails closed naming the export.
function readInlayBias(pearlTiles, eggTiles, x, y) {
  const stone = { x, y, vx: 1, vy: 0, spin: 1, moving: true, r: SHEET.stoneR };
  const attempts = [
    (tiles) => inlayBiasAt(tiles, x, y),
    (tiles) => inlayBiasAt(tiles, stone),
    (tiles) => inlayBiasAt(x, y, tiles),
    (tiles) => inlayBiasAt(stone, tiles),
    (tiles) => inlayBiasAt({ seed: 1, end: 8, inlayTiles: tiles }, x, y),
  ];
  const numbers = (raw) => {
    if (!raw || typeof raw !== 'object') return null;
    const pick = (...values) => values.find((value) => Number.isFinite(value));
    const drag = pick(raw.drag, raw.dragMul, raw.friction, raw.frictionMul);
    const curl = pick(raw.curl, raw.curlMul, raw.curlFactor);
    return drag == null && curl == null ? null : { drag: drag ?? null, curl: curl ?? null };
  };
  for (const attempt of attempts) {
    let pearl;
    let egg;
    let empty;
    try {
      pearl = numbers(attempt(pearlTiles));
      egg = numbers(attempt(eggTiles));
      empty = numbers(attempt([]));
    } catch (err) {
      void err;
      continue;
    }
    if (!pearl || !egg) continue;
    // Neutral is whatever empty ice reads; if empty reads null the
    // bias may be absolute (friction ~0.1), so compare pearl against
    // eggshell instead of assuming neutral multipliers of 1.
    const neutral = empty ? { drag: empty.drag, curl: empty.curl } : null;
    const dragRef = neutral && neutral.drag != null ? neutral.drag : egg.drag;
    const curlRef = neutral && neutral.curl != null ? neutral.curl : pearl.curl;
    const differs = (pearl.drag != null && dragRef != null && Math.abs(pearl.drag - dragRef) > 0.002)
      || (egg.curl != null && curlRef != null && Math.abs(egg.curl - curlRef) > 0.005);
    if (!differs) continue;
    if (pearl.drag != null && dragRef != null && !(pearl.drag < dragRef - 0.002)) {
      throw new Error(`inlay pearl bias drag ${pearl.drag} vs ${neutral ? 'neutral' : 'eggshell'} ${dragRef}, want lower (carries farther)`);
    }
    if (egg.curl != null && curlRef != null && !(egg.curl > curlRef + 0.005)) {
      throw new Error(`inlay eggshell bias curl ${egg.curl} vs ${neutral ? 'neutral' : 'pearl'} ${curlRef}, want higher (more curl)`);
    }
    return { pearl, eggshell: egg, neutral };
  }
  throw new Error('inlayBiasAt yielded no drag/curl numbers at a covered point under any of (tiles,x,y), (tiles,stone), (x,y,tiles), (stone,tiles), (state,x,y)');
}

const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const port = Number(process.env.PLAY_DEBUG_PORT || 19451); // unique per run; only own children are killed
const gamePort = Number(process.env.PLAY_GAME_PORT || 18108);
const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const profile = mkdtempSync(join(tmpdir(), 'sonmai-play-'));

const server = spawn(process.execPath, ['serve.ts', '--port', String(gamePort)], {
  cwd: root,
  stdio: 'ignore',
});
const browser = spawn(chrome, [
  '--headless=new',
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--ignore-gpu-blocklist',
  '--hide-scrollbars',
  '--force-device-scale-factor=1',
  '--window-size=1280,800',
  `--remote-debugging-port=${port}`,
  `--user-data-dir=${profile}`,
  'about:blank',
], { stdio: 'ignore' });

let ws;
const pending = new Map();
let seq = 0;
const errors = [];

function send(method, params = {}) {
  const id = ++seq;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function connect() {
  for (let i = 0; i < 50; i++) {
    try {
      const list = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json());
      const page = list.find((item) => item.type === 'page');
      if (page) {
        ws = new WebSocket(page.webSocketDebuggerUrl);
        await new Promise((resolve, reject) => {
          ws.addEventListener('open', resolve);
          ws.addEventListener('error', reject);
        });
        ws.addEventListener('message', (event) => {
          const msg = JSON.parse(event.data);
          if (msg.method === 'Runtime.exceptionThrown') {
            const details = msg.params && msg.params.exceptionDetails;
            errors.push(details && details.text ? details.text : 'exception');
          }
          if (msg.method === 'Runtime.consoleAPICalled' && msg.params && msg.params.type === 'error') {
            const args = msg.params.args || [];
            errors.push(args.map((arg) => arg.value || arg.description || '').join(' '));
          }
          if (msg.id && pending.has(msg.id)) {
            const waiter = pending.get(msg.id);
            pending.delete(msg.id);
            if (msg.error) waiter.reject(new Error(JSON.stringify(msg.error)));
            else waiter.resolve(msg.result);
          }
        });
        return;
      }
    } catch (err) {
      void err;
    }
    await delay(150);
  }
  throw new Error('chrome debug port did not open');
}

async function evalJson(expression) {
  const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
  return result.result.value;
}

async function openGame() {
  await send('Page.navigate', { url: `http://127.0.0.1:${gamePort}/` }); // FIX6: 2D fallback removed, drive the 3D renderer
  for (let i = 0; i < 40; i++) {
    await delay(100);
    const ready = await evalJson(`document.body && document.body.dataset.ready || ''`);
    if (ready === '1') return;
  }
  throw new Error('game did not become ready');
}

async function snap() {
  return evalJson(`(() => {
    const s = window.__sonMai();
    const fault = document.getElementById('fault');
    return {
      phase: s.phase,
      end: s.end,
      stonesThrown: s.stonesThrown,
      stonesThrownTotal: s.stonesThrownTotal,
      mode: s.mode,
      thrower: s.thrower,
      human: s.human,
      totals: s.totals,
      gameMode: s.gameMode,
      skins: s.skins ? { hong: s.skins.hong, bach: s.skins.bach, carry: s.skins.carry } : null,
      hotseat: s.hotseat ? { turns: s.hotseat.turns } : null,
      pendingPlan: !!s.pendingPlan,
      message: s.message,
      fault: fault && !fault.hidden ? fault.textContent : '',
    };
  })()`);
}

async function hold(on) {
  await evalJson(`window.__sonMaiHold(${on ? 'true' : 'false'})`);
}

async function pump(n) {
  return evalJson(`window.__sonMaiPump(${n | 0}, 0.05, false)`);
}

async function key(code) {
  await evalJson(`(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: '${code}', key: '${code === 'Space' ? ' ' : code}', bubbles: true }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: '${code}', key: '${code === 'Space' ? ' ' : code}', bubbles: true }));
    return true;
  })()`);
}

async function clickButton(id) {
  const point = await evalJson(`(() => {
    const s = window.__sonMai();
    const buttons = (s.ui && s.ui.buttons) || [];
    let button = null;
    for (let i = 0; i < buttons.length; i++) if (buttons[i].id === '${id}') button = buttons[i];
    if (!button) return null;
    const canvas = document.getElementById('sheet');
    const rect = canvas.getBoundingClientRect();
    return {
      x: rect.left + (button.x + button.w / 2) * rect.width / canvas.width,
      y: rect.top + (button.y + button.h / 2) * rect.height / canvas.height,
    };
  })()`);
  if (!point) throw new Error(`missing button ${id}`);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: point.x, y: point.y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: point.x, y: point.y, button: 'left', clickCount: 1 });
}

function sig(s) {
  return `${s.mode}|${s.phase}|${s.end}|${s.stonesThrown}|${s.thrower}`;
}

async function playUntil(done, limit) {
  await hold(true);
  let last = '';
  let still = 0;
  let steps = 0;
  for (let i = 0; i < limit; i++) {
    const s = await snap();
    if (s.fault) throw new Error(`fault: ${s.fault}`);
    if (errors.length) throw new Error(`js error: ${errors[0]}`);
    if (done(s)) return s;
    if (s.phase === 'title') throw new Error('returned to the title');
    const mark = sig(s);
    if (mark === last) still += 1;
    else still = 0;
    last = mark;
    if (still > 6) throw new Error(`stuck at ${mark} ${s.message || ''}`);
    if (s.phase === 'aim') {
      const human = s.mode === 'local' || s.thrower === s.human;
      if (human) await key('Space');
      const pumped = await pump(human ? 8 : 30);
      steps += human ? 8 : 30;
      if (pumped.fault) throw new Error(`fault: ${pumped.fault}`);
    } else if (s.phase === 'slide') {
      const pumped = await pump(240);
      steps += 240;
      if (pumped.fault) throw new Error(`fault: ${pumped.fault}`);
    } else if (s.phase === 'summary') {
      await key('KeyN');
      await pump(2);
      steps += 2;
    } else if (s.phase === 'over') {
      return s;
    } else {
      await pump(10);
      steps += 10;
    }
    if (steps > 120000) throw new Error('step budget exceeded');
  }
  const tail = await snap();
  throw new Error(`loop limit at ${sig(tail)} ${tail.message || ''}`);
}

try {
  await connect();
  await send('Page.enable');
  await send('Runtime.enable');
  await openGame();
  await hold(true);
  await key('Digit1');
  await hold(true);
  const started = await snap();
  if (started.phase === 'title') throw new Error('skip Mai did not start the match');
  const ai = await playUntil((s) => s.phase === 'over' && s.end >= 8, 700);
  console.log('AI_MATCH', JSON.stringify(ai));
  if (!(ai.stonesThrown > 0)) throw new Error(`AI match stonesThrown ${ai.stonesThrown} at phase over`);
  if (!(ai.stonesThrownTotal >= 128)) {
    throw new Error(`AI match stonesThrownTotal ${ai.stonesThrownTotal} below 8 ends x 16 stones`);
  }
  errors.length = 0;
  await openGame();
  await hold(true);
  await key('Digit4'); // title-screen local start (was 2D 'local' button)
  await hold(true);
  const localStart = await snap();
  if (localStart.mode !== 'local') throw new Error(`local start landed on ${localStart.mode} ${localStart.phase}`);
  const local = await playUntil((s) => s.mode === 'local' && (s.phase === 'summary' || s.end >= 2), 250);
  console.log('LOCAL_END', JSON.stringify(local));
  if (errors.length) throw new Error(`js error: ${errors[0]}`);
  // F7 wiring in the real match loop: G cycles quick>cup>trial>skins,
  // a staged hammer-2 end pays a skin, a blank end carries, then G
  // lands in hotseat where both players throw and the AI never plans.
  errors.length = 0;
  await openGame();
  await hold(true);
  await key('Digit1');
  await hold(true);
  for (const want of ['cup', 'trial', 'skins']) {
    await key('KeyG');
    await pump(2);
    const cycled = await snap();
    if (cycled.gameMode !== want)
      throw new Error(`mode cycle landed ${cycled.gameMode}, want ${want}: ${cycled.message}`);
  }
  const stageEnd = async (hammer, stones, weight, aimY) => {
    await evalJson(`(() => {
      const s = window.__sonMai();
      const mk = (id, team, x, y) => ({ id, team, x, y, vx: 0, vy: 0, spin: 1,
        handle: 0, r: 0.292, alive: true, moving: false, crossedHog: true, out: null });
      s.hammer = '${hammer}'; s.thrower = 'hong'; s.phase = 'aim';
      s.stonesThrown = 15; s.stones = ${JSON.stringify(stones)}.map((st) => mk(st[0], st[1], st[2], st[3]));
      s.nextId = 90; s.delivery = null; s.aiPlan = null; s.pendingPlan = null;
      s.summary = null; s.weight = ${weight}; s.aimY = ${aimY}; s.spin = 1;
      return true;
    })()`);
    await key('Space');
    await pump(700);
    return snap();
  };
  const skinEnd = await stageEnd('hong',
    [[1, 'hong', 36.02, 0], [2, 'hong', 35.6, 0.3], [3, 'bach', 37.7, 0]], 0.06, 0);
  if (skinEnd.phase !== 'summary' || !skinEnd.message.includes('takes 1 skin'))
    throw new Error('skins summary ' + JSON.stringify(skinEnd));
  await key('KeyN');
  await pump(2);
  const afterSkin = await snap();
  if (afterSkin.end !== 2 || !afterSkin.skins || afterSkin.skins.hong !== 1 || afterSkin.skins.carry !== 0)
    throw new Error('skin not awarded at close ' + JSON.stringify(afterSkin));
  const blankEnd = await stageEnd('bach', [], 0.98, 1.55);
  if (blankEnd.phase !== 'summary' || !blankEnd.message.includes('carries'))
    throw new Error('blank carry summary ' + JSON.stringify(blankEnd));
  await key('KeyN');
  await pump(2);
  const afterBlank = await snap();
  if (!afterBlank.skins || afterBlank.skins.carry !== 1 || afterBlank.skins.hong !== 1)
    throw new Error('blank end did not carry ' + JSON.stringify(afterBlank));
  await key('KeyG');
  await pump(2);
  const hotseatStart = await snap();
  if (hotseatStart.gameMode !== 'hotseat' || hotseatStart.thrower !== 'hong'
    || !hotseatStart.message.includes('P1'))
    throw new Error('hotseat start ' + JSON.stringify(hotseatStart));
  await key('Space');
  await pump(700);
  const p2Turn = await snap();
  if (p2Turn.phase !== 'aim' || p2Turn.thrower !== 'bach' || p2Turn.pendingPlan
    || !p2Turn.message.includes('P2'))
    throw new Error('hotseat P2 turn / AI off ' + JSON.stringify(p2Turn));
  await key('Space');
  await pump(700);
  const p1Again = await snap();
  if (p1Again.thrower !== 'hong' || !p1Again.hotseat
    || p1Again.hotseat.turns.hong !== 1 || p1Again.hotseat.turns.bach !== 1)
    throw new Error('hotseat both threw ' + JSON.stringify(p1Again));
  if (errors.length) throw new Error(`js error: ${errors[0]}`);
  console.log('SKINS_HOTSEAT_BROWSER_OK', JSON.stringify({
    afterSkin: afterSkin.skins, afterBlank: afterBlank.skins,
    hotseatTurns: p1Again.hotseat.turns,
  }));
  console.log('PLAYTHROUGH_OK');
} catch (err) {
  console.error('PLAYTHROUGH_FAIL', err && err.message ? err.message : err);
  process.exitCode = 1;
} finally {
  try { browser.kill(); } catch (err) { void err; }
  try { server.kill(); } catch (err) { void err; }
  if (ws) ws.close();
}
