/** Skins mode with carry-over (FIX2 F7): every end is worth one skin.
 * The hammer team must score 2+ to take the skin; the team without
 * hammer takes it with any steal. A blank end, or the hammer team
 * scoring exactly 1, wins nobody the skin: it carries over and the
 * next end is worth one more. Points still count on the scoreboard,
 * but the match is won on skins (points break a skins tie). Eight
 * ends, extra ends while the skins are level or a live carry can
 * still change the winner, capped at eleven. Shown in the cup mode
 * strip as SKINS; live, the score bug digits are skins won and the
 * pill is the skin value at stake this end. */

import { SHEET, TEAMS, otherTeam } from './config.js';

export const SKINS_MODE_ID = 'skins';
export const SKINS_LABEL = 'SKINS';
export const SKINS_MAX_ENDS = 11;

export function isSkinsMode(state) {
  return !!state && state.gameMode === SKINS_MODE_ID;
}

export function createSkinsState() {
  return { hong: 0, bach: 0, carry: 0, history: [], last: null };
}

/** Attach the skins ledger; idempotent, never resets a live match. */
export function ensureSkins(state) {
  if (!state) return null;
  if (!state.skins || typeof state.skins !== 'object') {
    state.skins = createSkinsState();
  }
  const skins = state.skins;
  for (const team of ['hong', 'bach']) {
    if (!Number.isFinite(skins[team]) || skins[team] < 0) skins[team] = 0;
  }
  if (!Number.isFinite(skins.carry) || skins.carry < 0) skins.carry = 0;
  if (!Array.isArray(skins.history)) skins.history = [];
  if (!('last' in skins)) skins.last = null;
  return skins;
}

/** Skins at stake this end: the end's own skin plus every carry. */
export function skinsAtStake(state) {
  return ensureSkins(state).carry + 1;
}

/**
 * Pure skin ruling for one finished end. `result` is scoreEnd's
 * { team, points, blank }; `hammer` held last stone; `carry` is the
 * skins carried into the end. Returns who takes how many, or that
 * the whole stake carries on.
 */
export function skinOutcome(result, hammer, carry) {
  const stake = Math.max(0, carry || 0) + 1;
  const hammerTeam = hammer === 'bach' ? 'bach' : 'hong';
  if (!result || result.blank || !result.team || !(result.points > 0)) {
    return { winner: null, amount: 0, stake, carry: stake, reason: 'blank' };
  }
  if (result.team !== hammerTeam) {
    return { winner: result.team, amount: stake, stake, carry: 0, reason: 'steal' };
  }
  if (result.points >= 2) {
    return { winner: result.team, amount: stake, stake, carry: 0, reason: 'hammer-two' };
  }
  return { winner: null, amount: 0, stake, carry: stake, reason: 'hammer-one' };
}

/**
 * Award (or carry) the skin for a finished end, exactly once per end
 * number, so a summary repaint or a repeated close can never pay the
 * same skin twice. Returns the recorded outcome.
 */
export function awardSkinForEnd(state, result, hammer, end) {
  const skins = ensureSkins(state);
  const endNo = end || state.end || skins.history.length + 1;
  const done = skins.history.find((row) => row.end === endNo);
  if (done) return done;
  const outcome = skinOutcome(result, hammer, skins.carry);
  if (outcome.winner) skins[outcome.winner] += outcome.amount;
  skins.carry = outcome.carry;
  const row = {
    end: endNo,
    hammer: hammer === 'bach' ? 'bach' : 'hong',
    scorer: result && result.team ? result.team : null,
    points: result && result.points ? result.points : 0,
    winner: outcome.winner,
    amount: outcome.amount,
    stake: outcome.stake,
    carry: outcome.carry,
    reason: outcome.reason,
    skins: { hong: skins.hong, bach: skins.bach },
  };
  skins.history.push(row);
  skins.last = row;
  return row;
}

/** Match winner on skins; total points break a skins tie. */
export function skinsWinner(state, totals) {
  const skins = ensureSkins(state);
  if (skins.hong !== skins.bach) return skins.hong > skins.bach ? 'hong' : 'bach';
  const pts = totals || state.totals || { hong: 0, bach: 0 };
  if ((pts.hong || 0) === (pts.bach || 0)) return null;
  return (pts.hong || 0) > (pts.bach || 0) ? 'hong' : 'bach';
}

/**
 * Is the skins match decided after `playedEnds` ends? Regulation is
 * SHEET.ends; play on while the skins are level, or a carried stake
 * can still flip the winner, up to SKINS_MAX_ENDS.
 */
export function skinsMatchOver(state, playedEnds) {
  const skins = ensureSkins(state);
  const played = playedEnds || 0;
  if (played >= SKINS_MAX_ENDS) return true;
  if (played < SHEET.ends) return false;
  const diff = Math.abs(skins.hong - skins.bach);
  if (diff === 0) return false;
  if (skins.carry > 0 && diff <= skins.carry) return false;
  return true;
}

/** Compact score-bug label: skins won and the stake this end. */
export function skinsLabel(state) {
  const skins = ensureSkins(state);
  return `SKINS ${skins.hong}–${skins.bach} · ×${skins.carry + 1}`;
}

/** One-line ruling for the end summary / next-end message. */
export function skinsEndMessage(row) {
  if (!row) return '';
  const stakeWord = row.stake === 1 ? 'skin' : 'skins';
  if (row.winner) {
    const how = row.reason === 'steal' ? 'steals' : 'scores';
    return `${TEAMS[row.winner].name} ${how} and takes ${row.amount} ${stakeWord} `
      + `(skins ${row.skins.hong}–${row.skins.bach}).`;
  }
  const why = row.reason === 'blank'
    ? 'Blank end'
    : `${TEAMS[row.hammer].name} scores 1 with hammer, no skin`;
  return `${why}. ${row.carry} ${row.carry === 1 ? 'skin carries' : 'skins carry'}: `
    + `next end worth ×${row.carry + 1}.`;
}

/** Mode-menu line when a skins match starts. */
export function skinsModeMessage(state) {
  const skins = ensureSkins(state);
  return `Skins match: each end 1 skin, hammer needs 2, a steal takes it, `
    + `blank or hammer-1 carries (now ×${skins.carry + 1}). `
    + `${TEAMS[otherTeam(state.hammer || 'bach')].name} throws first.`;
}
