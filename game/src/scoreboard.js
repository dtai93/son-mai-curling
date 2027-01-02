/** Line score, hammer, and rocks still to throw. */

import { PALETTE, SHEET, otherTeam } from './config.js';
import { SANS, text } from './theme.js';
import { createClubScoreboard } from './ui/club-scoreboard.js';

const clubScoreboard = createClubScoreboard({ PALETTE, SHEET, otherTeam, SANS, text });

export const {
  boardRows,
  shownHammer,
  remainingRocks,
  drawHammerIcon,
  paintLineScore,
} = clubScoreboard;
