/** Smoke Freeze, on the granite contacts core. */
import { PHYSICS, FREEZE_GAP_M, FREEZE_MAX_SPEED, PINE_TAP_MAX_REL } from './config.js';
import {
  computeTakeoutImpulse, resolveStoneCollisions, spawnImpactBurst,
  spawnGoldLeafBurst, registerSmokeFreeze,
} from './collisions-core.js';

export {
  computeTakeoutImpulse, resolveStoneCollisions, spawnImpactBurst,
  spawnGoldLeafBurst, PINE_TAP_MAX_REL,
};

function abilityOf(stone) {
  return stone && stone.ability && typeof stone.ability === 'object' ? stone.ability : null;
}

function speedOf(stone) {
  return Math.hypot(stone.vx || 0, stone.vy || 0);
}

/** A pine guard only roots once it has come to rest as a guard. */
function rootedPine(stone) {
  const ability = abilityOf(stone);
  return !!(ability && ability.pineGuard && speedOf(stone) < 0.05);
}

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


registerSmokeFreeze(applySmokeFreeze);
