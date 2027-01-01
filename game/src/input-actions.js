/** Input actions: mode/hall/broom/shop/daily/ability actions plus the keyboard+mouse action map and shortcut keys wired by main.js boot. */

import { clamp, ensureV61State, freshMatch, humanTurn, modeMessage, normalizeGameMode, normalizeSkipId, refreshTactics, setBroomStyle, setHall, startTrial, syncArmedAura } from './state-init.js';
import { playResurfaceScrape, unlockAudio } from './audio.js';
import { nextCameraId } from './broadcast-cameras-3d-follow-aim-house-pip-replay.js';
import { claimDailyReward, ensureDaily } from './daily-challenge-seeded.js';
import { BROOM_STYLES, HALLS, RIVAL_SKIPS, broomById, hallById, skipById } from './data-skips.js';
import { requestNext } from './end-scoring.js';
import { selectAiPersonality } from './khoi-ai-reads-your-habits.js';
import { resurfaceIce } from './lacquer-lanes-remember-every-path.js';
import { iceWearSummary, resetIceWear } from './ice-wear-end-evolution.js';
import { adoptNearestCall } from './landing-forecast-monte-carlo.js';
import { buyOrEquip, ensureShop } from './li-xi-shop-cosmetics.js';
import { deliverStone } from './match-loop.js';
import { setActiveHall } from './physics-sim.js';
import { startShotReplay, stopShotReplay } from './replay.js';
import { abilityForSkip, armAbility, disarmAbility } from './skip-ability-cards-once-per-match.js';
import { syncWeightNeedle } from './weight-meter-guard-draw-takeout-zones.js';

export function switchGameMode(state, name) {
  if (!state || state.frozen) return state;
  ensureV61State(state);
  const gameMode = normalizeGameMode(name);
  if (gameMode === 'trial') return startTrial(state, state.trialIndex || 0);
  const next = freshMatch(state, gameMode);
  next.phase = 'aim';
  next.message = modeMessage(next);
  refreshTactics(next);
  return next;
}

export function resurfaceNow(state) {
  if (!state || state.frozen) return false;
  ensureV61State(state);
  if (state.phase !== 'aim' || !humanTurn(state)) {
    state.message = 'Resurface between shots, on your turn.';
    return false;
  }
  const before = state.resurfacesLeft;
  const done = resurfaceIce(state);
  if (!done || state.resurfacesLeft >= before) {
    state.message = 'No resurface charges left this match.';
    return false;
  }
  resetIceWear(state); // FIX6 PART3: pebble grid back to hall baseline
  state.resurfacedThisEnd = true;
  state.stats.resurfaces = (state.stats.resurfaces || 0) + 1;
  playResurfaceScrape();
  state.message = `Ice resurfaced — lacquer memory wiped, pebble fresh at ${iceWearSummary(state).avgPebbleMm.toFixed(2)} mm. ${state.resurfacesLeft} charge${state.resurfacesLeft === 1 ? '' : 's'} left.`;
  refreshTactics(state);
  return true;
}

export function cycleBroomStyle(state) {
  if (!state || state.frozen) return null;
  ensureV61State(state);
  // FIX2 F6: B cycles broom heads you OWN (shop); unowned heads are
  // bought with lì xì in the shop panel (S), then equip from there.
  const shop = ensureShop(state);
  const owned = BROOM_STYLES.filter((broom) => shop.owned.includes(`broom-${broom.id}`));
  const index = owned.findIndex((broom) => broom.id === state.broomStyleId);
  const broom = owned[(Math.max(0, index) + 1) % owned.length] || BROOM_STYLES[0];
  buyOrEquip(state, `broom-${broom.id}`);
  setBroomStyle(state, broom.id);
  state.message = owned.length > 1
    ? `Broom: ${broom.name} — ${broom.character}.`
    : `Broom: ${broom.name} — ${broom.character}. Win lì xì, press S for more heads.`;
  return broom;
}

/** Shop cell tap: buy/equip, message carries stat + balance. */
export function shopBuyEquip(state, itemId) {
  if (!state || state.frozen) return null;
  ensureV61State(state);
  const result = buyOrEquip(state, itemId);
  if (!result.ok) {
    state.message = result.reason === 'insufficient'
      ? `Need ${result.need} more lì xì for ${result.item.name} (balance ${result.balance}).`
      : 'That item is not in the shop.';
    return result;
  }
  if (result.item.kind === 'broom') setBroomStyle(state, result.item.equipId);
  const broom = result.item.kind === 'broom' ? broomById(result.item.equipId) : null;
  state.message = `${result.bought ? 'Bought' : 'Equipped'} ${result.item.name}`
    + `${broom ? ` — ${broom.character}` : ''}. Lì xì balance ${result.balance}.`;
  return result;
}

export function dailyClaim(state) {
  if (!state || state.frozen) return null;
  ensureV61State(state);
  const daily = ensureDaily(state);
  const claim = claimDailyReward(state);
  state.message = claim.ok
    ? `Daily done: ${daily.goal} +${claim.reward} lì xì (balance ${claim.balance}).`
    : `Daily: ${daily.goal} (${daily.progress}/${daily.target}) for +${daily.reward} lì xì.`;
  return claim;
}

export function shopModeSwitch(state, mode) {
  const map = { QUICK: 'quick', CUP: 'cup', TRIAL: 'trial', SKINS: 'skins', '2P': 'hotseat' };
  const gameMode = map[mode];
  if (!gameMode || gameMode === state.gameMode) return state;
  const next = switchGameMode(state, gameMode);
  next.shopOpen = false;
  return next;
}

export function cycleHall(state) {
  if (!state || state.frozen) return null;
  ensureV61State(state);
  const index = HALLS.findIndex((hall) => hall.id === state.hallId);
  const hall = HALLS[(Math.max(0, index) + 1) % HALLS.length];
  setHall(state, hall.id);
  state.message = `${hall.name} — ${hall.character}. ICE ${state.iceReport.chipText}.`;
  refreshTactics(state);
  return hall;
}

/** E arms/disarms the human skip's once-per-match ability card. */
export function toggleAbilityCard(state) {
  if (!state || state.frozen || state.phase !== 'aim' || !humanTurn(state)) return false;
  ensureV61State(state);
  const team = state.thrower;
  const card = state.abilities[team];
  if (!card || card.used) return false;
  if (card.armed) disarmAbility(state.abilities, team);
  else armAbility(state.abilities, team);
  syncArmedAura(state);
  const ability = abilityForSkip(card.skipId);
  state.message = card.armed
    ? `${ability.icon} ${ability.name} armed — one throw.`
    : `${ability.name} held.`;
  return true;
}

export function startMatch(prev, mode, personality) {
  ensureV61State(prev);
  const gameMode = normalizeGameMode(mode);
  if (gameMode === 'trial') return startTrial(prev, prev.trialIndex || 0);
  const next = freshMatch(prev, gameMode);
  next.phase = 'aim';
  next.personality = normalizeSkipId(personality || prev.personality || 'mai');
  if (gameMode === 'quick' || gameMode === 'skins') {
    const profile = skipById(next.personality);
    if (profile) {
      next.hallId = profile.hall;
      next.hall = hallById(next.hallId);
    }
  }
  next.shotClock = 90;
  next.message = modeMessage(next);
  setActiveHall(next.hall, next.end, next.stonesThrown || 0);
  refreshTactics(next);
  return next;
}

export function cycleMode(state) {
  if (!state || state.frozen) return state;
  ensureV61State(state);
  const order = ['quick', 'cup', 'trial', 'skins', 'hotseat'];
  const current = order.indexOf(state.gameMode);
  return switchGameMode(state, order[(Math.max(0, current) + 1) % order.length]);
}

export function cycleSkip(state) {
  if (!state || state.frozen || (state.gameMode !== 'quick' && state.gameMode !== 'skins')) return state;
  ensureV61State(state);
  const ids = RIVAL_SKIPS.map((skip) => skip.id);
  const index = Math.max(0, ids.indexOf(normalizeSkipId(state.personality)));
  state.personality = ids[(index + 1) % ids.length];
  const profile = skipById(state.personality);
  if (profile) setHall(state, profile.hall);
  state.pendingPlan = null;
  state.aiTimer = 0.2;
  state.message = `${selectAiPersonality(state.personality).name} takes the glass at ${state.hall.name}.`;
  refreshTactics(state);
  return state;
}


/** Action map for bindKeyboardAndMouse; box holds the live state so
 * mode/trial/next/start can swap in a fresh match object. */
export function createInputActions(box, unlock) {
  const aim = (fn) => { const s = box.state; if (s.phase === 'aim' && humanTurn(s)) { fn(s); s.wheelCallId = null; adoptNearestCall(s); } };
  return {
    getState: () => box.state,
    unlock,
    deliver: () => deliverStone(box.state),
    nudgeWeight: (d) => aim((s) => { s.weight = clamp(s.weight + d, 0.06, 0.98); syncWeightNeedle(s); }),
    setWeight: (v) => aim((s) => { s.weight = v; syncWeightNeedle(s); }),
    nudgeAim: (d) => aim((s) => { s.aimY = clamp((s.aimY || 0) + d, -1.55, 1.55); }),
    toggleSpin: () => aim((s) => { s.spin = s.spin > 0 ? -1 : 1; }),
    replay: () => { const s = box.state; if (s.phase === 'replay') stopShotReplay(s); else if (!s.frozen && s.phase !== 'slide') startShotReplay(s); },
    measure: () => { if (!box.state.frozen) box.state.measure = !box.state.measure; },
    mode: () => { box.state = cycleMode(box.state); },
    gameMode: (name) => { box.state = switchGameMode(box.state, name); },
    skip: () => { box.state = cycleSkip(box.state); },
    resurface: () => resurfaceNow(box.state),
    broom: () => cycleBroomStyle(box.state),
    shop: (itemId) => shopBuyEquip(box.state, itemId),
    dailyClaim: () => dailyClaim(box.state),
    shopMode: (mode) => { box.state = shopModeSwitch(box.state, mode); },
    hall: () => cycleHall(box.state),
    trial: () => { const s = box.state; box.state = startTrial(s, (s.trialIndex || 0) + (s.gameMode === 'trial' ? 1 : 0)); },
    next: () => { box.state = requestNext(box.state); },
    start: (mode, personality) => { box.state = startMatch(box.state, mode, personality); },
  };
}

/** Shortcut keys (capture phase so R resurface wins over replay):
 * R resurface, B broom, H hall, G mode, C camera, E ability, S shop, T trial. */
export function bindShortcutKeys(box) {
  window.addEventListener('keydown', (event) => {
    const state = box.state;
    if (event.code === 'Tab') {
      event.preventDefault();
      state.hudDetail = !state.hudDetail;
      return;
    }
    if (state.frozen || state.phase === 'title') return;
    if (event.code === 'KeyR') {
      event.preventDefault(); event.stopPropagation();
      unlockAudio(); globalThis.__sonMaiAudioUnlocked = true;
      resurfaceNow(state);
    } else if (event.code === 'KeyB') cycleBroomStyle(state);
    else if (event.code === 'KeyH') cycleHall(state);
    else if (event.code === 'KeyG') box.state = cycleMode(state);
    else if (event.code === 'KeyC') state.cameraId = nextCameraId(state.cameraId || 'overhead');
    else if (event.code === 'KeyE') toggleAbilityCard(state);
    else if (event.code === 'KeyS') {
      state.shopOpen = !state.shopOpen;
      if (state.shopOpen) state.hudDetail = true;
      if (state.shopOpen) {
        const daily = ensureDaily(state);
        state.message = `Lì xì shop · balance ${ensureShop(state).balance} · daily: ${daily.goal} (${daily.progress}/${daily.target}) +${daily.reward}.`;
      }
    } else if (event.code === 'KeyT') {
      box.state = startTrial(state, (state.trialIndex || 0) + (state.gameMode === 'trial' ? 1 : 0));
    }
  }, true);
}
