/** 18 Lacquer Feats: medals earned from real match, trial, cup and lane state. */

import { findLacquerKnots, laneOwnership } from './lacquer-lanes-remember-every-path.js';

export function checkFeats(state) {
  if (!state) return [];
  const earned = [];
  for (let i = 0; i < FEATS.length; i++) {
    let ok = false;
    try { ok = !!FEATS[i].test(state); } catch (err) { ok = false; }
    if (ok) earned.push(FEATS[i].id);
  }
  return earned;
}

export const FEATS = [
  { id: 'knot-rider', name: 'Knot Rider', desc: 'Ride a Gold-Jade Knot into the house', test: (s) => stat(s, 'knotRides') >= 1 },
  { id: 'clean-double', name: 'Clean Double', desc: 'Remove 2 rival stones with one stone', test: (s) => stat(s, 'doubles') >= 1 },
  { id: 'steal-two', name: 'Steal Two', desc: 'Steal 2 points without the hammer', test: (s) => stat(s, 'stealTwo') >= 1 || endRows(s).some((r) => r.hong >= 2 && r.hammer === 'bach') },
  { id: 'freeze-15cm', name: 'Freeze Frame', desc: 'Freeze within 15 cm of the shot rock', test: (s) => stat(s, 'bestFreezeCm', 999) <= 15 },
  { id: 'resurface-flip', name: 'Resurface Flip', desc: 'Resurface the ice and win the end', test: (s) => stat(s, 'resurfaceFlips') >= 1 },
  { id: 'eight-skip-champ', name: 'Eight-Skip Champion', desc: 'Beat all 8 rival skips in the Lacquer Cup', test: (s) => !!(s.cup && (s.cup.champion === 'hong' || (s.cup.results || []).filter((r) => r.winner === 'hong').length >= 8)) },
  { id: 'thirty-six-stars', name: 'Thirty-Six Stars', desc: 'Earn all 36 Tactical Trial stars', test: (s) => trialStars(s) >= 36 },
  { id: 'button-kisser', name: 'Button Kisser', desc: 'Stop within 10 cm of the button', test: (s) => stat(s, 'bestDrawCm', 999) <= 10 },
  { id: 'guard-wall', name: 'Guard Wall', desc: 'Hold 3 guards in front of the house at once', test: (s) => stat(s, 'maxGuards') >= 3 },
  { id: 'peel-master', name: 'Peel Master', desc: 'Peel 4 guards in one match', test: (s) => stat(s, 'peels') >= 4 },
  { id: 'come-around-king', name: 'Come-Around King', desc: 'Come around a guard to lie shot rock', test: (s) => stat(s, 'comeArounds') >= 1 },
  { id: 'blank-artist', name: 'Blank Artist', desc: 'Blank an end to keep the hammer', test: (s) => endRows(s).some((r) => r.blank) },
  { id: 'hammer-three', name: 'Hammer Three', desc: 'Score 3 or more with the hammer', test: (s) => endRows(s).some((r) => r.hong >= 3 && r.hammer === 'hong') },
  { id: 'sweep-marathon', name: 'Sweep Marathon', desc: 'Sweep 30 seconds in one match', test: (s) => (s.sweepClock || 0) >= 30 || stat(s, 'sweepSeconds') >= 30 },
  { id: 'lane-weaver', name: 'Lane Weaver', desc: 'Braid a Gold-Jade Knot on the sheet', test: (s) => findLacquerKnots(s.lanes || []).length >= 1 || stat(s, 'knotsMade') >= 1 },
  { id: 'five-end-memory', name: 'Five-End Memory', desc: 'Keep lacquer lanes alive into their 5th end', test: (s) => laneOwnership(s.lanes || []).depth >= 5 },
  { id: 'hall-tour', name: 'Hall Tour', desc: 'Win a cup match in all 4 lacquer halls', test: (s) => !!(s.cup && new Set((s.cup.results || []).filter((r) => r.winner === 'hong').map((r) => r.hall)).size >= 4) },
  { id: 'trial-master', name: 'Trial Master', desc: 'Earn 24 Tactical Trial stars', test: (s) => trialStars(s) >= 24 },
];

function stat(state, key, fallback) {
  const v = state.stats && state.stats[key];
  return typeof v === 'number' ? v : (fallback || 0);
}
function endRows(state) { return (state.endScores || []).filter(Boolean); }
function trialStars(state) {
  if (typeof state.trialStarsTotal === 'number') return state.trialStarsTotal;
  const t = state.trialStars;
  if (Array.isArray(t)) return t.reduce((a, b) => a + (b || 0), 0);
  if (t && typeof t === 'object') return Object.values(t).reduce((a, b) => a + (b || 0), 0);
  return 0;
}
