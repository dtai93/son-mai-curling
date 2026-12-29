/** Skip AI: Mai draws, Khói peels, and Lan gambles the hammer. */

import { SHEET, SKIPS, otherTeam } from './config.js';
import { mulberry32 } from './random.js';
import { releaseVelocity, stepWorld } from './physics.js';
import { evaluateFreeGuardZone, measureButtonDistances, snapshotStones } from './rules.js';

export function selectAiPersonality(id) {
  for (let i = 0; i < SKIPS.length; i++) if (SKIPS[i].id === id) return SKIPS[i];
  return SKIPS[2];
}

function deliveryStone(state, aimY, weight, spin) {
  const vel = releaseVelocity(SHEET.hackX, 0, aimY, weight, spin);
  return {
    id: state.stonesThrown + 1,
    team: state.thrower,
    x: SHEET.hackX,
    y: 0,
    vx: vel.vx,
    vy: vel.vy,
    spin,
    handle: spin > 0 ? -0.5 : 0.5,
    r: SHEET.stoneR,
    alive: true,
    moving: true,
    crossedHog: false,
    out: null,
  };
}

function simulateCandidate(state, aimY, weight, spin, sweepFrom) {
  const resting = [];
  for (let i = 0; i < state.stones.length; i++) {
    const s = state.stones[i];
    resting.push({ ...s, vx: 0, vy: 0, moving: false });
  }
  const delivery = deliveryStone(state, aimY, weight, spin);
  const sim = {
    stones: resting.concat(delivery),
    delivery,
    thrower: state.thrower,
    stonesThrown: state.stonesThrown,
    phase: 'slide',
    sweeping: false,
    sweepHeat: 0,
    trails: [],
    activeTrail: null,
    particles: [],
    impacts: [],
    rng: mulberry32(4242),
    fgzSnapshot: snapshotStones(resting),
  };
  let time = 0;
  while (time < 22) {
    const movingBefore = anyMoving(sim.stones);
    if (!movingBefore) break;
    sim.sweeping = sweepFrom != null && delivery.alive && delivery.moving && delivery.x >= sweepFrom;
    stepWorld(sim, 1 / 30);
    time += 1 / 30;
  }
  return sim;
}

function anyMoving(stones) {
  for (let i = 0; i < stones.length; i++) if (stones[i].alive && stones[i].moving) return true;
  return false;
}

function gradeSim(state, sim) {
  const fgz = evaluateFreeGuardZone(sim, sim.fgzSnapshot);
  if (fgz.violation) return -90;
  const delivery = sim.delivery;
  if (!delivery.crossedHog || !delivery.alive) return -36;
  const measured = measureButtonDistances(sim.stones);
  const me = state.thrower;
  let myBest = 99;
  let oppBest = 99;
  for (let i = 0; i < measured.length; i++) {
    const m = measured[i];
    if (!m.inHouse) continue;
    if (m.team === me && m.meters < myBest) myBest = m.meters;
    if (m.team !== me && m.meters < oppBest) oppBest = m.meters;
  }
  let score = -myBest * 5;
  if (myBest < oppBest) score += 28 + (oppBest - myBest) * 7;
  else if (oppBest < 90) score -= 6;
  if (state.stonesThrown < SHEET.fgzRocks && delivery.x < SHEET.teeX) {
    const fromTee = Math.hypot(delivery.x - SHEET.teeX, delivery.y);
    if (fromTee > SHEET.houseR && delivery.x > SHEET.hogX) score += 10;
  }
  return score;
}

export function evaluateDrawTarget(state) {
  const aims = [-0.9, -0.35, 0.2, 0.75];
  const weights = [0.36, 0.48];
  const spins = [1, -1];
  let best = null;
  for (let a = 0; a < aims.length; a++) {
    for (let w = 0; w < weights.length; w++) {
      for (let s = 0; s < spins.length; s++) {
        const sim = simulateCandidate(state, aims[a], weights[w], spins[s], null);
        const score = gradeSim(state, sim);
        if (!best || score > best.score) {
          best = {
            aimY: aims[a],
            weight: weights[w],
            spin: spins[s],
            score,
            kind: 'draw',
            sweepFrom: null,
          };
        }
      }
    }
  }
  if (best) {
    const carried = simulateCandidate(state, best.aimY, best.weight, best.spin, SHEET.hogX + 0.4);
    const carriedScore = gradeSim(state, carried);
    if (carriedScore > best.score + 0.4) {
      best = { ...best, score: carriedScore, sweepFrom: SHEET.hogX + 0.4 };
    }
  }
  return best;
}

export function evaluateTakeoutTarget(state) {
  const opp = otherTeam(state.thrower);
  let best = null;
  for (let i = 0; i < state.stones.length; i++) {
    const target = state.stones[i];
    if (!target.alive || target.team !== opp) continue;
    const weights = [0.66, 0.9];
    const spin = target.y >= 0 ? 1 : -1;
    for (let w = 0; w < weights.length; w++) {
      const sim = simulateCandidate(state, target.y, weights[w], spin, null);
      let score = gradeSim(state, sim);
      const now = findId(sim.stones, target.id);
      const before = Math.hypot(target.x - SHEET.teeX, target.y);
      if (!now || !now.alive) score += 18 + Math.max(0, 2.2 - before) * 6;
      else score += (Math.hypot(now.x - SHEET.teeX, now.y) - before) * 5;
      if (!best || score > best.score) {
        best = {
          aimY: target.y,
          weight: weights[w],
          spin,
          score,
          kind: weights[w] > 0.78 ? 'peel' : 'hack',
          sweepFrom: null,
          target: target.id,
        };
      }
    }
  }
  return best;
}

export function chooseAiShot(state, rng) {
  const personality = selectAiPersonality(state.personality);
  const draw = evaluateDrawTarget(state);
  const take = evaluateTakeoutTarget(state);
  let takeBias = personality.take;
  if (state.stonesThrown < SHEET.fgzRocks) {
    takeBias *= personality.style === 'peel' ? 0.4 : 0.22;
  }
  const lastRock = state.stonesThrown >= SHEET.rocksPerEnd - 1;
  if (state.hammer === state.thrower && lastRock) takeBias *= 0.3;
  if (state.hammer !== state.thrower && state.stonesThrown < 4) takeBias *= 0.45;
  const measured = measureButtonDistances(state.stones);
  let oppBest = null;
  let myBest = null;
  const opp = otherTeam(state.thrower);
  for (let i = 0; i < measured.length; i++) {
    const m = measured[i];
    if (!m.inHouse) continue;
    if (m.team === opp && !oppBest) oppBest = m;
    if (m.team === state.thrower && !myBest) myBest = m;
  }
  if (oppBest && state.stonesThrown >= SHEET.fgzRocks && (!myBest || oppBest.meters + 0.12 < myBest.meters)) {
    takeBias += 0.25;
  }
  let pick = draw;
  if (take && (!draw || take.score > draw.score - 6) && rng() < Math.max(0, Math.min(0.92, takeBias))) {
    pick = take;
  }
  if (personality.style === 'draw' && draw) pick = draw.score >= (take ? take.score - 14 : -999) ? draw : pick;
  if (personality.style === 'peel' && take && state.stonesThrown >= SHEET.fgzRocks && take.score > -20) {
    pick = take;
  }
  if (!pick) {
    pick = { aimY: 0, weight: 0.4, spin: 1, kind: 'draw', sweepFrom: null, score: 0 };
  }
  const diff = state && state.difficulty === 'easy' ? 1.7 : state && state.difficulty === 'master' ? 0.45 : 1;
  return {
    aimY: Math.max(-1.4, Math.min(1.4, pick.aimY + (rng() - 0.5) * personality.noise * 2.2 * diff)),
    weight: Math.max(0.08, Math.min(0.97, pick.weight + (rng() - 0.5) * personality.noise * 0.45 * diff)),
    spin: pick.spin,
    kind: pick.kind,
    sweepFrom: pick.sweepFrom,
    personality,
  };
}

function findId(stones, id) {
  for (let i = 0; i < stones.length; i++) if (stones[i].id === id) return stones[i];
  return null;
}
