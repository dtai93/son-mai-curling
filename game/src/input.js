/** Keyboard and mouse: line, weight, curl, the hack, and the broom. */

import { SHEET, WEIGHTS } from './config.js';
import { applyForecastCall } from './forecast.js';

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
    if (button) {
      pressButton(api, state(), button.id);
      return;
    }
    const live = state();
    if (!live.ui || !live.ui.cam) return;
    const world = live.ui.cam.toWorld(x, y);
    if (live.phase === 'aim' && inSheet(live, x, y) && nearHack(x, y, live)) {
      api.deliver();
      return;
    }
    if (live.phase === 'aim' && inSheet(live, x, y)) {
      drag.on = true;
      drag.aim = true;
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
    drag.on = false;
    drag.aim = false;
    if (drag.sweep) {
      drag.sweep = false;
      live.sweepPointer = false;
      handleSweepInput(live, false);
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
    if (key === 'Space') {
      event.preventDefault();
      if (event.repeat) {
        live.sweepKey = true;
        syncHumanSweep(live);
        return;
      }
      live.sweepKey = true;
      if (live.phase === 'aim') api.deliver();
      else syncHumanSweep(live);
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
    if (key === 'Digit1' || key === 'Numpad1') api.setWeight(WEIGHTS[0].t);
    else if (key === 'Digit2' || key === 'Numpad2') api.setWeight(WEIGHTS[1].t);
    else if (key === 'Digit3' || key === 'Numpad3') api.setWeight(WEIGHTS[2].t);
    else if (key === 'Digit4' || key === 'Numpad4') api.setWeight(WEIGHTS[3].t);
    else if (key === 'KeyQ') api.toggleSpin();
    else if (key === 'KeyM') api.measure();
    else if (key === 'KeyR') api.replay();
    else if (key === 'KeyN') api.next();
  });

  window.addEventListener('keyup', (event) => {
    if (event.code !== 'Space') return;
    const live = state();
    live.sweepKey = false;
    if (!live.frozen) syncHumanSweep(live);
  });
}

export function handleAimDrag(state, worldY) {
  if (!state || state.phase !== 'aim') return;
  const y = Math.max(-1.55, Math.min(1.55, worldY || 0));
  state.aimY = y;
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
  if (state.mode === 'local') return true;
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
  else if (id.indexOf('weight:') === 0) api.setWeight(Number(id.slice(7)));
  else if (id.indexOf('call:') === 0) applyForecastCall(live, id.slice(5));
  else if (id === 'spin:1') live.spin = 1;
  else if (id === 'spin:-1') live.spin = -1;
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

function nearHack(x, y, state) {
  const cam = state.ui.cam;
  const hack = cam.toScreen(SHEET.hackX, 0);
  const r = SHEET.stoneR * cam.ppm + 12;
  return Math.hypot(x - hack[0], y - hack[1]) <= r;
}
