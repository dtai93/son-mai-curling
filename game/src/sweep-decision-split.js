/** NO SWEEP vs SWEEP HARD: two real stepWorld rollouts of the same stone */
import { releaseVelocity, stepWorld, simulateSweepOutcomes } from './physics-sim.js';
export { simulateSweepOutcomes };
import { goldSeamsForState } from './gold-seam-lanes.js';

import { scoreEnd } from './rules/end-scoring-hammer.js';
import { SHEET, TEAMS } from './config.js';
import { broomById } from './data-skips.js';

const cache = new Map();
const DT = 1 / 30;
const clamp01 = (v, d) => (v >= 0 && v <= 1 ? v : v > 1 ? 1 : d);
const q = (v, s) => Math.round((v || 0) * s) / s;
function activeStone(state, given) {
  if (given && given.vx != null && given.x != null) return { stone: given, aimed: false };
  if (state.delivery && state.delivery.moving) return { stone: state.delivery, aimed: false };
  const aim = given && typeof given === 'object' ? given : state;
  const vel = releaseVelocity(SHEET.hackX, 0,
    aim.aimY == null ? 0 : aim.aimY,
    aim.weight == null ? 0.39 : aim.weight,
    aim.spin == null ? 1 : aim.spin);
  return {
    aimed: true,
    stone: {
      id: 'sweep-split', team: aim.team || state.thrower || 'hong',
      x: SHEET.hackX, y: 0, vx: vel.vx, vy: vel.vy,
      spin: aim.spin == null ? 1 : aim.spin, handle: 0,
      r: SHEET.stoneR, alive: true, moving: true,
    },
  };
}
function liveGoldSeams(state) {
  if (!state || state.shotName) return Array.isArray(state && state.goldSeams) ? state.goldSeams : null;
  if (Array.isArray(state.goldSeams)) return state.goldSeams;
  return goldSeamsForState(state);
}

function cloneForRollout(state, active, aimed) {
  const stones = (state.stones || []).map((s) => (
    s.ability ? { ...s, ability: { ...s.ability } } : { ...s }));
  let delivery = stones.find((s) => s.id === active.id) || null;
  if (!delivery) {
    delivery = { ...active }; if (active.ability) delivery.ability = { ...active.ability };
    stones.push(delivery);
  }
  delivery.alive = true;
  delivery.moving = true;
  return {
    stones, delivery, phase: 'slide', sweeping: false,
    sweepHeat: aimed ? 0 : clamp01(state.sweepHeat, 0),
    sweepPower: 1,
    broomStyleId: state.broomStyleId, broomStyle: state.broomStyle,
    broom: state.broom, laneBoost: state.laneBoost, hallId: state.hallId,
    hall: state.hall, end: state.end, stonesThrown: state.stonesThrown,
    seed: state.seed, inlaySeed: state.inlaySeed,
    inlayWear: state.inlayWear, wear: state.wear,
    // FIX6 PART3: rollout reads/stamps a clone, live grid untouched.
    iceWear: state.iceWear ? { ...state.iceWear, cells: state.iceWear.cells.slice() } : null,
    lanes: (state.lanes || []).map((l) => (
      { ...l, points: (l.points || []).map((p) => ({ ...p })) })),
    goldSeams: liveGoldSeams(state),
    particles: [], impacts: [], trails: [], activeTrail: null, forecastOnly: true,
    rng: () => 0.5,
  };
}
function rollout(state, active, aimed, swept) {
  const sim = cloneForRollout(state, active, aimed);
  const broom = broomById(sim.broomStyleId || sim.broomStyle);
  const aiPower = state.aiPlan && state.aiPlan.sweepPower;
  let confidence = 1;
  const base = !aiPower && state.sweepEffectiveness
    ? state.sweepEffectiveness / (broom.carryBoost || 1) : 0;
  if (base > 0.05 && state.sweepPower) {
    confidence = Math.max(0.9, Math.min(1.1, state.sweepPower / base));
  }
  const path = [{ x: sim.delivery.x, y: sim.delivery.y }];
  const sweepFromX = Math.max(SHEET.hogX, sim.delivery.x);
  for (let i = 0; i < 1500; i++) {
    sim.sweeping = swept && sim.delivery.x >= sweepFromX;
    const eff = applySweepStamina(sim, DT, sim.sweeping);
    sim.sweepPower = aiPower || (eff / (broom.carryBoost || 1)) * confidence;
    stepWorld(sim, DT);
    if (i % 2) path.push({ x: sim.delivery.x, y: sim.delivery.y });
    if (!sim.stones.some((s) => s.alive && s.moving)) break;
  }
  const rest = { x: sim.delivery.x, y: sim.delivery.y };
  if (path[path.length - 1].x !== rest.x) path.push({ ...rest });
  return { sim, path, rest, alive: !!sim.delivery.alive, sweepFromX };
}
function outcome(state, run, team) {
  const scored = scoreEnd(run.sim.stones);
  const totals = state.totals || { hong: 0, bach: 0 };
  const projectedScore = [totals.hong || 0, totals.bach || 0];
  if (scored.team) projectedScore[scored.team === 'hong' ? 0 : 1] += scored.points;
  const shot = scored.measured.find((m) => m.inHouse) || null;
  return {
    team: scored.team, points: scored.points,
    projectedScore,
    shotRockCm: shot ? Math.round(shot.meters * 100) : null,
    shotTeam: shot ? shot.team : null,
    rest: run.rest, alive: run.alive, path: run.path,
    deliveryCm: Math.round(Math.hypot(run.rest.x - SHEET.teeX, run.rest.y) * 100),
    inHouse: run.alive && Math.hypot(run.rest.x - SHEET.teeX, run.rest.y)
      <= SHEET.houseR + SHEET.stoneR * 0.92,
  };
}
export function computeSweepDecisionSplit(state, activeStoneOrAim) {
  if (!state || !Array.isArray(state.stones)) return null;
  const { stone, aimed } = activeStone(state, activeStoneOrAim);
  const team = stone.team || state.thrower || 'hong';
  const key = [
    aimed ? 'aim' : stone.id, team, q(stone.x, 50), q(stone.y, 50),
    q(stone.vx, 100), q(stone.vy, 100), stone.spin,
    q(state.sweepStamina, 20), q(state.broomHeat, 20), q(state.sweepHeat, 20),
    state.hallId, state.end, state.stonesThrown,
    state.iceWear ? state.iceWear.version : -1,
    state.totals && state.totals.hong, state.totals && state.totals.bach,
    state.stones.map((s) => `${s.id}:${q(s.x, 50)},${q(s.y, 50)},${s.alive ? 1 : 0}`).join(';'),
    (state.lanes || []).length,
    Array.isArray(state.goldSeams) ? state.goldSeams.length : 0,
    state.lanes && state.lanes.knotCurl,
    (state.lanes || []).map((lane) => (lane && lane.kickRad) || 0).join(','),
  ].join('|');
  const hit = cache.get(key);
  if (hit) return hit;
  const dryRun = rollout(state, stone, aimed, false);
  const wetRun = rollout(state, stone, aimed, true);
  const dry = outcome(state, dryRun, team);
  const wet = outcome(state, wetRun, team);
  // stonesThrown counts finished stones: the aimed or in-flight
  const thrown = (state.stonesThrown || 0) + 1;
  const split = {
    team, aimed, sweepFromX: wetRun.sweepFromX,
    isLastStone: thrown >= SHEET.rocksPerEnd,
    carryGainCm: Math.round((wet.rest.x - dry.rest.x) * 100),
    bendDeltaCm: Math.round((wet.rest.y - dry.rest.y) * 100),
    unsweptOutcome: dry,
    sweptOutcome: wet,
    unsweptPoints: dry.path,
    sweptPoints: wet.path,
    isSweepSave: wet.team === team
      && (dry.team !== team || wet.points > dry.points),
    sweepHurts: dry.team === team
      && (wet.team !== team || wet.points < dry.points),
  };
  if (cache.size >= 24) cache.delete(cache.keys().next().value);
  cache.set(key, split);
  return split;
}

const short = (team) => (TEAMS[team] ? TEAMS[team].short : '—');
const signed = (cm) => `${cm > 0 ? '+' : ''}${cm}`;
export function sweepDecisionLabel(split) {
  if (!split) return null;
  const line = (o) => {
    const score = `${o.projectedScore[0]}–${o.projectedScore[1]}`;
    if (!o.team) return `BLANK END (${score})`;
    const lead = o.projectedScore[0] === o.projectedScore[1] ? null
      : o.projectedScore[0] > o.projectedScore[1] ? 'hong' : 'bach';
    const verb = split.isLastStone && lead === o.team ? ` · WINS ${score}` : ` (${score})`;
    return `${short(o.team)} LIES ${o.points}${verb}`;
  };
  return {
    noSweep: line(split.unsweptOutcome),
    sweep: line(split.sweptOutcome),
    delta: `${signed(split.carryGainCm)} cm carry · ${signed(split.bendDeltaCm)} cm curl`,
    isSweepSave: split.isSweepSave,
    sweepHurts: split.sweepHurts,
  };
}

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
