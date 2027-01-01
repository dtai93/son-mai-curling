/** End scoring: skins award/carry, lacquer-lane aging, cup bracket, match reward, next-end/cup-match flow. */

import { cloneLanes, ensureV61State, freshMatch, humanTurn, modeMessage, playSafe, refreshTactics, startTrial } from './state-init.js';
import { playGongChime } from './audio.js';
import { SHEET, TEAMS } from './config.js';
import { hallById } from './data-skips.js';
import { collectFeats } from './finish-delivery-scoring.js';
import { selectAiPersonality } from './khoi-ai-reads-your-habits.js';
import { ageLacquerLanes } from './lacquer-lanes-remember-every-path.js';
import { awardMatchReward, ensureShop } from './li-xi-shop-cosmetics.js';
import { hotseatTurnPrompt, hotseatWinnerMessage, isHotseat } from './local-two-player-hotseat.js';
import { setActiveHall } from './physics-sim.js';
import { advanceEndAndHammer, scoreEnd } from './rules.js';
import { awardSkinForEnd, isSkinsMode, skinsEndMessage, skinsMatchOver, skinsWinner } from './skins-mode-carryover.js';
import { advanceTournamentBracket, celebrationFrame, cupHallId, cupSkipId, playDrumHit, recordMatchResult } from './tet-cup.js';

export function requestNext(state) {
  if (!state || state.frozen) return state;
  ensureV61State(state);
  if (state.phase === 'summary') return closeEnd(state);
  if (state.phase === 'over') {
    if (state.gameMode === 'trial') return startTrial(state, (state.trialIndex || 0) + 1);
    if (state.mode === 'cup' && state.cupPending && state.cup) return beginCupMatch(state);
    const next = freshMatch(state, state.gameMode || 'quick');
    next.phase = 'aim';
    next.message = modeMessage(next);
    refreshTactics(next);
    return next;
  }
  return state;
}

export function closeEnd(state) {
  const result = state.summary || scoreEnd(state.stones);
  const played = state.end;
  const hong = state.totals.hong + (result.team === 'hong' && !result.blank ? result.points : 0);
  const bach = state.totals.bach + (result.team === 'bach' && !result.blank ? result.points : 0);
  const tied = hong === bach;
  // F7 skins: award/carry this end's skin against the hammer that
  // held last stone, before advanceEndAndHammer moves the hammer.
  const skinRow = isSkinsMode(state)
    ? awardSkinForEnd(state, result, state.hammer, played) : null;
  const mustEnd = skinRow
    ? skinsMatchOver(state, played)
    : (played >= SHEET.ends && !tied) || played >= 11;
  // Living Lacquer Memory: lanes age one end (strength x0.68, 5-end life)
  // instead of being wiped. Clone first so advanceEndAndHammer's own aging
  // of the live array cannot double-age the lanes we keep.
  const keptLanes = cloneLanes(state.lanes);
  if (state.resurfacedThisEnd && result.team === state.human && !result.blank) {
    state.stats.resurfaceFlips = (state.stats.resurfaceFlips || 0) + 1;
  }
  state.resurfacedThisEnd = false;
  state.stats.knotRidesThisEnd = 0;
  if (!mustEnd) {
    const hammerBefore = state.hammer;
    advanceEndAndHammer(state, result);
    if (state.hammer !== hammerBefore) playSafe(() => playDrumHit(1));
    state.lanes = ageLacquerLanes(keptLanes);
    state.shotClock = 90;
    setActiveHall(state.hall, state.end, state.stonesThrown || 0);
    refreshTactics(state);
    if (!humanTurn(state)) {
      state.aiTimer = 0.35;
      state.message = `${selectAiPersonality(state.personality).name} is reading the ice.`;
      if (skinRow) state.message += ` ${skinsEndMessage(skinRow)}`;
    } else if (isHotseat(state)) {
      state.message = `${hotseatTurnPrompt(state)} End ${state.end} objective: ${state.endObjective.text}.`;
    } else {
      state.message += ` End ${state.end} objective: ${state.endObjective.text}.`;
      if (skinRow) state.message += ` ${skinsEndMessage(skinRow)}`;
    }
    collectFeats(state);
    return state;
  }
  const keptStonesThrown = state.stonesThrown;
  const keptStones = state.stones.map((stone) => ({ ...stone }));
  const keptTrails = state.trails;
  const keptImpacts = state.impacts;
  const keptParticles = state.particles;
  const hammerBeforeFinal = state.hammer;
  advanceEndAndHammer(state, result);
  if (state.hammer !== hammerBeforeFinal) playSafe(() => playDrumHit(1));
  state.lanes = ageLacquerLanes(keptLanes);
  state.stones = keptStones;
  state.stonesThrown = keptStonesThrown;
  state.trails = keptTrails;
  state.impacts = keptImpacts;
  state.particles = keptParticles;
  state.phase = 'over';
  state.end = played;
  state.summary = result;
  state.measure = true;
  state.delivery = null;
  const winner = skinRow
    ? skinsWinner(state, state.totals)
    : state.totals.hong === state.totals.bach ? null : state.totals.hong > state.totals.bach ? 'hong' : 'bach';
  state.message = skinRow
    ? winner
      ? `${TEAMS[winner].name} wins the skins match ${state.skins.hong}–${state.skins.bach} skins (points ${state.totals.hong}–${state.totals.bach}).`
      : `Skins level ${state.skins.hong}–${state.skins.bach}, points level too.`
    : isHotseat(state)
      ? hotseatWinnerMessage(winner, state.totals)
      : winner ? `${TEAMS[winner].name} wins the match.` : 'The match is level.';
  if (skinRow) state.message += ` ${skinsEndMessage(skinRow)}`;
  // FIX2 F6: match reward in lì xì (before the cup bracket advances,
  // so the stage bonus prices the stage just played).
  {
    const reward = awardMatchReward(state, skinRow
      ? { winner, hong: state.skins.hong, bach: state.skins.bach }
      : { winner, hong: state.totals.hong, bach: state.totals.bach });
    if (reward) {
      state.message += ` Lì xì +${reward.total} (${reward.label}), balance ${ensureShop(state).balance}. Press S for the shop.`;
    }
    state.shopOpen = true; // progression panel at match end
  }
  if (state.mode === 'cup' && state.cup && !state.cupRecorded) {
    recordMatchResult(state.cup, { winner, hong: state.totals.hong, bach: state.totals.bach });
    state.cupPending = advanceTournamentBracket(state.cup);
    state.cupRecorded = true;
    if (state.cup.champion) {
      state.message += state.cup.champion === 'hong'
        ? ` Hồng Hạc wins the TẾT CUP 2027! Lì xì unlocks ${state.cup.unlocks.length}/9.`
        : ' The Tết Cup stays with the ladder.';
      if (state.cup.champion === 'hong') {
        state.celebration = celebrationFrame(state.seed, 26, 1280, 800);
        state.tetBanner = 'TẾT CUP 2027 · HỘI AN FINAL · LÌ XÌ UNLOCKED';
        playSafe(() => playDrumHit(1.4));
      }
    } else if (state.cupPending) {
      state.message += ` Lì xì unlocks ${state.cup.unlocks.length}/9.`;
    }
  }
  playSafe(() => playGongChime(winner && winner === state.human ? 'win' : winner ? 'loss' : 'tie'));
  collectFeats(state);
  return state;
}

export function beginCupMatch(state) {
  const cup = state.cup;
  const next = freshMatch(state, 'cup');
  next.cup = cup;
  next.tetCup = cup;
  next.personality = cupSkipId(cup);
  next.hallId = cupHallId(cup);
  next.hall = hallById(next.hallId);
  next.cupPending = false;
  next.cupRecorded = false;
  next.phase = 'aim';
  const skip = selectAiPersonality(next.personality);
  const round = cup.roundNames[Math.min(cup.roundNames.length - 1, cup.match)];
  next.message = `${round} · ${skip.name} · ${next.hall.name}`;
  setActiveHall(next.hall, next.end, next.stonesThrown || 0);
  refreshTactics(next);
  return next;
}

