export function createOverheadCam(THREE, sheet, opts) {
  const S = resolveSheet(sheet);
  const options = opts || {};
  const aspect = options.aspect > 0 ? options.aspect : 1280 / 800;
  const viewWidth = options.viewWidth > 0 ? options.viewWidth : 1280;
  const viewHeight = options.viewHeight > 0 ? options.viewHeight : 800;
  const insets = {
    top: clamp01(options.uiTop, 0.11),
    bottom: clamp01(options.uiBottom, 0.09),
  };
  const camera = new THREE.PerspectiveCamera(26, aspect, 0.08, 280);
  camera.name = 'overheadCam';
  const api = {
    camera,
    bounds: null,
    frameHouse() {
      return applyFilled(THREE, api, S, viewWidth, viewHeight, 'house', 61);
    },
    frameSheetFromHog() {
      return applySolved(THREE, api, S, viewWidth, viewHeight, hogTarget(S, viewWidth, viewHeight, insets));
    },
    frameAim() {
      return applyFilled(THREE, api, S, viewWidth, viewHeight, 'aim', 61);
    },
    frameCelebration() {
      return applySolved(THREE, api, S, viewWidth, viewHeight, celebrationTarget(S, viewWidth, viewHeight, insets));
    },
    /**
     * Closer Hội An frame. Same placeCamera as the sheet views
     * (near side +Z, looking toward -Z, camera.up +Y) so sheet +X
     * stays screen-right. Pitch stays inside 65–72. The look point
     * sits between the podium and the button so a natural ~2.4 m
     * trophy reads at least 200 px, with the house still to the right.
     */
    frameCupClose() {
      return applyCupClose(THREE, api, S, viewWidth, viewHeight);
    },
    pitchDeg() {
      return measurePitch(THREE, camera);
    },
    ringEllipseRatio(width, height) {
      return measureRing(THREE, camera, S, width || viewWidth, height || viewHeight).ratio;
    },
    measure(width, height) {
      const w = width || viewWidth;
      const h = height || viewHeight;
      const ring = measureRing(THREE, camera, S, w, h);
      const tee = projectGround(THREE, camera, S.teeX, 0);
      const ahead = projectGround(THREE, camera, S.teeX + 1, 0);
      const behind = projectGround(THREE, camera, S.teeX - 1, 0);
      const far = projectGround(THREE, camera, S.teeX, -1);
      const near = projectGround(THREE, camera, S.teeX, 1);
      const second = projectGround(THREE, camera, S.teeX, 7.1);
      const hog = projectGround(THREE, camera, S.hogX, 0);
      const back = projectGround(THREE, camera, S.backX, 0);
      const avail = Math.max(0.2, 1 - insets.top - insets.bottom);
      return {
        pitchDeg: measurePitch(THREE, camera),
        ringEllipseRatio: ring.verticalOverHorizontal,
        ringPx: { w: ring.pxW, h: ring.pxH },
        houseInside: ring.outside === 0,
        bounds: api.bounds,
        screenRightIsPlusX: ahead.x > behind.x,
        farSideIsUp: far.y > near.y,
        teeFrac: {
          x: tee.x * 0.5 + 0.5,
          y: 0.5 - tee.y * 0.5,
        },
        hogFrac: hog.x * 0.5 + 0.5,
        backFrac: back.x * 0.5 + 0.5,
        ringOfAvailable: ring.pxH / (avail * h),
        secondSheetVisible: Math.abs(second.x) <= 1 && Math.abs(second.y) <= 1 && second.z < 1,
        insets,
        ...sheetFill(THREE, camera, w, h),
      };
    },
  };
  api.frameHouse();
  return api;
}

const SHEET = {
  hackX: 1.22,
  hogX: 29.62,
  teeX: 36.02,
  backX: 37.85,
  backBoard: 38.62,
  halfWidth: 2.22,
  sideLine: 2.05,
  houseR: 1.829,
  stoneR: 0.292,
  stoneScale: 0.49658,
};

function num(value, fallback) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function clamp01(value, fallback) {
  const n = num(value, fallback);
  return Math.max(0, Math.min(0.45, n));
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

function playCenterNdc(insets) {
  const pixel = (insets.top + (1 - insets.bottom)) / 2;
  return 1 - 2 * pixel;
}

/**
 * House cover and replay. Pitch 61° (inside 58–65): still a sheet
 * from above, tilted enough that a standing body shows torso, both
 * legs and shoes. Tee stays near 70% of the width.
 */
function houseTarget(S, viewWidth, viewHeight, insets) {
  const avail = Math.max(0.2, 1 - insets.top - insets.bottom);
  return {
    name: 'house',
    pitch: 61,
    fov: 24,
    ndcX: 0.40,
    ndcY: playCenterNdc(insets),
    ringPx: 0.60 * avail * viewHeight,
    x0: S.teeX - S.houseR * 2.4,
    x1: S.teeX + S.houseR * 1.35,
    z0: -(S.halfWidth + 0.55),
    z1: S.halfWidth + 0.55,
  };
}

/** Hog line through the back line, sheet still running left to right. */
function hogTarget(S, viewWidth, viewHeight, insets) {
  return spanTarget(S, viewWidth, viewHeight, insets, 'hog', 62, S.hogX, S.backX);
}

/** Skip's aim: hog line to back line, pitch inside 58–65. */
function aimTarget(S, viewWidth, viewHeight, insets) {
  return spanTarget(S, viewWidth, viewHeight, insets, 'aim', 60, S.hogX - 0.15, S.backX + 0.2);
}

function spanTarget(S, viewWidth, viewHeight, insets, name, pitch, xLeft, xRight) {
  // Tee sits at 70% of the width. The hog-to-tee run then starts near 7%.
  const pxPerM = ((0.70 - 0.07) * viewWidth) / Math.max(0.5, S.teeX - S.hogX);
  const ringPx = pxPerM * S.houseR * 2 * 0.93;
  return {
    name,
    pitch,
    fov: 26,
    ndcX: 0.40,
    ndcY: playCenterNdc(insets),
    ringPx,
    x0: xLeft,
    x1: xRight,
    z0: -(S.halfWidth + 0.45),
    z1: S.halfWidth + 0.45,
  };
}

/** Same horizontal sheet, with room beside the rings for a trophy. */
function celebrationTarget(S, viewWidth, viewHeight, insets) {
  const house = houseTarget(S, viewWidth, viewHeight, insets);
  return {
    ...house,
    name: 'celebration',
    pitch: 69,
    ringPx: house.ringPx * 0.86,
    x1: S.teeX + S.houseR * 1.85,
    z0: -(S.halfWidth + 1.15),
  };
}

/** Podium in buildCup: (33.08, 1.72), mesh crown about 2.4 m. */
const CUP_TROPHY_BOX = Object.freeze({
  min: [33.08 - 1.02, 0, 1.72 - 0.72],
  max: [33.08 + 1.02, 2.4, 1.72 + 0.72],
});

function applyCupClose(THREE, api, S, viewWidth, viewHeight) {
  const camera = api.camera;
  const pitchDeg = 66;
  const pitch = pitchDeg * Math.PI / 180;
  camera.fov = 32;
  camera.aspect = viewWidth / viewHeight;
  let lookX = 35.05;
  let lookZ = 0.35;
  let height = 10.2;
  let proj = null;
  for (let i = 0; i < 18; i++) {
    placeCamera(camera, lookX, lookZ, height, pitch);
    proj = projectAabb(THREE, camera, CUP_TROPHY_BOX, viewWidth, viewHeight);
    if (!proj || proj.h < 8) {
      height *= 0.92;
      continue;
    }
    const errH = Math.log(proj.h / 250);
    height *= Math.exp(errH * 0.5);
    height = Math.max(6.2, Math.min(16, height));
    lookX += (proj.cx / viewWidth - 0.30) * 1.6;
    if (proj.y < 108) lookZ -= 0.12;
    else if (proj.y + proj.h > 680) lookZ += 0.1;
  }
  placeCamera(camera, lookX, lookZ, height, pitch);
  proj = projectAabb(THREE, camera, CUP_TROPHY_BOX, viewWidth, viewHeight);
  api.bounds = {
    x0: CUP_TROPHY_BOX.min[0] - 0.4,
    x1: S.teeX + S.houseR * 0.8,
    z0: -0.6,
    z1: CUP_TROPHY_BOX.max[2] + 0.4,
    pitch: pitchDeg,
    lookX,
    lookZ,
    name: 'cup',
  };
  const measured = api.measure(viewWidth, viewHeight);
  measured.trophyPx = proj;
  return measured;
}

/**
 * Tight overhead: pitch stays in 58–65, the 12-ft ring is about 40%
 * of the frame width, the far crowd is a thin top band and the near
 * board is a thin bottom band. lookX, lookZ, height and fov are fit
 * together; pitch is fixed so the sheet still reads as top-down.
 */
function applyFilled(THREE, api, S, viewWidth, viewHeight, name, pitchDeg) {
  const camera = api.camera;
  const pitch = pitchDeg * Math.PI / 180;
  // ~40% house width. A slightly wider ring is what lets the
  // 5 m sheet span the frame with a <=12% far band and a <=8% near band.
  const farTarget = 0.10;
  const nearTarget = 0.935;
  const ringTarget = 0.42 * viewWidth;
  camera.fov = 22;
  camera.aspect = viewWidth / viewHeight;
  let lookX = S.teeX - 0.2;
  let lookZ = -0.15;
  let height = 11;
  for (let i = 0; i < 60; i++) {
    placeCamera(camera, lookX, lookZ, height, pitch);
    const tee = projectGround(THREE, camera, S.teeX, 0);
    const ring = measureRing(THREE, camera, S, viewWidth, viewHeight);
    const far = projectGround(THREE, camera, S.teeX, -2.5);
    const near = projectGround(THREE, camera, S.teeX, 2.5);
    const farY = 0.5 - far.y * 0.5;
    const nearY = 0.5 - near.y * 0.5;
    const ndcErr = tee.x - 0.40;
    const widthErr = ring.pxW > 1 ? Math.log(ring.pxW / ringTarget) : 1;
    const farErr = farY - farTarget;
    const nearErr = nearY - nearTarget;
    const bandErr = (nearY - farY) - (nearTarget - farTarget);
    lookX += ndcErr * 5.5 * 0.6;
    lookZ += (farErr + nearErr) * 0.5 * 2.4;
    // Width pulls height out; a short ice band pulls height in.
    height *= Math.exp(widthErr * 0.42 - bandErr * 0.35);
    camera.fov = Math.max(14, Math.min(40, camera.fov * Math.exp(bandErr * 0.28)));
    height = Math.max(4.2, Math.min(26, height));
    if (Math.abs(ndcErr) < 0.008 && Math.abs(widthErr) < 0.025
      && Math.abs(farErr) < 0.015 && Math.abs(nearErr) < 0.015) break;
  }
  placeCamera(camera, lookX, lookZ, height, pitch);
  api.bounds = {
    x0: S.teeX - S.houseR * 2.6,
    x1: S.backX + 0.4,
    z0: -2.5,
    z1: 2.5,
    pitch: pitchDeg,
    lookX,
    lookZ,
    name,
  };
  return api.measure(viewWidth, viewHeight);
}

function sheetFill(THREE, camera, viewWidth, viewHeight) {
  const edge = [];
  for (let i = 0; i <= 24; i++) edge.push([-2 + (44 * i) / 24, -2.5]);
  for (let i = 1; i <= 6; i++) edge.push([42, -2.5 + (5 * i) / 6]);
  for (let i = 1; i <= 24; i++) edge.push([42 - (44 * i) / 24, 2.5]);
  for (let i = 1; i < 6; i++) edge.push([-2, 2.5 - (5 * i) / 6]);
  const projected = [];
  for (let i = 0; i < edge.length; i++) {
    const v = projectGround(THREE, camera, edge[i][0], edge[i][1]);
    projected.push({
      x: (v.x * 0.5 + 0.5) * viewWidth,
      y: (0.5 - v.y * 0.5) * viewHeight,
      behind: v.z > 1 || Math.abs(v.x) > 8 || Math.abs(v.y) > 8,
    });
  }
  const poly = clipPoly(projected.filter((p) => !p.behind), viewWidth, viewHeight);
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < poly.length; i++) {
    if (poly[i].y < minY) minY = poly[i].y;
    if (poly[i].y > maxY) maxY = poly[i].y;
  }
  const area = Math.abs(shoelace(poly));
  return {
    iceFraction: area / (viewWidth * viewHeight),
    farBand: poly.length ? minY / viewHeight : 1,
    nearBand: poly.length ? (viewHeight - maxY) / viewHeight : 1,
  };
}

function clipPoly(points, viewWidth, viewHeight) {
  const edges = [
    { inside: (p) => p.x >= 0, cross: (a, b) => lerpPt(a, b, (0 - a.x) / (b.x - a.x)) },
    { inside: (p) => p.x <= viewWidth, cross: (a, b) => lerpPt(a, b, (viewWidth - a.x) / (b.x - a.x)) },
    { inside: (p) => p.y >= 0, cross: (a, b) => lerpPt(a, b, (0 - a.y) / (b.y - a.y)) },
    { inside: (p) => p.y <= viewHeight, cross: (a, b) => lerpPt(a, b, (viewHeight - a.y) / (b.y - a.y)) },
  ];
  let poly = points.map((p) => ({ x: p.x, y: p.y }));
  for (let e = 0; e < edges.length; e++) {
    const edge = edges[e];
    const next = [];
    for (let i = 0; i < poly.length; i++) {
      const cur = poly[i];
      const prev = poly[(i + poly.length - 1) % poly.length];
      if (edge.inside(cur)) {
        if (!edge.inside(prev)) next.push(edge.cross(prev, cur));
        next.push(cur);
      } else if (edge.inside(prev)) next.push(edge.cross(prev, cur));
    }
    poly = next;
    if (!poly.length) break;
  }
  return poly;
}

function lerpPt(a, b, t) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function shoelace(poly) {
  let sum = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum * 0.5;
}

function applySolved(THREE, api, S, viewWidth, viewHeight, target) {
  const camera = api.camera;
  camera.fov = target.fov;
  camera.aspect = viewWidth / viewHeight;
  const pitch = target.pitch * Math.PI / 180;
  let lookX = S.teeX;
  let lookZ = 0;
  let height = 16;
  let prevErr = Infinity;
  for (let i = 0; i < 28; i++) {
    placeCamera(camera, lookX, lookZ, height, pitch);
    const tee = projectGround(THREE, camera, S.teeX, 0);
    const ring = measureRing(THREE, camera, S, viewWidth, viewHeight);
    const errX = tee.x - target.ndcX;
    const errY = tee.y - target.ndcY;
    const errS = ring.pxH > 1 ? Math.log(ring.pxH / target.ringPx) : 1;
    const err = Math.abs(errX) + Math.abs(errY) + Math.abs(errS);
    // Moving the look point the same way as the tee's screen error
    // recenters the tee. A positive ring error means the camera is too close.
    const gain = err < prevErr ? 1 : 0.45;
    const spanX = Math.max(2, target.x1 - target.x0);
    const spanZ = Math.max(1, target.z1 - target.z0);
    lookX += errX * spanX * 0.55 * gain;
    lookZ -= errY * spanZ * 0.55 * gain;
    height *= Math.exp(errS * 0.65 * gain);
    height = Math.max(4, Math.min(80, height));
    prevErr = err;
    if (err < 0.012) break;
  }
  placeCamera(camera, lookX, lookZ, height, pitch);
  api.bounds = {
    x0: target.x0,
    x1: target.x1,
    z0: target.z0,
    z1: target.z1,
    pitch: target.pitch,
    lookX,
    lookZ,
    name: target.name,
  };
  return api.measure(viewWidth, viewHeight);
}

/**
 * Sheet +X (hack toward the button) runs to screen right.
 * The camera sits on the near side (+Z, where the neighbouring sheet is)
 * and looks toward the far side (-Z), pitched down. camera.up stays
 * world +Y so a standing player's head, torso and legs all read.
 */
function placeCamera(camera, lookX, lookZ, height, pitchRad) {
  const ground = height / Math.tan(pitchRad);
  camera.up.set(0, 1, 0);
  camera.position.set(lookX, height, lookZ + ground);
  camera.lookAt(lookX, 0, lookZ);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
}

function projectGround(THREE, camera, x, z) {
  const v = new THREE.Vector3(x, 0, z);
  v.project(camera);
  return v;
}

function projectPx(THREE, camera, x, y, z, viewWidth, viewHeight) {
  const v = new THREE.Vector3(x, y, z);
  v.project(camera);
  return {
    behind: v.z > 1,
    x: (v.x * 0.5 + 0.5) * viewWidth,
    y: (0.5 - v.y * 0.5) * viewHeight,
  };
}

function projectAabb(THREE, camera, box, viewWidth, viewHeight) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const x of [box.min[0], box.max[0]]) {
    for (const y of [box.min[1], box.max[1]]) {
      for (const z of [box.min[2], box.max[2]]) {
        const p = projectPx(THREE, camera, x, y, z, viewWidth, viewHeight);
        if (p.behind) return null;
        if (p.x < x0) x0 = p.x;
        if (p.y < y0) y0 = p.y;
        if (p.x > x1) x1 = p.x;
        if (p.y > y1) y1 = p.y;
      }
    }
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2 };
}

function measurePitch(THREE, camera) {
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  const horiz = Math.hypot(dir.x, dir.z);
  return Math.atan2(-dir.y, horiz) * 180 / Math.PI;
}

/** Pixel ellipse of the 12-ft ring. verticalOverHorizontal is screen Y over screen X. */
function measureRing(THREE, camera, S, viewWidth, viewHeight) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let outside = 0;
  const steps = 72;
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const v = projectGround(
      THREE,
      camera,
      S.teeX + S.houseR * Math.cos(a),
      S.houseR * Math.sin(a),
    );
    if (Math.abs(v.x) > 1 || Math.abs(v.y) > 1 || v.z > 1) outside += 1;
    if (v.x < minX) minX = v.x;
    if (v.x > maxX) maxX = v.x;
    if (v.y < minY) minY = v.y;
    if (v.y > maxY) maxY = v.y;
  }
  const pxW = (maxX - minX) * 0.5 * viewWidth;
  const pxH = (maxY - minY) * 0.5 * viewHeight;
  const verticalOverHorizontal = pxH / Math.max(pxW, 1e-6);
  const ratio = Math.min(pxW, pxH) / Math.max(pxW, pxH, 1e-6);
  return { ratio, verticalOverHorizontal, pxW, pxH, outside };
}
