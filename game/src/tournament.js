/** The Lacquer Cup: three matches, three skips, one hall. */

import { SKIPS } from './config.js';

export function createLacquerCup(seed) {
  return {
    name: 'Lacquer Cup',
    seed: seed >>> 0,
    match: 0,
    skips: [SKIPS[0].id, SKIPS[1].id, SKIPS[2].id],
    roundNames: ['Opening', 'Semi-Final', 'Final'],
    results: [],
  };
}

export function recordMatchResult(cup, result) {
  cup.results.push({
    match: cup.match,
    skip: cup.skips[cup.match],
    round: cup.roundNames[cup.match],
    winner: result.winner,
    hong: result.hong,
    bach: result.bach,
  });
  return cup.results[cup.results.length - 1];
}

export function advanceTournamentBracket(cup) {
  cup.match += 1;
  return cup.match < cup.skips.length;
}

export function cupSkipId(cup) {
  if (!cup) return 'vang';
  const i = Math.max(0, Math.min(cup.skips.length - 1, cup.match));
  return cup.skips[i];
}

export function cupWins(cup, team) {
  let n = 0;
  for (let i = 0; i < cup.results.length; i++) if (cup.results[i].winner === team) n += 1;
  return n;
}
