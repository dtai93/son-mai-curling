export function createOverheadCam(THREE, sheet, opts) {
  const S = resolveSheet(sheet);
  const options = opts || {};
  const aspect = options.aspect > 0 ? options.aspect : 1280 / 800;
  const viewWidth = options.viewWidth > 0 ? options.viewWidth : 1280;
  const viewHeight = options.viewHeight > 0 ? options.viewHeight : 800;
  const camera = new THREE.PerspectiveCamera(28, aspect, 0.08, 280);
  camera.name = 'overheadCam';
  const api = {
    camera,
    bounds: null,
    frameHouse() {
      return applyFrame(THREE, api, S, houseBounds(S));
    },
    frameSheetFromHog() {
      return applyFrame(THREE, api, S, hogBounds(S));
    },
    frameCelebration() {
      return applyFrame(THREE, api, S, celebrationBounds(S));
    },
    pitchDeg() {
      return measurePitch(THREE, camera);
    },
    ringEllipseRatio(width, height) {
      return measureRing(THREE, camera, S, width || viewWidth, height || viewHeight).ratio;
    },
    measure(width, height) {
      const ring = measureRing(THREE, camera, S, width || viewWidth, height || viewHeight);
      return {
        pitchDeg: measurePitch(THREE, camera),
        ringEllipseRatio: ring.ratio,
        ringPx: { w: ring.pxW, h: ring.pxH },
        houseInside: ring.outside === 0,
        bounds: api.bounds,
        screenUpIsPlusX: sheetPlusXIsScreenUp(THREE, camera, S),
      };
    },
  };
  api.frameHouse();
  return api;
}

import { SHEET } from '../config.js';

function num(value, fallback) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function resolveSheet(sheet) {
  const live = SHEET;
  const src = sheet && typeof sheet === 'object' ? sheet : live;
  return {
    hackX: num(src.hackX, live.hackX),
    hogX: num(src.hogX, live.hogX),
    teeX: num(src.teeX, live.teeX),
    backX: num(src.backX, live.backX),
    backBoard: num(src.backBoard, live.backBoard),
    halfWidth: num(src.halfWidth, live.halfWidth),
    sideLine: num(src.sideLine, live.sideLine),
    houseR: num(src.houseR, live.houseR),
    stoneR: num(src.stoneR, live.stoneR),
    stoneScale: num(src.stoneScale, live.stoneScale),
  };
}

/** Last 40% of hack-to-back, plus the 12-ft ring with margin. Pitch stays near vertical so the rings stay round. */
function houseBounds(S) {
  const span = S.backBoard - S.hackX;
  const margin = S.houseR * 0.22;
  return {
    x0: S.hackX + span * 0.6,
    x1: S.backBoard + S.houseR * 0.35,
    z0: -(S.houseR + margin),
    z1: S.houseR + margin,
    pitch: 86,
    fov: 26,
  };
}

/** Hog line through the back line, skip's view. Pitch stays at or above 70 degrees. */
function hogBounds(S) {
  const half = Math.max(S.halfWidth, S.sideLine) * 1.02;
  return {
    x0: S.hogX - 0.45,
    x1: S.backX + 0.4,
    z0: -half,
    z1: half,
    pitch: 78,
    fov: 28,
  };
}

/** High angle on the house, with open ice on -Z for a trophy beside the rings. */
function celebrationBounds(S) {
  const trophyRoom = 2.2;
  return {
    x0: S.teeX - S.houseR * 1.55,
    x1: S.teeX + S.houseR * 1.7,
    z0: -(S.houseR + trophyRoom),
    z1: S.houseR * 1.25,
    pitch: 84,
    fov: 26,
  };
}

function applyFrame(THREE, api, S, bounds) {
  const camera = api.camera;
  const lookX = (bounds.x0 + bounds.x1) / 2;
  const lookZ = (bounds.z0 + bounds.z1) / 2;
  const pitch = bounds.pitch * Math.PI / 180;
  camera.fov = bounds.fov;
  camera.up.set(1, 0, 0);
  let lo = 4;
  let hi = 110;
  for (let i = 0; i < 24; i++) {
    const height = (lo + hi) / 2;
    placeCamera(camera, lookX, lookZ, height, pitch);
    if (maxCornerNdc(THREE, camera, bounds) > 0.9) lo = height;
    else hi = height;
  }
  placeCamera(camera, lookX, lookZ, (lo + hi) / 2, pitch);
  api.bounds = {
    x0: bounds.x0,
    x1: bounds.x1,
    z0: bounds.z0,
    z1: bounds.z1,
    pitch: bounds.pitch,
    lookX,
    lookZ,
  };
  return api.measure();
}

/**
 * Sheet +X (hack toward the button) is world +X and screen up.
 * camera.up = (1, 0, 0). The camera sits on the hack side of the look
 * point so the view direction is +X and down; pitch is atan2 of that
 * direction, measured after lookAt rather than stored as a second angle.
 */
function placeCamera(camera, lookX, lookZ, height, pitchRad) {
  const ground = height / Math.tan(pitchRad);
  camera.up.set(1, 0, 0);
  camera.position.set(lookX - ground, height, lookZ);
  camera.lookAt(lookX, 0, lookZ);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
}

function maxCornerNdc(THREE, camera, bounds) {
  const corners = [
    [bounds.x0, bounds.z0],
    [bounds.x0, bounds.z1],
    [bounds.x1, bounds.z0],
    [bounds.x1, bounds.z1],
  ];
  let maxAbs = 0;
  for (let i = 0; i < corners.length; i++) {
    const v = new THREE.Vector3(corners[i][0], 0, corners[i][1]);
    v.project(camera);
    maxAbs = Math.max(maxAbs, Math.abs(v.x), Math.abs(v.y));
  }
  return maxAbs;
}

function measurePitch(THREE, camera) {
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  const horiz = Math.hypot(dir.x, dir.z);
  return Math.atan2(-dir.y, horiz) * 180 / Math.PI;
}

function sheetPlusXIsScreenUp(THREE, camera, S) {
  const ahead = new THREE.Vector3(S.teeX + 1, 0, 0);
  const behind = new THREE.Vector3(S.teeX - 1, 0, 0);
  ahead.project(camera);
  behind.project(camera);
  return ahead.y > behind.y;
}

/** Pixel ellipse of the 12-ft ring. NDC is not square on a 1280x800 view, so the ratio is in pixels. */
function measureRing(THREE, camera, S, viewWidth, viewHeight) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let outside = 0;
  const steps = 72;
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const v = new THREE.Vector3(
      S.teeX + S.houseR * Math.cos(a),
      0,
      S.houseR * Math.sin(a),
    );
    v.project(camera);
    if (Math.abs(v.x) > 1 || Math.abs(v.y) > 1) outside += 1;
    if (v.x < minX) minX = v.x;
    if (v.x > maxX) maxX = v.x;
    if (v.y < minY) minY = v.y;
    if (v.y > maxY) maxY = v.y;
  }
  const pxW = (maxX - minX) * 0.5 * viewWidth;
  const pxH = (maxY - minY) * 0.5 * viewHeight;
  const ratio = Math.min(pxW, pxH) / Math.max(pxW, pxH, 1e-6);
  return { ratio, pxW, pxH, outside };
}
