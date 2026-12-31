/** Broadcast cameras: high three-quarter cover rig over the lacquer arena, plus world-to-screen projection for layout sidecars. */

import * as THREE from '../vendor/three.module.min.js';

export const FRAME_W = 1280;
export const FRAME_H = 800;

/** M1 cover camera: elevated broadcast view, house right of centre (spec section 5). */
export function coverCameraRig() {
  const pos = [18.5, 11, 14];
  const target = [30, 0, 0];
  const fov = 35;
  const camera = new THREE.PerspectiveCamera(fov, FRAME_W / FRAME_H, 0.1, 200);
  camera.position.set(pos[0], pos[1], pos[2]);
  camera.lookAt(target[0], target[1], target[2]);
  camera.updateMatrixWorld(true);
  return { camera, pos, target, fov };
}

/** Project a world point (metres, Y up) to 1280x800 frame pixels. */
export function projectToScreen(camera, x, y, z) {
  camera.updateMatrixWorld(true);
  const view = new THREE.Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse);
  const behind = view.z > 0;
  const ndc = new THREE.Vector3(x, y, z).project(camera);
  return {
    x: (ndc.x * 0.5 + 0.5) * FRAME_W,
    y: (0.5 - ndc.y * 0.5) * FRAME_H,
    behind,
  };
}
