import { clamp, ensureV61State, freshMatch, humanTurn, modeMessage, normalizeGameMode, normalizeSkipId, refreshTactics, setBroomStyle, setHall, startTrial, startPuzzle, PLAY_MODES, syncArmedAura } from './state-init.js';
import { playResurfaceScrape, unlockAudio } from './audio.js';
import { nextCameraId } from './render-3d-lacquer-arena-scene.js';
import { claimDailyReward, ensureDaily, buyOrEquip, ensureShop } from './li-xi-shop-cosmetics.js';
import { BROOM_STYLES, HALLS, RIVAL_SKIPS, broomById, hallById, skipById } from './data-skips.js';
import { requestNext, deliverStone } from './match-loop.js';
import { selectAiPersonality, abilityForSkip, armAbility, disarmAbility } from './khoi-ai-reads-your-habits.js';
import { resurfaceIce } from './lacquer-lanes-remember-every-path.js';
import { iceWearSummary, resetIceWear } from './ice-wear-end-evolution.js';
import { adoptNearestCall, applyForecastCall } from './landing-forecast-monte-carlo.js';
import { setActiveHall } from './physics-sim.js';
import { startShotReplay, stopShotReplay } from './replay.js';
import { syncWeightNeedle, WHEEL_CALLS, applyShotWheelCall, beginWeightHold, weightAtFraction } from './hud-3d-clean-scoreboard-call-card-hints.js';
import { SHOT_CALL_TYPES, callShotForStone, wheelCallForCalledShot } from './called-shot-plan.js';

/** Input actions: mode/hall/broom/shop/daily/ability actions plus the keyboard+mouse action map and shortcut keys wired by main.js boot. */


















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
  const order = PLAY_MODES;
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
    measure: () => {
      if (box.state.frozen) return;
      const on = !box.state.measure;
      box.state.measure = on;
      box.state.measureMode = on;
    },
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
    puzzle: (index) => {
      const s = box.state;
      const next = index == null ? ((s.puzzleIndex || 0) + 1) : index;
      startPuzzle(s, next);
      refreshTactics(s);
    },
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
    else if (event.code === 'KeyC') {
      const next = nextCameraId(state.cameraId || state.cameraMode || 'overhead');
      state.cameraId = next;
      state.cameraMode = next;
    }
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

/** Keyboard and mouse: line, weight, curl, the hack, and the broom. */





export function bindKeyboardAndMouse(canvas, api) {
  canvas.tabIndex = 0;
  const drag = { on: false, aim: false, sweep: false };

  function state() {
    return api.getState();
  }

  function point(event) {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / Math.max(1, rect.width)) * canvas.width;
    const y = ((event.clientY - rect.top) / Math.max(1, rect.height)) * canvas.height;
    return [x, y];
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (state().frozen) return;
    api.unlock();
    canvas.focus();
    const [x, y] = point(event);
    const button = hitButton(state(), x, y);
    if (button && button.id === 'meter') {
      const t = (x - button.x) / Math.max(1, button.w);
      api.setWeight(Math.max(0.06, Math.min(0.98, t)));
      return;
    }
    if (button && button.id === 'weight-meter') {
      // Vertical meter: click sets the needle weight by band fraction.
      const fraction = 1 - (y - button.y) / Math.max(1, button.h);
      api.setWeight(weightAtFraction(fraction));
      return;
    }
    if (button) {
      pressButton(api, state(), button.id);
      return;
    }
    const live = state();
    if (!live.ui || !live.ui.cam) return;
    const world = live.ui.cam.toWorld(x, y);
    if (live.phase === 'aim' && inSheet(live, x, y)) {
      drag.on = true;
      drag.aim = true;
      live.armThrow = true;
      beginWeightHold(live);
      handleAimDrag(live, world[1]);
      canvas.setPointerCapture(event.pointerId);
      return;
    }
    if (live.phase === 'slide' && inSheet(live, x, y)) {
      drag.on = true;
      drag.sweep = true;
      live.sweepPointer = true;
      handleSweepInput(live, true);
      canvas.setPointerCapture(event.pointerId);
    }
  });

  canvas.addEventListener('pointermove', (event) => {
    const live = state();
    if (live.frozen || !drag.on || !live.ui || !live.ui.cam) return;
    const [x, y] = point(event);
    const world = live.ui.cam.toWorld(x, y);
    if (drag.aim) handleAimDrag(live, world[1]);
  });

  function endPointer() {
    const live = state();
    const armed = !!live.armThrow;
    drag.on = false;
    drag.aim = false;
    if (drag.sweep) {
      drag.sweep = false;
      live.sweepPointer = false;
      handleSweepInput(live, false);
    }
    if (armed && live.phase === 'aim' && !live.frozen) {
      live.armThrow = false;
      api.deliver();
    }
  }

  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('wheel', (event) => {
    if (state().frozen) return;
    event.preventDefault();
    api.nudgeWeight(event.deltaY > 0 ? -0.03 : 0.03);
  }, { passive: false });

  window.addEventListener('keydown', (event) => {
    const live = state();
    if (live.frozen) return;
    api.unlock();
    const key = event.code;
    if (live.phase === 'title') {
      if (key === 'Digit1') api.start('ai', 'mai');
      else if (key === 'Digit2') api.start('ai', 'khoi');
      else if (key === 'Digit3') api.start('ai', 'vang');
      else if (key === 'Digit4' || key === 'KeyL') api.start('local');
      else if (key === 'Digit5') api.start('skins', 'mai');
      return;
    }
    if (key === 'Space') {
      event.preventDefault();
      if (live.phase === 'aim') {
        if (!event.repeat) {
          live.armThrow = true;
          beginWeightHold(live);
        }
        return;
      }
      live.sweepKey = true;
      syncHumanSweep(live);
      return;
    }
    if (key === 'KeyP') {
      live.paused = !live.paused;
      return;
    }
    if ((key === 'KeyA' || key === 'KeyD') && live.phase === 'aim') {
      if (live.mode === 'local' || live.gameMode === 'hotseat' || live.thrower === live.human) {
        live.spin = key === 'KeyA' ? 1 : -1;
        live.wheelCallId = null;
        adoptNearestCall(live);
      }
      return;
    }
    if (key === 'Enter') {
      event.preventDefault();
      if (live.phase === 'summary' || live.phase === 'over') api.next();
      else api.deliver();
      return;
    }
    if (key === 'ArrowUp') {
      event.preventDefault();
      api.nudgeWeight(0.025);
      return;
    }
    if (key === 'ArrowDown') {
      event.preventDefault();
      api.nudgeWeight(-0.025);
      return;
    }
    if (key === 'ArrowLeft') {
      event.preventDefault();
      api.nudgeAim(0.08);
      return;
    }
    if (key === 'ArrowRight') {
      event.preventDefault();
      api.nudgeAim(-0.08);
      return;
    }
    const digit = callDigit(key);
    if (digit && live.phase === 'aim') {
      event.preventDefault();
      if (digit <= SHOT_CALL_TYPES.length && humanMayCall(live)) {
        const type = SHOT_CALL_TYPES[digit - 1];
        callShotForStone(live, live.thrower, type, { stoneIndex: live.stonesThrown || 0 });
        applyShotWheelCall(live, wheelCallForCalledShot(type));
      } else {
        applyShotWheelCall(live, WHEEL_CALLS[digit - 1].id);
      }
      return;
    }
    if (key === 'KeyQ') api.toggleSpin();
    else if (key === 'KeyM') api.measure();
    else if (key === 'KeyR') api.replay();
    else if (key === 'KeyN') api.next();
  });

  window.addEventListener('keyup', (event) => {
    if (event.code !== 'Space') return;
    const live = state();
    live.sweepKey = false;
    if (live.armThrow && live.phase === 'aim' && !live.frozen) {
      live.armThrow = false;
      api.deliver();
    }
    if (!live.frozen) syncHumanSweep(live);
  });
}

export function handleAimDrag(state, worldY) {
  if (!state || state.phase !== 'aim') return;
  const y = Math.max(-1.55, Math.min(1.55, worldY || 0));
  state.aimY = y;
  state.wheelCallId = null;
  adoptNearestCall(state);
}

export function handleSweepInput(state, down) {
  if (!state) return;
  if (!down) {
    syncHumanSweep(state);
    return;
  }
  if (canHumanSweep(state)) state.sweeping = true;
}

export function syncHumanSweep(state) {
  if (!state || state.aiPlan) return;
  if (!canHumanSweep(state)) {
    if (state.phase === 'slide') state.sweeping = false;
    return;
  }
  state.sweeping = !!(state.sweepKey || state.sweepPointer);
}

function canHumanSweep(state) {
  if (state.phase !== 'slide' || !state.delivery || !state.delivery.alive) return false;
  if (state.mode === 'local' || state.gameMode === 'hotseat') return true;
  return state.delivery.team === state.human;
}

function pressButton(api, live, id) {
  if (!id || id === 'noop') return;
  if (id === 'deliver') api.deliver();
  else if (id === 'mode') api.mode();
  else if (id === 'skip') api.skip();
  else if (id === 'replay') api.replay();
  else if (id === 'measure') api.measure();
  else if (id === 'next') api.next();
  else if (id === 'resurface' && api.resurface) api.resurface();
  else if (id === 'broom' && api.broom) api.broom();
  else if (id === 'hall' && api.hall) api.hall();
  else if (id === 'trial' && api.trial) api.trial();
  else if (id.indexOf('gameMode:') === 0 && api.gameMode) api.gameMode(id.slice(9));
  else if (id.indexOf('weight:') === 0) api.setWeight(Number(id.slice(7)));
  else if (id === 'local') api.start('local');
  else if (id.indexOf('skip:') === 0 && live.phase === 'title') api.start('ai', id.slice(5));
  else if (id.indexOf('diff:') === 0) live.difficulty = id.slice(5);
  else if (id.indexOf('shop:') === 0 && api.shop) api.shop(id.slice(5));
  else if (id === 'daily:claim' && api.dailyClaim) api.dailyClaim();
  else if (id.indexOf('shopMode:') === 0 && api.shopMode) api.shopMode(id.slice(9));
  else if (id.indexOf('wheel:') === 0) applyShotWheelCall(live, id.slice(6));
  else if (id.indexOf('called:') === 0 && live.phase === 'aim' && humanMayCall(live)) {
    const type = id.slice(7);
    callShotForStone(live, live.thrower, type, { stoneIndex: live.stonesThrown || 0 });
    applyShotWheelCall(live, wheelCallForCalledShot(type));
  }
  else if (id.indexOf('call:') === 0) applyForecastCall(live, id.slice(5));
  else if (id === 'spin:1' || id === 'spin:-1') {
    if (live.phase === 'aim') {
      live.spin = id === 'spin:1' ? 1 : -1;
      live.wheelCallId = null;
      adoptNearestCall(live);
    }
  }
}

function humanMayCall(state) {
  if (!state) return false;
  if (state.mode === 'local' || state.gameMode === 'hotseat') return true;
  return state.thrower === state.human;
}

function callDigit(key) {
  const keys = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8'];
  const pads = ['Numpad1', 'Numpad2', 'Numpad3', 'Numpad4', 'Numpad5', 'Numpad6', 'Numpad7', 'Numpad8'];
  const a = keys.indexOf(key);
  if (a >= 0) return a + 1;
  const b = pads.indexOf(key);
  return b >= 0 ? b + 1 : 0;
}

function hitButton(state, x, y) {
  const buttons = state.ui && state.ui.buttons;
  if (!buttons) return null;
  for (let i = buttons.length - 1; i >= 0; i--) {
    const button = buttons[i];
    if (x >= button.x && x <= button.x + button.w && y >= button.y && y <= button.y + button.h) return button;
  }
  return null;
}

function inSheet(state, x, y) {
  const sheet = state.ui && state.ui.view && state.ui.view.sheet;
  if (!sheet) return false;
  return x >= sheet.x && x <= sheet.x + sheet.w && y >= sheet.y && y <= sheet.y + sheet.h;
}
