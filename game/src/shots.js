/** Deterministic scenes for ?shot=aim|sweep|takeout|summary&seed=1. */

import { SHEET } from './config.js';
import { releaseVelocity, stepWorld, predictShotTrajectory } from './physics.js';
import { mulberry32 } from './random.js';
import { scoreEnd } from './rules.js';
import { createLacquerCup, cupSkipId } from './tournament.js';

export function createMatch(seed, mode) {
  const safeSeed = (seed >>> 0) || 1;
  const match = {
    seed: safeSeed,
    rng: mulberry32(safeSeed),
    mode: mode || 'ai',
    personality: 'mai',
    cup: null,
    phase: 'aim',
    end: 1,
    endScores: [],
    totals: { hong: 0, bach: 0 },
    hammer: 'bach',
    thrower: 'hong',
    human: 'hong',
    stones: [],
    stonesThrown: 0,
    nextId: 1,
    delivery: null,
    aimY: 0,
    weight: 0.39,
    spin: 1,
    sweeping: false,
    sweepHeat: 0,
    sweepKey: false,
    sweepPointer: false,
    trails: [],
    activeTrail: null,
    particles: [],
    impacts: [],
    fgzSnapshot: null,
    summary: null,
    measure: false,
    message: 'Hồng Hạc to throw. Bạch Ngọc holds the hammer.',
    aiPlan: null,
    pendingPlan: null,
    aiTimer: 0,
    replay: emptyReplay(),
    broomPhase: 0.8,
    frozen: false,
    shotName: null,
    clock: 0,
    ui: null,
    cupPending: false,
    cupRecorded: false,
  };
  if (match.mode === 'cup') {
    match.cup = createLacquerCup(safeSeed);
    match.personality = cupSkipId(match.cup);
  }
  return match;
}

export function buildShotScene(name, seed) {
  const scene = name === 'sweep' || name === 'takeout' || name === 'summary' ? name : 'aim';
  const state = createMatch(seed || 1, 'ai');
  state.shotName = scene;
  state.frozen = true;
  layEndFour(state);
  if (scene === 'aim') buildAim(state);
  else if (scene === 'sweep') buildSweep(state);
  else if (scene === 'takeout') buildTakeout(state);
  else buildSummary(state);
  state.frozen = true;
  state.shotName = scene;
  return state;
}

function layEndFour(state) {
  state.end = 4;
  state.endScores = [
    { hong: 1, bach: 0, blank: false },
    { hong: 0, bach: 2, blank: false },
    { hong: 2, bach: 0, blank: false },
  ];
  state.totals = { hong: 3, bach: 2 };
  state.hammer = 'bach';
  state.thrower = 'hong';
  state.spin = 1;
  state.weight = 0.39;
  state.aimY = -1.05;
}

function buildAim(state) {
  state.phase = 'aim';
  state.stonesThrown = 6;
  state.nextId = 7;
  state.aimY = -0.2;
  state.weight = 0.39;
  state.spin = 1;
  state.stones = [
    rest(1, 'hong', 36.55, -0.15, 0.5),
    rest(2, 'bach', 36.35, -0.85, -0.7),
    rest(3, 'hong', 35.45, -0.72, 1.2),
    rest(4, 'bach', 35.15, 0.15, 0.3),
    rest(5, 'hong', 36.85, 0.55, -1.1),
    rest(6, 'bach', 35.0, 1.48, 0.8),
  ];
  const points = physicsTrail(0.7, 0.36, -1, 0.2, SHEET.hogX - 0.05, 35.3);
  state.trails = [{ points, team: 'bach', alpha: 1, fresh: false }];
  frostAlong(state, points);
  state.message = 'Draw the button. In-turn.';
  state.broomPhase = 0.4;
}

function buildSweep(state) {
  state.phase = 'slide';
  state.stonesThrown = 4;
  state.weight = 0.39;
  state.aimY = 0;
  state.spin = 1;
  const resting = [
    rest(1, 'bach', 31.05, 1.38, 0.4),
    rest(2, 'hong', 30.55, -1.22, -0.5),
    rest(3, 'bach', 36.22, -0.48, 0.55),
    rest(4, 'hong', 35.62, 0.9, 1.05),
    rest(5, 'bach', 36.7, 0.36, -0.45),
    rest(6, 'hong', 35.28, -0.86, 0.25),
  ];
  const sim = simulateDelivery(resting, 0, 0.39, 1, SHEET.hogX, (delivery) => delivery.x >= 33.15);
  adopt(state, sim);
  state.sweeping = true;
  state.sweepHeat = 0.8;
  state.broomPhase = 1.15;
  state.weight = 0.39;
  state.aimY = 0;
  state.spin = 1;
  const stone = state.delivery;
  if (stone) {
    for (let i = 0; i < 18; i++) {
      const side = ((i * 5) % 9) - 4;
      state.particles.push({
        x: stone.x - 0.16 - (i % 6) * 0.055,
        y: stone.y + side * 0.038,
        vx: -0.25,
        vy: side * 0.03,
        life: 1.4,
        age: 0.04 + (i % 5) * 0.03,
        r: 0.018 + (i % 3) * 0.01,
        kind: 'frost',
      });
    }
  }
  const approach = predictShotTrajectory({
    x: SHEET.hackX,
    y: 0,
    aimY: 0,
    weight: 0.39,
    spin: 1,
    sweep: 0,
  });
  if (state.activeTrail) {
    const before = [];
    for (let i = 0; i < approach.length; i++) {
      const point = approach[i];
      if (point.x < 22 || point.x >= SHEET.hogX - 0.05) continue;
      before.push({ x: point.x, y: point.y });
    }
    if (before.length) state.activeTrail.points = before.concat(state.activeTrail.points);
  }
  state.message = 'Sweep. Curl it past the guard.';
  state.nextId = 100;
}

function buildTakeout(state) {
  state.phase = 'slide';
  state.stonesThrown = 6;
  state.weight = 0.7;
  state.aimY = -0.2;
  state.spin = 1;
  const resting = [
    rest(1, 'bach', 36.1, 0.08, 0.3),
    rest(2, 'hong', 35.35, -0.72, -0.5),
    rest(3, 'bach', 36.85, -0.85, 0.8),
    rest(4, 'hong', 35.05, 0.95, 1.1),
    rest(5, 'bach', 36.55, 1.15, -0.9),
  ];
  const sim = simulateDelivery(resting, -0.2, 0.7, 1, SHEET.hogX, (delivery, simState, steps, hitAt) => {
    return hitAt >= 0 && steps >= hitAt + 7;
  });
  adopt(state, sim);
  state.sweeping = false;
  state.broomPhase = 0.2;
  state.message = 'Hack weight. Takeout.';
  state.nextId = 100;
}

function buildSummary(state) {
  state.mode = 'cup';
  state.cup = createLacquerCup(state.seed);
  state.cup.match = 1;
  state.cup.results.push({
    match: 0,
    skip: 'mai',
    round: 'Opening',
    winner: 'hong',
    hong: 6,
    bach: 4,
  });
  state.personality = 'khoi';
  state.phase = 'summary';
  state.stonesThrown = 16;
  state.measure = true;
  state.stones = [
    rest(1, 'hong', 36.05, 0.05, 0.4),
    rest(2, 'hong', 36.42, -0.5, -0.7),
    rest(3, 'bach', 36.55, 0.62, 0.5),
    rest(4, 'bach', 35.4, -0.9, 1.0),
    rest(5, 'hong', 31.6, 0.9, -0.3),
    rest(6, 'bach', 32.3, -1.05, 0.6),
    rest(7, 'hong', 35.7, 1.05, 0.9),
    rest(8, 'bach', 34.55, 0.35, -1.1),
  ];
  const scored = scoreEnd(state.stones);
  state.summary = scored;
  const inTurn = physicsTrail(-1.05, 0.39, 1, 0.8, SHEET.hogX, 35.7);
  const outTurn = physicsTrail(1.1, 0.37, -1, 0.55, SHEET.hogX, 34.9);
  state.trails = [
    { points: inTurn, team: 'hong', alpha: 1, fresh: false },
    { points: outTurn, team: 'bach', alpha: 1, fresh: true },
  ];
  frostAlong(state, inTurn);
  frostAlong(state, outTurn);
  state.message = 'End scored.';
  state.broomPhase = 0.6;
}

function rest(id, team, x, y, handle) {
  return {
    id,
    team,
    x,
    y,
    vx: 0,
    vy: 0,
    spin: team === 'hong' ? 1 : -1,
    handle,
    r: SHEET.stoneR,
    alive: true,
    moving: false,
    crossedHog: true,
    out: null,
  };
}

function simulateDelivery(resting, aimY, weight, spin, sweepFrom, until) {
  const vel = releaseVelocity(SHEET.hackX, 0, aimY, weight, spin);
  const delivery = {
    id: 99,
    team: 'hong',
    x: SHEET.hackX,
    y: 0,
    vx: vel.vx,
    vy: vel.vy,
    spin,
    handle: spin > 0 ? -0.6 : 0.6,
    r: SHEET.stoneR,
    alive: true,
    moving: true,
    crossedHog: false,
    out: null,
  };
  const sim = {
    stones: resting.map((stone) => ({ ...stone })).concat(delivery),
    delivery,
    phase: 'slide',
    sweeping: false,
    sweepHeat: 0.15,
    trails: [],
    activeTrail: null,
    particles: [],
    impacts: [],
    rng: mulberry32(1),
  };
  let hitAt = -1;
  for (let i = 0; i < 1700; i++) {
    sim.sweeping = sweepFrom != null && delivery.alive && delivery.moving && delivery.x >= sweepFrom;
    const before = sim.impacts.length;
    stepWorld(sim, 1 / 60);
    if (hitAt < 0 && sim.impacts.length > before) hitAt = i;
    if (until(delivery, sim, i, hitAt)) break;
    if (!delivery.alive || (!delivery.moving && hitAt < 0 && delivery.x > SHEET.backBoard)) break;
  }
  return sim;
}

function adopt(state, sim) {
  state.stones = sim.stones;
  state.delivery = sim.delivery;
  state.trails = sim.trails;
  state.activeTrail = sim.activeTrail;
  state.particles = sim.particles;
  state.impacts = sim.impacts;
  state.sweepHeat = Math.max(0.72, sim.sweepHeat || 0);
  state.sweeping = sim.sweeping;
  state.phase = 'slide';
}

function physicsTrail(aimY, weight, spin, sweep, fromX, toX) {
  const pts = predictShotTrajectory({
    x: SHEET.hackX,
    y: 0,
    aimY,
    weight,
    spin,
    sweep,
  });
  const points = [];
  for (let i = 0; i < pts.length; i++) {
    if (pts[i].x < fromX || pts[i].x > toX) continue;
    points.push({ x: pts[i].x, y: pts[i].y });
  }
  return points;
}

function frostAlong(state, points) {
  for (let i = 2; i < points.length; i += 8) {
    const p = points[i];
    const side = ((i * 5) % 7) - 3;
    state.particles.push({
      x: p.x,
      y: p.y + side * 0.035,
      vx: 0,
      vy: 0,
      life: 2,
      age: 0.2,
      r: 0.016,
      kind: 'frost',
    });
  }
}

function emptyReplay() {
  return {
    frames: [],
    cursor: 0,
    playing: false,
    speed: 1,
    trail: null,
    savedPhase: 'aim',
    hold: null,
  };
}
