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

export { PINE_TAP_MAX_REL };

export function computeTakeoutImpulse(a, b, nx, ny) {
  const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (rel <= 0) return null;
  const j = ((1 + PHYSICS.restitution) * rel) / 2;
  return { j, nx, ny, rel };
}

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

export function resolveStoneCollisions(stones) {
  applySmokeFreeze(stones);
  const hits = [];
  const live = [];
  for (let i = 0; i < stones.length; i++) if (stones[i].alive) live.push(stones[i]);
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      const a = live[i];
      const b = live[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      let dist = Math.hypot(dx, dy);
      const touch = a.r + b.r;
      // Pearl Tick: the tick connects a hair early, at tick weight only.
      const aAbility = abilityOf(a);
      const bAbility = abilityOf(b);
      const tickReach = Math.max(
        aAbility && aAbility.tickReach > 0 ? aAbility.tickReach : 0,
        bAbility && bAbility.tickReach > 0 ? bAbility.tickReach : 0,
      );
      if (dist >= touch + tickReach) continue;
      if (dist < 1e-6) dist = 1e-6;
      const nx = dx / dist;
      const ny = dy / dist;
      const impulse = computeTakeoutImpulse(a, b, nx, ny);
      if (!impulse) continue;
      if (tickReach > 0 && dist >= touch && impulse.rel > 1.4) continue;
      // Who struck whom: the stone carrying more velocity into the contact.
      const aInto = a.vx * nx + a.vy * ny;
      const bInto = -(b.vx * nx + b.vy * ny);
      const striker = aInto >= bInto ? a : b;
      const target = striker === a ? b : a;
      const strikerAbility = abilityOf(striker);
      const preVx = striker.vx;
      const preVy = striker.vy;
      const preSpeed = Math.hypot(preVx, preVy);
      if (rootedPine(target) && impulse.rel <= PINE_TAP_MAX_REL) {
        // Pine Guard: the tap dies on the rooted guard. The striker loses
        // its normal component with restitution, as off an immovable rock;
        // the guard does not move at all.
        const vn = striker.vx * nx + striker.vy * ny;
        striker.vx -= (1 + PHYSICS.restitution) * vn * nx;
        striker.vy -= (1 + PHYSICS.restitution) * vn * ny;
        striker.moving = speedOf(striker) >= PHYSICS.stopSpeed;
        if (!striker.moving) { striker.vx = 0; striker.vy = 0; }
        spendContactFlags(strikerAbility);
        hits.push({
          x: a.x + nx * a.r,
          y: a.y + ny * a.r,
          power: impulse.j,
          nx,
          ny,
          bx: b.vx,
          by: b.vy,
          ax: a.vx,
          ay: a.vy,
          pineGuard: true,
        });
        continue;
      }
      // Jade Raise: the target receives scaled momentum; the striker
      // still pays the normal impulse.
      const momentumScale = strikerAbility && strikerAbility.momentumScale > 0
        ? strikerAbility.momentumScale
        : 1;
      const ja = striker === a ? impulse.j : impulse.j * momentumScale;
      const jb = striker === b ? impulse.j : impulse.j * momentumScale;
      a.vx -= ja * nx;
      a.vy -= ja * ny;
      b.vx += jb * nx;
      b.vy += jb * ny;
      // Drum Double: the striker beats through the first contact, keeping
      // a fraction of its pre-hit velocity so the second stone is in reach.
      if (strikerAbility && strikerAbility.carryThrough > 0 && preSpeed > 0) {
        striker.vx += preVx * strikerAbility.carryThrough;
        striker.vy += preVy * strikerAbility.carryThrough;
        const now = speedOf(striker);
        if (now > preSpeed) {
          striker.vx *= preSpeed / now;
          striker.vy *= preSpeed / now;
        }
      }
      spendContactFlags(strikerAbility);
      if (aAbility && aAbility.tickReach > 0) aAbility.tickReach = 0;
      if (bAbility && bAbility.tickReach > 0) bAbility.tickReach = 0;
      a.moving = true;
      b.moving = true;
      const kick = Math.sign(a.spin || 1) * 0.35;
      b.handle += kick;
      a.handle -= kick * 0.4;
      hits.push({
        x: a.x + nx * a.r,
        y: a.y + ny * a.r,
        power: impulse.j,
        nx,
        ny,
        bx: b.vx,
        by: b.vy,
        ax: a.vx,
        ay: a.vy,
      });
    }
  }
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) {
        const a = live[i];
        const b = live[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        let dist = Math.hypot(dx, dy);
        const min = a.r + b.r;
        if (dist >= min) continue;
        if (dist < 1e-6) dist = 1e-6;
        const nx = dx / dist;
        const ny = dy / dist;
        // A rooted pine guard never yields ground, even to de-penetration:
        // the other stone takes the whole correction.
        if (rootedPine(a) && !rootedPine(b)) {
          const pen = (min - dist) * 1.1;
          b.x += nx * pen;
          b.y += ny * pen;
        } else if (rootedPine(b) && !rootedPine(a)) {
          const pen = (min - dist) * 1.1;
          a.x -= nx * pen;
          a.y -= ny * pen;
        } else {
          const pen = (min - dist) * 0.55;
          a.x -= nx * pen;
          a.y -= ny * pen;
          b.x += nx * pen;
          b.y += ny * pen;
        }
      }
    }
  }
  return hits;
}

/** One-shot contact flags are spent by the contact that uses them. */
function spendContactFlags(ability) {
  if (!ability) return;
  if (ability.momentumScale > 0) ability.momentumScale = 0;
  if (ability.carryThrough > 0) ability.carryThrough = 0;
  if (ability.tickReach > 0) ability.tickReach = 0;
}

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
