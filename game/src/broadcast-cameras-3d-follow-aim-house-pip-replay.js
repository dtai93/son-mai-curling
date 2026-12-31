/** Broadcast cameras: cover, aim, replay, cup, house-top orthographic and live-follow rigs over the lacquer arena, plus world-to-screen projection for layout sidecars. */

import * as THREE from '../vendor/three.module.min.js';
import { SHEET } from './config.js';
import {
  HOUSE_PIP_RECT,
  HOUSE_CAM_HALF_WIDTH_M,
  HOUSE_CAM_HALF_HEIGHT_M,
} from './house-cam-measures-cm-distances.js';

export { cameraRigFor, nextCameraId, coverCameraRig, projectToScreen };

export const FRAME_W = 1280;
export const FRAME_H = 800;

/** House Cam PiP rectangle, re-exported so the integrator wires viewport and overlay from one place. */
export { HOUSE_PIP_RECT };

/**
 * Live-play camera cycle for the C key (spec M3):
 * broadcast -> aim -> house top -> replay -> broadcast ...
 */
export const CAMERA_CYCLE_ORDER = Object.freeze(['broadcast', 'aim', 'house', 'replay']);

/** Live-follow target clamp and per-frame lerp factor (spec section 5). */
export const LIVE_FOLLOW = Object.freeze({ minTargetX: 14, maxTargetX: 33, lerp: 0.04 });

/**
 * Rig definitions, metres, Y up. Aim, replay and cup are the spec section 5
 * table values. Broadcast keeps the tuned M1/M2 cover values already in the
 * scene (pos 18.5,11,14, fov 35) instead of the table's starting values, so
 * the verified cover framing does not regress. House is the orthographic
 * top-down PiP camera; see house-cam-measures-cm-distances.js for why its
 * half-width is 3.9 m (300x200 aspect) rather than a square 2.6 m.
 */
export const CAMERA_RIGS = Object.freeze({
  broadcast: Object.freeze({ type: 'perspective', pos: [18.5, 11, 14], target: [30, 0, 0], fov: 35 }),
  aim: Object.freeze({ type: 'perspective', pos: [-8.0, 4.0, 6.0], target: [14.0, 0.0, -1.0], fov: 44 }), // tuned M5: thrower fully in frame at hack, house far end; spec table rig cropped the thrower,
  replay: Object.freeze({ type: 'perspective', pos: [44.5, 9.0, 10.5], target: [33.5, 0.0, 0.0], fov: 40 }),
  cup: Object.freeze({ type: 'perspective', pos: [19.0, 17.0, 21.0], target: [24.0, 0.0, -1.0], fov: 40 }),
  house: Object.freeze({
    type: 'orthographic',
    pos: [SHEET.teeX, 12, 0.001],
    target: [SHEET.teeX, 0, 0],
    // Screen up is sheet +X (throw direction up in the PiP). The spec table
    // writes up (-1,0,0) for this, but that points +X down the PiP; the
    // stated intent ("+X points up") needs up (+1,0,0).
    up: [1, 0, 0],
    halfWidth: HOUSE_CAM_HALF_WIDTH_M,
    halfHeight: HOUSE_CAM_HALF_HEIGHT_M,
  }),
});

/** Shot name / alias -> rig id. Unknown names fall back to broadcast. */
const RIG_ALIASES = {
  cover: 'broadcast',
  broadcast: 'broadcast',
  aim: 'aim',
  replay: 'replay',
  cup: 'cup',
  house: 'house',
  'house-top': 'house',
  'house-ortho': 'house',
  pip: 'house',
  'live-follow': 'live-follow',
  follow: 'live-follow',
  live: 'live-follow',
};

export function resolveCameraId(name) {
  return RIG_ALIASES[String(name || '').toLowerCase()] || 'broadcast';
}

/** Next rig id in the C-key cycle; non-cycle rigs (cup, live-follow) restart at broadcast. */
function nextCameraId(current) {
  const id = resolveCameraId(current);
  const i = CAMERA_CYCLE_ORDER.indexOf(id);
  return CAMERA_CYCLE_ORDER[(i + 1) % CAMERA_CYCLE_ORDER.length];
}

function perspectiveRig(id, existingCamera) {
  const def = CAMERA_RIGS[id];
  const camera = existingCamera && existingCamera.isPerspectiveCamera
    ? existingCamera
    : new THREE.PerspectiveCamera(def.fov, FRAME_W / FRAME_H, 0.1, 200);
  camera.fov = def.fov;
  camera.aspect = FRAME_W / FRAME_H;
  camera.near = 0.1;
  camera.far = 200;
  camera.up.set(0, 1, 0);
  camera.position.set(def.pos[0], def.pos[1], def.pos[2]);
  camera.lookAt(def.target[0], def.target[1], def.target[2]);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  return {
    id, name: id, type: def.type, camera,
    pos: def.pos.slice(), target: def.target.slice(), fov: def.fov,
  };
}

/** M1 cover camera: elevated broadcast view, house right of centre (tuned values, see CAMERA_RIGS). */
function coverCameraRig(existingCamera) {
  return perspectiveRig('broadcast', existingCamera);
}

/** Broadcast rig; same camera as the cover rig, named for live play. */
export function broadcastCameraRig(existingCamera) {
  return perspectiveRig('broadcast', existingCamera);
}

/** Aim camera behind the hack, looking down the sheet to the house (spec section 5). */
export function aimCameraRig(existingCamera) {
  return perspectiveRig('aim', existingCamera);
}

/** Replay camera behind the house looking back toward the hack (spec section 5). */
export function replayCameraRig(existingCamera) {
  return perspectiveRig('replay', existingCamera);
}

/** Cup arena-wide camera with stands and banner (spec section 5). */
export function cupCameraRig(existingCamera) {
  return perspectiveRig('cup', existingCamera);
}

/**
 * House Cam orthographic camera straight down above the button, sheet +X up
 * in the PiP. Render it into HOUSE_PIP_RECT (note: WebGL viewport y is from
 * the bottom, so viewport y = FRAME_H - rect.y - rect.h) and draw
 * drawHouseCamOverlay from house-cam-measures-cm-distances.js on the HUD.
 */
export function houseOrthoCameraRig(existingCamera) {
  const def = CAMERA_RIGS.house;
  const camera = existingCamera && existingCamera.isOrthographicCamera
    ? existingCamera
    : new THREE.OrthographicCamera(-def.halfWidth, def.halfWidth, def.halfHeight, -def.halfHeight, 0.1, 40);
  camera.left = -def.halfWidth;
  camera.right = def.halfWidth;
  camera.top = def.halfHeight;
  camera.bottom = -def.halfHeight;
  camera.near = 0.1;
  camera.far = 40;
  camera.up.set(def.up[0], def.up[1], def.up[2]);
  camera.position.set(def.pos[0], def.pos[1], def.pos[2]);
  camera.lookAt(def.target[0], def.target[1], def.target[2]);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  return {
    id: 'house', name: 'house', type: def.type, camera,
    pos: def.pos.slice(), target: def.target.slice(), fov: null,
    up: def.up.slice(), halfWidth: def.halfWidth, halfHeight: def.halfHeight,
    pipRect: { ...HOUSE_PIP_RECT },
  };
}

/** Alias matching the C-key cycle name for the house-top rig. */
export function houseCameraRig(existingCamera) {
  return houseOrthoCameraRig(existingCamera);
}

function stoneXOf(stone) {
  if (Number.isFinite(stone)) return stone;
  if (stone && Number.isFinite(stone.x)) return stone.x;
  return null;
}

function clampFollowX(x) {
  return Math.max(LIVE_FOLLOW.minTargetX, Math.min(LIVE_FOLLOW.maxTargetX, x));
}

/**
 * One live-follow step: broadcast camera whose target X lerps toward the
 * moving stone's X clamped to [14, 33] with factor 0.04 per frame (spec
 * section 5). Pass the previous rig (or its target X) to continue the lerp;
 * with no previous state the target starts at the broadcast target. Camera
 * position stays at the broadcast position, only the target pans.
 * The returned rig carries update(stone) for per-frame reuse without
 * reallocating the camera.
 */
export function liveFollowCameraRig(stone, previous) {
  const prevTargetX = previous && Array.isArray(previous.target)
    ? previous.target[0]
    : (Number.isFinite(previous) ? previous : CAMERA_RIGS.broadcast.target[0]);
  const rig = perspectiveRig('broadcast', previous && previous.camera);
  rig.id = 'live-follow';
  rig.name = 'live-follow';
  rig.target = [prevTargetX, 0, 0];
  rig.update = (nextStone) => updateLiveFollowRig(rig, nextStone);
  return updateLiveFollowRig(rig, stone);
}

/** Advance a live-follow rig one frame toward the stone; no stone holds the target. */
export function updateLiveFollowRig(rig, stone) {
  const x = stoneXOf(stone);
  if (x != null) {
    rig.target[0] += (clampFollowX(x) - rig.target[0]) * LIVE_FOLLOW.lerp;
  }
  rig.camera.position.set(rig.pos[0], rig.pos[1], rig.pos[2]);
  rig.camera.lookAt(rig.target[0], rig.target[1], rig.target[2]);
  rig.camera.updateMatrixWorld(true);
  return rig;
}

/**
 * Rig by name for shots and live play: 'cover'/'broadcast', 'aim', 'replay',
 * 'cup', 'house' (aliases 'house-top', 'house-ortho', 'pip') and
 * 'live-follow' (options: { stone, previous }). An existing camera of the
 * matching type is reused when passed as options.camera.
 */
function cameraRigFor(name, options = {}) {
  const id = resolveCameraId(name);
  if (id === 'live-follow') return liveFollowCameraRig(options.stone, options.previous);
  if (id === 'house') return houseOrthoCameraRig(options.camera);
  return perspectiveRig(id, options.camera);
}

/**
 * Project a world point (metres, Y up) to frame pixels. Without a rect this
 * is the full 1280x800 frame (unchanged M1 behaviour); pass HOUSE_PIP_RECT
 * with the house camera to get PiP pixels.
 */
function projectToScreen(camera, x, y, z, rect) {
  camera.updateMatrixWorld(true);
  const view = new THREE.Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse);
  const behind = view.z > 0;
  const ndc = new THREE.Vector3(x, y, z).project(camera);
  const r = rect || { x: 0, y: 0, w: FRAME_W, h: FRAME_H };
  return {
    x: r.x + (ndc.x * 0.5 + 0.5) * r.w,
    y: r.y + (0.5 - ndc.y * 0.5) * r.h,
    behind,
  };
}
