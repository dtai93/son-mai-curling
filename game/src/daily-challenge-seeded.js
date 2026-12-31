/** Daily seeded challenge (FIX2 F6): one goal per calendar day, picked
 * deterministically from the date seed (same date, same challenge on
 * every machine), tracked from real shot outcomes in finishDelivery,
 * paying a lì xì reward into the shop wallet on completion. Shown as
 * one row inside the cup shop panel (icon + goal + pips + reward). */

import { awardLiXi, ensureShop } from './li-xi-shop-cosmetics.js';

// Goals are all measurable from the graded shot event the match loop
// already computes (removed / bestCm / guard / freezeGapCm / knot).
export const DAILY_TEMPLATES = Object.freeze([
  { id: 'takeouts', icon: '◎', goal: 'Remove 2 rival stones', short: '2 TAKEOUTS',
    target: 2, reward: 100, gain: (e) => Math.min(2, e.removed || 0) },
  { id: 'double', icon: '◎◎', goal: 'Land one clean double', short: '1 DOUBLE',
    target: 1, reward: 120, gain: (e) => ((e.removed || 0) >= 2 ? 1 : 0) },
  { id: 'button', icon: '◉', goal: 'Draw within 50 cm twice', short: '2× ≤50cm',
    target: 2, reward: 100, gain: (e) => (e.bestCm != null && e.bestCm <= 50 && e.lying ? 1 : 0) },
  { id: 'guard', icon: '⛨', goal: 'Set a centre guard', short: 'CENTRE GUARD',
    target: 1, reward: 80, gain: (e) => (e.centreGuard || e.guard ? 1 : 0) },
  { id: 'freeze', icon: '❄', goal: 'Freeze within 20 cm', short: 'FREEZE ≤20cm',
    target: 1, reward: 110, gain: (e) => (e.freezeGapCm != null && e.freezeGapCm <= 20 ? 1 : 0) },
  { id: 'knot', icon: '◆', goal: 'Ride the Gold-Jade Knot', short: 'RIDE THE KNOT',
    target: 1, reward: 110, gain: (e) => (e.rodeKnot ? 1 : 0) },
  { id: 'takeout-one', icon: '◎', goal: 'Remove a rival stone', short: '1 TAKEOUT',
    target: 1, reward: 80, gain: (e) => ((e.removed || 0) >= 1 ? 1 : 0) },
]);

/** FNV-1a hash of the ISO date: the daily seed. */
export function dailySeed(dateStr) {
  let hash = 0x811c9dc5;
  const text = String(dateStr || '');
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function todayISO(now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** The challenge for a date: deterministic template + reward. */
export function dailyChallengeForDate(dateStr) {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || '')) ? dateStr : todayISO();
  const seed = dailySeed(date);
  const template = DAILY_TEMPLATES[seed % DAILY_TEMPLATES.length];
  return {
    date, seed, id: template.id, icon: template.icon,
    goal: template.goal, short: template.short,
    target: template.target, reward: template.reward,
    progress: 0, complete: false, claimed: false,
  };
}

/**
 * Attach today's challenge to the state. Frozen shot scenes pin the
 * date (state.dailyDate or the Tết final date) so captures stay
 * deterministic; live play uses the real calendar day and rolls over
 * when the date changes (progress resets, unclaimed reward expires).
 */
export function ensureDaily(state, dateStr) {
  if (!state) return null;
  const date = dateStr || state.dailyDate
    || (state.shotName || state.frozen ? '2027-01-01' : todayISO());
  if (!state.dailyChallenge || state.dailyChallenge.date !== date) {
    state.dailyChallenge = dailyChallengeForDate(date);
  }
  return state.dailyChallenge;
}

/**
 * Feed one graded shot into the daily goal. Only the human side counts
 * (both sides in hotseat). Returns { gained, completedNow, challenge }.
 */
export function recordDailyShot(state, event = {}) {
  const challenge = ensureDaily(state);
  if (!challenge || challenge.complete) {
    return { gained: 0, completedNow: false, challenge };
  }
  const hotseat = state.gameMode === 'hotseat' || state.mode === 'local';
  if (!hotseat && event.team && event.team !== (state.human || 'hong')) {
    return { gained: 0, completedNow: false, challenge };
  }
  const template = DAILY_TEMPLATES.find((entry) => entry.id === challenge.id);
  const gained = template ? Math.max(0, template.gain(event) || 0) : 0;
  if (!gained) return { gained: 0, completedNow: false, challenge };
  challenge.progress = Math.min(challenge.target, challenge.progress + gained);
  const completedNow = challenge.progress >= challenge.target && !challenge.complete;
  challenge.complete = challenge.progress >= challenge.target;
  return { gained, completedNow, challenge };
}

/** Pay the daily reward into the lì xì wallet, exactly once. */
export function claimDailyReward(state) {
  const challenge = ensureDaily(state);
  ensureShop(state);
  if (!challenge.complete || challenge.claimed) {
    return { ok: false, reason: challenge.claimed ? 'already-claimed' : 'incomplete',
      challenge, balance: state.liXi.balance };
  }
  challenge.claimed = true;
  const balance = awardLiXi(state, challenge.reward, `daily:${challenge.date}`);
  return { ok: true, reward: challenge.reward, challenge, balance };
}
