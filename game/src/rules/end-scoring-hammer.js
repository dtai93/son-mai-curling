/** End scoring and the hammer: who scores, how many, who holds last stone.
 * The team that scores gives the hammer away. A blank end keeps it.
 * A steal (the team without the hammer scores) therefore leaves it
 * with the team that already held it. That team throws the last stone.
 */
const SHEET = {
  hogX: 29.62,
  teeX: 36.02,
  houseR: 1.829,
  fgzRocks: 5,
};

export function nextHammer(hammer, result) {
  if (!result || result.blank || !result.team) return hammer;
  return result.team === 'hong' ? 'bach' : 'hong';
}

/** Walk completed ends. Each returned row records who held the hammer
 * DURING that end. The returned `hammer` is who holds it next.
 * `opening` is the hammer in end 1. Only one team can score an end.
 */
export function applyHammerHistory(opening, rows) {
  let hammer = opening === 'hong' ? 'hong' : 'bach';
  const played = [];
  const list = rows || [];
  for (let i = 0; i < list.length; i++) {
    const row = list[i] || {};
    const during = hammer;
    const hong = row.hong || 0;
    const bach = row.bach || 0;
    const blank = !!row.blank || (hong === 0 && bach === 0);
    const team = blank ? null : (hong > 0 ? 'hong' : 'bach');
    const points = team ? (team === 'hong' ? hong : bach) : 0;
    played.push({ hong, bach, blank, hammer: during });
    hammer = nextHammer(during, { team, points, blank });
  }
  return { rows: played, hammer };
}

export function formatHammerEv(value) {
  if (!Number.isFinite(value)) return '';
  const rounded = Math.round(value * 10) / 10;
  if (rounded < 0) return `· steal risk ${Math.abs(rounded).toFixed(1)}`;
  const sign = rounded > 0 ? '+' : '';
  return `${sign}${rounded.toFixed(1)} pts`;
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

export function isFreeGuard(stone) {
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
