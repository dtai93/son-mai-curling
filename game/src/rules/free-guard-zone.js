/** Free Guard Zone: for the first five rocks of the end, an opponent
 * guard sitting between the hog line and the tee (outside the house)
 * may not be removed; a takeout that moves one out is a violation and
 * the guard is restored. Extracted from end-scoring-hammer.js in FIX9
 * Part C; numbers unchanged (hog 29.62, tee 36.02, house R 1.829,
 * five-rock rule). Leaf module. */

const SHEET = {
  hogX: 29.62,
  teeX: 36.02,
  houseR: 1.829,
  fgzRocks: 5,
};

export const FGZ_ROCKS = SHEET.fgzRocks;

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


function findStone(stones, id) {
  for (let i = 0; i < stones.length; i++) if (stones[i].id === id) return stones[i];
  return null;
}
