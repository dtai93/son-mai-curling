/** Sheet 3D renderer: WebGL context, hall light, and the ice sheet scene. */
import * as THREE from '../../vendor/three.module.min.js';

export const contexts = new WeakMap();

export function initContext(canvas, deps) {
  const { FRAME_W, FRAME_H, coverCameraRig, buildArenaSheet, buildLacquerLanes3D, buildIceWearOverlay, buildWeightZoneBands3D, buildSweptVsUnsweptPaths3D } = deps;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    if (!renderer.getContext()) throw new Error('no WebGL context returned');
  } catch (err) {
    throw new Error(`renderFrame3D: WebGL context creation failed (${err && err.message ? err.message : err})`);
  }
  renderer.setPixelRatio(1);
  renderer.setSize(FRAME_W, FRAME_H, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#BFE3F2');

  const hemisphere = new THREE.HemisphereLight('#FFFFFF', '#C8B8A0', 0.9); scene.add(hemisphere);

  const sun = new THREE.DirectionalLight('#FFF6E0', 2.2);
  sun.position.set(24 - 10, 24, 14);
  sun.target.position.set(24, 0, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  // Orthographic frustum sized to cover roughly X -2..42, Z -8..8 around (24,0,0).
  sun.shadow.camera.left = -24;
  sun.shadow.camera.right = 24;
  sun.shadow.camera.top = 16;
  sun.shadow.camera.bottom = -16;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 80;
  sun.shadow.bias = -0.0005;
  sun.shadow.radius = 2;
  scene.add(sun);
  scene.add(sun.target);

  const arena = buildArenaSheet();
  if (arena && arena.isObject3D && arena.parent !== scene) scene.add(arena);

  const rim = new THREE.DirectionalLight('#FFFFFF', 0.4);
  rim.position.set(38, 14, -16);
  rim.target.position.set(28, 0, 0);
  scene.add(rim);
  scene.add(rim.target);

  const stonesGroup = new THREE.Group();
  stonesGroup.name = 'stones-3d';
  scene.add(stonesGroup);

  const peopleGroup = new THREE.Group();
  peopleGroup.name = 'curlers-3d';
  scene.add(peopleGroup);

  const lanesGroup = buildLacquerLanes3D([], 0.6); scene.add(lanesGroup);
  const iceWearGroup = buildIceWearOverlay(null); scene.add(iceWearGroup);
  const bandsGroup = buildWeightZoneBands3D(THREE); scene.add(bandsGroup);
  const pathsGroup = buildSweptVsUnsweptPaths3D({}); scene.add(pathsGroup);
  const rig = coverCameraRig();
  const ctx = { renderer, scene, rig, arena, stonesGroup, peopleGroup, lanesGroup, iceWearGroup, pathsGroup, bandsGroup, rigs: {}, lights: { hemisphere, sun }, hallGroup: null, hallId: null, stagingGroup: null, stagingKey: null, stagingInfo: {}, stonePool: null, iceWeatherGroup: null, iceWeatherKey: null, iceWeatherInfo: null };
  contexts.set(canvas, ctx);
  return ctx;
}

/** Project a world AABB {min,max} to a screen bbox {x,y,w,h}. */
