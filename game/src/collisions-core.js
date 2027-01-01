/** Granite contacts core: equal-mass impulse exchange honouring */
import { PHYSICS, FREEZE_MAX_SPEED, PINE_TAP_MAX_REL } from './config.js';
import { mulberry32, seedFrom } from './random.js';

let smokeFreezeHandler = null;
export function registerSmokeFreeze(handler) { smokeFreezeHandler = handler; }

const GOLD_SHADES = ['#F2D16B', '#C9A227', '#FFE9A8', '#E8B84B', '#FFF3C4'];

/** Spawn the collision burst at a real impact point. 20-30 rotating */
export function spawnGoldLeafBurst(state, hit, rng) {
  if (!state || !hit) return null;
  const rand = rng || state.rng || mulberry32(seedFrom(`${hit.x}|${hit.y}|${hit.power}`));
  const power = Math.max(0.35, Math.min(2.4, hit.power || 1));
  const count = 20 + Math.floor(rand() * 11); // 20..30 flakes
  const flakes = [];
  for (let i = 0; i < count; i++) {
    const ang = rand() * Math.PI * 2;
    const sp = (0.25 + rand() * 0.95) * power;
    flakes.push({
      x: hit.x,
      y: hit.y,
      vx: Math.cos(ang) * sp,
      vy: Math.sin(ang) * sp,
      w: 0.06 + rand() * 0.1,
      h: 0.03 + rand() * 0.055,
      rot: rand() * Math.PI,
      spin: (rand() - 0.5) * 14,
      shade: GOLD_SHADES[i % GOLD_SHADES.length],
      life: 0.55 + rand() * 0.5,
    });
  }
  const sparks = [];
  for (let i = 0; i < 14; i++) {
    const ang = rand() * Math.PI * 2;
    const sp = (0.9 + rand() * 1.5) * power;
    sparks.push({
      x: hit.x, y: hit.y,
      vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
      life: 0.22 + rand() * 0.25,
    });
  }
  state.juice = {
    x: hit.x,
    y: hit.y,
    power,
    age: 0,
    flakes,
    sparks,
    ringLife: 0.32,
    shake: Math.min(5, 1.5 + power * 1.8),
    hits: ((state.juice && state.juice.hits) || 0) + 1,
  };
  return state.juice;
}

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

/** Smoke Freeze: any moving stone carrying ability.freezeGap that is about */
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
