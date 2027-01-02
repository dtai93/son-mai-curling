/** Khói shot planner: habit read, draw versus takeout, hammer last stone. */
import { measureButtonDistances } from '../rules/end-scoring-hammer.js';

const FGZ_ROCKS = 5;
const ROCKS_PER_END = 16;
function otherTeam(team) {
  return team === 'hong' ? 'bach' : 'hong';
}

let aiEvaluators = null;
export function registerAiEvaluators(evaluators) { aiEvaluators = evaluators; }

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
  const { evaluateDrawTarget, evaluateTakeoutTarget, evaluateGuardTarget, evaluateLaneRideTarget, evaluateSignatureShot, aiAbilityIntent, selectAiPersonality, abilityForSkip } = aiEvaluators;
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
  if (state.stonesThrown < FGZ_ROCKS) {
    takeBias *= personality.style === 'peel' ? 0.4 : 0.22;
  }
  const lastRock = state.stonesThrown >= ROCKS_PER_END - 1;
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
  if (oppBest && state.stonesThrown >= FGZ_ROCKS && (!myBest || oppBest.meters + 0.12 < myBest.meters)) {
    takeBias += 0.25 + personality.aggression * 0.15;
  }
  let pick = draw;
  if (take && (!draw || take.score > draw.score - 6) && rng() < clamp(takeBias, 0, 0.92)) {
    pick = take;
  }
  if (personality.style === 'draw' && draw) pick = draw.score >= (take ? take.score - 14 : -999) ? draw : pick;
  if (personality.style === 'peel' && take && state.stonesThrown >= FGZ_ROCKS && take.score > -20) {
    pick = take;
  }
  // Lane riders take the remembered ice whenever the ride is competitive.
  if (ride && personality.laneRide >= 0.45 && (!pick || ride.score + personality.laneRide * 9 >= pick.score)) {
    pick = ride;
  }
  // A confident read is acted on: guard the lane the player keeps using,
  const countering = read.confidence >= 0.6 && guard && state.stonesThrown < ROCKS_PER_END - 2;
  const urgentTakeout = pick && (pick.kind === 'hack' || pick.kind === 'peel' || pick.kind === 'takeout' || pick.kind === 'double')
    && oppBest && oppBest.meters < 0.5 && state.stonesThrown >= FGZ_ROCKS;
  if (countering && !urgentTakeout
    && (state.stonesThrown < FGZ_ROCKS + 2 || !pick || guard.score + 7 >= pick.score || personality.guardBias >= 0.6)) {
    pick = { ...guard, counterPlan: read.counterPlan, counterTurn: read.dominantTurn };
  } else if (guard && personality.guardBias >= 0.62 && state.stonesThrown < FGZ_ROCKS && (!pick || guard.score >= pick.score - 3)) {
    pick = guard;
  }
  // Signature shot: each skip's named weapon, simulated like every
  const signature = evaluateSignatureShot(state, personality);
  if (signature && (!pick || signature.score + personality.signature.commit >= pick.score)) {
    pick = signature;
  }
  if (!pick) {
    pick = { aimY: 0, weight: 0.4, spin: 1, kind: 'draw', sweepFrom: null, score: 0 };
  }
  // F2 skip ability: the AI spends its once-per-match card at a good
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
    calledShotType: khoiCalledShotType(pick.kind),
    read,
    personality,
  };
}

export function clamp(value, lo, hi) {
  return Math.max(lo, Math.min(hi, value));
}

export function abilityStoneFlags(ability) {
  const card = ability && typeof ability === 'object' && ability.flags
    ? ability
    : abilityForSkip(ability);
  if (!card) return null;
  return {
    ...card.flags,
    id: card.skipId,
    skipId: card.skipId,
    name: card.name,
    icon: card.icon,
    color: card.color,
  };
}

/** Scale a throw's execution errors by the ability: */

const CALL_ORDER = [
  ['guard', 'GUARD'],
  ['draw', 'DRAW'],
  ['freeze', 'FREEZE'],
  ['takeout', 'TAKEOUT'],
  ['peel', 'PEEL'],
];

/** Map a Khói plan kind onto the five called-shot types. */
export function khoiCalledShotType(planOrKind) {
  const kind = String((planOrKind && planOrKind.kind) || planOrKind || '');
  if (kind === 'guard' || kind === 'come') return 'guard';
  if (kind === 'freeze') return 'freeze';
  if (kind === 'tick' || kind === 'hitroll' || kind === 'hit-and-roll'
    || kind === 'double' || kind === 'raise' || kind === 'corner' || kind === 'runback') {
    return 'hit-and-roll';
  }
  if (kind === 'takeout' || kind === 'peel' || kind === 'hack' || kind === 'tap-back') return 'take-out';
  return 'draw';
}

/** Which of the five broadcast calls this delivery is. */
export function selectedShotCall(callId) {
  const id = String(callId || '');
  if (id === 'guard') return 'guard';
  if (id === 'freeze') return 'freeze';
  if (id === 'peel') return 'peel';
  if (id === 'takeout' || id === 'double' || id === 'hitroll' || id === 'hack') return 'takeout';
  return 'draw';
}

/**
 * Live make-rate for GUARD / DRAW / FREEZE / TAKEOUT / PEEL.
 * Percents come from the stones actually lying (measureButtonDistances)
 * and the habit read, not a display table.
 */
export function shotCallPercents(state) {
  const s = state || {};
  const movingId = s.delivery && s.delivery.moving ? s.delivery.id : null;
  const measured = measureButtonDistances(s.stones || []).filter((m) => m.id !== movingId);
  const read = analyzePlayerHabits(s);
  const thrower = s.thrower || 'hong';
  const opp = otherTeam(thrower);
  let oppCm = 250;
  let myCm = 250;
  let oppN = 0;
  let myN = 0;
  let guardN = 0;
  for (let i = 0; i < measured.length; i++) {
    const m = measured[i];
    const cm = m.meters * 100;
    if (m.inHouse) {
      if (m.team === opp) {
        oppN += 1;
        if (cm < oppCm) oppCm = cm;
      } else if (m.team === thrower) {
        myN += 1;
        if (cm < myCm) myCm = cm;
      }
    } else if (cm < 420) {
      guardN += 1;
    }
  }
  const habitTake = read.takeoutRate || 0;
  const openButton = oppCm > 140 ? 1 : 0;
  const guard = clamp(Math.round(44 + guardN * 5 + (1 - habitTake) * 16 - (openButton ? 0 : 6)), 8, 92);
  const draw = clamp(Math.round(52 + (oppCm - 90) * 0.08 - oppN * 5 + (myN ? 4 : 0) + openButton * 6), 8, 92);
  const freeze = clamp(Math.round(34 + (oppCm < 130 ? 26 - oppCm * 0.1 : 0) + (oppN ? 6 : -12)), 8, 92);
  const takeout = clamp(Math.round(30 + (oppN ? 18 : -6) + (150 - Math.min(oppCm, 150)) * 0.16 + habitTake * 18 - guardN * 2), 8, 92);
  const peel = clamp(Math.round(16 + guardN * 11 + habitTake * 14 + (oppCm < 70 ? 4 : 0)), 8, 92);
  const byId = { guard, draw, freeze, takeout, peel };
  return {
    calls: CALL_ORDER.map(([id, label]) => ({ id, label, pct: byId[id] })),
    selected: selectedShotCall(s.callId),
    read,
  };
}

/** One live line from analyzePlayerHabits. */
export function khoiReadLine(state) {
  const read = analyzePlayerHabits(state || {});
  const kind = read.takeoutRate >= 0.45
    ? 'takeout'
    : (read.dominantTurn === 'out-turn' ? 'out-turn' : 'in-turn');
  const side = read.counterSide === 'right' ? 'right' : 'left';
  return `Khói expects ${kind}: guards ${side}`;
}
