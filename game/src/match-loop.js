/** Match loop: frame tick, human/AI delivery launch, sweep stamina + crowd confidence, multicam impact marks, habit tracking. */

import { aiPlanMessage, ensureV61State, humanTurn, playSafe, someoneMoving } from './state-init.js';
import { playGraniteClack, playStoneSlide, playSweepSwish } from './audio.js';
import { commentaryForEvent } from './commentary.js';
import { SHEET } from './config.js';
import { finishDelivery } from './finish-delivery-scoring.js';
import { tickJuice } from './impact-juice-gold-leaf.js';
import { syncHumanSweep } from './input.js';
import { analyzePlayerHabits, chooseAiShot } from './khoi-ai-reads-your-habits.js';
import { cachedAiIntentPlan } from './ai-intent-preview.js';
import { adoptNearestCall } from './landing-forecast-monte-carlo.js';
import { aiEnabled, isHotseat, noteHotseatThrow } from './local-two-player-hotseat.js';
import { applyMomentumToAiPlan, momentumPressureFor, tickMomentum } from './momentum-crowd-roar.js';
import { laneBiasCached, releaseVelocity, stepWorld } from './physics-sim.js';
import { beginMulticamRecording, noteMulticamImpact } from './replay-multicam-slowmo.js';
import { recordReplayFrame, stepShotReplay } from './replay.js';
import { snapshotStones } from './rules.js';
import { abilityStoneFlags, armAbility, consumeArmedAbility } from './skip-ability-cards-once-per-match.js';
import { applySweepStamina } from './sweeping-cuts-friction-and-curl.js';
import { syncWeightNeedle, tickWeightMeter } from './weight-meter-guard-draw-takeout-zones.js';
import { activeBrushFrostTrail } from './render/brush-frost-trail.js';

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
  state.beforeShotStones = snapshotStones(state.stones);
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

