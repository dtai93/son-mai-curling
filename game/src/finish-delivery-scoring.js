/** Shot finish: hog/FGZ rulings, grade toast + commentary, daily + momentum, multicam finalize, trial throw and feat collection. */

import { ensureV61State, humanTurn, playSafe, refreshTactics, restoreGuards, trialStarsTotal } from './state-init.js';
import { playGongChime, playStoneSlide, playSweepSwish } from './audio.js';
import { commentaryForEvent } from './commentary.js';
import { SHEET, TEAMS, otherTeam } from './config.js';
import { claimDailyReward, recordDailyShot } from './daily-challenge-seeded.js';
import { FEATS, checkFeats } from './data-feats.js';
import { evaluateTrial } from './data-trials.js';
import { gradeShotToast } from './impact-juice-gold-leaf.js';
import { selectAiPersonality } from './khoi-ai-reads-your-habits.js';
import { findLacquerKnots } from './lacquer-lanes-remember-every-path.js';
import { recordStoppedShot } from './landing-forecast-monte-carlo.js';
import { hotseatTurnPrompt, isHotseat } from './local-two-player-hotseat.js';
import { applyShotToMomentum, playCrowdRoar } from './momentum-crowd-roar.js';
import { finalizeMulticam } from './replay-multicam-slowmo.js';
import { evaluateEndObjective, evaluateFreeGuardZone, gradeShot, scoreEnd } from './rules.js';
import { ensureSkins, isSkinsMode, skinOutcome } from './skins-mode-carryover.js';
import { predictShotTrajectory } from './physics-sim.js';
import { measureRestVsForecast } from './physics/rest-vs-forecast.js';
import { inlayTilesForState } from './lacquer-inlay-ice.js';

export function finishDelivery(state) {
  ensureV61State(state);
  const delivery = state.delivery;
  const team = delivery ? delivery.team : state.thrower;
  if (delivery && delivery.alive && !delivery.crossedHog) {
    delivery.alive = false;
    delivery.moving = false;
    delivery.vx = 0;
    delivery.vy = 0;
    delivery.out = 'hog';
  }
  const ruling = evaluateFreeGuardZone(state, state.fgzSnapshot || []);
  if (ruling.violation) restoreGuards(state, ruling.restored);
  recordStoppedShot(state);
  state.lastGrade = gradeShot(state.beforeShotStones || [], state.stones, state.shotCallId || state.callId, team);
  // v7-M5 F6/F7: grade toast + caster line from the real outcome:
  // rival stones cleared from the house, own stone to the button,
  // who lies shot, guard/freeze geometry, knot ride.
  {
    const rival = otherTeam(team);
    const before = state.beforeShotStones || [];
    const cleared = before.filter((s) => s.team === rival
      && Math.hypot(s.x - SHEET.teeX, s.y) <= SHEET.houseR
      && !state.stones.some((a) => a.id === s.id && a.alive
        && Math.hypot(a.x - SHEET.teeX, a.y) <= SHEET.houseR)).length;
    const own = state.stones.filter((s) => s.alive && s.team === team);
    const bestCm = own.length
      ? Math.round(Math.min(...own.map((s) => Math.hypot(s.x - SHEET.teeX, s.y))) * 100)
      : 999;
    const front = SHEET.teeX - SHEET.houseR;
    const guards = own.filter((s) => s.x >= SHEET.hogX && s.x <= front + 0.15
      && Math.hypot(s.x - SHEET.teeX, s.y) > SHEET.houseR);
    let freezeGapCm = 999;
    for (const o of own) {
      for (const r of state.stones) {
        if (!r.alive || r.team !== rival) continue;
        freezeGapCm = Math.min(freezeGapCm,
          (Math.hypot(o.x - r.x, o.y - r.y) - 2 * SHEET.stoneR) * 100);
      }
    }
    const event = {
      callId: state.shotCallId || state.callId,
      removed: cleared,
      hits: state.shotHits || 0,
      bestCm,
      lying: scoreEnd(state.stones).team === team,
      guard: guards.length > 0,
      centreGuard: guards.some((s) => Math.abs(s.y) <= 0.45),
      freezeGapCm,
      rodeKnot: !!state.shotRodeKnot,
      seed: (state.end || 1) * 100 + (state.stonesThrown || 0),
    };
    state.shotToast = gradeShotToast(event);
    state.lastGrade = state.shotToast.grade;
    state.commentaryCall = commentaryForEvent({ ...event, grade: state.lastGrade });
    // FIX2 F6: daily seeded challenge tracks the real graded shot;
    // completion pays lì xì at once (note appended to the message).
    const dailyResult = recordDailyShot(state, { ...event, team });
    if (dailyResult.completedNow) {
      const claim = claimDailyReward(state);
      if (claim.ok) {
        state.dailyNote = ` Daily done: ${dailyResult.challenge.goal} +${claim.reward} lì xì (balance ${claim.balance}).`;
      }
    }
  }
  // F4: momentum from the real shot quality just graded above; a big
  // shot lifts the crowd and roars (audio only after user unlock).
  {
    const totals = state.totals || { hong: 0, bach: 0 };
    const result = applyShotToMomentum(state, {
      ...event, team, grade: state.lastGrade,
      end: state.end, stonesThrown: state.stonesThrown,
      lastStone: state.stonesThrown >= SHEET.rocksPerEnd - 1,
      scoreDiff: (totals[team] || 0) - (totals[otherTeam(team)] || 0),
      out: delivery && !delivery.alive ? delivery.out : null,
      violation: ruling.violation,
    });
    state.momentumResult = result;
    state.stats.momentumPeak = Math.max(state.stats.momentumPeak || 0, Math.abs(result.value));
    state.stats.crowdRoars = (state.stats.crowdRoars || 0) + (result.quality >= 0.62 ? 1 : 0);
    if (result.quality >= 0.62) playSafe(() => playCrowdRoar(result.roar));
  }
  // F5: close the multicam recording of this throw (frames + impact
  // marks -> three-camera plan) so replay can switch angles on it.
  finalizeMulticam(state, {
    totalFrames: state.replay.frames.length,
    deliveryId: delivery ? delivery.id : null,
    team,
    callId: state.shotCallId || state.callId,
    grade: state.lastGrade,
    teeX: SHEET.teeX,
    houseR: SHEET.houseR,
  });
  updateShotStats(state, delivery, team);
  if (state.activeTrail && state.activeTrail.points.length) {
    state.replay.trail = {
      points: state.activeTrail.points.map((p) => ({ x: p.x, y: p.y })),
      team: state.activeTrail.team,
    };
    state.activeTrail.fresh = false;
  }
  recordRestForecast(state, delivery);
  state.stonesThrown += 1;
  state.stonesThrownTotal = (state.stonesThrownTotal || 0) + 1;
  state.delivery = null;
  state.sweeping = false;
  state.aiPlan = null;
  state.pendingPlan = null;
  state.sweepPower = 1;
  playSafe(() => {
    playStoneSlide(0);
    playSweepSwish(false, 0);
  });
  if (state.gameMode === 'trial' && state.trial) {
    finishTrialThrow(state);
    return;
  }
  if (state.stonesThrown >= SHEET.rocksPerEnd) {
    const result = scoreEnd(state.stones);
    state.summary = result;
    state.measure = true;
    state.phase = 'summary';
    state.endObjective = evaluateEndObjective(state);
    const kind = state.mode === 'local' || result.blank ? 'end' : result.team === state.human ? 'win' : 'loss';
    playSafe(() => playGongChime(kind));
    state.message = result.blank ? 'Blank end.' : `${TEAMS[result.team].name} scores ${result.points}.`;
    if (isSkinsMode(state)) {
      // Preview the ruling; closeEnd awards it once via the ledger.
      const skins = ensureSkins(state);
      const outcome = skinOutcome(result, state.hammer, skins.carry);
      state.message += outcome.winner
        ? ` ${TEAMS[outcome.winner].name} takes ${outcome.amount} skin${outcome.amount === 1 ? '' : 's'}.`
        : ` No skin: ×${outcome.carry + 1} carries.`;
    }
    state.message += ` Grade ${state.lastGrade}.`;
    if (state.endObjective.met) state.message += ` Objective met: ${state.endObjective.text}.`;
    if (state.dailyNote) { state.message += state.dailyNote; state.dailyNote = null; }
    collectFeats(state);
    return;
  }
  state.thrower = otherTeam(state.thrower);
  state.phase = 'aim';
  state.aimY = 0;
  refreshTactics(state);
  if (!humanTurn(state)) {
    state.aiTimer = 0.35;
    state.message = `${selectAiPersonality(state.personality).name} is reading the ice. Grade ${state.lastGrade}.`;
  } else {
    state.aiTimer = 0;
    state.shotClock = 90;
    state.message = isHotseat(state)
      ? `${hotseatTurnPrompt(state)} Grade ${state.lastGrade}.`
      : `${TEAMS[state.thrower].name} to throw. Grade ${state.lastGrade}.`;
  }
  if (state.dailyNote) { state.message += state.dailyNote; state.dailyNote = null; }
}

/**
 * Rest vs the hog-line snapshot run through predictShotTrajectory with
 * the same post-hog sweep the stone actually had. A Monte Carlo mean
 * sits tens of centimetres off this deterministic rest.
 */
function recordRestForecast(state, delivery) {
  const snap = state.hogSnapshot;
  if (!delivery || !snap) {
    state.restForecastLabel = '';
    return;
  }
  const shot = {
    x: snap.x,
    y: snap.y,
    vx: snap.vx,
    vy: snap.vy,
    spin: snap.spin || delivery.spin || 1,
    sweep: state.sweptAfterHog ? 1 : 0,
    hallId: state.hallId,
    end: state.end,
    stonesThrown: state.stonesThrown,
    seed: state.seed,
    lanes: state.lanes,
    iceWear: state.iceWear,
    inlayTiles: inlayTilesForState(state),
    broomStyle: state.broomStyle,
    broomStyleId: state.broomStyleId,
  };
  if (delivery.ability) shot.ability = delivery.ability;
  const pts = predictShotTrajectory(shot) || [];
  const last = pts[pts.length - 1];
  if (!last) {
    state.restForecastLabel = '';
    return;
  }
  const measured = measureRestVsForecast(last, { x: delivery.x, y: delivery.y });
  state.restForecastLabel = measured.label;
  state.restForecastCm = measured.cm;
}

export function updateShotStats(state, delivery, team) {
  const stats = state.stats;
  const before = state.beforeShotStones || [];
  const rival = otherTeam(team);
  const removed = before.filter(
    (s) => s.team === rival && !state.stones.some((a) => a.id === s.id && a.alive),
  );
  if (removed.length >= 2) stats.doubles = (stats.doubles || 0) + 1;
  const front = SHEET.teeX - SHEET.houseR;
  const peeled = removed.filter((s) => s.x >= SHEET.hogX && s.x <= front + 0.15
    && Math.hypot(s.x - SHEET.teeX, s.y) > SHEET.houseR);
  stats.peels = (stats.peels || 0) + peeled.length;
  if (delivery && delivery.alive) {
    const meters = Math.hypot(delivery.x - SHEET.teeX, delivery.y);
    if (meters <= SHEET.houseR) {
      const cm = Math.round(meters * 100);
      if (stats.bestDrawCm == null || cm < stats.bestDrawCm) stats.bestDrawCm = cm;
      if (state.shotCallId === 'come' && scoreEnd(state.stones).team === team) {
        stats.comeArounds = (stats.comeArounds || 0) + 1;
      }
    }
    let gapCm = null;
    for (let i = 0; i < state.stones.length; i++) {
      const stone = state.stones[i];
      if (!stone.alive || stone.team !== rival || stone === delivery) continue;
      const gap = (Math.hypot(delivery.x - stone.x, delivery.y - stone.y) - 2 * SHEET.stoneR) * 100;
      if (gapCm == null || gap < gapCm) gapCm = gap;
    }
    if (gapCm != null && (stats.bestFreezeCm == null || gapCm < stats.bestFreezeCm)) {
      stats.bestFreezeCm = Math.round(gapCm);
    }
  }
  const ownGuards = state.stones.filter((s) => s.alive && s.team === team
    && s.x >= SHEET.hogX && s.x <= front + 0.15
    && Math.hypot(s.x - SHEET.teeX, s.y) > SHEET.houseR).length;
  stats.maxGuards = Math.max(stats.maxGuards || 0, ownGuards);
  const knots = findLacquerKnots(state.lanes || []).length;
  stats.knotsMade = Math.max(stats.knotsMade || 0, knots);
}

export function finishTrialThrow(state) {
  state.trialThrowsLeft = Math.max(0, (state.trialThrowsLeft || 1) - 1);
  if (state.trialThrowsLeft > 0) {
    state.thrower = state.trial.team || 'hong';
    state.phase = 'aim';
    state.aimY = 0;
    state.shotClock = 90;
    state.message = `Trial ${state.trial.n}/12 · ${state.trial.name}: ${state.trialThrowsLeft} throw left. Grade ${state.lastGrade}.`;
    refreshTactics(state);
    return;
  }
  const result = evaluateTrial(state.trial, state.trialBefore || [], state.stones, {
    path: state.trialPath || [],
    knots: state.trialKnots,
  });
  state.trialResult = result;
  const previous = state.trialStars[state.trial.id] || 0;
  if (result.stars > previous) state.trialStars[state.trial.id] = result.stars;
  state.trialStarsTotal = trialStarsTotal(state);
  state.phase = 'over';
  state.measure = true;
  state.message = `${result.summary} ${state.trialStarsTotal}/36 stars. Press N for the next trial.`;
  playSafe(() => playGongChime(result.passed ? 'win' : 'loss'));
  collectFeats(state);
}

export function collectFeats(state) {
  const earned = checkFeats(state);
  const fresh = [];
  for (let i = 0; i < earned.length; i++) {
    if (state.featsEarned.indexOf(earned[i]) < 0) {
      state.featsEarned.push(earned[i]);
      fresh.push(earned[i]);
    }
  }
  if (fresh.length) {
    const names = fresh.map((id) => {
      const feat = FEATS.find((entry) => entry.id === id);
      return feat ? feat.name : id;
    });
    state.message += ` Feat earned: ${names.join(', ')} (${state.featsEarned.length}/18).`;
  }
  return fresh;
}

