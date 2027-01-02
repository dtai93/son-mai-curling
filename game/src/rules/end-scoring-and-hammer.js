/** End scoring and the hammer: who scores, how many, who holds last stone.
 * Moved verbatim from rules.js (FIX5), renamed in FIX9 Part C; the local
 * SHEET values and otherTeam mirror config.js exactly. The Free Guard
 * Zone checks live in free-guard-zone.js and are re-exported here.
 * Lacquer-lane aging stays in lacquer-lanes-remember-every-path.js and is
 * installed by rules.js through bindAgeLacquerLanes at load, so
 * advanceEndAndHammer ages lanes exactly as before.
 * The team that scores gives the hammer away. A blank end keeps it.
 */

export { FGZ_ROCKS, evaluateFreeGuardZone, isFreeGuard } from './free-guard-zone.js';

const SHEET = {
  hogX: 29.62,
  teeX: 36.02,
  houseR: 1.829,
  fgzRocks: 5,
};

function otherTeam(team) {
  return team === 'hong' ? 'bach' : 'hong';
}

let ageLanes = (lanes) => lanes || [];

/** rules.js installs ageLacquerLanes before any end advances. */
export function bindAgeLacquerLanes(fn) {
  if (typeof fn === 'function') ageLanes = fn;
}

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
  state.lanes = ageLanes(state.lanes || []);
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
