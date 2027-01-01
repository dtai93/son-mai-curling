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

import { otherTeam } from '../config.js';
import { simulatePlanOutcomes } from '../landing-forecast-monte-carlo.js';
import { scoreEnd } from '../rules.js';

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
