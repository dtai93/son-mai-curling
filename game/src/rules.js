/** End objectives, live shot grades, Free Guard Zone, the button count, hammer, the measure. */

import { SHEET, otherTeam } from './config.js';
import { ageLacquerLanes, findLacquerKnots } from './lacquer-lanes-remember-every-path.js';

export function evaluateEndObjective(state, objectiveId) {
  const end = (state && state.end) || 1;
  const objective = END_OBJECTIVES.find((o) => o.id === objectiveId)
    || END_OBJECTIVES[(end - 1) % END_OBJECTIVES.length];
  const stones = (state && state.stones) || [];
  const team = (state && state.human) || 'hong';
  const rival = otherTeam(team);
  const scored = scoreEnd(stones);
  const ownGuards = stones.filter((s) => s.alive && s.team === team && isFreeGuard(s));
  const centreGuard = ownGuards.some((s) => Math.abs(s.y) <= 0.45);
  const thrown = (state && state.stonesThrown) || 0;
  let met = false;
  let progress = '';
  switch (objective.id) {
    case 'centre-guard':
      met = centreGuard && thrown >= 6;
      progress = centreGuard ? `centre guard standing, stone ${Math.min(thrown, 6)}/6` : 'no centre guard yet';
      break;
    case 'knot-ride': {
      const knots = findLacquerKnots((state && state.lanes) || []);
      const rode = ((state && state.stats && state.stats.knotRidesThisEnd) || 0) >= 1;
      met = rode && stones.some((s) => s.alive && s.team === team && Math.hypot(s.x - SHEET.teeX, s.y) <= SHEET.ring4);
      progress = knots.length ? `${knots.length} knot(s) braided` : 'braid a Gold-Jade Knot first';
      break;
    }
    case 'steal':
      met = state && state.hammer === rival && scored.team === team && scored.points >= 1;
      progress = met ? `stealing ${scored.points}` : 'score without the hammer';
      break;
    case 'score-two':
      met = state && state.hammer === team && scored.team === team && scored.points >= 2;
      progress = scored.team === team ? `lying ${scored.points}` : 'build a two with hammer';
      break;
    case 'blank-keep-hammer':
      met = scored.blank && thrown >= 14;
      progress = scored.blank ? 'house empty, hammer safe' : 'clear the house to blank';
      break;
    case 'guard-wall':
      met = ownGuards.length >= 2;
      progress = `${ownGuards.length}/2 guards standing`;
      break;
    case 'four-foot':
      met = stones.some((s) => s.alive && s.team === team && Math.hypot(s.x - SHEET.teeX, s.y) <= SHEET.ring4);
      progress = met ? 'stone in the 4-foot' : 'draw into the 4-foot';
      break;
    default:
      met = scored.team === team && scored.points >= 1;
      progress = met ? `lying ${scored.points}` : 'lie shot rock';
      break;
  }
  return { id: objective.id, text: objective.text, team, met, progress };
}

export function gradeShot(beforeStones, afterStones, callId, team) {
  const before = (beforeStones || []).filter((s) => s && s.alive !== false);
  const after = (afterStones || []).filter((s) => s && s.alive !== false);
  const rival = otherTeam(team || 'hong');
  const removed = before.filter((s) => s.team === rival && !after.some((a) => a.id === s.id)).length;
  const own = after.filter((s) => s.team === (team || 'hong'));
  const measured = measureButtonDistances(after.map((s) => ({ ...s, alive: true, r: s.r || SHEET.stoneR })));
  const bestOwn = measured.find((m) => m.team === (team || 'hong'));
  const bestCm = bestOwn ? bestOwn.meters * 100 : 999;
  const lying = scoreEnd(after.map((s) => ({ ...s, alive: true, r: s.r || SHEET.stoneR })));
  const guards = own.filter((s) => isFreeGuard({ ...s, alive: true, r: s.r || SHEET.stoneR }));
  const centreGuard = guards.some((s) => Math.abs(s.y) <= 0.45);
  const call = String(callId || 'draw').toLowerCase();
  if (call.includes('double')) return removed >= 2 ? 'S' : removed === 1 ? 'B' : 'C';
  if (call.includes('take') || call.includes('hit') || call.includes('peel')) {
    if (removed >= 2) return 'S';
    if (removed === 1 && bestOwn && bestOwn.inHouse) return 'A';
    if (removed === 1) return 'B';
    return 'C';
  }
  if (call.includes('guard')) return centreGuard ? 'A' : guards.length ? 'B' : 'C';
  if (call.includes('freeze')) {
    const rivalStones = after.filter((s) => s.team === rival);
    let gap = 999;
    for (const o of own) for (const r of rivalStones) {
      gap = Math.min(gap, (Math.hypot(o.x - r.x, o.y - r.y) - 2 * SHEET.stoneR) * 100);
    }
    return gap <= 10 ? 'S' : gap <= 25 ? 'A' : gap <= 60 ? 'B' : 'C';
  }
  if (bestCm <= 15 && lying.team === (team || 'hong')) return 'S';
  if (bestCm <= 45 && lying.team === (team || 'hong')) return 'A';
  if (bestOwn && bestOwn.inHouse) return 'B';
  return 'C';
}

export const END_OBJECTIVES = [
  { id: 'centre-guard', text: 'Hold a centre guard through Stone 6' },
  { id: 'score-two', text: 'Score 2+ with hammer' },
  { id: 'knot-ride', text: 'Ride a Gold-Jade Knot into the 4-foot' },
  { id: 'steal', text: 'Steal without hammer' },
  { id: 'guard-wall', text: 'Stand 2 guards in front of the house' },
  { id: 'four-foot', text: 'Draw into the 4-foot' },
  { id: 'blank-keep-hammer', text: 'Blank the end, keep the hammer' },
  { id: 'lie-shot', text: 'Finish lying shot rock' },
];

export function shotRock(stones) {
  const measured = measureButtonDistances(stones);
  for (let i = 0; i < measured.length; i++) if (measured[i].inHouse) return measured[i];
  return null;
}

export function measureButtonDistances(stones) {
  const out = [];
  for (let i = 0; i < stones.length; i++) {
    const stone = stones[i];
    if (!stone.alive) continue;
    const meters = Math.hypot(stone.x - SHEET.teeX, stone.y);
    out.push({
      id: stone.id,
      team: stone.team,
      meters,
      inHouse: meters <= SHEET.houseR + stone.r * 0.92,
      x: stone.x,
      y: stone.y,
    });
  }
  out.sort((a, b) => a.meters - b.meters);
  return out;
}

function isFreeGuard(stone) {
  if (!stone || !stone.alive) return false;
  if (stone.x < SHEET.hogX - 0.02 || stone.x > SHEET.teeX + 0.02) return false;
  const fromTee = Math.hypot(stone.x - SHEET.teeX, stone.y);
  return fromTee > SHEET.houseR + stone.r * 0.2;
}

export function evaluateFreeGuardZone(state, snapshot) {
  const thrown = state.stonesThrown;
  if (thrown >= SHEET.fgzRocks) return { active: false, violation: false, restored: [] };
  const delivery = state.delivery;
  if (!delivery) return { active: true, violation: false, restored: [] };
  const restored = [];
  for (let i = 0; i < snapshot.length; i++) {
    const prev = snapshot[i];
    if (prev.team === delivery.team) continue;
    if (!isFreeGuard(prev)) continue;
    const now = findStone(state.stones, prev.id);
    const movedOut = !now || !now.alive || !isFreeGuard(now);
    if (movedOut) restored.push(prev);
  }
  return { active: true, violation: restored.length > 0, restored };
}

export function scoreEnd(stones) {
  const measured = measureButtonDistances(stones);
  const inHouse = [];
  for (let i = 0; i < measured.length; i++) if (measured[i].inHouse) inHouse.push(measured[i]);
  if (!inHouse.length) {
    return { team: null, points: 0, measured, blank: true };
  }
  const team = inHouse[0].team;
  let points = 0;
  for (let i = 0; i < inHouse.length; i++) {
    if (inHouse[i].team !== team) break;
    points += 1;
  }
  return { team, points, measured, blank: false };
}

export function advanceEndAndHammer(state, result) {
  while (state.endScores.length < state.end) {
    state.endScores.push(null);
  }
  const row = { hong: 0, bach: 0, blank: !result || result.blank || !result.team, hammer: state.hammer };
  if (!row.blank) row[result.team] = result.points;
  state.endScores[state.end - 1] = row;
  if (!row.blank) state.hammer = otherTeam(result.team);
  state.totals = totalsOf(state.endScores);
  state.end += 1;
  state.stones = [];
  state.lanes = ageLacquerLanes(state.lanes || []);
  state.stonesThrown = 0;
  state.trails = [];
  state.activeTrail = null;
  state.particles = [];
  state.impacts = [];
  state.delivery = null;
  state.thrower = otherTeam(state.hammer);
  state.phase = 'aim';
  state.summary = null;
  state.message = state.hammer === 'hong'
    ? 'Hồng Hạc holds the hammer.'
    : 'Bạch Ngọc holds the hammer.';
}

export function totalsOf(endScores) {
  const totals = { hong: 0, bach: 0 };
  for (let i = 0; i < endScores.length; i++) {
    const row = endScores[i];
    if (!row) continue;
    totals.hong += row.hong || 0;
    totals.bach += row.bach || 0;
  }
  return totals;
}

function findStone(stones, id) {
  for (let i = 0; i < stones.length; i++) if (stones[i].id === id) return stones[i];
  return null;
}

export function snapshotStones(stones) {
  const copy = [];
  for (let i = 0; i < stones.length; i++) {
    const s = stones[i];
    copy.push({
      id: s.id,
      team: s.team,
      x: s.x,
      y: s.y,
      alive: s.alive,
      r: s.r,
    });
  }
  return copy;
}
