/** Overhead / broadcast camera rig: cover, replay, cup, house-top
 * orthographic and live-follow rigs, the C-key cycle, and world-to-screen
 * projection. Extracted verbatim from
 * broadcast-cameras-3d-follow-aim-house-pip-replay.js (FIX9 Part A);
 * FIX5 rig numbers unchanged. No imports: THREE/SHEET and the House Cam
 * PiP constants arrive through the createOverheadCam binder. */

export const FRAME_W = 1280;
export const FRAME_H = 800;

/**
 * Live-play camera cycle for the C key (spec M3):
 * broadcast -> aim -> house top -> replay -> broadcast ...
 */
export const CAMERA_CYCLE_ORDER = Object.freeze(['broadcast', 'aim', 'house', 'replay']);

/** Live-follow target clamp and per-frame lerp factor (spec section 5). */
export const LIVE_FOLLOW = Object.freeze({ minTargetX: 12, maxTargetX: 34, lerp: 0.04, stoneLeadX: 2 });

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
};

export function resolveCameraId(name) {
  return RIG_ALIASES[String(name || '').toLowerCase()] || 'broadcast';
}

/** Next rig id in the C-key cycle; non-cycle rigs (cup, live-follow) restart at broadcast. */
export function nextCameraId(current) {
  const id = resolveCameraId(current);
  const i = CAMERA_CYCLE_ORDER.indexOf(id);
  return CAMERA_CYCLE_ORDER[(i + 1) % CAMERA_CYCLE_ORDER.length];
}
/**
 * Bind the overhead/broadcast rig code. rigDefs carries the broadcast,
 * replay, cup and house definitions exactly as they stood in
 * CAMERA_RIGS; perspectiveRig is shared with the hack rig
 * (camera/hack-cam.js) through the integrator.
 */
export function createOverheadCam(deps) {
  const {
    THREE,
    SHEET,
    HOUSE_PIP_RECT,
    HOUSE_CAM_HALF_WIDTH_M,
    HOUSE_CAM_HALF_HEIGHT_M,
  } = deps;

  const rigDefs = {
  // FIX9 Part J: "seen from above" cover camera (~79deg pitch, from
  // PART-J-camera-linescore.patch): sheet horizontal, house big and
  // round, all 3 slim players' bodies/pants/both legs/brooms still
  // read, crimson boards + crowd strip visible at the top edge.
  broadcast: Object.freeze({ type: 'perspective', label: 'broadcast-dalat', pos: [35.65, 10.85, 2.15], target: [35.30, 0.40, 0.20], fov: 32.0 }),
  replay: Object.freeze({ type: 'perspective', label: 'house-topdown-hue', pos: [33.5, 11, 4.5], target: [35.4, 0, 0], fov: 38 }),
  cup: Object.freeze({ type: 'perspective', label: 'podium-hero-hoian', pos: [32.2, 4.2, 7.2], target: [35.5, 0.75, 0], fov: 40 }),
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
  };

  /** Broadcast pos-minus-target offset; live follow keeps this exact offset. */
  const BROADCAST_OFFSET = Object.freeze([
    rigDefs.broadcast.pos[0] - rigDefs.broadcast.target[0],
    rigDefs.broadcast.pos[1] - rigDefs.broadcast.target[1],
    rigDefs.broadcast.pos[2] - rigDefs.broadcast.target[2],
  ]);

  function perspectiveRig(id, def, existingCamera, aspect = FRAME_W / FRAME_H) {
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
    return perspectiveRig('broadcast', rigDefs.broadcast, existingCamera);
  }

  /** Broadcast rig; same camera as the cover rig, named for live play. */
  function broadcastCameraRig(existingCamera) {
    return perspectiveRig('broadcast', rigDefs.broadcast, existingCamera);
  }
  /** Replay camera: high near-top-down on the house (~24deg from vertical). */
  function replayCameraRig(existingCamera) {
    return perspectiveRig('replay', rigDefs.replay, existingCamera);
  }

  /** Cup camera: low hero angle on the foreground trophy podium. */
  function cupCameraRig(existingCamera) {
    return perspectiveRig('cup', rigDefs.cup, existingCamera);
  }
  /**
   * House Cam orthographic camera straight down above the button, sheet +X up
   * in the PiP. Render it into HOUSE_PIP_RECT (note: WebGL viewport y is from
   * the bottom, so viewport y = FRAME_H - rect.y - rect.h) and draw
   * drawHouseCamOverlay from house-cam-measures-cm-distances.js on the HUD.
   */
  function houseOrthoCameraRig(existingCamera) {
    const def = rigDefs.house;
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
  function houseCameraRig(existingCamera) {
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
  function liveFollowCameraRig(stone, previous) {
    const prevTargetX = previous && Array.isArray(previous.target)
      ? previous.target[0]
      : (Number.isFinite(previous) ? previous : rigDefs.broadcast.target[0]);
    const rig = perspectiveRig('broadcast', rigDefs.broadcast, previous && previous.camera);
    rig.id = 'live-follow';
    rig.name = 'live-follow';
    rig.target = [prevTargetX, rigDefs.broadcast.target[1], rigDefs.broadcast.target[2]];
    rig.pos = [
      rig.target[0] + BROADCAST_OFFSET[0],
      rig.target[1] + BROADCAST_OFFSET[1],
      rig.target[2] + BROADCAST_OFFSET[2],
    ];
    rig.update = (nextStone) => updateLiveFollowRig(rig, nextStone);
    return updateLiveFollowRig(rig, stone);
  }

  /** Advance a live-follow rig one frame toward the stone; no stone holds the target. */
  function updateLiveFollowRig(rig, stone) {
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

  return {
    rigDefs,
    BROADCAST_OFFSET,
    perspectiveRig,
    coverCameraRig,
    broadcastCameraRig,
    replayCameraRig,
    cupCameraRig,
    houseOrthoCameraRig,
    houseCameraRig,
    liveFollowCameraRig,
    updateLiveFollowRig,
    projectToScreen,
  };
}
