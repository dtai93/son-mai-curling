/** F2 SKIP ABILITY CARDS: one once-per-match ability per skip, real physics.
 *
 * Each of the 8 skips owns one ability that can be armed for exactly one
 * throw per match. The card state lives outside the stones:
 *
 *   const abilities = createAbilityState(playerSkipId, rivalSkipId);
 *   armAbility(abilities, 'hong');            // player taps the card
 *   const ability = consumeArmedAbility(abilities, 'hong'); // at release
 *   stone.ability = abilityStoneFlags(ability);             // on the rock
 *
 * Team keys are the game's real team ids: 'hong' (Hồng Hạc, the human by
 * default, state.human) and 'bach' (Bạch Ngọc, the rival skip in
 * state.personality). createAbilityState(player, rival) therefore puts the
 * player on 'hong' and the rival on 'bach'; pass { playerTeam: 'bach' }
 * for hot-seat / swapped sides.
 *
 * Effects are not cosmetic. Error scales shrink the execution error of the
 * armed throw (applyAbilityError / abilityThrowMods; the AI path in
 * khoi-ai-reads-your-habits.js already applies them to its delivery noise),
 * and the stone flags are honoured by the real integrator:
 *   curlScale      physics-sim stepStoneMotion scales lateral curl
 *   settleDrag     physics-sim: extra drag as the rock dies, so a weight
 *                  error overshoots ~30% less in the settle phase
 *   laneReadTwice  physics-sim doubles the lacquer-lane/knot bias deviation
 *   freezeGap      collisions: rock stops dead that many metres (surface
 *                  gap) short of the stone it was about to touch
 *   pineGuard      collisions: a resting guard cannot be moved by a tap
 *                  (closing speed <= PINE_TAP_MAX_REL); a peel still moves it
 *   momentumScale  collisions: first contact transfers that much momentum
 *   carryThrough   collisions: after first contact the striker keeps that
 *                  fraction of its pre-hit velocity (the double window)
 *   tickReach      collisions: first glancing contact connects that many
 *                  metres early (the precise tick window)
 * One-shot contact flags (momentumScale / carryThrough / tickReach /
 * freezeGap) are spent on first use; curlScale / settleDrag / pineGuard /
 * laneReadTwice ride the stone for the whole throw (pineGuard for as long
 * as the guard sits there). Everything is deterministic: no Math.random.
 */

import { skipById } from './data-skips.js';

/** Smoke Freeze surface gap, metres: stops dead 10 cm short of contact. */
export const FREEZE_GAP_M = 0.10;
/** Smoke Freeze only bites at draw/freeze weight, never on a peel. */
export const FREEZE_MAX_SPEED = 1.6;
/** Pine Guard tap threshold: closing speed (m/s) at or below which a
 * resting pine guard is immovable. Above it (hack/peel weight) it moves. */
export const PINE_TAP_MAX_REL = 0.6;

function jacketOf(skipId, fallback) {
  const skip = skipById(skipId);
  return (skip && skip.jacket) || fallback;
}

function defineAbility(skipId, name, icon, short, kinds, flags) {
  const weightErrorScale = flags.weightErrorScale != null ? flags.weightErrorScale : 1;
  const aimErrorScale = flags.aimErrorScale != null ? flags.aimErrorScale : 1;
  return Object.freeze({
    skipId,
    id: skipId,
    name,
    icon,
    color: jacketOf(skipId, '#C9A227'),
    short,
    kinds: Object.freeze(kinds.slice()),
    weightErrorScale,
    aimErrorScale,
    flags: Object.freeze({ ...flags }),
  });
}

/** skipId -> ability card. `kinds` are the shot kinds the card is for
 * (used by the AI to pick its moment; the human may arm it any throw). */
export const SKIP_ABILITIES = Object.freeze({
  mai: defineAbility('mai', 'Lotus Draw', '🪷', '-30% weight error, one throw',
    ['draw', 'freeze', 'corner'],
    { weightErrorScale: 0.7, settleDrag: 0.8 }),
  khoi: defineAbility('khoi', 'Smoke Freeze', '🌫', 'Stops dead 10 cm short of contact',
    ['freeze', 'draw'],
    { freezeGap: FREEZE_GAP_M }),
  lan: defineAbility('lan', 'Jade Raise', '◆', '+20% momentum transfer on contact',
    ['raise', 'takeout', 'hack', 'double'],
    { momentumScale: 1.2 }),
  binh: defineAbility('binh', 'River Takeout', '〰', 'Straighter line: 70% less curl',
    ['takeout', 'hack', 'peel', 'double'],
    { curlScale: 0.3 }),
  tung: defineAbility('tung', 'Pine Guard', '🌲', 'This guard cannot be moved by a tap',
    ['guard'],
    { pineGuard: true }),
  ngoc: defineAbility('ngoc', 'Pearl Tick', '●', 'Precise tick: -75% aim error, wider tick window',
    ['tick', 'takeout', 'hack'],
    { aimErrorScale: 0.25, tickReach: 0.035 }),
  hung: defineAbility('hung', 'Drum Double', '🥁', 'Wider double window: carries through first contact',
    ['double', 'takeout', 'peel'],
    { carryThrough: 0.25 }),
  son: defineAbility('son', 'Lacquer Corner', '◈', 'Reads the lacquer lane twice: lane bias doubled',
    ['corner', 'draw', 'freeze'],
    { laneReadTwice: true }),
});

/** Ability card for a skip id (or an object carrying one), else null. */
export function abilityForSkip(skipId) {
  const id = skipId && typeof skipId === 'object' ? skipId.id || skipId.skipId : skipId;
  if (typeof id !== 'string') return null;
  return SKIP_ABILITIES[id.toLowerCase()] || null;
}

function slotFor(skipId) {
  const ability = abilityForSkip(skipId);
  return {
    skipId: ability ? ability.skipId : (typeof skipId === 'string' ? skipId : null),
    used: false,
    armed: false,
  };
}

/**
 * Fresh once-per-match card state for both teams.
 * Default sides match the game: player = 'hong', rival = 'bach'.
 * opts.playerTeam ('hong'|'bach') swaps the sides.
 * Returns { hong: {skipId, used, armed}, bach: {skipId, used, armed} }.
 */
export function createAbilityState(playerSkipId, rivalSkipId, opts) {
  const playerTeam = opts && opts.playerTeam === 'bach' ? 'bach' : 'hong';
  const rivalTeam = playerTeam === 'hong' ? 'bach' : 'hong';
  const state = { hong: null, bach: null };
  state[playerTeam] = slotFor(playerSkipId);
  state[rivalTeam] = slotFor(rivalSkipId);
  return state;
}

function slotOf(abilities, team) {
  if (!abilities || (team !== 'hong' && team !== 'bach')) return null;
  const slot = abilities[team];
  return slot && typeof slot === 'object' ? slot : null;
}

/** Arm a team's card for its next throw. False if unknown/used/armed. */
export function armAbility(abilities, team) {
  const slot = slotOf(abilities, team);
  if (!slot || slot.used || slot.armed) return false;
  if (!abilityForSkip(slot.skipId)) return false;
  slot.armed = true;
  return true;
}

/** Un-arm without spending the card (player taps the card again). */
export function disarmAbility(abilities, team) {
  const slot = slotOf(abilities, team);
  if (!slot || !slot.armed) return false;
  slot.armed = false;
  return true;
}

/** The armed, unspent ability card for a team, else null. */
export function activeAbility(abilities, team) {
  const slot = slotOf(abilities, team);
  if (!slot || slot.used || !slot.armed) return null;
  return abilityForSkip(slot.skipId);
}

/**
 * Spend the armed card at release: marks it used and returns the ability
 * card, or null when nothing was armed (the common case). Call exactly
 * once per delivery, when the stone is created.
 */
export function consumeArmedAbility(abilities, team) {
  const slot = slotOf(abilities, team);
  if (!slot || slot.used || !slot.armed) return null;
  const ability = abilityForSkip(slot.skipId);
  if (!ability) return null;
  slot.armed = false;
  slot.used = true;
  return ability;
}

/** True while a team's card is still available (not used). */
export function abilityAvailable(abilities, team) {
  const slot = slotOf(abilities, team);
  return !!slot && !slot.used && !!abilityForSkip(slot.skipId);
}

/**
 * Fresh stone-flag object for an ability (card, skip id, or null):
 * { ...flags, id, skipId, name, icon, color }. Put it on the delivered
 * stone as stone.ability; physics/collisions read the flags and spend
 * the one-shot ones in place, so never share one object between stones.
 */
export function abilityStoneFlags(ability) {
  const card = ability && typeof ability === 'object' && ability.flags
    ? ability
    : abilityForSkip(ability);
  if (!card) return null;
  return {
    ...card.flags,
    id: card.skipId,
    skipId: card.skipId,
    name: card.name,
    icon: card.icon,
    color: card.color,
  };
}

/**
 * Scale a throw's execution errors by the ability:
 * applyAbilityError(card, { weightError, aimError })
 *   -> { weightError, aimError, weightErrorScale, aimErrorScale }
 * Missing/non-finite errors pass through as 0. No ability = identity.
 */
export function applyAbilityError(ability, errors) {
  const card = ability && typeof ability === 'object' && ability.flags
    ? ability
    : abilityForSkip(ability);
  const weightErrorScale = card ? card.weightErrorScale : 1;
  const aimErrorScale = card ? card.aimErrorScale : 1;
  const src = errors || {};
  const weightError = Number.isFinite(src.weightError) ? src.weightError : 0;
  const aimError = Number.isFinite(src.aimError) ? src.aimError : 0;
  return {
    weightError: weightError * weightErrorScale,
    aimError: aimError * aimErrorScale,
    weightErrorScale,
    aimErrorScale,
  };
}

/**
 * Merge an ability into a throw-mod object for the delivery code:
 * abilityThrowMods(card, { weight, aimY, weightError, aimError }) returns
 * a copy with errors scaled (when present), the scales attached, and
 * stoneFlags ready for stone.ability. Intended weight/aim are untouched:
 * the card shrinks the error around the call, it does not move the call.
 */
export function abilityThrowMods(ability, mods) {
  const card = ability && typeof ability === 'object' && ability.flags
    ? ability
    : abilityForSkip(ability);
  const out = { ...(mods || {}) };
  const scaled = applyAbilityError(card, out);
  if (Number.isFinite(out.weightError)) out.weightError = scaled.weightError;
  if (Number.isFinite(out.aimError)) out.aimError = scaled.aimError;
  out.weightErrorScale = scaled.weightErrorScale;
  out.aimErrorScale = scaled.aimErrorScale;
  out.ability = card
    ? { skipId: card.skipId, name: card.name, icon: card.icon, color: card.color }
    : null;
  out.stoneFlags = abilityStoneFlags(card);
  return out;
}

/** Does this card fit a shot kind ('draw', 'guard', 'double', ...)? */
export function abilityFitsShot(ability, kind) {
  const card = ability && typeof ability === 'object' && ability.flags
    ? ability
    : abilityForSkip(ability);
  if (!card || !kind) return false;
  return card.kinds.indexOf(kind) >= 0;
}

/**
 * Lacquer Corner: read the lane twice. Doubles a lane/knot bias deviation
 * from neutral (drag 0.88 -> 0.76, curl 1.15 -> 1.30; knot drag 0.78 ->
 * 0.56, curl 1.22 -> 1.44), clamped so the rock stays physical. Marks
 * laneDoubled so physics never doubles the same bias twice. Null-safe.
 */
export function doubleLaneBias(bias) {
  if (!bias || bias.laneDoubled) return bias || null;
  const drag = Number.isFinite(bias.drag) ? bias.drag : 1;
  const curl = Number.isFinite(bias.curl) ? bias.curl : 1;
  return {
    ...bias,
    drag: Math.max(0.45, Math.min(1.6, 1 + 2 * (drag - 1))),
    curl: Math.max(0.4, Math.min(1.9, 1 + 2 * (curl - 1))),
    laneDoubled: true,
  };
}
