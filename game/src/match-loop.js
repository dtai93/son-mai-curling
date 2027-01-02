/** Match loop: weight meter + shot wheel, skip ability cards, ice report per hall, momentum crowd roar, multicam slow-mo replay, lì xì shop + daily challenge, skins carry-over, local two-player hotseat, lacquer lanes + inlay ice, Monte-Carlo landing forecast, KHÓI reads your habits, Vietnam tour + Tết Cup, 12 trials, 18 feats, house cam. */

// Import order is the dossier outline order: physics first, then the
// FIX2 F1-F7 feature files in order (weight meter, shot wheel, skip
// abilities, ice report, momentum, multicam replay, lì xì shop, daily
// challenge, skins, hotseat), then v7 gameplay systems, side-effect
// imports for the 3D feature modules, 2D fallback and layout-log last.
import { laneBiasCached, releaseVelocity, setActiveHall, stepWorld } from './physics-sim.js';
import { tickWeightMeter, syncWeightNeedle } from './weight-meter-guard-draw-takeout-zones.js';
import { applyShotWheelCall } from './shot-wheel-eight-calls.js';
import { SKIP_ABILITIES, abilityForSkip, abilityStoneFlags, armAbility, consumeArmedAbility, createAbilityState, disarmAbility } from './skip-ability-cards-once-per-match.js';
import { iceReportFor, iceReportForState } from './ice-report-hall-weather.js';
import { applyMomentumToAiPlan, applyShotToMomentum, crowdReactionFor, ensureMomentum, momentumPressureFor, playCrowdRoar, tickMomentum } from './momentum-crowd-roar.js';
import { MULTICAM_CAMS, beginMulticamRecording, finalizeMulticam, multicamInfoForState, multicamLabel, multicamPlan, noteMulticamImpact } from './replay-multicam-slowmo.js';
import { SHOP_ITEMS, awardMatchReward, buyOrEquip, cosmeticsForState, ensureShop, loadShop, shopSummary } from './li-xi-shop-cosmetics.js';
import { claimDailyReward, dailyChallengeForDate, ensureDaily, recordDailyShot } from './daily-challenge-seeded.js';
import { awardSkinForEnd, ensureSkins, isSkinsMode, skinOutcome, skinsAtStake, skinsEndMessage, skinsLabel, skinsMatchOver, skinsModeMessage, skinsWinner } from './skins-mode-carryover.js';
import { aiEnabled, ensureHotseat, hotseatModeMessage, hotseatTurnPrompt, hotseatWinnerMessage, isHotseat, isHumanTurn, noteHotseatThrow } from './local-two-player-hotseat.js';
import './collisions.js';
import { applySweepStamina } from './sweeping-cuts-friction-and-curl.js';
import { adoptNearestCall, recordStoppedShot, simulateLandingForecast, simulatePlanOutcomes } from './landing-forecast-monte-carlo.js';
import { ageLacquerLanes, findLacquerKnots, laneOwnership, resurfaceIce } from './lacquer-lanes-remember-every-path.js';
import './lacquer-memory-lanes-and-gold-jade-knot-3d-inlay.js';
import { INLAY_LEGEND, inlayTilesForState } from './lacquer-inlay-ice.js';
import { analyzePlayerHabits, chooseAiShot, selectAiPersonality } from './khoi-ai-reads-your-habits.js';
import { TOUR_ROUTE, tourSummary } from './vietnam-tour.js';
import { advanceTournamentBracket, celebrationFrame, cupHallId, cupSkipId, playDrumHit, recordMatchResult } from './tet-cup.js';
import { TRIALS, evaluateTrial } from './data-trials.js';
import { PUZZLE_CARDS, closePuzzleHub, ensureHub, hubSetPage, openPuzzleHub } from './puzzle-tournament-hub.js';
import { FEATS, checkFeats } from './data-feats.js';
import { HALL_ART, hallArtForShot } from './halls-art.js';
import { gradeShotToast, tickJuice } from './impact-juice-gold-leaf.js';
import { commentaryForEvent } from './commentary.js';
import { KNOT_ZONE_R, pathRidesKnot } from './gold-jade-knot-bends-the-stone.js';
import { HOUSE_CAM, houseCamLabel } from './house-cam-measures-cm.js';
import './low-poly-curlers-3d-jackets-pants-two-legs.js';
import { nextCameraId } from './broadcast-cameras-3d-follow-aim-house-pip-replay.js';
import './house-cam-measures-cm-distances.js';
import './swept-vs-unswept-paths-3d.js';
import './halls-3d-dalat-hanoi-hue-lanterns-hoian.js';
import { renderFrame3D } from './render-3d-lacquer-arena-scene.js';
import './hud-3d-clean-scoreboard-call-card-hints.js';
import './sheet-3d-ice-house-boards-and-stands.js';
import './stones-3d-granite-with-team-handles.js';
import './shot-staging-replay-cup-aim-effects-3d.js';
import { HALLS, RIVAL_SKIPS, BROOM_STYLES, hallById, skipById, broomById } from './data-skips.js';
import { advanceEndAndHammer, evaluateEndObjective, evaluateFreeGuardZone, gradeShot, scoreEnd, snapshotStones } from './rules.js';
import { recordReplayFrame, startShotReplay, stepShotReplay, stopShotReplay } from './replay.js';
import { playGongChime, playGraniteClack, playResurfaceScrape, playStoneSlide, playSweepSwish, unlockAudio } from './audio.js';
import { bindKeyboardAndMouse, syncHumanSweep } from './input.js';
import { buildShotScene, createMatch } from './shots.js';
import { SHEET, TEAMS, otherTeam } from './config.js';
import { mulberry32 } from './random.js';
import { renderFrame } from './render.js';
import './layout-log.js';

/** Headline systems registry: inlay ice, Vietnam tour, hall art, house cam and the Gold-Jade Knot, wired into state by ensureV61State. */
export const SON_MAI_SYSTEMS = {
  inlayLegend: INLAY_LEGEND,
  inlayTilesForState,
  simulateLandingForecast,
  tourRoute: TOUR_ROUTE,
  tourSummary,
  hallArt: HALL_ART,
  hallArtForShot,
  houseCam: HOUSE_CAM,
  houseCamLabel,
  knotZoneR: KNOT_ZONE_R,
  pathRidesKnot,
  applyShotWheelCall,
  tickWeightMeter,
  skipAbilities: SKIP_ABILITIES,
  abilityForSkip,
  iceReportFor,
  iceReportForState,
  ensureMomentum,
  applyShotToMomentum,
  crowdReactionFor,
  momentumPressureFor,
  playCrowdRoar,
  multicamCams: MULTICAM_CAMS,
  multicamPlan,
  multicamLabel,
  multicamInfoForState,
  shopItems: SHOP_ITEMS,
  shopSummary,
  buyOrEquip,
  cosmeticsForState,
  dailyChallengeForDate,
  claimDailyReward,
  ensureSkins,
  skinOutcome,
  skinsAtStake,
  skinsLabel,
  isSkinsMode,
  ensureHotseat,
  isHotseat,
  hotseatTurnPrompt,
};

export function bootSonMai(canvas) {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  const seed = Number(params.get('seed'));
  let state = shot ? buildShotScene(shot, Number.isFinite(seed) ? seed : 1) : createMatch(1, 'ai');
  ensureV61State(state);
  if (!shot) { loadShop(state); ensureV61State(state); } // F6 wallet persists live
  const use2d = params.get('renderer') === '2d';
  const ctx = use2d ? canvas.getContext('2d') : null;
  const hudCanvas = typeof document !== 'undefined' ? document.getElementById('hud') : null;
  const drawFrame = () => {
    if (use2d) renderFrame(ctx, state);
    else renderFrame3D(canvas, hudCanvas, state);
  };
  bindKeyboardAndMouse(canvas, {
    getState: () => state,
    unlock: () => {
      if (!state.shotName) { unlockAudio(); globalThis.__sonMaiAudioUnlocked = true; }
    },
    deliver: () => deliverStone(state),
    nudgeWeight: (delta) => {
      if (state.phase === 'aim' && humanTurn(state)) {
        state.weight = clamp(state.weight + delta, 0.06, 0.98);
        state.wheelCallId = null;
        adoptNearestCall(state);
        syncWeightNeedle(state);
      }
    },
    setWeight: (value) => {
      if (state.phase === 'aim' && humanTurn(state)) {
        state.weight = value;
        state.wheelCallId = null;
        adoptNearestCall(state);
        syncWeightNeedle(state);
      }
    },
    nudgeAim: (delta) => {
      if (state.phase === 'aim' && humanTurn(state)) {
        state.aimY = clamp((state.aimY || 0) + delta, -1.55, 1.55);
        state.wheelCallId = null;
        adoptNearestCall(state);
      }
    },
    toggleSpin: () => {
      if (state.phase === 'aim' && humanTurn(state)) {
        state.spin = state.spin > 0 ? -1 : 1;
        state.wheelCallId = null;
        adoptNearestCall(state);
      }
    },
    replay: () => {
      // F5 multicam replay: press again to leave the replay early.
      if (state.phase === 'replay') stopShotReplay(state);
      else if (!state.frozen && state.phase !== 'slide') startShotReplay(state);
    },
    measure: () => {
      if (!state.frozen) state.measure = !state.measure;
    },
    mode: () => {
      state = cycleMode(state);
    },
    gameMode: (name) => {
      state = switchGameMode(state, name);
    },
    skip: () => {
      state = cycleSkip(state);
    },
    resurface: () => resurfaceNow(state),
    broom: () => cycleBroomStyle(state),
    shop: (itemId) => shopBuyEquip(state, itemId),
    dailyClaim: () => dailyClaim(state),
    shopMode: (mode) => { state = shopModeSwitch(state, mode); },
    hall: () => cycleHall(state),
    trial: () => {
      state = startTrial(state, (state.trialIndex || 0) + (state.gameMode === 'trial' ? 1 : 0));
    },
    hub: (action, arg) => {
      state = hubAction(state, action, arg);
    },
    next: () => {
      state = requestNext(state);
    },
    start: (mode, personality) => {
      state = startMatch(state, mode, personality);
    },
  });
  // R resurfaces the ice (2 charges per match); B broom, H hall, G game mode,
  // T tactical trial. Capture phase so R wins over the legacy replay binding.
  window.addEventListener('keydown', (event) => {
    if (state.frozen) return;
    // FIX9 Part F: T toggles the Puzzle & Tournament Hub from anywhere
    // in live play; while it is open it owns Esc/arrows/Enter.
    if (event.code === 'KeyT') {
      event.preventDefault();
      event.stopPropagation();
      if (state.hub && state.hub.open) closePuzzleHub(state);
      else openPuzzleHub(state);
      return;
    }
    if (state.hub && state.hub.open) {
      event.preventDefault();
      event.stopPropagation();
      const hub = state.hub;
      if (event.code === 'Escape') closePuzzleHub(state);
      else if (event.code === 'ArrowRight' || event.code === 'ArrowDown') {
        hub.showcase = false;
        hub.selected = Math.min(PUZZLE_CARDS.length - 1, hub.selected + 1);
        hub.page = Math.floor(hub.selected / 6);
      } else if (event.code === 'ArrowLeft' || event.code === 'ArrowUp') {
        hub.showcase = false;
        hub.selected = Math.max(0, hub.selected - 1);
        hub.page = Math.floor(hub.selected / 6);
      } else if (event.code === 'Enter' || event.code === 'Space') {
        state = hubAction(state, 'card', hub.selected);
      }
      return;
    }
    if (state.phase === 'title') return;
    if (event.code === 'KeyR') {
      event.preventDefault();
      event.stopPropagation();
      unlockAudio(); globalThis.__sonMaiAudioUnlocked = true;
      resurfaceNow(state);
    } else if (event.code === 'KeyB') {
      cycleBroomStyle(state);
    } else if (event.code === 'KeyH') {
      cycleHall(state);
    } else if (event.code === 'KeyG') {
      state = cycleMode(state);
    } else if (event.code === 'KeyC') {
      state.cameraId = nextCameraId(state.cameraId || 'broadcast');
    } else if (event.code === 'KeyE') {
      toggleAbilityCard(state);
    } else if (event.code === 'KeyS') {
      state.shopOpen = !state.shopOpen;
      if (state.shopOpen) {
        const daily = ensureDaily(state);
        state.message = `Lì xì shop · balance ${ensureShop(state).balance} · daily: ${daily.goal} (${daily.progress}/${daily.target}) +${daily.reward}.`;
      }
    }
  }, true);
  window.__sonMai = () => state;
  window.__sonMaiHold = (on) => {
    state.hold = !!on;
  };
  window.__sonMaiPump = (n, dt) => {
    const steps = Math.max(0, n | 0);
    const h = typeof dt === 'number' ? dt : 0.05;
    for (let i = 0; i < steps; i++) stepMatch(state, h);
    drawFrame();
    window.__sonMaiLayout = state.layout || null;
    const fault = document.getElementById('fault');
    return {
      phase: state.phase,
      end: state.end,
      stonesThrown: state.stonesThrown,
      stonesThrownTotal: state.stonesThrownTotal,
      mode: state.mode,
      gameMode: state.gameMode,
      hallId: state.hallId,
      resurfacesLeft: state.resurfacesLeft,
      lastGrade: state.lastGrade || null,
      thrower: state.thrower,
      message: state.message,
      totals: state.totals,
      skins: state.skins ? { hong: state.skins.hong, bach: state.skins.bach, carry: state.skins.carry } : null,
      hotseat: state.hotseat ? { turns: { ...state.hotseat.turns }, prompt: hotseatTurnPrompt(state) } : null,
      fault: fault && !fault.hidden ? fault.textContent : '',
    };
  };
  let last = 0;
  let stillRendered = false;
  const draw = (now) => {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
    last = now;
    // Frozen shot scenes and the playthrough hold hook do not
    // change between frames: render once, not on every RAF.
    // Repainting the full broadcast frame at 60fps saturates
    // headless SwiftShader (multi-GB GPU process) and starves
    // the playthrough pump. Explicit renders (pump, input)
    // still paint immediately. drawFrame keeps the 3D default
    // renderer and the ?renderer=2d fallback on this same path.
    if ((state.hold || state.frozen) && stillRendered) {
      requestAnimationFrame(draw);
      return;
    }
    if (!state.hold) stepMatch(state, dt);
    drawFrame();
    stillRendered = !!(state.hold || state.frozen);
    window.__sonMaiLayout = state.layout || null;
    if (document.body && document.body.dataset.ready !== '1') document.body.dataset.ready = '1';
    requestAnimationFrame(draw);
  };
  drawFrame();
  window.__sonMaiLayout = state.layout || null;
  if (document.body) {
    document.body.dataset.ready = '1';
    document.body.dataset.shot = state.shotName || 'play';
  }
  requestAnimationFrame(draw);
  return state;
}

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
    if (!someoneMoving(state.stones)) finishDelivery(state);
    return;
  }
  state.broomPhase += step * 2;
  if (state.phase === 'aim' && !humanTurn(state) && aiEnabled(state)) {
    if (!state.pendingPlan) {
      const plan = applyMomentumToAiPlan(state, chooseAiShot(state, state.rng));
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
  const plan = state.pendingPlan || applyMomentumToAiPlan(state, chooseAiShot(state, state.rng));
  state.pendingPlan = null;
  state.aimY = plan.aimY;
  state.weight = plan.weight;
  state.spin = plan.spin;
  adoptNearestCall(state);
  state.message = aiPlanMessage(plan);
  beginDelivery(state, plan.aimY, plan.weight, plan.spin, plan);
  return true;
}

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
  let event; // FIX9 Part O: hoisted so the momentum update below reads the real graded event.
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
    event = {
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

export function switchGameMode(state, name) {
  if (!state || state.frozen) return state;
  ensureV61State(state);
  const gameMode = normalizeGameMode(name);
  if (gameMode === 'trial') return startTrial(state, state.trialIndex || 0);
  const next = freshMatch(state, gameMode);
  next.phase = 'aim';
  next.message = modeMessage(next);
  refreshTactics(next);
  return next;
}

/** FIX9 Part F hub actions: card starts that trial, ladder row
 * challenges that skip (Tet Cup when it is the current stage opponent,
 * a quick match otherwise), prev/next paginate all 36 cards. */
function hubAction(state, action, arg) {
  if (!state || state.frozen) return state;
  ensureV61State(state);
  if (action === 'prev') { hubSetPage(state, state.hub.page - 1); return state; }
  if (action === 'next') { hubSetPage(state, state.hub.page + 1); return state; }
  if (action === 'close') { closePuzzleHub(state); return state; }
  if (action === 'card') {
    const card = PUZZLE_CARDS[Math.max(0, Math.min(PUZZLE_CARDS.length - 1, arg | 0))];
    if (!card) return state;
    const next = startTrial(state, card.trialIndex);
    next.message = `Puzzle ${card.n}/36 · ${card.title} ${card.tier}★: ${card.objective}. ${next.message}`;
    return next;
  }
  if (action === 'ladder') {
    const skipId = String(arg || '');
    if (!RIVAL_SKIPS.some((skip) => skip.id === skipId)) return state;
    if (state.cup && cupSkipId(state.cup) === skipId && !state.cup.complete) {
      const next = switchGameMode(state, 'cup');
      next.message = `Tết Cup challenge: ${skipById(skipId).name} at ${next.hall.name}.`;
      return next;
    }
    const next = startMatch(state, 'quick', skipId);
    next.message = `Challenge match vs ${skipById(skipId).name} at ${next.hall.name}.`;
    return next;
  }
  return state;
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

export function resurfaceNow(state) {
  if (!state || state.frozen) return false;
  ensureV61State(state);
  if (state.phase !== 'aim' || !humanTurn(state)) {
    state.message = 'Resurface between shots, on your turn.';
    return false;
  }
  const before = state.resurfacesLeft;
  const done = resurfaceIce(state);
  if (!done || state.resurfacesLeft >= before) {
    state.message = 'No resurface charges left this match.';
    return false;
  }
  state.resurfacedThisEnd = true;
  state.stats.resurfaces = (state.stats.resurfaces || 0) + 1;
  playResurfaceScrape();
  state.message = `Ice resurfaced — lacquer memory wiped. ${state.resurfacesLeft} charge${state.resurfacesLeft === 1 ? '' : 's'} left.`;
  refreshTactics(state);
  return true;
}

export function cycleBroomStyle(state) {
  if (!state || state.frozen) return null;
  ensureV61State(state);
  // FIX2 F6: B cycles broom heads you OWN (shop); unowned heads are
  // bought with lì xì in the shop panel (S), then equip from there.
  const shop = ensureShop(state);
  const owned = BROOM_STYLES.filter((broom) => shop.owned.includes(`broom-${broom.id}`));
  const index = owned.findIndex((broom) => broom.id === state.broomStyleId);
  const broom = owned[(Math.max(0, index) + 1) % owned.length] || BROOM_STYLES[0];
  buyOrEquip(state, `broom-${broom.id}`);
  setBroomStyle(state, broom.id);
  state.message = owned.length > 1
    ? `Broom: ${broom.name} — ${broom.character}.`
    : `Broom: ${broom.name} — ${broom.character}. Win lì xì, press S for more heads.`;
  return broom;
}

/** Shop cell tap: buy/equip, message carries stat + balance. */
export function shopBuyEquip(state, itemId) {
  if (!state || state.frozen) return null;
  ensureV61State(state);
  const result = buyOrEquip(state, itemId);
  if (!result.ok) {
    state.message = result.reason === 'insufficient'
      ? `Need ${result.need} more lì xì for ${result.item.name} (balance ${result.balance}).`
      : 'That item is not in the shop.';
    return result;
  }
  if (result.item.kind === 'broom') setBroomStyle(state, result.item.equipId);
  const broom = result.item.kind === 'broom' ? broomById(result.item.equipId) : null;
  state.message = `${result.bought ? 'Bought' : 'Equipped'} ${result.item.name}`
    + `${broom ? ` — ${broom.character}` : ''}. Lì xì balance ${result.balance}.`;
  return result;
}

export function dailyClaim(state) {
  if (!state || state.frozen) return null;
  ensureV61State(state);
  const daily = ensureDaily(state);
  const claim = claimDailyReward(state);
  state.message = claim.ok
    ? `Daily done: ${daily.goal} +${claim.reward} lì xì (balance ${claim.balance}).`
    : `Daily: ${daily.goal} (${daily.progress}/${daily.target}) for +${daily.reward} lì xì.`;
  return claim;
}

function shopModeSwitch(state, mode) {
  const map = { QUICK: 'quick', CUP: 'cup', TRIAL: 'trial', SKINS: 'skins', '2P': 'hotseat' };
  const gameMode = map[mode];
  if (!gameMode || gameMode === state.gameMode) return state;
  const next = switchGameMode(state, gameMode);
  next.shopOpen = false;
  return next;
}

export function cycleHall(state) {
  if (!state || state.frozen) return null;
  ensureV61State(state);
  const index = HALLS.findIndex((hall) => hall.id === state.hallId);
  const hall = HALLS[(Math.max(0, index) + 1) % HALLS.length];
  setHall(state, hall.id);
  state.message = `${hall.name} — ${hall.character}. ICE ${state.iceReport.chipText}.`;
  refreshTactics(state);
  return hall;
}

/** Armed card glows on the hack stone before release (H: in-world). */
function syncArmedAura(state) {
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

/** E arms/disarms the human skip's once-per-match ability card. */
export function toggleAbilityCard(state) {
  if (!state || state.frozen || state.phase !== 'aim' || !humanTurn(state)) return false;
  ensureV61State(state);
  const team = state.thrower;
  const card = state.abilities[team];
  if (!card || card.used) return false;
  if (card.armed) disarmAbility(state.abilities, team);
  else armAbility(state.abilities, team);
  syncArmedAura(state);
  const ability = abilityForSkip(card.skipId);
  state.message = card.armed
    ? `${ability.icon} ${ability.name} armed — one throw.`
    : `${ability.name} held.`;
  return true;
}

function ensureV61State(state) {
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
  ensureHub(state); // FIX9 Part F puzzle/tournament hub (closed by default)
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

function refreshTactics(state) {
  if (!state) return;
  state.rivalRead = analyzePlayerHabits(state);
  state.laneOwnership = laneOwnership(state.lanes || []);
  state.knots = findLacquerKnots(state.lanes || []);
  state.endObjective = evaluateEndObjective(state);
  if (state.phase === 'aim') state.planCards = simulatePlanOutcomes(state);
}

function freshMatch(prev, gameMode) {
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

function beginDelivery(state, aimY, weight, spin, aiPlan) {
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

function trackHabits(state, aimY, spin) {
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

function updateShotStats(state, delivery, team) {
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

function finishTrialThrow(state) {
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

function collectFeats(state) {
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

function closeEnd(state) {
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
    collectFeats(state);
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
  state.end = played;
  state.summary = result;
  state.measure = true;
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

function beginCupMatch(state) {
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

function startMatch(prev, mode, personality) {
  ensureV61State(prev);
  const gameMode = normalizeGameMode(mode);
  if (gameMode === 'trial') return startTrial(prev, prev.trialIndex || 0);
  const next = freshMatch(prev, gameMode);
  next.phase = 'aim';
  next.personality = normalizeSkipId(personality || prev.personality || 'mai');
  if (gameMode === 'quick' || gameMode === 'skins') {
    const profile = skipById(next.personality);
    if (profile) {
      next.hallId = profile.hall;
      next.hall = hallById(next.hallId);
    }
  }
  next.shotClock = 90;
  next.message = modeMessage(next);
  setActiveHall(next.hall, next.end, next.stonesThrown || 0);
  refreshTactics(next);
  return next;
}

function cycleMode(state) {
  if (!state || state.frozen) return state;
  ensureV61State(state);
  const order = ['quick', 'cup', 'trial', 'skins', 'hotseat'];
  const current = order.indexOf(state.gameMode);
  return switchGameMode(state, order[(Math.max(0, current) + 1) % order.length]);
}

function cycleSkip(state) {
  if (!state || state.frozen || (state.gameMode !== 'quick' && state.gameMode !== 'skins')) return state;
  ensureV61State(state);
  const ids = RIVAL_SKIPS.map((skip) => skip.id);
  const index = Math.max(0, ids.indexOf(normalizeSkipId(state.personality)));
  state.personality = ids[(index + 1) % ids.length];
  const profile = skipById(state.personality);
  if (profile) setHall(state, profile.hall);
  state.pendingPlan = null;
  state.aiTimer = 0.2;
  state.message = `${selectAiPersonality(state.personality).name} takes the glass at ${state.hall.name}.`;
  refreshTactics(state);
  return state;
}

function setBroomStyle(state, id) {
  state.broomStyleId = broomById(id).id;
  state.broomStyle = broomById(state.broomStyleId);
  state.broom = state.broomStyleId;
  state.laneBoost = state.broomStyle.laneBoost;
}

function setHall(state, id) {
  state.hallId = hallById(id).id;
  state.hall = hallById(state.hallId);
  state.iceReport = iceReportForState(state);
  const activeKey = `${state.hallId}|${state.end || 1}|${state.stonesThrown || 0}`;
  if (!state.frozen && state._activeHallKey !== activeKey) {
    state._activeHallKey = activeKey;
    setActiveHall(state.hall, state.end || 1, state.stonesThrown || 0);
  }
}

function modeMessage(state) {
  if (state.gameMode === 'hotseat') return hotseatModeMessage(state);
  if (state.gameMode === 'skins') return skinsModeMessage(state);
  if (state.gameMode === 'cup') {
    return `Tết Cup 2027 · ${selectAiPersonality(state.personality).name} · ${state.hall.name}.`;
  }
  return `Quick match · ${selectAiPersonality(state.personality).name} at ${state.hall.name}. Broom ${state.broomStyle.name}.`;
}

function aiPlanMessage(plan) {
  let message = `${plan.personality.name} plays ${plan.kind}.`;
  if (plan.counterPlan) message += ` Reads you: ${plan.counterPlan}.`;
  else if (plan.rideKnot) message += ' Rides the Gold-Jade Knot.';
  else if (plan.rideLane) message += ' Rides the lacquer lane.';
  return message;
}

function normalizeGameMode(mode) {
  if (mode === 'cup' || mode === 'trial' || mode === 'quick' || mode === 'skins' || mode === 'hotseat') return mode;
  if (mode === 'local') return 'hotseat';
  return 'quick';
}

function normalizeSkipId(id) {
  if (id === 'vang') return 'lan';
  return skipById(id) ? id : 'mai';
}

function emptyHabits() {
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

function trialStarsTotal(state) {
  const stars = (state && state.trialStars) || {};
  let total = 0;
  const ids = Object.keys(stars);
  for (let i = 0; i < ids.length; i++) total += stars[ids[i]] || 0;
  return total;
}

function cloneLanes(lanes) {
  return (lanes || []).map((lane) => ({
    ...lane,
    points: (lane.points || []).map((point) => ({ x: point.x, y: point.y })),
  }));
}

function restoreGuards(state, restored) {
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

function humanTurn(state) {
  return isHumanTurn(state);
}

function someoneMoving(stones) {
  for (let i = 0; i < stones.length; i++) if (stones[i].alive && stones[i].moving) return true;
  return false;
}

function clamp(value, lo, hi) {
  return Math.max(lo, Math.min(hi, value));
}

function playSafe(fn) {
  try {
    fn();
  } catch (err) {
    void err;
  }
}

// Deterministic trial/cup seeding hook kept for the ladder shuffle.
void mulberry32;

if (typeof document !== 'undefined') {
  const canvas = document.getElementById('sheet');
  if (canvas) bootSonMai(canvas);
}
