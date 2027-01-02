/** Equal-mass granite contacts: impulse, pine guard, separation.
 * Moved verbatim from collisions.js (FIX5); RESTITUTION / STOP_SPEED mirror
 * PHYSICS.restitution / PHYSICS.stopSpeed in config.js and PINE_TAP_MAX_REL
 * mirrors skip-ability-cards-once-per-match.js, all exactly. No imports:
 * Smoke Freeze stays in collisions.js and is installed here through
 * registerSmokeFreeze at load, so resolveStoneCollisions still runs it
 * first, before impulses, exactly as before.
 */

export const RESTITUTION = 0.86;
export const STOP_SPEED = 0.048;
export const PINE_TAP_MAX_REL = 0.6;

let smokeFreezeHandler = null;
export function registerSmokeFreeze(handler) { smokeFreezeHandler = handler; }

export function computeTakeoutImpulse(a, b, nx, ny) {
  const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (rel <= 0) return null;
  const j = ((1 + RESTITUTION) * rel) / 2;
  return { j, nx, ny, rel };
}

export function abilityOf(stone) {
  return stone && stone.ability && typeof stone.ability === 'object' ? stone.ability : null;
}

export function speedOf(stone) {
  return Math.hypot(stone.vx || 0, stone.vy || 0);
}

/** A pine guard only roots once it has come to rest as a guard. */
function rootedPine(stone) {
  const ability = abilityOf(stone);
  return !!(ability && ability.pineGuard && speedOf(stone) < 0.05);
}

export function resolveStoneCollisions(stones) {
  smokeFreezeHandler ? smokeFreezeHandler(stones) : [];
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
        striker.vx -= (1 + RESTITUTION) * vn * nx;
        striker.vy -= (1 + RESTITUTION) * vn * ny;
        striker.moving = speedOf(striker) >= STOP_SPEED;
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
