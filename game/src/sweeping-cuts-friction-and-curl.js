/** Sweeping trades curl for carry, drains stamina, builds broom heat, leaves a frost trail. */

import { broomById } from './data-skips.js';
import { applySweepFriction, recordBrushTrail, spawnFrostParticles } from './physics/sweep-cuts-friction-and-curl.js';

export { applySweepFriction, recordBrushTrail, spawnFrostParticles };

export function applySweepStamina(state, dt, sweeping) {
  if (!state) return 1;
  if (typeof state.sweepStamina !== 'number') state.sweepStamina = 1;
  if (typeof state.broomHeat !== 'number') state.broomHeat = 0;
  const step = Math.max(0, Math.min(0.1, dt || 0));
  if (sweeping) {
    state.sweepStamina = Math.max(0, state.sweepStamina - step * 0.16);
    state.broomHeat = Math.min(1, state.broomHeat + step * 0.55);
  } else {
    state.sweepStamina = Math.min(1, state.sweepStamina + step * 0.22);
    state.broomHeat = Math.max(0, state.broomHeat - step * 0.8);
  }
  const broom = broomById(state.broomStyleId || state.broomStyle);
  const effectiveness = sweeping
    ? (0.45 + 0.55 * state.sweepStamina) * (1 - 0.25 * state.broomHeat) * broom.carryBoost
    : 1;
  state.sweepEffectiveness = effectiveness;
  return effectiveness;
}

