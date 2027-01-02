/** Live camera behind the hack, looking down the sheet toward the house.
 * Sheet +X runs from the hack to the button. World is Y-up; sheet Y is
 * world Z. lookAt is the only orientation — there is no second yaw.
 */
export function createHackCam(THREE, sheet, opts) {
  const options = opts || {};
  const aspect = options.aspect > 0 ? options.aspect : 1280 / 800;
  const camera = new THREE.PerspectiveCamera(options.fov || 46, aspect, 0.1, 200);
  camera.name = 'hackCam';
  applyHackCam(camera, null, sheet, options);
  return camera;
}

export function applyHackCam(camera, state, sheet, opts) {
  const options = opts || {};
  const hackX = sheet && Number.isFinite(sheet.hackX) ? sheet.hackX : 1.22;
  const teeX = sheet && Number.isFinite(sheet.teeX) ? sheet.teeX : 36.02;
  camera.fov = options.fov || 46;
  if (options.aspect > 0) camera.aspect = options.aspect;
  camera.up.set(0, 1, 0);
  camera.position.set(hackX - 2.6, 1.85, 0);
  camera.lookAt(teeX - 2.0, 0.45, 0);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  return camera;
}
