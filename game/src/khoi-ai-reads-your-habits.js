/** Adaptive rival skip: reads your turn habits, counters your favourite line, and plays its signature shot (Lotus Draw, Smoke Freeze, Jade Raise, River Takeout, Pine Guard, Pearl Tick, Drum Double, Lacquer Corner) from real AI parameters. */

import { RIVAL_SKIPS } from './data-skips.js';
import { findLacquerKnots, laneOwnership } from './lacquer-lanes-remember-every-path.js';
import { laneBiasCached, releaseVelocity, stepWorld, weightZoneBounds } from './physics-sim.js';
import { evaluateFreeGuardZone, measureButtonDistances, snapshotStones } from './rules.js';
import { SHEET, SKIPS, otherTeam } from './config.js';
import { mulberry32 } from './random.js';
import {
  abilityFitsShot,
  abilityForSkip,
  abilityStoneFlags,
} from './skip-ability-cards-once-per-match.js';

export function analyzePlayerHabits(state) {
  const habits = (state && state.habits) || {};
  let inTurnCount = habits.inTurnCount || 0;
  let outTurnCount = habits.outTurnCount || 0;
  let takeoutCount = habits.takeoutCount || 0;
  let leftCount = habits.leftCount || 0;
  let rightCount = habits.rightCount || 0;
  let total = habits.total || inTurnCount + outTurnCount;
  if (!total && state && Array.isArray(state.shotLog)) {
    // Screenshot / legacy states carry only the shot log; read what is there.
    for (let i = 0; i < state.shotLog.length; i++) {
      const entry = state.shotLog[i];
      if (entry.team && state.human && entry.team !== state.human) continue;
      total += 1;
      const call = String(entry.call || '').toLowerCase();
      if (call.indexOf('takeout') >= 0 || call.indexOf('double') >= 0 || call.indexOf('hit') >= 0) takeoutCount += 1;
      if (call.indexOf('come') >= 0) outTurnCount += 1;
      else inTurnCount += 1;
    }
  }
  const dominantTurn = outTurnCount >= inTurnCount ? 'out-turn' : 'in-turn';
  const dominantCount = Math.max(inTurnCount, outTurnCount);
  const pct = total ? Math.round((dominantCount / total) * 100) : 50;
  // Confidence blends dominance over a coin flip with sample size:
  // 13/18 out-turn reads 72% at 0.75; a 50/50 split stays under the
  // 0.6 counter threshold however large the sample.
  const confidence = total
    ? Math.round(clamp(0.18 + 0.35 * Math.min(1, total / 12) + (dominantCount / total - 0.5), 0, 0.95) * 100) / 100
    : 0;
  const preferredSide = rightCount > leftCount ? 'right' : leftCount > rightCount ? 'left' : dominantTurn === 'out-turn' ? 'right' : 'left';
  const takeoutRate = total ? Math.round((takeoutCount / total) * 100) / 100 : 0;
  let counterPlan = dominantTurn === 'out-turn' ? 'guards right lane' : 'guards left lane';
  if (takeoutRate >= 0.55 && total >= 4) counterPlan = 'hides behind centre guard';
  return {
    inTurnCount,
    outTurnCount,
    takeoutCount,
    takeoutRate,
    total,
    dominantTurn,
    pct,
    preferredSide,
    counterPlan,
    counterSide: dominantTurn === 'out-turn' ? 'right' : 'left',
    confidence,
  };
}

export function chooseAiShot(state, rng) {
  const personality = selectAiPersonality(state.personality);
  const read = analyzePlayerHabits(state);
  if (state) state.rivalRead = read;
  const draw = evaluateDrawTarget(state);
  const take = evaluateTakeoutTarget(state);
  const guard = read.confidence >= 0.6 || personality.guardBias >= 0.62
    ? evaluateGuardTarget(state, read)
    : null;
  const ride = personality.laneRide >= 0.45 ? evaluateLaneRideTarget(state) : null;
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
    takeBias += 0.25 + personality.aggression * 0.15;
  }
  let pick = draw;
  if (take && (!draw || take.score > draw.score - 6) && rng() < clamp(takeBias, 0, 0.92)) {
    pick = take;
  }
  if (personality.style === 'draw' && draw) pick = draw.score >= (take ? take.score - 14 : -999) ? draw : pick;
  if (personality.style === 'peel' && take && state.stonesThrown >= SHEET.fgzRocks && take.score > -20) {
    pick = take;
  }
  // Lane riders take the remembered ice whenever the ride is competitive.
  if (ride && personality.laneRide >= 0.45 && (!pick || ride.score + personality.laneRide * 9 >= pick.score)) {
    pick = ride;
  }
  // A confident read is acted on: guard the lane the player keeps using,
  // unless the house demands an immediate takeout.
  const countering = read.confidence >= 0.6 && guard && state.stonesThrown < SHEET.rocksPerEnd - 2;
  const urgentTakeout = pick && (pick.kind === 'hack' || pick.kind === 'peel' || pick.kind === 'takeout' || pick.kind === 'double')
    && oppBest && oppBest.meters < 0.5 && state.stonesThrown >= SHEET.fgzRocks;
  if (countering && !urgentTakeout
    && (state.stonesThrown < SHEET.fgzRocks + 2 || !pick || guard.score + 7 >= pick.score || personality.guardBias >= 0.6)) {
    pick = { ...guard, counterPlan: read.counterPlan, counterTurn: read.dominantTurn };
  } else if (guard && personality.guardBias >= 0.62 && state.stonesThrown < SHEET.fgzRocks && (!pick || guard.score >= pick.score - 3)) {
    pick = guard;
  }
  // Signature shot: each skip's named weapon, simulated like every
  // other candidate. It is played when it is within `commit` points
  // of the generic best, so Mai keeps drawing and Hùng keeps hunting
  // the double unless the house truly demands something else.
  const signature = evaluateSignatureShot(state, personality);
  if (signature && (!pick || signature.score + personality.signature.commit >= pick.score)) {
    pick = signature;
  }
  if (!pick) {
    pick = { aimY: 0, weight: 0.4, spin: 1, kind: 'draw', sweepFrom: null, score: 0 };
  }
  // F2 skip ability: the AI spends its once-per-match card at a good
  // moment (aiAbilityIntent) and marks the intent on the returned shot.
  // chooseAiShot does NOT consume the card: the plan may sit pending or
  // be discarded, so the coordinator arms+consumes state.abilities at
  // launch and puts plan.ability.stoneFlags on the delivered stone.
  // Error-scaling cards (Mai/Ngọc) already shrink the delivery noise
  // below, so the coordinator must not scale AI error a second time.
  const oppInHouse = measured.filter((m) => m.inHouse && m.team === opp).length;
  const abilityCard = aiAbilityIntent(state, personality, pick, {
    oppBest,
    oppInHouse,
    lastRock,
  });
  const diff = state && state.difficulty === 'easy' ? 1.7 : state && state.difficulty === 'master' ? 0.45 : 1;
  const noise = personality.noise * diff;
  const aimError = (rng() - 0.5) * noise * 2.2 * (abilityCard ? abilityCard.aimErrorScale : 1);
  const weightError = (rng() - 0.5) * noise * 0.45 * (abilityCard ? abilityCard.weightErrorScale : 1);
  return {
    aimY: clamp(pick.aimY + aimError, -1.4, 1.4),
    weight: clamp(pick.weight + weightError, 0.08, 0.97),
    spin: pick.spin,
    kind: pick.kind,
    sweepFrom: pick.sweepFrom,
    sweepPower: personality.sweepPower,
    rideKnot: !!pick.rideKnot,
    rideLane: !!pick.rideLane,
    signature: pick.signature || null,
    abilityIntent: !!abilityCard,
    ability: abilityCard
      ? {
        skipId: abilityCard.skipId,
        name: abilityCard.name,
        icon: abilityCard.icon,
        color: abilityCard.color,
        stoneFlags: abilityStoneFlags(abilityCard),
      }
      : null,
    counterPlan: pick.counterPlan || null,
    counterTurn: pick.counterTurn || null,
    read,
    personality,
  };
}

export function selectAiPersonality(id) {
  const list = Array.isArray(RIVAL_SKIPS) ? RIVAL_SKIPS : [];
  let profile = null;
  for (let i = 0; i < list.length; i++) if (list[i].id === id) profile = list[i];
  if (!profile && id === 'vang') {
    for (let i = 0; i < list.length; i++) if (list[i].id === 'lan') profile = list[i];
  }
  if (!profile && list.length) profile = list[0];
  if (profile) return normalizeProfile(profile);
  for (let i = 0; i < SKIPS.length; i++) if (SKIPS[i].id === id) return normalizeProfile(SKIPS[i]);
  return normalizeProfile(SKIPS[2]);
}

export function evaluateDrawTarget(state) {
  const zones = weightZoneBounds(state.hallId || state.hall, state.end, state.stonesThrown);
  const lines = [
    { aimY: -0.85, spin: 1 },
    { aimY: -0.15, spin: 1 },
    { aimY: 0.15, spin: -1 },
    { aimY: 0.85, spin: -1 },
  ];
  const weights = [clamp(zones.draw + 0.02, 0.12, 0.92), clamp(zones.draw + 0.14, 0.14, 0.95)];
  let best = null;
  for (let a = 0; a < lines.length; a++) {
    for (let w = 0; w < weights.length; w++) {
      for (let s = 0; s < 1; s++) {
        const sim = simulateCandidate(state, lines[a].aimY, weights[w], lines[a].spin, null);
        const score = gradeSim(state, sim);
        if (!best || score > best.score) {
          best = {
            aimY: lines[a].aimY,
            weight: weights[w],
            spin: lines[a].spin,
            score,
            kind: 'draw',
            sweepFrom: null,
            rideLane: sim.laneTicks > 6,
            rideKnot: sim.knotTicks > 0,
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
  const targets = state.stones
    .filter((stone) => stone.alive && stone.team === opp)
    .sort((a, b) => Math.hypot(a.x - SHEET.teeX, a.y) - Math.hypot(b.x - SHEET.teeX, b.y))
    .slice(0, 3);
  for (let i = 0; i < targets.length; i++) {
    const target = targets[i];
    const zones = weightZoneBounds(state.hallId || state.hall, state.end, state.stonesThrown);
    const weights = [clamp(zones.take + 0.22, 0.3, 0.95), clamp(zones.take + 0.46, 0.35, 0.97)];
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
          rideLane: sim.laneTicks > 6,
          rideKnot: sim.knotTicks > 0,
        };
      }
    }
  }
  return best;
}

export function evaluateGuardTarget(state, read) {
  const habits = read || analyzePlayerHabits(state);
  // Out-turn curls toward the right lane, in-turn toward the left: park the
  // guard on the approach the player has been favouring.
  const side = habits.dominantTurn === 'out-turn' ? -1 : 1;
  const zones = weightZoneBounds(state.hallId || state.hall, state.end, state.stonesThrown);
  const guardWeight = clamp(zones.draw - 0.07, 0.1, 0.85);
  const aims = [side * 0.55, side * 0.2, 0];
  let best = null;
  for (let a = 0; a < aims.length; a++) {
    const spin = aims[a] >= 0 ? 1 : -1;
    const sim = simulateCandidate(state, aims[a], guardWeight, spin, null);
    const delivery = sim.delivery;
    let score = gradeSim(state, sim);
    const front = SHEET.teeX - SHEET.houseR;
    if (delivery.alive && delivery.x >= SHEET.hogX && delivery.x <= front + 0.2) {
      score += 16 - Math.abs(delivery.y - side * 0.45) * 6;
    } else {
      score -= 18;
    }
    if (!best || score > best.score) {
      best = {
        aimY: aims[a],
        weight: guardWeight,
        spin,
        score,
        kind: 'guard',
        sweepFrom: null,
        guardSide: side < 0 ? 'right' : 'left',
      };
    }
  }
  return best;
}

export function evaluateLaneRideTarget(state) {
  const lanes = (state && state.lanes) || [];
  if (!lanes.length) return null;
  const personality = selectAiPersonality(state.personality);
  let knots = [];
  try {
    knots = findLacquerKnots(lanes) || [];
  } catch (err) {
    void err;
    knots = [];
  }
  const targets = [];
  for (let i = 0; i < knots.length; i++) targets.push({ x: knots[i].x, y: knots[i].y, knot: true });
  const own = safeOwnership(lanes);
  for (let i = 0; i < lanes.length && targets.length < 3; i++) {
    const lane = lanes[i];
    if (!lane.points || lane.points.length < 2) continue;
    const mid = lane.points[Math.floor(lane.points.length / 2)];
    if (mid.x > SHEET.hogX - 2) targets.push({ x: mid.x, y: mid.y, knot: false });
  }
  if (!targets.length) return null;
  let best = null;
  for (let t = 0; t < targets.length; t++) {
    const target = targets[t];
    const spins = [target.y >= 0 ? -1 : 1];
    for (let s = 0; s < spins.length; s++) {
      // Aim wide of the knot/lane entry so the curl carries the stone onto it.
      const aimY = clamp(target.y - spins[s] * 0.85, -1.35, 1.35);
      const zones = weightZoneBounds(state.hallId || state.hall, state.end, state.stonesThrown);
      const rideWeight = clamp(zones.draw, 0.12, 0.9);
      const sim = simulateCandidate(state, aimY, rideWeight, spins[s], SHEET.hogX + 0.2);
      let score = gradeSim(state, sim);
      score += sim.knotTicks * 2.4 + Math.min(8, sim.laneTicks * 0.35);
      score += personality.laneRide * (target.knot ? 7 : 3.5);
      score += ((own[state.thrower] || 0) - (own[otherTeam(state.thrower)] || 0)) * 4;
      if (!best || score > best.score) {
        best = {
          aimY,
          weight: rideWeight,
          spin: spins[s],
          score,
          kind: 'draw',
          sweepFrom: SHEET.hogX + 0.2,
          rideKnot: target.knot || sim.knotTicks > 0,
          rideLane: true,
        };
      }
    }
  }
  return best;
}


/** The skip's signature shot as a simulated candidate. Each kind aims
 * at its own target family and earns a kind-specific bonus on top of
 * the generic grade: freeze gap, raise into the house, guards parked,
 * tick displacement, stones removed. Deterministic: same state and
 * parameters always return the same candidate. */
export function evaluateSignatureShot(state, personality) {
  const profile = personality || selectAiPersonality(state.personality);
  const sig = profile.signature;
  if (!sig) return null;
  const zones = weightZoneBounds(state.hallId || state.hall, state.end, state.stonesThrown);
  const opp = otherTeam(state.thrower);
  const alive = (state.stones || []).filter((stone) => stone.alive);
  const byButton = (a, b) => Math.hypot(a.x - SHEET.teeX, a.y) - Math.hypot(b.x - SHEET.teeX, b.y);
  const oppStones = alive.filter((stone) => stone.team === opp).sort(byButton);
  const ownStones = alive.filter((stone) => stone.team === state.thrower).sort(byButton);
  const front = SHEET.teeX - SHEET.houseR;
  const candidates = [];
  const add = (aimY, weight, spin, bonusOf) => {
    const w = clamp(weight + (sig.weightBias || 0), 0.08, 0.97);
    const sweepFrom = sig.sweepFrom == null ? null : SHEET.hogX + sig.sweepFrom;
    const sim = simulateCandidate(state, clamp(aimY, -1.4, 1.4), w, spin, sweepFrom);
    let score = gradeSim(state, sim);
    if (score > -40 && bonusOf) score += bonusOf(sim);
    candidates.push({
      aimY: clamp(aimY, -1.4, 1.4), weight: w, spin, score,
      kind: sig.kind, signature: sig.name, sweepFrom,
      rideLane: sim.laneTicks > 6, rideKnot: sim.knotTicks > 0,
    });
  };
  const removed = (sim) => oppStones.filter((t) => {
    const now = findId(sim.stones, t.id);
    return !now || !now.alive;
  }).length;
  switch (sig.kind) {
    case 'freeze': {
      const target = oppStones.find((stone) => Math.hypot(stone.x - SHEET.teeX, stone.y) <= SHEET.houseR) || oppStones[0];
      if (!target) return null;
      for (const dw of [-0.06, -0.02, 0.02]) for (const da of [-0.35, 0, 0.35]) {
        add(target.y + da, zones.draw + dw, target.y >= 0 ? 1 : -1, (sim) => {
          const d = sim.delivery;
          if (!d.alive) return -8;
          const gap = Math.hypot(d.x - target.x, d.y - target.y);
          return 15 - Math.abs(gap - 0.64) * 16 + (d.x < target.x ? 4 : -4);
        });
      }
      break;
    }
    case 'raise': {
      const target = ownStones.find((stone) => stone.x >= SHEET.hogX && stone.x < front + 0.4) || ownStones[0];
      if (!target) return null;
      for (const dw of [-0.08, 0, 0.08]) for (const da of [-0.2, 0, 0.2]) {
        add(target.y + da, zones.take + dw, target.y >= 0 ? 1 : -1, (sim) => {
          const now = findId(sim.stones, target.id);
          if (!now || !now.alive) return -6;
          const dist = Math.hypot(now.x - SHEET.teeX, now.y);
          return (dist <= SHEET.houseR ? 17 : 0) + Math.max(0, 2.4 - dist) * 3;
        });
      }
      break;
    }
    case 'takeout': {
      if (!oppStones.length || state.stonesThrown < SHEET.fgzRocks) return null;
      const target = oppStones[0];
      add(target.y, zones.take + 0.1, target.y >= 0 ? 1 : -1,
        (sim) => removed(sim) * 9 + (sim.delivery.alive ? 3 : 0));
      break;
    }
    case 'double': {
      if (oppStones.length < 2 || state.stonesThrown < SHEET.fgzRocks) return null;
      const a = oppStones[0];
      const b = oppStones[1];
      add((a.y + b.y) / 2, zones.take + 0.16, a.y >= 0 ? 1 : -1,
        (sim) => removed(sim) * 11);
      add(a.y, zones.take + 0.2, a.y >= 0 ? 1 : -1,
        (sim) => removed(sim) * 11);
      break;
    }
    case 'guard': {
      for (const side of [1, -1]) {
        add(side * Math.abs(sig.aimBias || 0.45), zones.draw - 0.04, side > 0 ? 1 : -1, (sim) => {
          const d = sim.delivery;
          if (!d.alive) return -8;
          const parked = d.x >= SHEET.hogX && d.x <= front + 0.2;
          return parked ? 15 - Math.abs(Math.abs(d.y) - 0.45) * 6 : -10;
        });
      }
      break;
    }
    case 'tick': {
      const target = oppStones.find((stone) => stone.x >= SHEET.hogX && stone.x < front + 0.4) || oppStones[0];
      if (!target || state.stonesThrown < SHEET.fgzRocks) return null;
      const side = target.y >= 0 ? 1 : -1;
      for (const off of [0.35, 0.55, 0.75]) for (const dw of [-0.02, 0.06]) add(target.y + side * off, zones.draw + dw, -side, (sim) => {
        const now = findId(sim.stones, target.id);
        if (!now || !now.alive) return 6;
        const moved = Math.hypot(now.x - target.x, now.y - target.y);
        const sweet = moved >= 0.2 && moved <= 1.4 ? 14 : moved > 0.05 ? 5 : -4;
        return sweet + (sim.delivery.alive ? 4 : 0);
      });
      break;
    }
    case 'corner': {
      for (const side of [1, -1]) {
        add(side * Math.abs(sig.aimBias || 0.95), zones.draw + 0.03, -side, (sim) => {
          const d = sim.delivery;
          if (!d.alive) return -8;
          const dist = Math.hypot(d.x - SHEET.teeX, d.y);
          const corner = Math.abs(d.y) >= 0.75 && dist <= SHEET.houseR;
          return corner ? 15 - dist * 3 : dist <= SHEET.houseR ? 4 : -6;
        });
      }
      break;
    }
    default: { // draw: Lotus Draw, soft weight, late sweep
      for (const aimY of [-0.4, 0, 0.4]) {
        add(aimY, zones.draw + 0.02, aimY >= 0 ? -1 : 1, (sim) => {
          const d = sim.delivery;
          if (!d.alive) return -8;
          const dist = Math.hypot(d.x - SHEET.teeX, d.y);
          return Math.max(0, 12 - dist * 7) + sim.knotTicks * 1.5;
        });
      }
    }
  }
  if (!candidates.length) return null;
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0].score > -89 ? candidates[0] : null;
}

function normalizeProfile(profile) {
  const accuracy = profile.accuracy != null ? profile.accuracy : 1 - (profile.noise || 0.06) * 2.4;
  const aggression = profile.aggression != null ? profile.aggression : profile.take != null ? profile.take : 0.45;
  const styleText = String(profile.style || '').toLowerCase();
  let style = 'hammer';
  if (styleText.indexOf('draw') >= 0 || styleText.indexOf('freeze') >= 0 || styleText.indexOf('guard') >= 0) style = 'draw';
  else if (styleText.indexOf('peel') >= 0 || styleText.indexOf('takeout') >= 0 || styleText.indexOf('double') >= 0 || styleText.indexOf('raise') >= 0 || styleText.indexOf('tick') >= 0) style = 'peel';
  else if (profile.style === 'draw' || profile.style === 'peel' || profile.style === 'hammer') style = profile.style;
  const rawName = String(profile.name || 'Mai');
  return {
    ...profile,
    id: profile.id || 'mai',
    name: rawName.indexOf('Skip ') === 0 ? rawName : `Skip ${rawName}`,
    accuracy: clamp(accuracy, 0.3, 0.98),
    aggression: clamp(aggression, 0, 1),
    guardBias: clamp(profile.guardBias != null ? profile.guardBias : 0.45, 0, 1),
    sweepPower: clamp(profile.sweepPower != null ? profile.sweepPower : 0.85, 0.4, 1.3),
    laneRide: clamp(profile.laneRide != null ? profile.laneRide : 0.5, 0, 1),
    style,
    styleLabel: profile.style || style,
    signature: profile.signature || { name: 'Lotus Draw', kind: 'draw', aimBias: 0, weightBias: 0, spin: 0, commit: 6, sweepFrom: null },
    noise: clamp((1 - accuracy) * 0.34, 0.015, 0.16),
    take: clamp(aggression, 0.05, 0.92),
  };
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
  const lanes = cloneLanes(state.lanes);
  const sim = {
    stones: resting.concat(delivery),
    delivery,
    thrower: state.thrower,
    stonesThrown: state.stonesThrown,
    phase: 'slide',
    sweeping: false,
    sweepHeat: 0,
    sweepPower: selectAiPersonality(state.personality).sweepPower,
    trails: [],
    activeTrail: null,
    particles: [],
    impacts: [],
    rng: mulberry32(4242),
    fgzSnapshot: snapshotStones(resting),
    lanes,
    lanesUsed: lanes.length,
    hall: state.hall || null,
    hallId: state.hallId || null,
    end: state.end || 1,
    broomStyle: state.broomStyle || null,
    broomStyleId: state.broomStyleId || null,
    laneTicks: 0,
    knotTicks: 0,
    fastSim: true,
  };
  let time = 0;
  while (time < 22) {
    if (!anyMoving(sim.stones)) break;
    sim.sweeping = sweepFrom != null && delivery.alive && delivery.moving && delivery.x >= sweepFrom;
    if (delivery.alive && delivery.moving && delivery.x >= SHEET.hogX - 3) {
      const bias = safeLaneBias(lanes, delivery);
      if (bias) {
        sim.laneTicks += 1;
        if (bias.knot) sim.knotTicks += 1;
      }
    }
    stepWorld(sim, 1 / 30);
    time += 1 / 30;
  }
  return sim;
}

function cloneLanes(lanes) {
  const out = [];
  const list = lanes || [];
  for (let i = 0; i < list.length; i++) {
    const lane = list[i];
    out.push({
      ...lane,
      points: (lane.points || []).map((point) => ({ x: point.x, y: point.y })),
    });
  }
  return out;
}

function safeLaneBias(lanes, stone) {
  try {
    return laneBiasCached(lanes, stone);
  } catch (err) {
    void err;
    return null;
  }
}

function safeOwnership(lanes) {
  try {
    const own = laneOwnership(lanes || []);
    if (own && typeof own === 'object') return own;
  } catch (err) {
    void err;
  }
  return { hong: 0, bach: 0, depth: 0 };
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
  let score = myBest < 90 ? -myBest * 5 : -14;
  if (myBest < oppBest) score += 28 + (oppBest - myBest) * 7;
  else if (oppBest < 90) score -= 6;
  if (state.stonesThrown < SHEET.fgzRocks && delivery.x < SHEET.teeX) {
    const fromTee = Math.hypot(delivery.x - SHEET.teeX, delivery.y);
    if (fromTee > SHEET.houseR && delivery.x > SHEET.hogX) score += 10;
  }
  return score;
}

function findId(stones, id) {
  for (let i = 0; i < stones.length; i++) if (stones[i].id === id) return stones[i];
  return null;
}

/** F2: should the AI spend its once-per-match card on this pick?
 * Returns the ability card or null. Requires coordinator-owned
 * state.abilities (createAbilityState) with an unused card for the
 * throwing team whose skip matches this personality; without it the AI
 * never fires, so legacy states and playthroughs are unchanged.
 * Deterministic: reads only state/pick, draws no rng. Situational cards
 * (raise/tick/double/takeout/pine guard) fire when their situation is
 * the pick; draw-family cards wait for pressure (opponent lying shot,
 * late end, or the signature shot itself) instead of burning rock one. */
export function aiAbilityIntent(state, personality, pick, ctx) {
  if (!state || !personality || !pick) return null;
  const slot = state.abilities && state.abilities[state.thrower];
  if (!slot || slot.used) return null;
  const card = abilityForSkip(personality.id);
  if (!card || slot.skipId !== card.skipId) return null;
  if (slot.armed) return card; // already committed by the coordinator
  const kind = pick.kind || 'draw';
  const fits = abilityFitsShot(card, kind);
  if (!fits) return null;
  const context = ctx || {};
  const thrown = state.stonesThrown || 0;
  const end = state.end || 1;
  const late = end >= 7 || thrown >= 12;
  const lastChance = end >= 8 && !!context.lastRock;
  const pressure = !!context.oppBest || late || thrown >= 8;
  const signaturePick = !!pick.signature;
  switch (card.skipId) {
    case 'mai': // Lotus Draw: a draw that matters
      return signaturePick && pressure || kind === 'draw' && pressure || lastChance ? card : null;
    case 'khoi': // Smoke Freeze: freeze to a stone, or late draw
      return kind === 'freeze' || (kind === 'draw' && context.oppBest) || lastChance ? card : null;
    case 'lan': // Jade Raise: the raise itself, or a hit that must move stone
      return kind === 'raise' || !!context.oppBest || lastChance ? card : null;
    case 'binh': // River Takeout: a takeout on a stone that is lying well
      return (context.oppBest && context.oppBest.meters < 0.9) || late || lastChance ? card : null;
    case 'tung': // Pine Guard: root an early guard they cannot tap away
      return kind === 'guard' && (thrown < 8 || signaturePick) ? card : null;
    case 'ngoc': // Pearl Tick: the tick itself
      return kind === 'tick' || lastChance ? card : null;
    case 'hung': // Drum Double: the double, or two opponent stones in house
      return kind === 'double' || (context.oppInHouse || 0) >= 2 || lastChance ? card : null;
    case 'son': // Lacquer Corner: riding a lane/knot, or a late corner draw
      return pick.rideLane || pick.rideKnot || (signaturePick && pressure) || lastChance ? card : null;
    default:
      return null;
  }
}

function clamp(value, lo, hi) {
  return Math.max(lo, Math.min(hi, value));
}
