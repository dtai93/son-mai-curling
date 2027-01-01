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
export const CAMERA_CYCLE_ORDER = Object.freeze(['overhead', 'broadcast', 'aim', 'house', 'replay']);

/** Live-follow target clamp and per-frame lerp factor (spec section 5). */
export const LIVE_FOLLOW = Object.freeze({ minTargetX: 12, maxTargetX: 34, lerp: 0.04, stoneLeadX: 2 });

/** Aim-screenshot thrower picture-in-picture (3D FIX1 B): hack delivery pose. */
export const THROWER_PIP_RECT = Object.freeze({ x: 12, y: 64, w: 260, h: 170 });

/**
 * Rig definitions, metres, Y up (3D FIX2 A: four DIFFERENT shot cameras,
 * recorded by name in the layout so gates can fail on a shared rig).
 * - broadcast (cover, Da Lat): high south-east broadcast rig (3D FIX3
 *   item 1, round2 reframe). The round1 low rig put the house and
 *   skip under the House Cam PiP and only delivered 51.1% ice after
 *   UI exclusion. From south-east of the house looking north-west
 *   down the sheet the house sits left/down of the PiP (bbox about
 *   x 484..947, y 238..617), the skip stands fully visible below the
 *   PiP, both sweepers are in frame at the left, the stands/LED band
 *   is ~21% of frame (layout.standsFraction <= 0.22) and the main
 *   ice is ~60% after UI exclusion (layout.iceFraction >= 0.55),
 *   house diameter ~462 px (>= 360). Bottom UI sits mostly over the
 *   near carpet, not the ice, which is what buys the ice margin.
 *   Round3: target raised 0.5 -> 0.68 (slight tilt up) and the crowd
 *   front row moved to just behind the far boards (arena-detail), so
 *   front-row faces read in the top strip right of the banner tag;
 *   camera-only searches showed faces + ice >= 56% + stands <= 22%
 *   are jointly impossible with the crowd at z -3.95 (frontier:
 *   stands ~29% at ice 56%), hence the front-row move, not more tilt.
 * - aim (Ha Noi): NEW low behind-the-thrower rig behind the hack looking
 *   down the sheet; delivery thrower >=220px long in the foreground,
 *   hand on the hack stone, house + forecast cone at the far end.
 *   Round3: pulled back/up a touch (-3.8,2.2,1.8 -> -4.4,2.35,1.95,
 *   target y -1.0) so the whole delivery bbox (incl. broom shaft and
 *   trailing toe AABB corners) sits inside 1280x800; it previously
 *   ran to y 875 even though the visible figure was in frame.
 *   Live aiming keeps the interactive hack rig as `aim-live`.
 * - replay (Hue night): high near-top-down on the house, tilted
 *   ~24 degrees from vertical, before/after ghosts readable.
 * - cup (Hoi An): FIX4 item 3b tight hero shot from south-southwest,
 *   elevated enough to read the final house beside the podium:
 *   trophy on its podium west of the house, four red winners in an
 *   arc north/east of the house, house ~440 px wide, winners
 *   ~190 px tall (arms up), all between the map and shop panels.
 * - broadcast cover pitch (FIX4 item 5c): pos y 8.5 -> 8.92 and
 *   z 6.0 -> 6.10 raises the pitch to ~55.5 degrees down (spec
 *   55-60) so stone caps read from above; z stays >= 6.0, inside
 *   the near-stands volume as before (z 5.72 put the camera in
 *   front of its fascia wall, which filled the frame top).
 *   House stays ~445 px wide (>= 360), people keep their size.
 * House is the orthographic top-down PiP camera; see
 * house-cam-measures-cm-distances.js for its half-width.
 */
export const CAMERA_RIGS = Object.freeze({
  broadcast: Object.freeze({ type: 'perspective', label: 'broadcast-dalat', pos: [36.45, 9.2, 6.4], target: [35.3, 0.35, 0.35], fov: 33.5 }), // FIX7 PART4 stands<=22% + ice>=52% with lowered slim crowd, pine mural/chalet beside it
  aim: Object.freeze({ type: 'perspective', label: 'behind-thrower-hanoi', pos: [-4.4, 2.35, 1.95], target: [12, -1.0, -0.2], fov: 45 }),
  'aim-live': Object.freeze({ type: 'perspective', pos: [-8.0, 4.0, 6.0], target: [14.0, 0.0, -1.0], fov: 44 }),
  thrower: Object.freeze({ type: 'perspective', pos: [2.7, 1.7, 2.3], target: [0.45, 0.35, 0], fov: 38 }),
  replay: Object.freeze({ type: 'perspective', label: 'house-topdown-hue', pos: [32.9, 9.2, 6.4], target: [35.7, 0.1, -0.75], fov: 38 }), // FIX7 PART4 lower/north: citadel gate upper background, less red foreground
  cup: Object.freeze({ type: 'perspective', label: 'podium-hero-hoian', pos: [31.4, 5.0, 8.4], target: [36.0, 0.65, -0.25], fov: 41.5 }), // FIX7 PART4 wider hero: trophy+winners+whole house, no cover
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

/** Broadcast pos-minus-target offset; live follow keeps this exact offset. */
export const BROADCAST_OFFSET = Object.freeze([
  CAMERA_RIGS.broadcast.pos[0] - CAMERA_RIGS.broadcast.target[0],
  CAMERA_RIGS.broadcast.pos[1] - CAMERA_RIGS.broadcast.target[1],
  CAMERA_RIGS.broadcast.pos[2] - CAMERA_RIGS.broadcast.target[2],
]);

/** Shot name / alias -> rig id. Unknown names fall back to broadcast. */
const RIG_ALIASES = {
  cover: 'broadcast',
  broadcast: 'broadcast',
  aim: 'aim',
  'aim-shot': 'aim',
  'aim-live': 'aim-live',
  thrower: 'thrower',
  replay: 'replay',
  cup: 'cup',
  house: 'house',
  'house-top': 'house',
  'house-ortho': 'house',
  pip: 'house',
  'live-follow': 'live-follow',
  follow: 'live-follow',
  live: 'live-follow',
  overhead: 'overhead',
  'overhead-cam': 'overhead',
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

function perspectiveRig(id, existingCamera, aspect = FRAME_W / FRAME_H) {
  const def = CAMERA_RIGS[id];
  const camera = existingCamera && existingCamera.isPerspectiveCamera
    ? existingCamera
    : new THREE.PerspectiveCamera(def.fov, aspect, 0.1, 200);
  camera.fov = def.fov;
  camera.aspect = aspect;
  camera.near = 0.1;
  camera.far = 200;
  camera.up.set(0, 1, 0);
  camera.position.set(def.pos[0], def.pos[1], def.pos[2]);
  camera.lookAt(def.target[0], def.target[1], def.target[2]);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  return {
    id, name: def.label || id, type: def.type, camera,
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

/** Aim-screenshot camera: low behind the thrower, down the sheet to the house. */
export function aimCameraRig(existingCamera) {
  return perspectiveRig('aim', existingCamera);
}

/** Live-aiming camera behind the hack (interactive mouse aim, thrower visible). */
export function aimLiveCameraRig(existingCamera) {
  return perspectiveRig('aim-live', existingCamera);
}

/**
 * Thrower PiP camera for the aim screenshot: hack delivery pose framed for
 * THROWER_PIP_RECT (260x170 at x 12, y 64). Render with that viewport/scissor
 * (WebGL y from bottom: FRAME_H - rect.y - rect.h); rig.pipRect carries it.
 */
export function throwerCameraRig(existingCamera) {
  const rig = perspectiveRig('thrower', existingCamera, THROWER_PIP_RECT.w / THROWER_PIP_RECT.h);
  rig.pipRect = { ...THROWER_PIP_RECT };
  return rig;
}

/** Replay camera: high near-top-down on the house (~24deg from vertical). */
export function replayCameraRig(existingCamera) {
  return perspectiveRig('replay', existingCamera);
}

/** Cup camera: low hero angle on the foreground trophy podium. */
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
 * One live-follow step (3D FIX1 B): the camera keeps the broadcast rig's
 * exact offset from its target while the target X lerps (0.04/frame) toward
 * stone X + lead, clamped to [12, 34] so the house stays in frame at the end
 * of the delivery (house clear of the PiP at the clamp, FIX3 round2 rig).
 * Pass the previous
 * rig (or its target X) to continue the lerp. Mouse picking raycasts through
 * rig.camera, which is re-aimed every update, so picking follows the pan.
 */
export function liveFollowCameraRig(stone, previous) {
  const prevTargetX = previous && Array.isArray(previous.target)
    ? previous.target[0]
    : (Number.isFinite(previous) ? previous : CAMERA_RIGS.broadcast.target[0]);
  const rig = perspectiveRig('broadcast', previous && previous.camera);
  rig.id = 'live-follow';
  rig.name = 'live-follow';
  rig.target = [prevTargetX, CAMERA_RIGS.broadcast.target[1], CAMERA_RIGS.broadcast.target[2]];
  rig.pos = [
    rig.target[0] + BROADCAST_OFFSET[0],
    rig.target[1] + BROADCAST_OFFSET[1],
    rig.target[2] + BROADCAST_OFFSET[2],
  ];
  rig.update = (nextStone) => updateLiveFollowRig(rig, nextStone);
  return updateLiveFollowRig(rig, stone);
}

/** Advance a live-follow rig one frame toward the stone; no stone holds the target. */
export function updateLiveFollowRig(rig, stone) {
  const x = stoneXOf(stone);
  if (x != null) {
    rig.target[0] += (clampFollowX(x + LIVE_FOLLOW.stoneLeadX) - rig.target[0]) * LIVE_FOLLOW.lerp;
  }
  rig.pos = [
    rig.target[0] + BROADCAST_OFFSET[0],
    rig.target[1] + BROADCAST_OFFSET[1],
    rig.target[2] + BROADCAST_OFFSET[2],
  ];
  rig.camera.position.set(rig.pos[0], rig.pos[1], rig.pos[2]);
  rig.camera.lookAt(rig.target[0], rig.target[1], rig.target[2]);
  rig.camera.updateMatrixWorld(true);
  return rig;
}

/**
 * Rig by name for shots and live play: 'cover'/'broadcast', 'aim' (screenshot
 * house rig; 'aim-live' for interactive aiming), 'thrower' (aim PiP),
 * 'replay', 'cup', 'house' (aliases 'house-top', 'house-ortho', 'pip') and
 * 'live-follow' (options: { stone, previous }). An existing camera of the
 * matching type is reused when passed as options.camera.
 */
function cameraRigFor(name, options = {}) {
  const id = resolveCameraId(name);
  if (id === 'live-follow') return liveFollowCameraRig(options.stone, options.previous);
  if (id === 'house') return houseOrthoCameraRig(options.camera);
  if (id === 'thrower') return throwerCameraRig(options.camera);
  // The overhead rig is built by createOverheadCam. Callers that ask
  // for it by name get the broadcast rig only as a last resort; the
  // renderer substitutes the overhead camera before this runs.
  if (id === 'overhead') return perspectiveRig('broadcast', options.camera);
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
