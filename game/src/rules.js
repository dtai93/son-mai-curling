import { SHEET, otherTeam } from './config.js';
import { ageLacquerLanes, findLacquerKnots } from './lacquer-lanes-remember-every-path.js';
import { shotRock, measureButtonDistances, evaluateFreeGuardZone, scoreEnd, totalsOf, snapshotStones, isFreeGuard, nextHammer } from './rules/end-scoring-hammer.js';
import { simulatePlanOutcomes } from './landing-forecast-monte-carlo.js';

/** End objectives, shot grading and hammer advance, on the scoring core. */




export { shotRock, measureButtonDistances, evaluateFreeGuardZone, scoreEnd, totalsOf, snapshotStones };

export function evaluateEndObjective(state, objectiveId) {
  const end = (state && state.end) || 1;
  const objective = END_OBJECTIVES.find((o) => o.id === objectiveId)
    || END_OBJECTIVES[(end - 1) % END_OBJECTIVES.length];
  const stones = (state && state.stones) || [];
  const team = (state && state.human) || 'hong';
  const rival = otherTeam(team);
  const scored = scoreEnd(stones);
  const ownGuards = stones.filter((s) => s.alive && s.team === team && isFreeGuard(s));
  const centreGuard = ownGuards.some((s) => Math.abs(s.y) <= 0.45);
  const thrown = (state && state.stonesThrown) || 0;
  let met = false;
  let progress = '';
  switch (objective.id) {
    case 'centre-guard':
      met = centreGuard && thrown >= 6;
      progress = centreGuard ? `centre guard standing, stone ${Math.min(thrown, 6)}/6` : 'no centre guard yet';
      break;
    case 'knot-ride': {
      const knots = findLacquerKnots((state && state.lanes) || []);
      const rode = ((state && state.stats && state.stats.knotRidesThisEnd) || 0) >= 1;
      met = rode && stones.some((s) => s.alive && s.team === team && Math.hypot(s.x - SHEET.teeX, s.y) <= SHEET.ring4);
      progress = knots.length ? `${knots.length} knot(s) braided` : 'braid a Gold-Jade Knot first';
      break;
    }
    case 'steal':
      met = state && state.hammer === rival && scored.team === team && scored.points >= 1;
      progress = met ? `stealing ${scored.points}` : 'score without the hammer';
      break;
    case 'score-two':
      met = state && state.hammer === team && scored.team === team && scored.points >= 2;
      progress = scored.team === team ? `lying ${scored.points}` : 'build a two with hammer';
      break;
    case 'blank-keep-hammer':
      met = scored.blank && thrown >= 14;
      progress = scored.blank ? 'house empty, hammer safe' : 'clear the house to blank';
      break;
    case 'guard-wall':
      met = ownGuards.length >= 2;
      progress = `${ownGuards.length}/2 guards standing`;
      break;
    case 'four-foot':
      met = stones.some((s) => s.alive && s.team === team && Math.hypot(s.x - SHEET.teeX, s.y) <= SHEET.ring4);
      progress = met ? 'stone in the 4-foot' : 'draw into the 4-foot';
      break;
    default:
      met = scored.team === team && scored.points >= 1;
      progress = met ? `lying ${scored.points}` : 'lie shot rock';
      break;
  }
  return { id: objective.id, text: objective.text, team, met, progress };
}

export function gradeShot(beforeStones, afterStones, callId, team) {
  const before = (beforeStones || []).filter((s) => s && s.alive !== false);
  const after = (afterStones || []).filter((s) => s && s.alive !== false);
  const rival = otherTeam(team || 'hong');
  const removed = before.filter((s) => s.team === rival && !after.some((a) => a.id === s.id)).length;
  const own = after.filter((s) => s.team === (team || 'hong'));
  const measured = measureButtonDistances(after.map((s) => ({ ...s, alive: true, r: s.r || SHEET.stoneR })));
  const bestOwn = measured.find((m) => m.team === (team || 'hong'));
  const bestCm = bestOwn ? bestOwn.meters * 100 : 999;
  const lying = scoreEnd(after.map((s) => ({ ...s, alive: true, r: s.r || SHEET.stoneR })));
  const guards = own.filter((s) => isFreeGuard({ ...s, alive: true, r: s.r || SHEET.stoneR }));
  const centreGuard = guards.some((s) => Math.abs(s.y) <= 0.45);
  const call = String(callId || 'draw').toLowerCase();
  if (call.includes('double')) return removed >= 2 ? 'S' : removed === 1 ? 'B' : 'C';
  if (call.includes('take') || call.includes('hit') || call.includes('peel')) {
    if (removed >= 2) return 'S';
    if (removed === 1 && bestOwn && bestOwn.inHouse) return 'A';
    if (removed === 1) return 'B';
    return 'C';
  }
  if (call.includes('guard')) return centreGuard ? 'A' : guards.length ? 'B' : 'C';
  if (call.includes('freeze')) {
    const rivalStones = after.filter((s) => s.team === rival);
    let gap = 999;
    for (const o of own) for (const r of rivalStones) {
      gap = Math.min(gap, (Math.hypot(o.x - r.x, o.y - r.y) - 2 * SHEET.stoneR) * 100);
    }
    return gap <= 10 ? 'S' : gap <= 25 ? 'A' : gap <= 60 ? 'B' : 'C';
  }
  if (bestCm <= 15 && lying.team === (team || 'hong')) return 'S';
  if (bestCm <= 45 && lying.team === (team || 'hong')) return 'A';
  if (bestOwn && bestOwn.inHouse) return 'B';
  return 'C';
}

export const END_OBJECTIVES = [
  { id: 'centre-guard', text: 'Hold a centre guard through Stone 6' },
  { id: 'score-two', text: 'Score 2+ with hammer' },
  { id: 'knot-ride', text: 'Ride a Gold-Jade Knot into the 4-foot' },
  { id: 'steal', text: 'Steal without hammer' },
  { id: 'guard-wall', text: 'Stand 2 guards in front of the house' },
  { id: 'four-foot', text: 'Draw into the 4-foot' },
  { id: 'blank-keep-hammer', text: 'Blank the end, keep the hammer' },
  { id: 'lie-shot', text: 'Finish lying shot rock' },
];

export function advanceEndAndHammer(state, result) {
  while (state.endScores.length < state.end) {
    state.endScores.push(null);
  }
  const row = { hong: 0, bach: 0, blank: !result || result.blank || !result.team, hammer: state.hammer };
  if (!row.blank) row[result.team] = result.points;
  state.endScores[state.end - 1] = row;
  // Scorer gives the hammer up. Blank and steal keep it. See nextHammer.
  if (!row.blank) state.hammer = nextHammer(state.hammer, result);
  state.totals = totalsOf(state.endScores);
  state.end += 1;
  state.stones = [];
  state.lanes = ageLacquerLanes(state.lanes || []);
  state.stonesThrown = 0;
  state.trails = [];
  state.activeTrail = null;
  state.particles = [];
  state.impacts = [];
  state.delivery = null;
  state.thrower = otherTeam(state.hammer);
  state.phase = 'aim';
  state.summary = null;
  state.message = state.hammer === 'hong'
    ? 'Hồng Hạc holds the hammer.'
    : 'Bạch Ngọc holds the hammer.';
}

export function hammerExpectedValue(state, planner) {
  const plans = plansFrom(state, planner);
  const hammer = (state && state.hammer) || 'bach';
  const thrower = (state && state.thrower) || otherTeam(hammer);
  let weightSum = 0;
  let acc = 0;
  for (let i = 0; i < plans.length; i++) {
    const plan = plans[i];
    const weight = Number(plan && plan.winPct);
    if (!Number.isFinite(weight) || weight <= 0) continue;
    const throwerPts = Number(plan.lying);
    const points = Number.isFinite(throwerPts) ? throwerPts : 0;
    const hammerPts = thrower === hammer ? points : -points;
    acc += weight * hammerPts;
    weightSum += weight;
  }
  if (weightSum <= 0) return lyingForHammer(state, hammer);
  return acc / weightSum;
}

/**
 * Expected points for the team that holds the hammer.
 * Positive: "+1.7 pts". Negative means the other team is favoured to
 * score, so the scoreboard reads "HAMMER · steal risk 1.2" (the hammer
 * word is already on the board; this function supplies the rest).
 */
export function formatHammerEv(value) {
  if (!Number.isFinite(value)) return '';
  const rounded = Math.round(value * 10) / 10;
  if (rounded < 0) return `· steal risk ${Math.abs(rounded).toFixed(1)}`;
  const sign = rounded > 0 ? '+' : '';
  return `${sign}${rounded.toFixed(1)} pts`;
}





function plansFrom(state, planner) {
  if (planner && typeof planner.simulatePlanOutcomes === 'function') {
    return planner.simulatePlanOutcomes(state) || [];
  }
  return simulatePlanOutcomes(state) || [];
}

function lyingForHammer(state, hammer) {
  const scored = scoreEnd((state && state.stones) || []);
  if (!scored.team) return 0;
  return scored.team === hammer ? scored.points : -scored.points;
}
