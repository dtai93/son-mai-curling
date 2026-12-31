/** Equal-mass granite contacts: a crisp exchange, then chips of ice and gold. */

import { PHYSICS } from './config.js';
import { spawnGoldLeafBurst } from './impact-juice-gold-leaf.js';

export function computeTakeoutImpulse(a, b, nx, ny) {
  const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (rel <= 0) return null;
  const j = ((1 + PHYSICS.restitution) * rel) / 2;
  return { j, nx, ny, rel };
}

export function resolveStoneCollisions(stones) {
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
      const min = a.r + b.r;
      if (dist >= min) continue;
      if (dist < 1e-6) dist = 1e-6;
      const nx = dx / dist;
      const ny = dy / dist;
      const impulse = computeTakeoutImpulse(a, b, nx, ny);
      if (impulse) {
        a.vx -= impulse.j * nx;
        a.vy -= impulse.j * ny;
        b.vx += impulse.j * nx;
        b.vy += impulse.j * ny;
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
        const pen = (min - dist) * 0.55;
        a.x -= nx * pen;
        a.y -= ny * pen;
        b.x += nx * pen;
        b.y += ny * pen;
      }
    }
  }
  return hits;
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
