/** Deterministic scenes for ?shot=aim|sweep|takeout|summary&seed=1. */

import { SHEET } from './config.js';
import { rivalCallPhrase, shotLogFromRest } from './forecast.js';
import { seedLane } from './lacquer-lanes.js';
import { releaseVelocity, stepWorld, predictShotTrajectory, stepStoneMotion } from './physics.js';
import { mulberry32 } from './random.js';
import { scoreEnd } from './rules.js';
import { chooseAiShot } from './skip-ai.js';
import { createLacquerCup, cupSkipId } from './tournament.js';

export function createMatch(seed, mode) {
  const safeSeed = (seed >>> 0) || 1;
  const match = {
    seed: safeSeed,
    rng: mulberry32(safeSeed),
    mode: mode || 'ai',
    personality: 'mai',
    cup: null,
    phase: 'title',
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
    difficulty: 'club',
    shotClock: 90,
    paused: false,
    armThrow: false,
    tally: { draws: 0, drawGood: 0, takeouts: 0, bestMeters: null, bestCall: '' },
    lanesUsed: 0,
    shotHits: 0,
    marks: [],
    replayBar: null,
    hitSpeed: 0,
    winningCall: '',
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
  const map = { sweep: 'cover', cover: 'cover', takeout: 'replay', replay: 'replay', summary: 'cup', cup: 'cup', aim: 'aim' };
  const scene = map[name] || 'aim';
  const state = createMatch(seed || 1, 'ai');
  state.frozen = true;
  if (scene === 'aim') buildAim(state);
  else if (scene === 'cover') buildSweep(state);
  else if (scene === 'replay') buildTakeout(state);
  else buildSummary(state);
  state.frozen = true;
  state.shotName = scene;
  return state;
}

function buildAim(state) {
  state.phase = 'aim';
  state.end = 6;
  state.endScores = [
    { hong: 1, bach: 0, blank: false, hammer: 'bach' },
    { hong: 0, bach: 2, blank: false, hammer: 'hong' },
    { hong: 2, bach: 0, blank: false, hammer: 'bach' },
    { hong: 1, bach: 0, blank: false, hammer: 'hong' },
    { hong: 0, bach: 1, blank: false, hammer: 'bach' },
  ];
  state.totals = { hong: 4, bach: 3 };
  state.hammer = 'bach';
  state.thrower = 'hong';
  state.stonesThrown = 6;
  state.nextId = 8;
  state.callId = 'draw';
  // Real simulator trace at this weight/line stops on the button (verified
  // against predictShotTrajectory), inside the house, never past the back.
  state.aimY = -1.2;
  state.weight = 0.39;
  state.spin = 1;
  state.difficulty = 'club';
  // Screenshot staging only. Six stones, three a side, so the rocks-left
  // count matches (hammer Bạch, Hồng to throw). Weight, aim, and spin stay.
  // The centre guard sits in the free-guard zone, off the in-turn line.
  // Crowded house (five large stones ringed round the button the trace
  // stops on) plus one teal FGZ guard, all clear of the aim line.
  state.stones = [
    rest(1, 'hong', 35.3, 0.95, 0.4),
    rest(2, 'bach', 36.85, 0.75, -0.3),
    rest(3, 'hong', 37.2, -0.7, 0.6),
    rest(4, 'bach', 35.7, -1.05, 0.2),
    rest(5, 'hong', 34.75, 0.35, -0.5),
    rest(6, 'bach', 32.55, 0.8, 0.1),
  ];
  state.lanes = shortLanes(51);
  state.lanesUsed = state.lanes.length;
  state.message = 'Hồng Hạc to throw. Set the draw.';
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
  const previewDry = predictShotTrajectory({ x: SHEET.hackX, y: 0, aimY: 1.1, weight: 0.27, spin: -1, sweep: 0 });
  const dryEnd = previewDry[previewDry.length - 1] || { x: 31.66, y: -0.47 };
  // House ring plus one guard on the low side, clear of the swept line and
  // of the stone in motion. Centres stay at least a stone-diameter apart.
  const resting = [
    rest(1, 'hong', 37.37, 0, 0.4),
    rest(2, 'bach', 36.923, 1.003, 0.2),
    rest(3, 'hong', 35.879, 1.343, -0.5),
    rest(4, 'bach', 34.928, -0.794, 0.6),
    rest(5, 'hong', 35.879, -1.343, 0.3),
    rest(6, 'bach', 32.05, -0.52, 0.2),
    rest(8, 'bach', 36.923, -1.003, -0.4),
  ];
  const ride = rideSwept(resting, 1.1, 0.27, -1, 0.48, dryEnd.x - 0.85);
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
    shotLogFromRest('E8-15', resting[5], 'guard', 0),
  ];
  state.broomPhase = 1.15;
  state.lanes = shortLanes(31);
  state.lanesUsed = state.lanes.length;
  state.shotClock = Math.max(0, 90 - (ride.elapsed || 0));
  const rival = chooseAiShot({
    thrower: 'bach',
    personality: 'khoi',
    stones: resting.map((stone) => ({ ...stone, vx: 0, vy: 0, moving: false })),
    stonesThrown: 14,
    delivery: null,
    lanes: [],
    difficulty: 'club',
  }, mulberry32(state.seed));
  state.rivalCall = rivalCallPhrase(rival.kind);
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
  state.end = 7;
  state.endScores = [
    { hong: 1, bach: 0, blank: false, hammer: 'bach' },
    { hong: 0, bach: 2, blank: false, hammer: 'hong' },
    { hong: 2, bach: 0, blank: false, hammer: 'bach' },
    { hong: 0, bach: 1, blank: false, hammer: 'hong' },
    { hong: 1, bach: 0, blank: false, hammer: 'bach' },
    { hong: 0, bach: 2, blank: false, hammer: 'hong' },
  ];
  state.totals = { hong: 4, bach: 5 };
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
    rest(7, 'hong', 34.78, 0.06, 0.3),
  ];
  const beforeScore = scoreEnd(resting);
  const sim = simulateDelivery(resting, -0.4, 0.98, 1, null, (delivery, simState, steps, hitAt, secondAt) => {
    if (secondAt < 0) return false;
    return !simState.stones.some((stone) => stone.alive && stone.moving);
  });
  const rested = sim.stones.find((stone) => stone.id === 99);
  const afterAlive = sim.stones.filter((stone) => stone.alive);
  const afterScore = scoreEnd(afterAlive);
  let removed = 0;
  for (let i = 0; i < resting.length; i++) {
    if (resting[i].team !== 'bach') continue;
    const now = sim.stones.find((stone) => stone.id === resting[i].id);
    const gone = !now || !now.alive || Math.hypot(now.x - SHEET.teeX, now.y) > SHEET.houseR;
    if (gone) removed += 1;
  }
  state.analysis = {
    removed,
    hit1: sim.hitSpeed || 0,
    hit2: sim.secondSpeed || 0,
    restMeters: rested ? Math.hypot(rested.x - SHEET.teeX, rested.y) : 0,
    beforeTeam: beforeScore.team,
    beforePoints: beforeScore.points,
    afterTeam: afterScore.team,
    afterPoints: afterScore.points,
    beforeStones: resting.map(pose),
    afterStones: afterAlive.map(pose),
  };
  adopt(state, sim);
  state.sweeping = false;
  state.sweepHeat = 0;
  state.callId = 'double';
  state.weight = 0.98;
  state.aimY = -0.4;
  state.hitSpeed = sim.hitSpeed || 0;
  state.secondSpeed = sim.secondSpeed || 0;
  state.marks = (sim.marks || []).slice(0, 2);
  const total = Math.max(1, sim.totalSteps || 1);
  const ticks = state.marks.map((mark) => mark.step / total);
  const head = ((sim.stopStep == null ? total : sim.stopStep) + 1) / total;
  state.replayBar = { head, ticks: ticks.length ? ticks : [0.42, 0.58], speed: 0.25 };
  state.banner = `DOUBLE TAKEOUT!  ·  ${state.hitSpeed.toFixed(2)} m/s`;
  state.shotLog = [
    shotLogFromRest('E6-8', state.stones[0], 'draw', 0),
    shotLogFromRest('E6-9', state.stones[1], 'draw', 0),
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
    skip: 'vang',
    round: 'Semi-Final',
    winner: 'hong',
    hong: 6,
    bach: 5,
  });
  state.personality = 'khoi';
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
  state.lanesUsed = state.lanes.length;
  state.winningCall = 'come-around';
  state.tally = {
    draws: 6,
    drawGood: 5,
    takeouts: 2,
    bestMeters: 0.14,
    bestCall: 'come-around',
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
  let elapsed = 0;
  for (let i = 0; i < 2400 && delivery.moving && delivery.x < stopX; i++) {
    stepStoneMotion(delivery, dt, sweep, null);
    elapsed += dt;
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
  return { stones, delivery, trail, hogSweep, yHog, elapsed };
}

/** Three short lacquer-lane segments on open ice, none crossing the whole
 * sheet, reaching the house, or (in aim) starting under the shot panel. */
function shortLanes(baseId) {
  const routes = [
    { team: 'hong', x0: 10.5, x1: 28.5, y0: 1.45, y1: 1.05, bow: 0.22 },
    { team: 'bach', x0: 14.5, x1: 31.5, y0: -1.3, y1: -1.12, bow: -0.18 },
    { team: 'hong', x0: 7.5, x1: 24.5, y0: 0.85, y1: 1.42, bow: 0.26 },
  ];
  return routes.map((route, index) => {
    const points = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      points.push({
        x: route.x0 + (route.x1 - route.x0) * t,
        y: route.y0 + (route.y1 - route.y0) * t + Math.sin(Math.PI * t) * route.bow,
      });
    }
    return seedLane(baseId + index, route.team, points);
  });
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

function pose(stone) {
  return {
    id: stone.id,
    team: stone.team,
    x: stone.x,
    y: stone.y,
    vx: stone.vx,
    vy: stone.vy,
    handle: stone.handle,
    r: stone.r,
    alive: stone.alive !== false,
    moving: !!stone.moving,
    out: stone.out,
  };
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
  sim.secondSpeed = 0;
  sim.marks = [];
  sim.totalSteps = 0;
  sim.stopStep = 0;
  sim.flights = [];
  const flightMap = Object.create(null);
  const sampleFlight = () => {
    for (let s = 0; s < sim.stones.length; s++) {
      const stone = sim.stones[s];
      if (!stone.alive) continue;
      const speed = Math.hypot(stone.vx, stone.vy);
      if (stone !== delivery && speed < 0.05 && flightMap[stone.id]) continue;
      if (stone !== delivery && speed < 0.05 && stone.x < SHEET.hogX) continue;
      let track = flightMap[stone.id];
      if (!track) {
        track = { team: stone.team, points: [] };
        flightMap[stone.id] = track;
        sim.flights.push(track);
      }
      const last = track.points[track.points.length - 1];
      if (!last || Math.hypot(stone.x - last.x, stone.y - last.y) > 0.05) {
        track.points.push({ x: stone.x, y: stone.y });
      }
    }
  };
  for (let i = 0; i < 2400; i++) {
    sim.totalSteps = i + 1;
    sim.sweeping = sweepFrom != null && delivery.alive && delivery.moving && delivery.x >= sweepFrom;
    const approach = Math.hypot(delivery.vx, delivery.vy);
    const before = sim.impacts.length;
    stepWorld(sim, 1 / 60);
    const added = sim.impacts.length - before;
    if (added > 0) {
      sim.hitCount += added;
      const fresh = sim.impacts.slice(before);
      for (let k = 0; k < fresh.length; k++) sim.marks.push({ x: fresh[k].x, y: fresh[k].y, step: i });
      if (hitAt < 0) {
        hitAt = i;
        sim.hitSpeed = approach;
      }
      if (secondAt < 0 && sim.hitCount >= 2) {
        secondAt = i;
        sim.secondSpeed = approach;
      }
    }
    if (i % 4 === 0 || added > 0) sampleFlight();
    if (until(delivery, sim, i, hitAt, secondAt)) {
      sampleFlight();
      sim.stopStep = i;
      break;
    }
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
  state.flights = sim.flights || [];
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
