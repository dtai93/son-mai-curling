/** Match loop for Cửu Long Ice Hall: eight ends, two skips, one sheet. */

import { SHEET, SKIPS, TEAMS, otherTeam } from './config.js';
import { releaseVelocity, stepWorld } from './physics.js';
import { chooseAiShot, selectAiPersonality } from './skip-ai.js';
import { advanceEndAndHammer, evaluateFreeGuardZone, scoreEnd, snapshotStones } from './rules.js';
import { advanceTournamentBracket, cupSkipId, recordMatchResult } from './tournament.js';
import { recordReplayFrame, startShotReplay, stepShotReplay } from './replay.js';
import { playGongChime, playGraniteClack, playStoneSlide, playSweepSwish, unlockAudio } from './audio.js';
import { renderFrame } from './render.js';
import { bindKeyboardAndMouse, syncHumanSweep } from './input.js';
import { adoptNearestCall, recordStoppedShot } from './forecast.js';
import { buildShotScene, createMatch } from './shots.js';

export function bootSonMai(canvas) {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  const seed = Number(params.get('seed'));
  let state = shot ? buildShotScene(shot, Number.isFinite(seed) ? seed : 1) : createMatch(1, 'ai');
  const ctx = canvas.getContext('2d');
  bindKeyboardAndMouse(canvas, {
    getState: () => state,
    unlock: () => {
      if (!state.shotName) unlockAudio();
    },
    deliver: () => deliverStone(state),
    nudgeWeight: (delta) => {
      if (state.phase === 'aim' && humanTurn(state)) {
        state.weight = clamp(state.weight + delta, 0.06, 0.98);
        adoptNearestCall(state);
      }
    },
    setWeight: (value) => {
      if (state.phase === 'aim' && humanTurn(state)) {
        state.weight = value;
        adoptNearestCall(state);
      }
    },
    nudgeAim: (delta) => {
      if (state.phase === 'aim' && humanTurn(state)) {
        state.aimY = clamp((state.aimY || 0) + delta, -1.55, 1.55);
        adoptNearestCall(state);
      }
    },
    toggleSpin: () => {
      if (state.phase === 'aim' && humanTurn(state)) {
        state.spin = state.spin > 0 ? -1 : 1;
        adoptNearestCall(state);
      }
    },
    replay: () => {
      if (!state.frozen && state.phase !== 'slide') startShotReplay(state);
    },
    measure: () => {
      if (!state.frozen) state.measure = !state.measure;
    },
    mode: () => {
      state = cycleMode(state);
    },
    skip: () => {
      state = cycleSkip(state);
    },
    next: () => {
      state = requestNext(state);
    },
    start: (mode, personality) => {
      state = startMatch(state, mode, personality);
    },
  });
  window.__sonMai = () => state;
  window.__sonMaiHold = (on) => {
    state.hold = !!on;
  };
  window.__sonMaiPump = (n, dt) => {
    const steps = Math.max(0, n | 0);
    const h = typeof dt === 'number' ? dt : 0.05;
    for (let i = 0; i < steps; i++) stepMatch(state, h);
    renderFrame(ctx, state);
    window.__sonMaiLayout = state.layout || null;
    const fault = document.getElementById('fault');
    return {
      phase: state.phase,
      end: state.end,
      stonesThrown: state.stonesThrown,
      mode: state.mode,
      thrower: state.thrower,
      message: state.message,
      totals: state.totals,
      fault: fault && !fault.hidden ? fault.textContent : '',
    };
  };
  let last = 0;
  const draw = (now) => {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
    last = now;
    if (!state.hold) stepMatch(state, dt);
    renderFrame(ctx, state);
    window.__sonMaiLayout = state.layout || null;
    if (document.body && document.body.dataset.ready !== '1') document.body.dataset.ready = '1';
    requestAnimationFrame(draw);
  };
  renderFrame(ctx, state);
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
  const step = Math.max(0, Math.min(0.05, dt || 0));
  state.clock += step;
  if (state.phase === 'title') return;
  if (state.phase === 'aim') state.shotClock = Math.max(0, (state.shotClock == null ? 90 : state.shotClock) - step);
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
    const rock = state.delivery;
    if (rock && rock.alive && rock.x >= SHEET.hogX) {
      if (state.yHog == null) state.yHog = rock.y;
      if (state.sweeping) state.sweepClock = (state.sweepClock || 0) + step;
    }
    const before = state.impacts.length;
    stepWorld(state, step);
    if (state.impacts.length > before) {
      state.shotHits = (state.shotHits || 0) + (state.impacts.length - before);
      playSafe(() => playGraniteClack(state.impacts[state.impacts.length - 1].power));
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
  if (state.phase === 'aim' && !humanTurn(state)) {
    if (!state.pendingPlan) {
      const plan = chooseAiShot(state, state.rng);
      state.pendingPlan = plan;
      state.aimY = plan.aimY;
      state.weight = plan.weight;
      state.spin = plan.spin;
      adoptNearestCall(state);
      state.message = `${plan.personality.name} calls ${plan.kind}.`;
      if (state.aiTimer <= 0) state.aiTimer = 0.7;
    }
    state.aiTimer -= step;
    if (state.aiTimer <= 0) launchAiDelivery(state);
  }
}

export function deliverStone(state) {
  if (!state || state.frozen || state.phase !== 'aim' || !humanTurn(state)) return false;
  beginDelivery(state, state.aimY, state.weight, state.spin, null);
  return true;
}

export function launchAiDelivery(state) {
  if (!state || state.phase !== 'aim') return false;
  const plan = state.pendingPlan || chooseAiShot(state, state.rng);
  state.pendingPlan = null;
  state.aimY = plan.aimY;
  state.weight = plan.weight;
  state.spin = plan.spin;
  adoptNearestCall(state);
  state.message = `${plan.personality.name} plays ${plan.kind}.`;
  beginDelivery(state, plan.aimY, plan.weight, plan.spin, plan);
  return true;
}

export function finishDelivery(state) {
  const delivery = state.delivery;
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
  if (state.activeTrail && state.activeTrail.points.length) {
    state.replay.trail = {
      points: state.activeTrail.points.map((p) => ({ x: p.x, y: p.y })),
      team: state.activeTrail.team,
    };
    state.activeTrail.fresh = false;
  }
  state.stonesThrown += 1;
  state.delivery = null;
  state.sweeping = false;
  state.aiPlan = null;
  state.pendingPlan = null;
  playSafe(() => {
    playStoneSlide(0);
    playSweepSwish(false, 0);
  });
  if (state.stonesThrown >= SHEET.rocksPerEnd) {
    const result = scoreEnd(state.stones);
    state.summary = result;
    state.measure = true;
    state.phase = 'summary';
    const kind = state.mode === 'local' || result.blank ? 'end' : result.team === state.human ? 'win' : 'loss';
    playSafe(() => playGongChime(kind));
    state.message = result.blank ? 'Blank end.' : `${TEAMS[result.team].name} scores ${result.points}.`;
    return;
  }
  state.thrower = otherTeam(state.thrower);
  state.phase = 'aim';
  state.aimY = 0;
  if (!humanTurn(state)) {
    state.aiTimer = 0.35;
    state.message = `${selectAiPersonality(state.personality).name} is reading the ice.`;
  } else {
    state.aiTimer = 0;
    state.shotClock = 90;
    state.message = `${TEAMS[state.thrower].name} to throw.`;
  }
}

function beginDelivery(state, aimY, weight, spin, aiPlan) {
  for (let i = 0; i < state.trails.length; i++) state.trails[i].fresh = false;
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
  state.sweeping = false;
  state.sweepHeat = 0;
  state.sweepClock = 0;
  state.yHog = null;
  state.shotHits = 0;
  if (!aiPlan && (state.sweepKey || state.sweepPointer) && humanTurn(state)) {
    state.sweeping = true;
    state.sweepHeat = 0.35;
  }
  playSafe(() => playStoneSlide(vel.speed));
}

function requestNext(state) {
  if (!state || state.frozen) return state;
  if (state.phase === 'summary') return closeEnd(state);
  if (state.phase === 'over') {
    if (state.mode === 'cup' && state.cupPending && state.cup) return beginCupMatch(state);
    return createMatch(state.seed, state.mode);
  }
  return state;
}

function closeEnd(state) {
  const result = state.summary || scoreEnd(state.stones);
  const played = state.end;
  const hong = state.totals.hong + (result.team === 'hong' && !result.blank ? result.points : 0);
  const bach = state.totals.bach + (result.team === 'bach' && !result.blank ? result.points : 0);
  const tied = hong === bach;
  const mustEnd = (played >= SHEET.ends && !tied) || played >= 11;
  if (!mustEnd) {
    advanceEndAndHammer(state, result);
    state.shotClock = 90;
    if (!humanTurn(state)) {
      state.aiTimer = 0.35;
      state.message = `${selectAiPersonality(state.personality).name} is reading the ice.`;
    }
    return state;
  }
  const keptStones = state.stones.map((stone) => ({ ...stone }));
  const keptTrails = state.trails;
  const keptImpacts = state.impacts;
  const keptParticles = state.particles;
  advanceEndAndHammer(state, result);
  state.stones = keptStones;
  state.trails = keptTrails;
  state.impacts = keptImpacts;
  state.particles = keptParticles;
  state.phase = 'over';
  state.end = played;
  state.summary = result;
  state.measure = true;
  state.delivery = null;
  const winner = state.totals.hong === state.totals.bach ? null : state.totals.hong > state.totals.bach ? 'hong' : 'bach';
  state.message = winner ? `${TEAMS[winner].name} wins the match.` : 'The match is level.';
  if (state.mode === 'cup' && state.cup && !state.cupRecorded) {
    recordMatchResult(state.cup, { winner, hong: state.totals.hong, bach: state.totals.bach });
    state.cupPending = advanceTournamentBracket(state.cup);
    state.cupRecorded = true;
  }
  playSafe(() => playGongChime(winner && winner === state.human ? 'win' : winner ? 'loss' : 'tie'));
  return state;
}

function beginCupMatch(state) {
  const cup = state.cup;
  const next = createMatch((state.seed + cup.match * 101) >>> 0, 'cup');
  next.cup = cup;
  next.personality = cupSkipId(cup);
  next.cupPending = false;
  next.cupRecorded = false;
  const skip = selectAiPersonality(next.personality);
  next.message = `${cup.roundNames[Math.min(2, cup.match)]} · ${skip.name}`;
  return next;
}

function startMatch(prev, mode, personality) {
  const next = createMatch(prev.seed, mode);
  next.hold = !!prev.hold;
  next.phase = 'aim';
  next.difficulty = prev.difficulty || 'club';
  next.personality = personality || prev.personality || 'mai';
  next.shotClock = 90;
  if (mode === 'local') next.message = 'Two players. Hồng Hạc throws first.';
  else next.message = `${selectAiPersonality(next.personality).name} takes the glass.`;
  return next;
}

function cycleMode(state) {
  if (!state || state.frozen) return state;
  const order = ['ai', 'local', 'cup'];
  const nextMode = order[(Math.max(0, order.indexOf(state.mode)) + 1) % order.length];
  const fresh = createMatch(state.seed, nextMode);
  if (nextMode !== 'cup') fresh.personality = state.personality;
  return fresh;
}

function cycleSkip(state) {
  if (!state || state.frozen || state.mode !== 'ai') return state;
  const ids = [];
  for (let i = 0; i < SKIPS.length; i++) ids.push(SKIPS[i].id);
  const index = Math.max(0, ids.indexOf(state.personality));
  state.personality = ids[(index + 1) % ids.length];
  state.pendingPlan = null;
  state.aiTimer = 0.2;
  state.message = `${selectAiPersonality(state.personality).name} takes the glass.`;
  return state;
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
  if (state.mode === 'local') return true;
  return state.thrower === state.human;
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

if (typeof document !== 'undefined') {
  const canvas = document.getElementById('sheet');
  if (canvas) bootSonMai(canvas);
}
