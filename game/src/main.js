/** Sơn Mài Curling 3D entry: boot wiring only. Match logic lives in */
import './physics/stone-curl-sim.js';
import './physics/sweep-friction.js';
import './physics/stone-collisions.js';
import './rules/end-scoring-hammer.js';
import './ai/khoi-shot-planner.js';
import './ai/landing-forecast.js';
import './render/sheet-3d-renderer.js';
import './render/brush-frost-trail.js';
import './camera/overhead-cam.js';
import './camera/house-cam.js';
import { createClubScoreboard } from './ui/club-scoreboard.js';
import { createWeightZoneMeter } from './ui/weight-zone-meter.js';
import './config.js';
import './random.js';
import './data-skips.js';
import './sweeping-cuts-friction-and-curl.js';
import './audio.js';
import './lacquer-lanes-core.js';
import './lacquer-inlay-ice.js';
import './ice-report-core.js';
import './ice-wear-core.js';
import './rules-core.js';
import './collisions-core.js';
import './physics-core.js';
import './sweep-decision-split.js';
import './brass-caliper-measure-cam.js';
import './khoi-ai-core.js';
import './landing-forecast-core.js';
import './momentum-core.js';
import './curler-3d-body.js';
import './swept-paths-core.js';
import './replay-multicam-core.js';
import './replay.js';
import './hud-3d-scoreboard.js';
import './hud-3d-sweep-decision-card.js';
import './ai-intent-preview.js';
import './khoi-ai-reads-your-habits.js';
import './collisions.js';
import { renderFrame3D } from './render-3d-lacquer-arena-scene.js';
import { ensureV61State } from './state-init.js';
import { stepMatch } from './match-loop.js';
import { bindShortcutKeys, createInputActions } from './input-actions.js';
import { loadShop } from './li-xi-shop-cosmetics.js';
import { hotseatTurnPrompt } from './local-two-player-hotseat.js';
import { unlockAudio } from './audio.js';
import { bindKeyboardAndMouse } from './input.js';
import { buildShotScene, createMatch } from './shots.js';
import { createEndPlanRibbon, createTacticalRail } from './ui/end-plan-ribbon.js';
import * as physicsSim from './physics-sim.js';

export { SON_MAI_SYSTEMS } from './state-init.js';
export { stepMatch, deliverStone, launchAiDelivery } from './match-loop.js';
export { finishDelivery } from './finish-delivery-scoring.js';
export { requestNext } from './end-scoring.js';
export {
  switchGameMode, resurfaceNow, cycleBroomStyle,
  shopBuyEquip, dailyClaim, cycleHall, toggleAbilityCard,
} from './input-actions.js';
export { startTrial } from './state-init.js';
export { iceWearSummary } from './ice-wear-end-evolution.js';

/** Boot a match (or a frozen ?shot= scene) on the 3D canvas. */

export function bootSonMai(canvas) {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  const seed = Number(params.get('seed'));
  const box = { state: shot ? buildShotScene(shot, Number.isFinite(seed) ? seed : 1) : createMatch(1, 'ai') };
  ensureV61State(box.state);
  if (!shot) { loadShop(box.state); ensureV61State(box.state); } // F6 wallet persists live
  const widgets = mountLiveWidgets();
  box.widgets = widgets;
  window.__sonMaiWidgets = widgets;
  const hudCanvas = typeof document !== 'undefined' ? document.getElementById('hud') : null;
  const drawFrame = () => renderFrame3D(canvas, hudCanvas, box.state);
  bindKeyboardAndMouse(canvas, createInputActions(box, () => {
    if (!box.state.shotName) { unlockAudio(); globalThis.__sonMaiAudioUnlocked = true; }
  }));
  bindShortcutKeys(box);
  window.__sonMai = () => box.state;
  window.__sonMaiHold = (on) => { box.state.hold = !!on; };
  window.__sonMaiPump = (n, dt, draw) => {
    const steps = Math.max(0, n | 0);
    const h = typeof dt === 'number' ? dt : 0.05;
    for (let i = 0; i < steps; i++) stepMatch(box.state, h);
    if (draw !== false) drawFrame(); // playthrough pumps logic-only (3D draw is capture's job)
    const state = box.state;
    window.__sonMaiLayout = state.layout || null;
    const fault = document.getElementById('fault');
    return {
      phase: state.phase, end: state.end,
      stonesThrown: state.stonesThrown, stonesThrownTotal: state.stonesThrownTotal,
      mode: state.mode, gameMode: state.gameMode, hallId: state.hallId,
      resurfacesLeft: state.resurfacesLeft, lastGrade: state.lastGrade || null,
      thrower: state.thrower, message: state.message, totals: state.totals,
      skins: state.skins ? { hong: state.skins.hong, bach: state.skins.bach, carry: state.skins.carry } : null,
      hotseat: state.hotseat ? { turns: { ...state.hotseat.turns }, prompt: hotseatTurnPrompt(state) } : null,
      fault: fault && !fault.hidden ? fault.textContent : '',
    };
  };
  let last = 0;
  let stillRendered = false;
  const draw = (now) => {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
    last = now;
    // Frozen shot scenes / hold hook do not change between frames:
    if ((box.state.hold || box.state.frozen) && stillRendered) {
      requestAnimationFrame(draw);
      return;
    }
    if (!box.state.hold) stepMatch(box.state, dt);
    drawFrame();
    stillRendered = !!(box.state.hold || box.state.frozen);
    window.__sonMaiLayout = box.state.layout || null;
    if (document.body && document.body.dataset.ready !== '1') document.body.dataset.ready = '1';
    requestAnimationFrame(draw);
  };
  drawFrame();
  window.__sonMaiLayout = box.state.layout || null;
  if (document.body) {
    document.body.dataset.ready = '1';
    document.body.dataset.shot = box.state.shotName || 'play';
  }
  requestAnimationFrame(draw);
  return box.state;
}

/** Club board, weight meter and plan ribbon. Updates run from the frame loop. */
function mountLiveWidgets() {
  if (typeof document === 'undefined' || !document.getElementById) return null;
  const boardHost = document.getElementById('club-scoreboard');
  const meterHost = document.getElementById('weight-meter');
  const planHost = document.getElementById('end-plan-ribbon');
  const railHost = document.getElementById('tactical-rail');
  if (!boardHost || !meterHost || !planHost || !railHost) return null;
  return {
    scoreboard: createClubScoreboard(boardHost),
    weightMeter: createWeightZoneMeter(meterHost, physicsSim),
    planRibbon: createEndPlanRibbon(planHost),
    tacticalRail: createTacticalRail(railHost),
  };
}

if (typeof document !== 'undefined') {
  const canvas = document.getElementById('sheet');
  if (canvas) bootSonMai(canvas);
}
