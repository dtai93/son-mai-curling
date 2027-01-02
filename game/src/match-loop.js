import { ensureV61State, humanTurn, playSafe, refreshTactics, restoreGuards, trialStarsTotal, FEATS, checkFeats, evaluateTrial, cloneLanes, freshMatch, modeMessage, startTrial, aiPlanMessage, someoneMoving } from './state-init.js';
import { playGongChime, playStoneSlide, playSweepSwish, playGraniteClack } from './audio.js';
import { commentaryForEvent } from './shots.js';
import { SHEET, TEAMS, otherTeam } from './config.js';
import { claimDailyReward, recordDailyShot, hotseatTurnPrompt, isHotseat, ensureSkins, isSkinsMode, skinOutcome, awardMatchReward, ensureShop, hotseatWinnerMessage, awardSkinForEnd, skinsEndMessage, skinsMatchOver, skinsWinner, aiEnabled, noteHotseatThrow } from './li-xi-shop-cosmetics.js';
import { gradeShotToast, tickJuice } from './collisions.js';
import { selectAiPersonality, analyzePlayerHabits, chooseAiShot, cachedAiIntentPlan, abilityStoneFlags, armAbility, consumeArmedAbility } from './khoi-ai-reads-your-habits.js';
import { findLacquerKnots, inlayTilesForState, ageLacquerLanes } from './lacquer-lanes-remember-every-path.js';
import { recordStoppedShot, adoptNearestCall } from './landing-forecast-monte-carlo.js';
import { applyShotToMomentum, playCrowdRoar, applyMomentumToAiPlan, momentumPressureFor, tickMomentum } from './momentum-crowd-roar.js';
import { finalizeMulticam, beginMulticamRecording, noteMulticamImpact, recordReplayFrame, stepShotReplay } from './replay.js';
import { evaluateEndObjective, evaluateFreeGuardZone, gradeShot, scoreEnd, advanceEndAndHammer, snapshotStones } from './rules.js';
import { predictShotTrajectory, measureRestVsForecast, setActiveHall, laneBiasCached, releaseVelocity, stepWorld, simulateSweepOutcomes } from './physics-sim.js';
import { armDefaultCalledShot, callShotForStone, calledShotNeedsDefault, evaluateCalledShot } from './called-shot-plan.js';
import { khoiCalledShotType } from './ai/khoi-shot-planner.js';
import { hallById } from './data-skips.js';
import { advanceTournamentBracket, celebrationFrame, cupHallId, cupSkipId, notePuzzleResult, playDrumHit, recordMatchResult } from './tet-cup.js';
import { syncHumanSweep } from './input.js';
import { applySweepStamina } from './sweep-decision-split.js';
import { syncWeightNeedle, tickWeightMeter } from './hud-3d-clean-scoreboard-call-card-hints.js';
import { activeBrushFrostTrail } from './render/brush-frost-trail.js';

/** Shot finish: hog/FGZ rulings, grade toast + commentary, daily + momentum, multicam finalize, trial throw and feat collection. */





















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
  evaluateCalledShot(state, state.beforeStones || state.beforeShotStones || [], state.stones, delivery);
  notePuzzleResult(state);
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
    state.measureMode = true;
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
  armDefaultCalledShot(state);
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
    goldSeams: state.goldSeams,
    state,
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

/** End scoring: skins award/carry, lacquer-lane aging, cup bracket, match reward, next-end/cup-match flow. */















export function requestNext(state) {
  if (!state || state.frozen) return state;
  ensureV61State(state);
  if (state.phase === 'summary') return closeEnd(state);
  if (state.phase === 'over') {
    if (state.gameMode === 'trial') return startTrial(state, (state.trialIndex || 0) + 1);
    if (state.mode === 'cup' && state.cupPending && state.cup) return beginCupMatch(state);
    const next = freshMatch(state, state.gameMode || 'quick');
    next.phase = 'aim';
    next.message = modeMessage(next);
    refreshTactics(next);
    return next;
  }
  return state;
}

export function closeEnd(state) {
  const result = state.summary || scoreEnd(state.stones);
  const played = state.end;
  const hong = state.totals.hong + (result.team === 'hong' && !result.blank ? result.points : 0);
  const bach = state.totals.bach + (result.team === 'bach' && !result.blank ? result.points : 0);
  const tied = hong === bach;
  // F7 skins: award/carry this end's skin against the hammer that
  // held last stone, before advanceEndAndHammer moves the hammer.
  const skinRow = isSkinsMode(state)
    ? awardSkinForEnd(state, result, state.hammer, played) : null;
  const mustEnd = skinRow
    ? skinsMatchOver(state, played)
    : (played >= SHEET.ends && !tied) || played >= 11;
  // Living Lacquer Memory: lanes age one end (strength x0.68, 5-end life)
  // instead of being wiped. Clone first so advanceEndAndHammer's own aging
  // of the live array cannot double-age the lanes we keep.
  const keptLanes = cloneLanes(state.lanes);
  if (state.resurfacedThisEnd && result.team === state.human && !result.blank) {
    state.stats.resurfaceFlips = (state.stats.resurfaceFlips || 0) + 1;
  }
  state.resurfacedThisEnd = false;
  state.stats.knotRidesThisEnd = 0;
  if (!mustEnd) {
    const hammerBefore = state.hammer;
    advanceEndAndHammer(state, result);
    state.endPlan = null;
    state.calledShot = null;
    state.sweepOutcomes = null;
    if (state.hammer !== hammerBefore) playSafe(() => playDrumHit(1));
    state.lanes = ageLacquerLanes(keptLanes);
    state.shotClock = 90;
    setActiveHall(state.hall, state.end, state.stonesThrown || 0);
    refreshTactics(state);
    if (!humanTurn(state)) {
      state.aiTimer = 0.35;
      state.message = `${selectAiPersonality(state.personality).name} is reading the ice.`;
      if (skinRow) state.message += ` ${skinsEndMessage(skinRow)}`;
    } else if (isHotseat(state)) {
      state.message = `${hotseatTurnPrompt(state)} End ${state.end} objective: ${state.endObjective.text}.`;
    } else {
      state.message += ` End ${state.end} objective: ${state.endObjective.text}.`;
      if (skinRow) state.message += ` ${skinsEndMessage(skinRow)}`;
    }
    state.measure = false;
    state.measureMode = false;
    collectFeats(state);
    armDefaultCalledShot(state);
    return state;
  }
  const keptStonesThrown = state.stonesThrown;
  const keptStones = state.stones.map((stone) => ({ ...stone }));
  const keptTrails = state.trails;
  const keptImpacts = state.impacts;
  const keptParticles = state.particles;
  const hammerBeforeFinal = state.hammer;
  advanceEndAndHammer(state, result);
  if (state.hammer !== hammerBeforeFinal) playSafe(() => playDrumHit(1));
  state.lanes = ageLacquerLanes(keptLanes);
  state.stones = keptStones;
  state.stonesThrown = keptStonesThrown;
  state.trails = keptTrails;
  state.impacts = keptImpacts;
  state.particles = keptParticles;
  state.phase = 'over';
  state.endPlan = null;
  state.calledShot = null;
  state.sweepOutcomes = null;
  state.end = played;
  state.summary = result;
  state.measure = true;
  state.measureMode = true;
  state.delivery = null;
  const winner = skinRow
    ? skinsWinner(state, state.totals)
    : state.totals.hong === state.totals.bach ? null : state.totals.hong > state.totals.bach ? 'hong' : 'bach';
  state.message = skinRow
    ? winner
      ? `${TEAMS[winner].name} wins the skins match ${state.skins.hong}–${state.skins.bach} skins (points ${state.totals.hong}–${state.totals.bach}).`
      : `Skins level ${state.skins.hong}–${state.skins.bach}, points level too.`
    : isHotseat(state)
      ? hotseatWinnerMessage(winner, state.totals)
      : winner ? `${TEAMS[winner].name} wins the match.` : 'The match is level.';
  if (skinRow) state.message += ` ${skinsEndMessage(skinRow)}`;
  // FIX2 F6: match reward in lì xì (before the cup bracket advances,
  // so the stage bonus prices the stage just played).
  {
    const reward = awardMatchReward(state, skinRow
      ? { winner, hong: state.skins.hong, bach: state.skins.bach }
      : { winner, hong: state.totals.hong, bach: state.totals.bach });
    if (reward) {
      state.message += ` Lì xì +${reward.total} (${reward.label}), balance ${ensureShop(state).balance}. Press S for the shop.`;
    }
    state.shopOpen = true; // progression panel at match end
  }
  if (state.mode === 'cup' && state.cup && !state.cupRecorded) {
    recordMatchResult(state.cup, { winner, hong: state.totals.hong, bach: state.totals.bach });
    state.cupPending = advanceTournamentBracket(state.cup);
    state.cupRecorded = true;
    if (state.cup.champion) {
      state.message += state.cup.champion === 'hong'
        ? ` Hồng Hạc wins the TẾT CUP 2027! Lì xì unlocks ${state.cup.unlocks.length}/9.`
        : ' The Tết Cup stays with the ladder.';
      if (state.cup.champion === 'hong') {
        state.celebration = celebrationFrame(state.seed, 26, 1280, 800);
        state.tetBanner = 'TẾT CUP 2027 · HỘI AN FINAL · LÌ XÌ UNLOCKED';
        playSafe(() => playDrumHit(1.4));
      }
    } else if (state.cupPending) {
      state.message += ` Lì xì unlocks ${state.cup.unlocks.length}/9.`;
    }
  }
  playSafe(() => playGongChime(winner && winner === state.human ? 'win' : winner ? 'loss' : 'tie'));
  collectFeats(state);
  return state;
}

export function beginCupMatch(state) {
  const cup = state.cup;
  const next = freshMatch(state, 'cup');
  next.cup = cup;
  next.tetCup = cup;
  next.personality = cupSkipId(cup);
  next.hallId = cupHallId(cup);
  next.hall = hallById(next.hallId);
  next.cupPending = false;
  next.cupRecorded = false;
  next.phase = 'aim';
  const skip = selectAiPersonality(next.personality);
  const round = cup.roundNames[Math.min(cup.roundNames.length - 1, cup.match)];
  next.message = `${round} · ${skip.name} · ${next.hall.name}`;
  setActiveHall(next.hall, next.end, next.stonesThrown || 0);
  refreshTactics(next);
  return next;
}

/** Match loop: frame tick, human/AI delivery launch, sweep stamina + crowd confidence, multicam impact marks, habit tracking. */






















export function stepMatch(state, dt) {
  if (!state || state.frozen || state.paused) return;
  ensureV61State(state);
  const step = Math.max(0, Math.min(0.05, dt || 0));
  state.clock += step;
  tickJuice(state, step);
  tickMomentum(state, step); // F4 crowd settles between shots
  if (state.phase === 'title') return;
  if (state.phase === 'aim') {
    state.shotClock = Math.max(0, (state.shotClock == null ? 90 : state.shotClock) - step);
    if (humanTurn(state) && calledShotNeedsDefault(state)) armDefaultCalledShot(state);
    // FIX2 F1: needle sweeps while the throw is held; release delivers
    // the needle weight through the normal release physics.
    tickWeightMeter(state, step);
  }
  if (state.phase === 'replay') {
    stepShotReplay(state, step);
    return;
  }
  if (state.phase === 'slide') {
    state.broomPhase += step * 11;
    if (state.aiPlan) {
      const delivery = state.delivery;
      const from = state.aiPlan.sweepFrom;
      state.sweeping = !!(delivery && delivery.alive && delivery.moving && from != null && delivery.x >= from);
    } else {
      syncHumanSweep(state);
    }
    const effectiveness = applySweepStamina(state, step, !!state.sweeping);
    // F4: the hot team's sweepers carry a little farther (crowd
    // confidence), the cold team's a little less. Bounded +-5%.
    const confidence = momentumPressureFor(state, state.thrower).sweepBoost;
    state.sweepPower = (state.aiPlan
      ? state.aiPlan.sweepPower || 1
      : effectiveness / (state.broomStyle.carryBoost || 1)) * confidence;
    const rock = state.delivery;
    if (rock && rock.alive && rock.x >= SHEET.hogX) {
      if (state.yHog == null) state.yHog = rock.y;
      if (state.sweeping) {
        state.sweepClock = (state.sweepClock || 0) + step;
        if (rock.team === state.human || isHotseat(state)) {
          state.stats.sweepSeconds = (state.stats.sweepSeconds || 0) + step;
        }
      }
      if (!state.shotRodeKnot) {
        const bias = laneBiasCached(state.lanes, rock);
        if (bias && bias.knot) {
          state.shotRodeKnot = true;
          state.stats.knotRides = (state.stats.knotRides || 0) + 1;
          state.stats.knotRidesThisEnd = (state.stats.knotRidesThisEnd || 0) + 1;
        }
      }
    }
    if (state.sweeping && state.sweepHeat > 0.85 && !state.commentaryCall) {
      state.commentaryCall = commentaryForEvent({
        sweep: true, seed: (state.end || 1) * 100 + (state.stonesThrown || 0),
      });
    }
    const before = state.impacts.length;
    stepWorld(state, step);
    if (state.impacts.length > before) {
      state.shotHits = (state.shotHits || 0) + (state.impacts.length - before);
      // F5: mark each real contact on the recording timeline; the
      // frame recorded below is the first showing the impact, and
      // the 0.25x CAM 2 window centres on it.
      for (let i = before; i < state.impacts.length; i++) {
        noteMulticamImpact(state, state.impacts[i], state.replay.frames.length);
      }
      playSafe(() => playGraniteClack(state.impacts[state.impacts.length - 1].power));
    }
    if (state.gameMode === 'trial' && rock) {
      if (!Array.isArray(state.trialPath)) state.trialPath = [];
      const lastPoint = state.trialPath[state.trialPath.length - 1];
      if (!lastPoint || Math.hypot(rock.x - lastPoint.x, rock.y - lastPoint.y) > 0.07) {
        state.trialPath.push({ x: rock.x, y: rock.y });
      }
    }
    const speed = state.delivery && state.delivery.moving ? Math.hypot(state.delivery.vx, state.delivery.vy) : 0;
    playSafe(() => {
      playStoneSlide(speed);
      playSweepSwish(!!state.sweeping, state.sweepHeat);
    });
    if (state.replay.frames.length < 1800) recordReplayFrame(state.replay, state);
    const moved = state.delivery;
    if (moved && moved.alive && moved.x >= SHEET.hogX) {
      if (!state.hogSnapshot) {
        state.hogSnapshot = {
          x: moved.x, y: moved.y, vx: moved.vx, vy: moved.vy, spin: moved.spin,
        };
      }
      if (state.sweeping) state.sweptAfterHog = true;
    }
    const frost = activeBrushFrostTrail();
    if (frost && moved && moved.alive) frost.record(moved, !!state.sweeping);
    if (!someoneMoving(state.stones)) finishDelivery(state);
    return;
  }
  state.broomPhase += step * 2;
  if (state.phase === 'aim' && !humanTurn(state) && aiEnabled(state)) {
    if (!state.pendingPlan) {
      const plan = cachedAiIntentPlan(state) || applyMomentumToAiPlan(state, chooseAiShot(state, state.rng));
      state.pendingPlan = plan;
      state.aimY = plan.aimY;
      state.weight = plan.weight;
      state.spin = plan.spin;
      callShotForStone(state, state.thrower, plan.calledShotType || khoiCalledShotType(plan), {
        stoneIndex: state.stonesThrown || 0,
      });
      state.wheelCallId = null;
      adoptNearestCall(state);
      syncWeightNeedle(state);
      state.message = aiPlanMessage(plan);
      if (state.aiTimer <= 0) state.aiTimer = 0.7;
    }
    state.aiTimer -= step;
    if (state.aiTimer <= 0) launchAiDelivery(state);
  }
}

export function deliverStone(state) {
  if (!state || state.frozen || state.phase !== 'aim' || !humanTurn(state)) return false;
  ensureV61State(state);
  beginDelivery(state, state.aimY, state.weight, state.spin, null);
  return true;
}

export function launchAiDelivery(state) {
  if (!state || state.phase !== 'aim') return false;
  ensureV61State(state);
  const plan = state.pendingPlan || cachedAiIntentPlan(state) || applyMomentumToAiPlan(state, chooseAiShot(state, state.rng));
  state.pendingPlan = null;
  state.aimY = plan.aimY;
  state.weight = plan.weight;
  state.spin = plan.spin;
  callShotForStone(state, state.thrower, plan.calledShotType || khoiCalledShotType(plan), {
    stoneIndex: state.stonesThrown || 0,
  });
  adoptNearestCall(state);
  state.message = aiPlanMessage(plan);
  beginDelivery(state, plan.aimY, plan.weight, plan.spin, plan);
  return true;
}

export function beginDelivery(state, aimY, weight, spin, aiPlan) {
  const frost = activeBrushFrostTrail();
  if (frost) frost.clear();
  state.hogSnapshot = null;
  state.sweptAfterHog = false;
  state.restForecastLabel = '';
  for (let i = 0; i < state.trails.length; i++) state.trails[i].fresh = false;
  if (!aiPlan && calledShotNeedsDefault(state)) armDefaultCalledShot(state);
  state.beforeShotStones = snapshotStones(state.stones);
  state.beforeStones = state.beforeShotStones;
  state.shotCallId = aiPlan ? aiPlan.kind : state.callId;
  state.shotWheelCallId = aiPlan ? null : (state.wheelCallId || null);
  state.shotRodeKnot = false;
  if (!aiPlan && isHotseat(state)) noteHotseatThrow(state, state.thrower);
  if (!aiPlan) trackHabits(state, aimY, spin);
  const vel = releaseVelocity(SHEET.hackX, 0, aimY, weight, spin);
  const stone = {
    id: state.nextId++,
    team: state.thrower,
    x: SHEET.hackX,
    y: 0,
    vx: vel.vx,
    vy: vel.vy,
    spin,
    handle: spin > 0 ? -0.7 : 0.7,
    r: SHEET.stoneR,
    alive: true,
    moving: true,
    crossedHog: false,
    out: null,
  };
  if (state.gameMode === 'trial') {
    if (!Array.isArray(state.trialPath)) state.trialPath = [];
    if (state.trialPath.length) state.trialPath.push(null);
    state.trialPath.push({ x: SHEET.hackX, y: 0 });
  }
  // F2: spend the armed once-per-match card on this rock. The AI plan
  // carries intent only; arm+consume here so a pending plan never burns it.
  ensureV61State(state);
  if (aiPlan && aiPlan.abilityIntent && aiPlan.ability) {
    armAbility(state.abilities, state.thrower);
    const spent = consumeArmedAbility(state.abilities, state.thrower);
    if (spent) stone.ability = aiPlan.ability.stoneFlags || abilityStoneFlags(spent);
  } else {
    const spent = consumeArmedAbility(state.abilities, state.thrower);
    if (spent) stone.ability = abilityStoneFlags(spent);
  }
  if (stone.ability) state.abilityPlayed = stone.ability.name;
  state.fgzSnapshot = snapshotStones(state.stones);
  state.stones.push(stone);
  state.delivery = stone;
  state.phase = 'slide';
  state.aiPlan = aiPlan;
  state.pendingPlan = null;
  state.activeTrail = null;
  state.replay.frames = [];
  state.replay.cursor = 0;
  state.replay.playing = false;
  state.replay.trail = null;
  state.replay.hold = null;
  // F5: fresh multicam ledger for this delivery (impact marks and
  // the camera plan are filled in as the throw plays out).
  beginMulticamRecording(state, {
    deliveryId: stone.id, team: stone.team, callId: state.shotCallId,
  });
  state.sweeping = false;
  state.sweepHeat = 0;
  state.sweepClock = 0;
  state.yHog = null;
  state.shotHits = 0;
  state.shotToast = null;
  state.commentaryCall = null;
  state.streaks = [];
  state.sweepPower = aiPlan ? aiPlan.sweepPower || 1 : 1;
  try {
    state.sweepOutcomes = simulateSweepOutcomes(state, {
      aimY, weight, spin, team: state.thrower,
    });
  } catch (err) {
    state.sweepOutcomes = state.sweepOutcomes || null;
  }
  if (!aiPlan && (state.sweepKey || state.sweepPointer) && humanTurn(state)) {
    state.sweeping = true;
    state.sweepHeat = 0.35;
  }
  playSafe(() => playStoneSlide(vel.speed));
}

export function trackHabits(state, aimY, spin) {
  if (!isHotseat(state) && state.thrower !== state.human) return;
  const habits = state.habits;
  habits.total += 1;
  if (spin > 0) habits.inTurnCount += 1;
  else habits.outTurnCount += 1;
  if (state.callId === 'takeout' || state.callId === 'double' || state.callId === 'hitroll') {
    habits.takeoutCount += 1;
  } else {
    habits.drawCount += 1;
  }
  if ((aimY || 0) > 0.15) habits.leftCount += 1;
  else if ((aimY || 0) < -0.15) habits.rightCount += 1;
  state.rivalRead = analyzePlayerHabits(state);
}
