/** The Lacquer Cup: an 8-skip championship ladder across 4 lacquer halls. */

import { HALLS, RIVAL_SKIPS, hallById, skipById } from './data-skips.js';

export function createLacquerCup(seed) {
  const order = ['binh', 'lan', 'ngoc', 'tung', 'hung', 'khoi', 'son', 'mai'];
  const hallOrder = ['cuu-long', 'cuu-long', 'da-lat', 'da-lat', 'ha-noi', 'ha-noi', 'hue', 'hue'];
  const roundNames = ['Opening', 'Ladder Two', 'Pine Sheet', 'Ladder Four', 'Red Pavilion', 'Semi-Final', 'Imperial Semi', 'Imperial Final'];
  return {
    name: 'Lacquer Cup',
    seed: (seed || 0) >>> 0,
    match: 0,
    skips: order.slice(),
    halls: hallOrder.slice(),
    roundNames,
    ladder: order.map((skip, i) => ({ skip, hall: hallOrder[i], round: roundNames[i] })),
    results: [],
    champion: null,
    complete: false,
  };
}

export function recordMatchResult(cup, result) {
  const rung = cup.ladder && cup.ladder[cup.match];
  const entry = {
    match: cup.match,
    skip: cup.skips[cup.match],
    hall: (rung && rung.hall) || (cup.halls && cup.halls[cup.match]) || HALLS[0].id,
    round: cup.roundNames[cup.match],
    winner: result.winner,
    hong: result.hong,
    bach: result.bach,
  };
  cup.results.push(entry);
  if (cup.match >= cup.skips.length - 1) {
    cup.complete = true;
    cup.champion = result.winner;
  }
  return entry;
}

export function advanceTournamentBracket(cup) {
  cup.match += 1;
  if (cup.match >= cup.skips.length) cup.complete = true;
  return cup.match < cup.skips.length;
}

export function cupSkipId(cup) {
  if (!cup || !cup.skips || !cup.skips.length) return 'vang';
  const i = Math.max(0, Math.min(cup.skips.length - 1, cup.match));
  return cup.skips[i];
}

export function cupHallId(cup) {
  if (!cup || !cup.halls || !cup.halls.length) return HALLS[0].id;
  const i = Math.max(0, Math.min(cup.halls.length - 1, cup.match));
  return cup.halls[i];
}

export function cupOpponent(cup) {
  return skipById(cupSkipId(cup));
}

export function cupHall(cup) {
  return hallById(cupHallId(cup));
}

export function cupWins(cup, team) {
  let n = 0;
  for (let i = 0; i < cup.results.length; i++) if (cup.results[i].winner === team) n += 1;
  return n;
}

export { HALLS, RIVAL_SKIPS };
