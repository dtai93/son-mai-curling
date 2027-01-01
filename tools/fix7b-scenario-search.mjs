/** Cover-scenario search for the FIX7B preview. Uses the real stepWorld sim. */

import { SHEET } from '../game/src/config.js';
import { predictShotTrajectory, releaseVelocity, stepWorld } from '../game/src/physics-sim.js';
import { scoreEnd } from '../game/src/rules.js';

const TOTALS = { hong: 6, bach: 3 };
const HAMMER = 'hong';

function stone(id, team, x, y) {
  return { id, team, x, y, alive: true, moving: false, r: SHEET.stoneR, vx: 0, vy: 0 };
}

/** The house the search starts from. Six stones, three a side, none touching. */
export function baseLayout() {
  const tee = SHEET.teeX;
  return [
    stone(1, 'bach', tee - 1.35, 1.25),
    stone(2, 'bach', tee + 0.35, 0.04),
    stone(3, 'bach', tee + 1.45, 1.05),
    stone(4, 'hong', tee + 0.15, 0.75),
    stone(5, 'hong', tee - 1.05, -1.2),
    stone(6, 'hong', tee + 1.5, -1.15),
  ];
}

export function describeOutcome(scored, totals, hammer) {
  const next = { hong: totals.hong || 0, bach: totals.bach || 0 };
  if (!scored || !scored.team) return `BLANK END (${next.hong}-${next.bach})`;
  next[scored.team] += scored.points;
  const name = scored.team === 'hong' ? 'Hồng' : 'Bạch';
  const verb = scored.team === hammer ? 'scores' : 'steals';
  return `${name} ${verb} ${scored.points} (${next.hong}-${next.bach})`;
}

function roll(aimY, weight, spin, sweepOn, stones) {
  const vel = releaseVelocity(SHEET.hackX, 0, aimY, weight, spin);
  const delivery = {
    id: 'delivery', team: 'hong', x: SHEET.hackX, y: 0, vx: vel.vx, vy: vel.vy,
    spin, handle: 0, r: SHEET.stoneR, alive: true, moving: true,
  };
  const sim = {
    stones: stones.map((s) => ({ ...s })),
    delivery, phase: 'slide', sweeping: false, sweepHeat: 0, sweepPower: 1,
    hallId: 'ha-noi', end: 7, stonesThrown: 12, seed: 1, lanes: [],
    particles: [], impacts: [], trails: [], forecastOnly: true, fastSim: true,
    rng: () => 0.5,
  };
  sim.stones.push(delivery);
  const path = [];
  let atHog = null;
  for (let i = 0; i < 2200; i++) {
    const sweep = sweepOn && delivery.x >= SHEET.hogX;
    sim.sweeping = sweep;
    if (sweep) sim.sweepHeat = 1;
    stepWorld(sim, 1 / 30);
    if (!atHog && delivery.x >= SHEET.hogX) {
      atHog = { x: delivery.x, y: delivery.y, vx: delivery.vx, vy: delivery.vy, spin };
    }
    if (i % 2 === 0) path.push({ x: delivery.x, y: delivery.y });
    if (!delivery.moving) break;
  }
  path.push({ x: delivery.x, y: delivery.y });
  return {
    x: delivery.x,
    y: delivery.y,
    alive: delivery.alive,
    path,
    atHog,
    stones: sim.stones,
    score: scoreEnd(sim.stones),
  };
}

function freeCm(aimY, weight, spin) {
  const pts = predictShotTrajectory({
    x: SHEET.hackX, y: 0, aimY, weight, spin, sweep: 0,
    hallId: 'ha-noi', end: 7, stonesThrown: 12, seed: 1,
  });
  const last = pts[pts.length - 1] || { x: SHEET.hackX, y: 0 };
  return Math.round(Math.hypot(last.x - SHEET.teeX, last.y) * 100);
}

function minGap(list) {
  let gap = Infinity;
  for (let i = 0; i < list.length; i++) {
    if (!list[i].alive) continue;
    for (let j = i + 1; j < list.length; j++) {
      if (!list[j].alive) continue;
      gap = Math.min(gap, Math.hypot(list[i].x - list[j].x, list[i].y - list[j].y));
    }
  }
  return gap;
}

function accept(dry, wet) {
  if (!dry.score || !wet.score) return false;
  if (dry.score.team === wet.score.team && dry.score.points === wet.score.points) return false;
  if (!dry.alive || !wet.alive) return false;
  const sep = Math.hypot(dry.x - wet.x, dry.y - wet.y);
  if (sep < SHEET.stoneR * 2) return false;
  if (minGap(dry.stones) < SHEET.stoneR * 2 - 0.01) return false;
  if (minGap(wet.stones) < SHEET.stoneR * 2 - 0.01) return false;
  const ghost = { x: dry.x, y: dry.y, alive: true };
  for (let i = 0; i < wet.stones.length; i++) {
    const other = wet.stones[i];
    if (!other.alive || other.id === 'delivery') continue;
    if (Math.hypot(ghost.x - other.x, ghost.y - other.y) < SHEET.stoneR * 2 - 0.01) return false;
  }
  return true;
}

function candidates() {
  const tee = SHEET.teeX;
  const list = [];
  const weights = [0.4225, 0.42, 0.425, 0.4275, 0.43];
  const aims = [-1.1, -1.05, -1.15, -1.0, -1.2];
  const shifts = [0, 0.04, -0.04, 0.08];
  for (let s = 0; s < shifts.length; s++) {
    for (let a = 0; a < aims.length; a++) {
      for (let w = 0; w < weights.length; w++) {
        const layout = baseLayout();
        layout[1] = stone(2, 'bach', tee + 0.35, 0.04 + shifts[s]);
        list.push({ aimY: aims[a], weight: weights[w], spin: 1, stones: layout });
      }
    }
  }
  return list;
}

/**
 * Try release weights, lines and stone layouts until sweep and no-sweep
 * disagree on the scorer or the count. The first hit is the known
 * button-draw (weight 0.4225, aim -1.1), so a cold run returns at once.
 */
export function findCoverScenario() {
  const options = candidates();
  for (let i = 0; i < options.length; i++) {
    const spec = options[i];
    const dry = roll(spec.aimY, spec.weight, spec.spin, false, spec.stones);
    const wet = roll(spec.aimY, spec.weight, spec.spin, true, spec.stones);
    if (!accept(dry, wet)) continue;
    const cm = freeCm(spec.aimY, spec.weight, spec.spin);
    if (cm > 45) continue;
    const dryText = describeOutcome(dry.score, TOTALS, HAMMER);
    const wetText = describeOutcome(wet.score, TOTALS, HAMMER);
    if (dryText === wetText) continue;
    return {
      release: { aimY: spec.aimY, weight: spec.weight, spin: spec.spin, team: 'hong' },
      stones: spec.stones,
      dry,
      wet,
      freeCm: cm,
      totals: TOTALS,
      hammer: HAMMER,
      tried: i + 1,
      decision: {
        dry: dryText,
        wet: wetText,
        text: `NO SWEEP: ${dryText} · SWEEP HARD: ${wetText}`,
      },
    };
  }
  throw new Error('fix7b cover search found no sweep split');
}
