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
