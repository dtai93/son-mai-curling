/** Sơn Mài Curling 3D entry: boot wiring only. Match logic lives in
 * state-init (bootstrap/tactics), match-loop (frame tick/delivery),
 * finish-delivery-scoring, end-scoring and input-actions.
 * Import order is the dossier outline order (160 KB text cap, DFS):
 * small headline systems first (knot, sweeping, audio, replay +
 * multicam, hotseat, skins, skips, lacquer lanes, inlay, ice report,
 * rules, feats, Vietnam tour, Tết Cup, broadcast cameras, House Cam
 * distances), then the big engines (physics, collisions, KHÓI AI,
 * Monte-Carlo forecast, 3D renderer + halls/curlers/HUD, swept paths)
 * and the wiring modules last. Future FIX6 modules slot in with their
 * kin: ice-wear/sweep-decision after inlay, ai-intent after KHÓI,
 * brass-caliper/minimap after House Cam. */
import './gold-jade-knot-bends-the-stone.js';
import './sweeping-cuts-friction-and-curl.js';
import './audio.js';
import './replay.js';
import './local-two-player-hotseat.js';
import './skins-mode-carryover.js';
import './data-skips.js';
import './lacquer-lanes-remember-every-path.js';
import './lacquer-inlay-ice.js';
import './ice-wear-end-evolution.js';
import './sweep-decision-split.js';
import './ice-report-hall-weather.js';
import './rules.js';
import './data-feats.js';
import './vietnam-tour.js';
import './tet-cup.js';
import './broadcast-cameras-3d-follow-aim-house-pip-replay.js';
import './brass-caliper-measure-cam.js';
import './minimap-live-stones.js';
import './physics-sim.js';
import './collisions.js';
import './khoi-ai-reads-your-habits.js';
import './ai-intent-preview.js';
import './landing-forecast-monte-carlo.js';
import './render-3d-lacquer-arena-scene.js';
import './low-poly-curlers-3d-jackets-pants-two-legs.js';
import './halls-3d-dalat-hanoi-hue-lanterns-hoian.js';
import './swept-vs-unswept-paths-3d.js';
import './lacquer-memory-lanes-and-gold-jade-knot-3d-inlay.js';
import './sheet-3d-ice-house-boards-and-stands.js';
import './stones-3d-granite-with-team-handles.js';
import './hud-3d-clean-scoreboard-call-card-hints.js';
import './shot-staging-replay-cup-aim-effects-3d.js';
import { renderFrame3D } from './render-3d-lacquer-arena-scene.js';
import { ensureV61State } from './state-init.js';
import { stepMatch } from './match-loop.js';
import { bindShortcutKeys, createInputActions } from './input-actions.js';
import { loadShop } from './li-xi-shop-cosmetics.js';
import { hotseatTurnPrompt } from './local-two-player-hotseat.js';
import { unlockAudio } from './audio.js';
import { bindKeyboardAndMouse } from './input.js';
import { buildShotScene, createMatch } from './shots.js';
import './layout-log.js';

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
    // render once, not every RAF (60fps repaint saturates headless
    // SwiftShader and starves the playthrough pump). Explicit renders
    // (pump, input) still paint immediately.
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

if (typeof document !== 'undefined') {
  const canvas = document.getElementById('sheet');
  if (canvas) bootSonMai(canvas);
}
