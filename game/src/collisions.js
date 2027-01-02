/** Equal-mass granite contacts: a crisp exchange, then chips of ice and gold.
 *
 * F2 skip abilities honoured here, from flags on stone.ability (see
 * skip-ability-cards-once-per-match.js):
 *   freezeGap      Smoke Freeze: stops dead that surface gap short of the
 *                  stone it was about to touch (draw weight only)
 *   pineGuard      Pine Guard: a resting guard is immovable by a tap
 *                  (closing speed <= PINE_TAP_MAX_REL); peel weight moves it
 *   momentumScale  Jade Raise: first contact transfers scaled momentum
 *   carryThrough   Drum Double: striker keeps that fraction of its pre-hit
 *                  velocity after first contact, widening the double window
 *   tickReach      Pearl Tick: first contact connects that many metres
 *                  early at tick weight, widening the tick window
 * One-shot flags are spent (zeroed) on the contact that uses them.
 */

import { PHYSICS } from './config.js';
import { spawnGoldLeafBurst } from './impact-juice-gold-leaf.js';
import { FREEZE_MAX_SPEED, PINE_TAP_MAX_REL } from './skip-ability-cards-once-per-match.js';
import { abilityOf, computeTakeoutImpulse, registerSmokeFreeze, resolveStoneCollisions, speedOf } from './physics/stone-collisions.js';

export { computeTakeoutImpulse, resolveStoneCollisions };

export { PINE_TAP_MAX_REL };

/**
 * Smoke Freeze: any moving stone carrying ability.freezeGap that is about
 * to touch another live stone (its velocity line would actually make
 * contact, closing, at draw/freeze weight) stops dead with exactly that
 * surface gap, repositioned along the line of centres. Spent on use:
 * ability.freezeGap is zeroed and ability.freezeUsed set, so a later tap
 * cannot re-trigger it. Returns the stones frozen this call. Called by
 * resolveStoneCollisions before impulses, so stepWorld honours it too.
 */
export function applySmokeFreeze(stones) {
  const frozen = [];
  const live = [];
  for (let i = 0; i < stones.length; i++) if (stones[i].alive) live.push(stones[i]);
  for (let i = 0; i < live.length; i++) {
    const stone = live[i];
    const ability = abilityOf(stone);
    if (!ability || !(ability.freezeGap > 0) || !stone.moving) continue;
    const speed = speedOf(stone);
    if (speed < PHYSICS.stopSpeed || speed > FREEZE_MAX_SPEED) continue;
    const ux = stone.vx / speed;
    const uy = stone.vy / speed;
    let best = null;
    for (let j = 0; j < live.length; j++) {
      const other = live[j];
      if (other === stone) continue;
      const dx = other.x - stone.x;
      const dy = other.y - stone.y;
      const dist = Math.hypot(dx, dy);
      const touch = stone.r + other.r;
      const gap = dist - touch;
      if (gap > ability.freezeGap) continue;
      if (dist < 1e-6) continue;
      // Closing, and the velocity line really would make contact
      // (passing beside a stone must not freeze in mid-sheet).
      const along = dx * ux + dy * uy;
      if (along <= 0) continue;
      const perp = Math.abs(dx * uy - dy * ux);
      if (perp >= touch) continue;
      const closing = (stone.vx - (other.vx || 0)) * (dx / dist)
        + (stone.vy - (other.vy || 0)) * (dy / dist);
      if (closing <= 0) continue;
      if (!best || gap < best.gap) best = { other, dx, dy, dist, gap };
    }
    if (!best) continue;
    const nx = best.dx / best.dist;
    const ny = best.dy / best.dist;
    const want = stone.r + best.other.r + ability.freezeGap;
    stone.x = best.other.x - nx * want;
    stone.y = best.other.y - ny * want;
    stone.vx = 0;
    stone.vy = 0;
    stone.moving = false;
    ability.freezeUsed = true;
    ability.freezeGap = 0;
    frozen.push(stone);
  }
  return frozen;
}

// Impulse/resolution core lives in physics/stone-collisions.js; Smoke Freeze
// stays here and is registered so it still runs first inside
// resolveStoneCollisions, before impulses.
registerSmokeFreeze(applySmokeFreeze);

export function spawnImpactBurst(state, hit) {
  const rng = state.rng;
  const power = Math.max(0.35, Math.min(2.4, hit.power));
  const count = 10 + ((power * 7) | 0);
  for (let i = 0; i < count; i++) {
    const ang = rng() * Math.PI * 2;
    const sp = (0.35 + rng() * 1.5) * power;
    state.particles.push({
      x: hit.x,
      y: hit.y,
      vx: Math.cos(ang) * sp,
      vy: Math.sin(ang) * sp,
      life: 0.32 + rng() * 0.38,
      age: 0,
      r: 0.03 + rng() * 0.07,
      kind: 'shard',
      tint: i % 3 === 0 ? '#f4d482' : i % 3 === 1 ? '#f7fbff' : '#ffd0c4',
    });
  }
  state.impacts.push({
    x: hit.x,
    y: hit.y,
    age: 0,
    life: 0.62,
    power,
    nx: hit.nx,
    ny: hit.ny,
    bx: hit.bx,
    by: hit.by,
    ax: hit.ax,
    ay: hit.ay,
  });
  // v7-M5 F6: every real granite contact also bursts gold leaf.
  spawnGoldLeafBurst(state, hit);
  if (state.particles.length > 240) {
    state.particles.splice(0, state.particles.length - 240);
  }
}
