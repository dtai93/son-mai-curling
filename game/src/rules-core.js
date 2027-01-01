/** Re-exports end scoring so existing callers keep one import path. */
export {
  shotRock, measureButtonDistances, isFreeGuard, evaluateFreeGuardZone,
  scoreEnd, totalsOf, snapshotStones, nextHammer, formatHammerEv,
} from './rules/end-scoring-hammer.js';
