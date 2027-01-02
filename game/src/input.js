/** Keyboard and mouse: line, weight, curl, the hack, and the broom. */

import { adoptNearestCall, applyForecastCall } from './landing-forecast-monte-carlo.js';
import { WHEEL_CALLS, applyShotWheelCall } from './shot-wheel-eight-calls.js';
import { beginWeightHold, weightAtFraction } from './weight-meter-guard-draw-takeout-zones.js';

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
    if (live.hub && live.hub.open) return; // hub owns keys while open (FIX9-F)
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
      applyShotWheelCall(live, WHEEL_CALLS[digit - 1].id);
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
  else if (id.indexOf('hub:card:') === 0 && api.hub) api.hub('card', Number(id.slice(9)));
  else if (id.indexOf('hub:ladder:') === 0 && api.hub) api.hub('ladder', id.slice(11));
  else if (id === 'hub:prev' && api.hub) api.hub('prev');
  else if (id === 'hub:next' && api.hub) api.hub('next');
  else if (id.indexOf('gameMode:') === 0 && api.gameMode) api.gameMode(id.slice(9));
  else if (id.indexOf('weight:') === 0) api.setWeight(Number(id.slice(7)));
  else if (id === 'local') api.start('local');
  else if (id.indexOf('skip:') === 0 && live.phase === 'title') api.start('ai', id.slice(5));
  else if (id.indexOf('diff:') === 0) live.difficulty = id.slice(5);
  else if (id.indexOf('shop:') === 0 && api.shop) api.shop(id.slice(5));
  else if (id === 'daily:claim' && api.dailyClaim) api.dailyClaim();
  else if (id.indexOf('shopMode:') === 0 && api.shopMode) api.shopMode(id.slice(9));
  else if (id.indexOf('wheel:') === 0) applyShotWheelCall(live, id.slice(6));
  else if (id.indexOf('call:') === 0) applyForecastCall(live, id.slice(5));
  else if (id === 'spin:1' || id === 'spin:-1') {
    if (live.phase === 'aim') {
      live.spin = id === 'spin:1' ? 1 : -1;
      live.wheelCallId = null;
      adoptNearestCall(live);
    }
  }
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


