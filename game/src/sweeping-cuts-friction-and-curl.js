/** Sweeping trades curl for carry, drains stamina, builds broom heat, leaves a frost trail. */

import { PHYSICS } from './config.js';
import { broomById } from './data-skips.js';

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

export function applySweepFriction(speed, sweep) {
  const s = Math.max(0, Math.min(1, sweep || 0));
  const slow = 1 + 0.22 * Math.exp(-Math.max(0, speed) * 1.5);
  const base = PHYSICS.friction * slow;
  return base * (1 - s) + PHYSICS.sweepFriction * s;
}

export function recordBrushTrail(state, stone) {
  if (!state.activeTrail) {
    state.activeTrail = {
      points: [],
      team: stone.team,
      alpha: 1,
      fresh: true,
    };
    state.trails.push(state.activeTrail);
  }
  const trail = state.activeTrail;
  const last = trail.points[trail.points.length - 1];
  if (!last || Math.hypot(stone.x - last.x, stone.y - last.y) > 0.07) {
    trail.points.push({ x: stone.x, y: stone.y });
  }
}

export function spawnFrostParticles(state, stone, sweep) {
  const rng = state.rng;
  const heat = Math.max(0.35, sweep || 0);
  const n = 1 + ((rng() * (1 + heat * 2)) | 0);
  for (let i = 0; i < n; i++) {
    const side = rng() < 0.5 ? -1 : 1;
    state.particles.push({
      x: stone.x - stone.r * (0.2 + rng() * 0.8),
      y: stone.y + side * stone.r * (0.2 + rng() * 0.95),
      vx: -0.15 - rng() * 0.55,
      vy: side * (0.05 + rng() * 0.35),
      life: 0.38 + rng() * 0.45,
      age: 0,
      r: 0.025 + rng() * 0.055,
      kind: 'frost',
    });
  }
  if (state.particles.length > 240) {
    state.particles.splice(0, state.particles.length - 240);
  }
}
