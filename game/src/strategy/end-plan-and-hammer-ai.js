/** End plan and hammer AI (Khói): habit read, draw versus takeout,
 * Free Guard Zone patience, hammer last-stone plan. */
import { measureButtonDistances } from '../rules/end-scoring-and-hammer.js';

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
  const { evaluateDrawTarget, evaluateTakeoutTarget, evaluateGuardTarget, evaluateLaneRideTarget, evaluateSignatureShot, selectAiPersonality, aiAbilityIntent, abilityStoneFlags } = aiEvaluators;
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
  // unless the house demands an immediate takeout.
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

function clamp(value, lo, hi) {
  return Math.max(lo, Math.min(hi, value));
}
