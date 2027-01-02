/** Broadcast cameras: cover, aim, replay, cup, house-top orthographic and live-follow rigs over the lacquer arena, plus world-to-screen projection for layout sidecars. */

import * as THREE from '../vendor/three.module.min.js';
import { SHEET } from './config.js';
import {
  HOUSE_PIP_RECT,
  HOUSE_CAM_HALF_WIDTH_M,
  HOUSE_CAM_HALF_HEIGHT_M,
} from './house-cam-measures-cm-distances.js';
import {
  FRAME_W,
  FRAME_H,
  CAMERA_CYCLE_ORDER,
  LIVE_FOLLOW,
  resolveCameraId,
  nextCameraId,
  createOverheadCam,
} from './camera/overhead-cam.js';
import { THROWER_PIP_RECT, HACK_RIG_DEFS, createHackCam } from './camera/hack-cam.js';

export {
  FRAME_W,
  FRAME_H,
  CAMERA_CYCLE_ORDER,
  LIVE_FOLLOW,
  THROWER_PIP_RECT,
  resolveCameraId,
  nextCameraId,
};

/** House Cam PiP rectangle, re-exported so the integrator wires viewport and overlay from one place. */
export { HOUSE_PIP_RECT };

const overheadCam = createOverheadCam({
  THREE,
  SHEET,
  HOUSE_PIP_RECT,
  HOUSE_CAM_HALF_WIDTH_M,
  HOUSE_CAM_HALF_HEIGHT_M,
});
const hackCam = createHackCam({ perspectiveRig: overheadCam.perspectiveRig });

const {
  coverCameraRig,
  broadcastCameraRig,
  replayCameraRig,
  cupCameraRig,
  houseOrthoCameraRig,
  houseCameraRig,
  liveFollowCameraRig,
  updateLiveFollowRig,
  projectToScreen,
} = overheadCam;
const { aimCameraRig, aimLiveCameraRig, throwerCameraRig } = hackCam;

export {
  coverCameraRig,
  broadcastCameraRig,
  aimCameraRig,
  aimLiveCameraRig,
  throwerCameraRig,
  replayCameraRig,
  cupCameraRig,
  houseOrthoCameraRig,
  houseCameraRig,
  liveFollowCameraRig,
  updateLiveFollowRig,
  projectToScreen,
};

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
  broadcast: overheadCam.rigDefs.broadcast,
  aim: HACK_RIG_DEFS.aim,
  'aim-live': HACK_RIG_DEFS['aim-live'],
  thrower: HACK_RIG_DEFS.thrower,
  replay: overheadCam.rigDefs.replay,
  cup: overheadCam.rigDefs.cup,
  house: overheadCam.rigDefs.house,
});

/** Broadcast pos-minus-target offset; live follow keeps this exact offset. */
export const BROADCAST_OFFSET = overheadCam.BROADCAST_OFFSET;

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
  return overheadCam.perspectiveRig(id, CAMERA_RIGS[id], options.camera);
}
export { cameraRigFor };
