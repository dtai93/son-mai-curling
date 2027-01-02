/** Hack camera rig: aim, live-aim and thrower PiP rigs behind the hack.
 * Extracted verbatim from
 * broadcast-cameras-3d-follow-aim-house-pip-replay.js (FIX9 Part A);
 * FIX5 rig numbers unchanged. No imports: the shared perspectiveRig
 * builder arrives through the createHackCam binder. */

/** Aim-screenshot thrower picture-in-picture (3D FIX1 B): hack delivery pose. */
export const THROWER_PIP_RECT = Object.freeze({ x: 12, y: 64, w: 260, h: 170 });
/** Aim / aim-live / thrower rig definitions, exactly as in CAMERA_RIGS. */
export const HACK_RIG_DEFS = Object.freeze({
  // Target tilted down (FIX9 Part D) so the thrower sits cleanly above
    // the 62px aim footer at y738; pos/fov unchanged, sizes unchanged.
    aim: Object.freeze({ type: 'perspective', label: 'behind-thrower-hanoi', pos: [-4.4, 2.35, 1.95], target: [12, -1.9, -0.2], fov: 45 }),
  'aim-live': Object.freeze({ type: 'perspective', pos: [-8.0, 4.0, 6.0], target: [14.0, 0.0, -1.0], fov: 44 }),
  thrower: Object.freeze({ type: 'perspective', pos: [2.7, 1.7, 2.3], target: [0.45, 0.35, 0], fov: 38 }),
});

export function createHackCam(deps) {
  const { perspectiveRig } = deps;

  /** Aim-screenshot camera: low behind the thrower, down the sheet to the house. */
  function aimCameraRig(existingCamera) {
    return perspectiveRig('aim', HACK_RIG_DEFS.aim, existingCamera);
  }

  /** Live-aiming camera behind the hack (interactive mouse aim, thrower visible). */
  function aimLiveCameraRig(existingCamera) {
    return perspectiveRig('aim-live', HACK_RIG_DEFS['aim-live'], existingCamera);
  }

  /**
   * Thrower PiP camera for the aim screenshot: hack delivery pose framed for
   * THROWER_PIP_RECT (260x170 at x 12, y 64). Render with that viewport/scissor
   * (WebGL y from bottom: FRAME_H - rect.y - rect.h); rig.pipRect carries it.
   */
  function throwerCameraRig(existingCamera) {
    const rig = perspectiveRig('thrower', HACK_RIG_DEFS.thrower, existingCamera, THROWER_PIP_RECT.w / THROWER_PIP_RECT.h);
    rig.pipRect = { ...THROWER_PIP_RECT };
    return rig;
  }

  return { aimCameraRig, aimLiveCameraRig, throwerCameraRig };
}
