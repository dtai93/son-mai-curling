/** Deterministic scenes for ?shot=aim|sweep|takeout|summary&seed=1. */

import { SHEET } from './config.js';
import { shotLogFromRest } from './forecast.js';
import { seedLane } from './lacquer-lanes.js';
import { releaseVelocity, stepWorld, predictShotTrajectory, stepStoneMotion } from './physics.js';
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
    lanes: [],
    callId: 'draw',
    lastStone: false,
    matchFinal: false,
    matchStats: null,
    shotLog: [],
    sweepClock: 0,
    yHog: null,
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
  if (scene === 'aim') buildAim(state);
  else if (scene === 'sweep') buildSweep(state);
  else if (scene === 'takeout') buildTakeout(state);
  else buildSummary(state);
  state.frozen = true;
  state.shotName = scene;
  return state;
}

function buildAim(state) {
  state.phase = 'aim';
  state.end = 3;
  state.endScores = [
    { hong: 1, bach: 0, blank: false, hammer: 'bach' },
    { hong: 0, bach: 2, blank: false, hammer: 'hong' },
  ];
  state.totals = { hong: 1, bach: 2 };
  state.hammer = 'bach';
  state.thrower = 'hong';
  state.stonesThrown = 4;
  state.nextId = 8;
  state.callId = 'draw';
  state.aimY = -0.18;
  state.weight = 0.39;
  state.spin = 1;
  state.stones = [
    rest(1, 'bach', 36.25, 0.28, 0.4),
    rest(2, 'hong', 35.55, -0.72, -0.6),
    rest(3, 'bach', 35.95, 1.02, 0.8),
    rest(4, 'hong', 31.55, 0.15, 0.2),
  ];
  state.lanes = [seedLane(21, 'hong', bend(30.2, 0.05, 35.2, 0.55, 0.28))];
  state.shotLog = [
    shotLogFromRest('E3-3', state.stones[2], 'draw', 0),
    shotLogFromRest('E3-4', state.stones[3], 'guard', 0),
  ];
  state.message = 'Call the draw from the hack.';
  state.broomPhase = 0.4;
}

function buildSweep(state) {
  state.phase = 'slide';
  state.end = 8;
  state.endScores = [
    { hong: 2, bach: 0, blank: false, hammer: 'bach' },
    { hong: 0, bach: 1, blank: false, hammer: 'hong' },
    { hong: 0, bach: 2, blank: false, hammer: 'bach' },
    { hong: 1, bach: 0, blank: false, hammer: 'hong' },
    { hong: 0, bach: 2, blank: false, hammer: 'bach' },
    { hong: 1, bach: 0, blank: false, hammer: 'hong' },
    { hong: 1, bach: 0, blank: false, hammer: 'bach' },
  ];
  state.totals = { hong: 5, bach: 5 };
  state.hammer = 'hong';
  state.thrower = 'hong';
  state.lastStone = true;
  state.stonesThrown = 15;
  state.callId = 'come';
  state.weight = 0.27;
  state.aimY = 1.1;
  state.spin = -1;
  state.personality = 'mai';
  const resting = [
    rest(1, 'bach', 36.42, -0.34, -0.4),
    rest(2, 'hong', 35.62, 0.55, 0.8),
    rest(3, 'bach', 36.18, 0.72, 0.3),
    rest(4, 'hong', 35.3, -0.88, 1.1),
    rest(5, 'bach', 36.88, 1.18, -0.5),
    rest(6, 'hong', 36.95, -0.82, 0.6),
    rest(7, 'bach', 31.66, -0.47, 0.2),
    rest(8, 'hong', 30.4, 1.22, -0.3),
  ];
  const ride = rideSwept(resting, 1.1, 0.27, -1, 0.48, 33.35);
  state.stones = ride.stones;
  state.delivery = ride.delivery;
  state.trails = [ride.trail];
  state.activeTrail = ride.trail;
  state.particles = [];
  state.impacts = [];
  state.sweeping = true;
  state.sweepHeat = 0.48;
  state.sweepClock = ride.hogSweep;
  state.yHog = ride.yHog;
  state.shotLog = [
    shotLogFromRest('E8-14', resting[1], 'freeze', 0),
    shotLogFromRest('E8-15', resting[6], 'guard', 0),
  ];
  state.broomPhase = 1.15;
  const preview = predictShotTrajectory({
    x: SHEET.hackX,
    y: 0,
    aimY: 1.1,
    weight: 0.27,
    spin: -1,
    sweep: 0.48,
  });
  const lanePts = [];
  for (let i = 0; i < preview.length; i += 4) {
    const point = preview[i];
    if (point.x < 20 || point.x > 34.1) continue;
    lanePts.push({ x: point.x, y: point.y + 0.42 });
  }
  state.lanes = [seedLane(31, 'hong', lanePts.length > 3 ? lanePts : bend(24, 0.85, 33.5, 0.55, 0.08))];
  const stone = state.delivery;
  if (stone) {
    for (let i = 0; i < 16; i++) {
      const side = ((i * 5) % 9) - 4;
      state.particles.push({
        x: stone.x - 0.16 - (i % 5) * 0.05,
        y: stone.y + side * 0.035,
        vx: -0.2,
        vy: side * 0.02,
        life: 1.5,
        age: 0.05,
        r: 0.02,
        kind: 'frost',
      });
    }
  }
  state.message = 'Last stone. Come around the guard.';
  state.nextId = 100;
}

function buildTakeout(state) {
  state.phase = 'slide';
  state.end = 6;
  state.endScores = [
    { hong: 1, bach: 0, blank: false, hammer: 'bach' },
    { hong: 0, bach: 2, blank: false, hammer: 'hong' },
    { hong: 2, bach: 0, blank: false, hammer: 'bach' },
    { hong: 0, bach: 1, blank: false, hammer: 'hong' },
    { hong: 1, bach: 0, blank: false, hammer: 'bach' },
  ];
  state.totals = { hong: 4, bach: 3 };
  state.hammer = 'bach';
  state.thrower = 'hong';
  state.stonesThrown = 10;
  state.callId = 'double';
  state.weight = 0.98;
  state.aimY = -0.4;
  state.spin = 1;
  const line = predictShotTrajectory({
    x: SHEET.hackX,
    y: 0,
    aimY: -0.4,
    weight: 0.98,
    spin: 1,
    sweep: 0,
  });
  const py = yOnPath(line, 35.55);
  const resting = [
    rest(1, 'bach', 35.55, py + 0.34, 0.2),
    rest(2, 'bach', 36.33, py + 0.5, -0.4),
  ];
  const sim = simulateDelivery(resting, -0.4, 0.98, 1, null, (delivery, simState, steps, hitAt, secondAt) => {
    return secondAt >= 0 && steps >= secondAt + 20;
  });
  adopt(state, sim);
  state.stones.push(rest(3, 'hong', 34.72, 1.18, 0.4));
  state.stones.push(rest(4, 'bach', 37.05, -1.05, -0.2));
  state.stones.push(rest(5, 'hong', 34.9, -1.25, 0.7));
  state.sweeping = false;
  state.sweepHeat = 0;
  state.callId = 'double';
  state.weight = 0.98;
  state.aimY = -0.4;
  const hitSpeed = sim.hitSpeed || 0;
  state.banner = `DOUBLE TAKEOUT!  ·  ${hitSpeed.toFixed(2)} m/s`;
  state.shotLog = [
    shotLogFromRest('E6-8', state.stones[3], 'draw', 0),
    shotLogFromRest('E6-9', state.stones[4], 'draw', 0),
  ];
  state.message = 'Double takeout.';
  state.nextId = 100;
}

function buildSummary(state) {
  state.mode = 'cup';
  state.cup = createLacquerCup(state.seed);
  state.cup.match = 2;
  state.cup.results.push({
    match: 0,
    skip: 'mai',
    round: 'Opening',
    winner: 'hong',
    hong: 7,
    bach: 4,
  });
  state.cup.results.push({
    match: 1,
    skip: 'khoi',
    round: 'Semi-Final',
    winner: 'hong',
    hong: 6,
    bach: 5,
  });
  state.personality = 'mai';
  state.phase = 'over';
  state.matchFinal = true;
  state.end = 8;
  state.endScores = [
    { hong: 2, bach: 0, blank: false, hammer: 'bach' },
    { hong: 0, bach: 1, blank: false, hammer: 'hong' },
    { hong: 0, bach: 2, blank: false, hammer: 'bach' },
    { hong: 1, bach: 0, blank: false, hammer: 'hong' },
    { hong: 0, bach: 2, blank: false, hammer: 'bach' },
    { hong: 1, bach: 0, blank: false, hammer: 'hong' },
    { hong: 1, bach: 0, blank: false, hammer: 'bach' },
    { hong: 1, bach: 0, blank: false, hammer: 'hong' },
  ];
  state.totals = { hong: 6, bach: 5 };
  state.hammer = 'bach';
  state.thrower = 'bach';
  state.stonesThrown = 16;
  state.measure = false;
  state.stones = [
    rest(1, 'hong', SHEET.teeX, 0.14, 0.2),
    rest(2, 'bach', 36.38, -0.46, -0.5),
    rest(3, 'hong', 35.35, 0.88, 0.8),
    rest(4, 'bach', 35.2, -0.78, 0.35),
    rest(5, 'bach', 36.78, 0.62, -0.9),
    rest(6, 'hong', 34.55, -1.15, 0.4),
  ];
  state.summary = scoreEnd(state.stones);
  state.lanes = [
    seedLane(41, 'hong', bend(31.2, 0.2, 35.6, 0.1, 0.35)),
    seedLane(42, 'bach', bend(31.4, -0.7, 35.2, -0.4, 0.2)),
    seedLane(43, 'hong', bend(32.0, 1.1, 35.8, 0.7, -0.15)),
  ];
  state.matchStats = {
    drawAccuracy: '78%',
    takeouts: 4,
    lanes: 3,
    winningShot: '0.14 m',
  };
  state.message = 'Hồng Hạc wins the Lacquer Cup.';
  state.broomPhase = 0.4;
}

function yOnPath(points, x) {
  for (let i = 1; i < points.length; i++) {
    if (points[i].x >= x && points[i - 1].x <= x) {
      const span = points[i].x - points[i - 1].x || 1e-6;
      const t = (x - points[i - 1].x) / span;
      return points[i - 1].y + (points[i].y - points[i - 1].y) * t;
    }
  }
  return 0;
}

function rideSwept(resting, aimY, weight, spin, sweep, stopX) {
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
  const stones = resting.map((stone) => ({ ...stone }));
  stones.push(delivery);
  const trail = { points: [], team: 'hong', alpha: 1, fresh: true };
  const dt = 1 / 40;
  let hogSweep = 0;
  let yHog = null;
  for (let i = 0; i < 2400 && delivery.moving && delivery.x < stopX; i++) {
    stepStoneMotion(delivery, dt, sweep, null);
    if (delivery.x >= SHEET.hogX) {
      if (yHog == null) yHog = delivery.y;
      delivery.crossedHog = true;
      hogSweep += dt;
    }
    const last = trail.points[trail.points.length - 1];
    if (!last || Math.hypot(delivery.x - last.x, delivery.y - last.y) > 0.11) {
      trail.points.push({ x: delivery.x, y: delivery.y });
    }
  }
  delivery.handle = spin < 0 ? -1.35 : 1.15;
  return { stones, delivery, trail, hogSweep, yHog };
}

function bend(x0, y0, x1, y1, bow) {
  const points = [];
  const steps = 8;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    points.push({
      x: x0 + (x1 - x0) * t,
      y: y0 + (y1 - y0) * t + Math.sin(Math.PI * t) * bow,
    });
  }
  return points;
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
  let secondAt = -1;
  sim.hitCount = 0;
  sim.hitSpeed = 0;
  for (let i = 0; i < 2400; i++) {
    sim.sweeping = sweepFrom != null && delivery.alive && delivery.moving && delivery.x >= sweepFrom;
    const approach = Math.hypot(delivery.vx, delivery.vy);
    const before = sim.impacts.length;
    stepWorld(sim, 1 / 60);
    const added = sim.impacts.length - before;
    if (added > 0) {
      sim.hitCount += added;
      if (hitAt < 0) {
        hitAt = i;
        sim.hitSpeed = approach;
      }
      if (secondAt < 0 && sim.hitCount >= 2) secondAt = i;
    }
    if (until(delivery, sim, i, hitAt, secondAt)) break;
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
