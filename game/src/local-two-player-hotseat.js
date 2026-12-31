/** Local two-player hotseat (FIX2 F7): two humans share one mouse,
 * Hồng Hạc is Player 1 and Bạch Ngọc is Player 2. Both sides aim,
 * throw and sweep by hand; the AI never plans, throws or sweeps in
 * this mode, and the daily challenge counts both players' shots.
 * Every turn change names the player to throw (pass-the-mouse prompt
 * in the message, P1/P2 prompt in the hint bar). Shown in the cup
 * mode strip as 2P. */

import { TEAMS } from './config.js';

export const HOTSEAT_MODE_ID = 'hotseat';
export const HOTSEAT_LABEL = '2P';
export const HOTSEAT_PLAYERS = Object.freeze([
  Object.freeze({ team: 'hong', player: 'P1', name: 'Player 1', teamName: TEAMS.hong.name }),
  Object.freeze({ team: 'bach', player: 'P2', name: 'Player 2', teamName: TEAMS.bach.name }),
]);

export function isHotseat(state) {
  return !!state && (state.gameMode === HOTSEAT_MODE_ID || state.mode === 'local');
}

export function hotseatPlayerFor(team) {
  return HOTSEAT_PLAYERS.find((entry) => entry.team === team) || HOTSEAT_PLAYERS[0];
}

/** Attach the hotseat ledger (turn counts per player); idempotent. */
export function ensureHotseat(state) {
  if (!state) return null;
  if (!isHotseat(state)) return state.hotseat || null;
  if (!state.hotseat || typeof state.hotseat !== 'object') {
    state.hotseat = {
      players: HOTSEAT_PLAYERS.map((entry) => ({ ...entry })),
      turns: { hong: 0, bach: 0 },
      lastThrower: null,
    };
  }
  const hotseat = state.hotseat;
  if (!hotseat.turns || typeof hotseat.turns !== 'object') {
    hotseat.turns = { hong: 0, bach: 0 };
  }
  for (const team of ['hong', 'bach']) {
    if (!Number.isFinite(hotseat.turns[team]) || hotseat.turns[team] < 0) {
      hotseat.turns[team] = 0;
    }
  }
  if (!Array.isArray(hotseat.players) || hotseat.players.length !== 2) {
    hotseat.players = HOTSEAT_PLAYERS.map((entry) => ({ ...entry }));
  }
  return hotseat;
}

/**
 * Whose hands are on the mouse: in hotseat (and trials) every throw
 * is human; otherwise only the human team's turns are.
 */
export function isHumanTurn(state) {
  if (!state) return false;
  if (isHotseat(state) || state.gameMode === 'trial') return true;
  return state.thrower === state.human;
}

/** The AI plans and throws only outside hotseat and trials. */
export function aiEnabled(state) {
  if (!state || isHotseat(state) || state.gameMode === 'trial') return false;
  return state.thrower !== state.human;
}

/** Pass-the-mouse prompt naming the player to throw next. */
export function hotseatTurnPrompt(state) {
  const entry = hotseatPlayerFor(state && state.thrower);
  return `${entry.player} · ${entry.teamName} to throw — pass the mouse.`;
}

/** Short hint-bar prompt (H text budget: player + team + verb). */
export function hotseatHudPrompt(state) {
  const entry = hotseatPlayerFor(state && state.thrower);
  const verb = state && state.phase === 'slide' ? 'SWEEP' : 'THROW';
  return `${entry.player} ${TEAMS[entry.team].short} ${verb}`;
}

/** Record a human throw by `team`; returns the next player's prompt. */
export function noteHotseatThrow(state, team) {
  const hotseat = ensureHotseat(state);
  if (!hotseat) return null;
  const side = team === 'bach' ? 'bach' : 'hong';
  hotseat.turns[side] += 1;
  hotseat.lastThrower = side;
  return hotseat;
}

/** Mode-menu line when a hotseat match starts. */
export function hotseatModeMessage(state) {
  const first = hotseatPlayerFor(state && state.thrower);
  return `Hotseat 2 players, AI off: P1 ${TEAMS.hong.name} vs P2 ${TEAMS.bach.name}. `
    + `${first.player} ${first.teamName} throws first.`;
}

/** End-of-match line naming the winning player, not just the team. */
export function hotseatWinnerMessage(winner, totals) {
  if (!winner) return 'Hotseat honours shared: the match is level.';
  const entry = hotseatPlayerFor(winner);
  const pts = totals || { hong: 0, bach: 0 };
  return `${entry.player} ${entry.teamName} wins the hotseat match ${pts.hong}–${pts.bach}.`;
}
