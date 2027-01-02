/** Lacquer Arena 3D scene entry: WebGL renderer, bright hall lighting with soft shadows, per-frame stone sync and a clean HUD overlay and four hall atmospheres. */

import * as THREE from '../vendor/three.module.min.js';
import { coverCameraRig, cameraRigFor, projectToScreen, FRAME_W, FRAME_H, THROWER_PIP_RECT } from './broadcast-cameras-3d-follow-aim-house-pip-replay.js';
import { buildLacquerLanes3D, updateLacquerLanes3D, knotWorldPositions } from './lacquer-memory-lanes-and-gold-jade-knot-3d-inlay.js';
import { buildSweptVsUnsweptPaths3D, updateSweptVsUnsweptPaths3D } from './swept-vs-unswept-paths-3d.js';
import { drawHouseCamOverlay, HOUSE_PIP_RECT } from './house-cam-measures-cm-distances.js';
import { predictShotTrajectory } from './physics-sim.js';
import { SHEET } from './config.js';
import { buildArenaSheet, updateArenaSheet } from './sheet-3d-ice-house-boards-and-stands.js';
import { syncStoneMeshes, abilityColorOf, createStoneMesh } from './stones-3d-granite-with-team-handles.js';
import { syncCurlers3D } from './low-poly-curlers-3d-jackets-pants-two-legs.js';
import { drawHud3D, coveredArea } from './hud-3d-clean-scoreboard-call-card-hints.js';
import { buildHallAtmosphere, applyHallAtmosphere, HALL_ATMOSPHERES, updateArenaDetail } from './halls-3d-dalat-hanoi-hue-lanterns-hoian.js';
import { inlayTilesForState } from './lacquer-inlay-ice.js';
import { buildShotStaging3D, drawShotStagingHud } from './shot-staging-replay-cup-aim-effects-3d.js';
import { buildWeightZoneBands3D, updateWeightZoneBands3D, WEIGHT_METER_RECT } from './weight-meter-guard-draw-takeout-zones.js';
import { SHOT_WHEEL_RECT, WHEEL_CALLS, wheelSegmentAngle } from './shot-wheel-eight-calls.js';
import { frostSparklePoints, iceReportFor } from './ice-report-hall-weather.js';
import { crowdReactionFor } from './momentum-crowd-roar.js';
import { cosmeticsForState } from './li-xi-shop-cosmetics.js';
import { drawPuzzleHub } from './puzzle-tournament-hub.js';

export { renderFrame3D, coverCameraRig, projectToScreen };

const contexts = new WeakMap();

function initContext(canvas) {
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
  const bandsGroup = buildWeightZoneBands3D(THREE); scene.add(bandsGroup);
  const pathsGroup = buildSweptVsUnsweptPaths3D({}); scene.add(pathsGroup);
  const rig = coverCameraRig();
  const ctx = { renderer, scene, rig, arena, stonesGroup, peopleGroup, lanesGroup, pathsGroup, bandsGroup, rigs: {}, lights: { hemisphere, sun }, hallGroup: null, hallId: null, stagingGroup: null, stagingKey: null, stagingInfo: {}, stonePool: null, iceWeatherGroup: null, iceWeatherKey: null, iceWeatherInfo: null };
  contexts.set(canvas, ctx);
  return ctx;
}

/** Project a world AABB {min,max} to a screen bbox {x,y,w,h}. */
function projectBox(camera, box) {
  if (!box || !box.min || !box.max) return null;
  let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
  for (const x of [box.min[0], box.max[0]]) {
    for (const y of [box.min[1], box.max[1]]) {
      for (const z of [box.min[2], box.max[2]]) {
        const pt = projectToScreen(camera, x, y, z);
        if (pt.behind) return null;
        x0 = Math.min(x0, pt.x); x1 = Math.max(x1, pt.x);
        y0 = Math.min(y0, pt.y); y1 = Math.max(y1, pt.y);
      }
    }
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** Project world points [[x,y,z],...] to screen points (spec sec9 sidecars). */
function projectPolygon(camera, points) {
  return points.map(([x, y, z]) => projectToScreen(camera, x, y, z));
}

/** Screen bbox of projected points; behind-camera points are excluded. */
function bboxOfPoints(points) {
  const front = points.filter((pt) => pt && !pt.behind);
  if (!front.length) return null;
  const xs = front.map((pt) => pt.x);
  const ys = front.map((pt) => pt.y);
  const x0 = Math.min(...xs); const y0 = Math.min(...ys);
  return { x: x0, y: y0, w: Math.max(...xs) - x0, h: Math.max(...ys) - y0 };
}

/** Decimate a sheet-space polyline [{x,y}] to <=max screen points, ends kept. */
function projectPath(camera, points, max = 161) {
  if (!points || !points.length) return [];
  const step = Math.max(1, Math.ceil((points.length - 1) / (max - 1)));
  const picked = [];
  for (let i = 0; i < points.length; i += step) picked.push(points[i]);
  if (picked[picked.length - 1] !== points[points.length - 1]) picked.push(points[points.length - 1]);
  return picked.map((pt) => projectToScreen(camera, pt.x, 0.02, pt.y));
}


/** Sutherland-Hodgman clip of a projected polygon to the 1280x800 frame,
 * so near-camera corners (cover ice projects to x=-12814) record the
 * visible polygon/bbox instead of a five-figure screen box. */
function clipToFrame(points) {
  const edges = [
    { inside: (pt) => pt.x >= 0, cross: (a, b) => lerpAt(a, b, (0 - a.x) / (b.x - a.x)) },
    { inside: (pt) => pt.x <= FRAME_W, cross: (a, b) => lerpAt(a, b, (FRAME_W - a.x) / (b.x - a.x)) },
    { inside: (pt) => pt.y >= 0, cross: (a, b) => lerpAt(a, b, (0 - a.y) / (b.y - a.y)) },
    { inside: (pt) => pt.y <= FRAME_H, cross: (a, b) => lerpAt(a, b, (FRAME_H - a.y) / (b.y - a.y)) },
  ];
  let poly = points.filter((pt) => pt && !pt.behind).map((pt) => ({ x: pt.x, y: pt.y, behind: false }));
  for (const edge of edges) {
    const next = [];
    for (let i = 0; i < poly.length; i++) {
      const cur = poly[i];
      const prev = poly[(i + poly.length - 1) % poly.length];
      if (edge.inside(cur)) {
        if (!edge.inside(prev)) next.push(edge.cross(prev, cur));
        next.push(cur);
      } else if (edge.inside(prev)) {
        next.push(edge.cross(prev, cur));
      }
    }
    poly = next;
    if (!poly.length) break;
  }
  return poly;
}

function lerpAt(a, b, t) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, behind: false };
}

/** Ice + far-house projected geometry for the layout sidecar (spec sec9).
 * Ice plane matches sheet-3d (x -2..42, z +-2.5); house is the 12-ft ring
 * around the button (SHEET.teeX, SHEET.houseR). */
function layoutSheet(camera) {
  // Sample the ice perimeter densely: low/behind cameras (cup hero,
  // aim behind-thrower) put some corners behind the camera, and a
  // 4-corner clip then collapses. Dense samples keep the visible
  // polygon honest for every rig (FIX2 A).
  const iceEdge = [];
  for (let i = 0; i <= 44; i++) iceEdge.push([-2 + i, 0, -2.5]);
  for (let i = 1; i <= 5; i++) iceEdge.push([42, 0, -2.5 + i]);
  for (let i = 1; i <= 44; i++) iceEdge.push([42 - i, 0, 2.5]);
  for (let i = 1; i < 5; i++) iceEdge.push([-2, 0, 2.5 - i]);
  const icePolygon = clipToFrame(projectPolygon(camera, iceEdge));
  const housePolygon = clipToFrame(projectPolygon(camera, Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2;
    return [SHEET.teeX + SHEET.houseR * Math.cos(a), 0.006, SHEET.houseR * Math.sin(a)];
  })));
  return {
    ice: { polygon: icePolygon, bbox: bboxOfPoints(icePolygon) },
    house: {
      centre: projectToScreen(camera, SHEET.teeX, 0.006, 0),
      radiusM: SHEET.houseR,
      ringsM: [SHEET.houseR, SHEET.ring8, SHEET.ring4, SHEET.buttonR],
      polygon: housePolygon,
      bbox: bboxOfPoints(housePolygon),
    },
  };
}

function layoutPeople(camera, people) {
  return people.map((person) => {
    const parts = {};
    for (const [name, box] of Object.entries(person.parts || {})) {
      parts[name] = projectBox(camera, box);
    }
    const rawBbox = projectBox(camera, person.bboxWorld) || parts.torso;
    // Aim thrower sits behind the M1 cover camera (aim rig lands in M3):
    // flag wholly off-frame figures instead of recording wrapped projections.
    const offFrame = !rawBbox || rawBbox.x + rawBbox.w < 0 || rawBbox.x > FRAME_W
      || rawBbox.y + rawBbox.h < 0 || rawBbox.y > FRAME_H;
    const bbox = offFrame ? null : rawBbox;
    return {
      role: person.role, team: person.team, pose: person.pose,
      x: person.x, z: person.z, yaw: person.yaw,
      heightM: person.heightM, shoulderM: person.shoulderM,
      headDiameterM: person.headDiameterM,
      shoulderHeadRatio: person.shoulderM / person.headDiameterM,
      screenHeightPx: bbox ? bbox.h : 0,
      jacketPattern: person.jacketPattern || null,
      jacketAccent: person.jacketAccent || null,
      broomHeadId: person.broomHeadId || null,
      offFrame, bbox, parts: offFrame ? {} : parts,
    };
  });
}

/** 3D-only cover staging: lanes cross under the moving stone (spec M3). */
function stagedLanes(s) {
  const d = s.delivery;
  const inlayTiles = inlayTilesForState(s);
  if (s.shotName !== 'cover' || !d) return { lanes: s.lanes || [], knots: s.knots || [], inlayTiles };
  // FIX2 A cover: knot sits clear of the moving stone (ahead + far side,
  // near frame centre) so no stone/label covers its centre; sweepers are
  // offset to the sides by the cast placement.
  const cx = d.x + 1.3; const cy = d.y - 0.85;
  const mk = (team, sign, age, strength) => ({ ownerId: team === 'hong' ? 31 : 32, team, age, strength,
    points: Array.from({length: 9}, (_, i) => { const t = i / 8;
      return { x: cx - 3.2 + 6.4 * t, y: cy + sign * (0.85 - 1.7 * t) }; }) });
  return { lanes: [mk('hong', 1, 0, 1.0), mk('bach', -1, 4, 0.35)], knots: [{ x: cx, y: cy, boost: 0.22 }], inlayTiles };
}
function pathData(s) {
  // FIX2 A replay: top-down before/after arrows carry the story; the
  // swept/unswept ribbons only clutter the house from above.
  if (s.shotName === 'replay') {
    return { sweptPoints: [], unsweptPoints: [], brushPoints: [],
      forecast: null, labelPaths: false };
  }
  const trail = (s.activeTrail && s.activeTrail.points) || [];
  let swept = trail.slice();
  let unswept = [];
  if (s.shotName === 'aim' || (!s.shotName && s.phase === 'aim')) {
    // FIX2 A/F1 aim: SWEPT solid gold (sweeping this draw carries it through
    // the house) vs UNSWEPT dashed white (dies on the tee), clearly
    // diverging; the single gradient forecast cone + oval landing zone
    // is built by shot staging, so the old dotted Monte Carlo fan is off.
    const base = { x: SHEET.hackX, y: 0,
      aimY: s.aimY == null ? -1.3 : s.aimY,
      weight: s.weight == null ? 0.39 : s.weight,
      spin: s.spin == null ? 1 : s.spin };
    try { unswept = predictShotTrajectory({ ...base, sweep: 0 }) || []; } catch (e) { unswept = []; }
    try { swept = predictShotTrajectory({ ...base, sweep: 0.3 }) || []; } catch (e) { swept = []; }
  } else if (s.shotName === 'cover' || s.delivery) {
    const base = { x: SHEET.hackX, y: 0, aimY: s.aimY == null ? 1.1 : s.aimY,
      weight: s.weight == null ? 0.27 : s.weight, spin: s.spin == null ? -1 : s.spin };
    try { unswept = predictShotTrajectory({ ...base, sweep: 0 }) || []; } catch (e) { unswept = []; }
    try {
      const cont = predictShotTrajectory({ ...base, sweep: s.sweepHeat == null ? 0.48 : s.sweepHeat }) || [];
      const lastX = swept.length ? swept[swept.length - 1].x : 0;
      swept = swept.concat(cont.filter((pt) => pt.x > lastX));
    } catch (e) { /* trail only */ }
  }
  const brush = trail.length > 4 ? [trail.filter((_, i) => i % 3 === 0).map((pt) => ({ x: pt.x + 0.35, y: pt.y + 0.18 })),
    trail.filter((_, i) => i % 3 === 0).map((pt) => ({ x: pt.x + 0.35, y: pt.y - 0.18 }))] : [];
  return { sweptPoints: swept, unsweptPoints: unswept, brushPoints: brush,
    forecast: null, // cone in shot-staging; no scattered-dot fan (FIX2 A)
    // FIX9 Part J: cover path tags are HUD pills at the sim end
    // points (NO SWEEP / SWEPT +<delta> m), not 3D sprites mid-path.
    labelPaths: false };
}
/**
 * Honest frame-area fractions (3D FIX1 B2/D + FIX3 item 1), ray-sampled
 * over the whole 1280x800 frame:
 * - ice: ray hits the ice plane within X -2..42, Z -2.5..2.5, excluding
 *   samples inside UI rectangles (lacquer border, walkway, stands and
 *   second sheet never count as ice).
 * - stands: ray passes over the far board into the stands/backdrop zone
 *   (ice-plane hit at Z < -2.5, or ray never descends). On the cover
 *   this is the crowd/stands strip area; FIX3 gate: <= 0.22 while
 *   ice >= 0.55. UI is not excluded here: the strip is backdrop
 *   whether or not a chip sits on it.
 */
function frameAreaFractions(camera, uiRects) {
  camera.updateMatrixWorld(true);
  const e = camera.matrixWorld.elements;
  const right = [e[0], e[1], e[2]];
  const up = [e[4], e[5], e[6]];
  const fwd = [-e[8], -e[9], -e[10]];
  const pos = camera.position;
  const tanHalf = Math.tan(((camera.fov || 44) * Math.PI) / 360);
  const aspect = FRAME_W / FRAME_H;
  const NX = 160;
  const NY = 100;
  let hit = 0;
  let stands = 0;
  for (let iy = 0; iy < NY; iy++) {
    const py = ((iy + 0.5) / NY) * FRAME_H;
    const ndcy = 1 - 2 * ((iy + 0.5) / NY);
    for (let ix = 0; ix < NX; ix++) {
      const px = ((ix + 0.5) / NX) * FRAME_W;
      const inUi = uiRects.some((r) => r && px >= r.x && px < r.x + r.w && py >= r.y && py < r.y + r.h);
      const ndcx = 2 * ((ix + 0.5) / NX) - 1;
      const dx = fwd[0] + right[0] * ndcx * tanHalf * aspect + up[0] * ndcy * tanHalf;
      const dy = fwd[1] + right[1] * ndcx * tanHalf * aspect + up[1] * ndcy * tanHalf;
      const dz = fwd[2] + right[2] * ndcx * tanHalf * aspect + up[2] * ndcy * tanHalf;
      if (dy >= -1e-9) { stands++; continue; }
      const t = -pos.y / dy;
      const x = pos.x + t * dx;
      const z = pos.z + t * dz;
      if (z < -2.5) stands++;
      else if (!inUi && x >= -2 && x <= 42 && z <= 2.5) hit++;
    }
  }
  return { ice: hit / (NX * NY), stands: stands / (NX * NY) };
}

function clampAimY(v) { return Math.max(-1.55, Math.min(1.55, v)); }

/** Render one 3D frame: arena, stones synced from state, scoreboard overlay, layout record. */
/** F3 world dressing: frost sparkle on humid Huế ice, glossy sheen
 * streaks on cold fast Đà Lạt ice (lighter on warm Hội An). Built from
 * the same ice report the physics prices; deterministic per hall/end. */
function buildIceWeather3D(report, seed) {
  const group = new THREE.Group();
  group.name = `ice-weather-${report.hallId}`;
  let sparkles = 0;
  let sheenStreaks = 0;
  if (report.frost >= 0.5) {
    const pts = frostSparklePoints((seed || 1) * 31 + report.end, 260);
    // Instanced discs, not Points: point sprites rasterise
    // nondeterministically under SwiftShader and break capture hashes.
    const sparkle = new THREE.InstancedMesh(
      new THREE.CircleGeometry(1, 6),
      new THREE.MeshBasicMaterial({
        color: '#FFFFFF', depthWrite: false,
      }),
      pts.length,
    );
    const m4 = new THREE.Matrix4();
    const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
    pts.forEach((pt, i) => {
      m4.compose(
        new THREE.Vector3(pt.x, 0.035, pt.y), quat,
        new THREE.Vector3(pt.r * 1.6, pt.r * 1.6, 1),
      );
      sparkle.setMatrixAt(i, m4);
    });
    sparkle.instanceMatrix.needsUpdate = true;
    sparkle.name = 'ice-frost-sparkle';
    sparkle.renderOrder = 4;
    group.add(sparkle);
    sparkles = pts.length;
  }
  if (report.gloss >= 0.5) {
    const streaks = report.gloss >= 0.8 ? 6 : 3;
    for (let i = 0; i < streaks; i++) {
      const len = 13 + (i % 3) * 5;
      const streak = new THREE.Mesh(
        new THREE.PlaneGeometry(len, 0.34 + (i % 2) * 0.22),
        new THREE.MeshBasicMaterial({
          color: '#DFF6FF', transparent: true,
          opacity: report.gloss >= 0.8 ? 0.13 : 0.09, // FIX4 5c: streaks alpha <= 0.15
          depthWrite: false, blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
        }),
      );
      streak.rotation.x = -Math.PI / 2;
      streak.rotation.z = -0.16 + i * 0.05;
      streak.position.set(13 + i * 4.4, 0.032, -1.25 + (i % 4) * 0.8);
      streak.name = 'ice-gloss-sheen';
      streak.renderOrder = 3;
      group.add(streak);
      sheenStreaks += 1;
    }
  }
  return { group, info: { hallId: report.hallId, gloss: report.gloss, frost: report.frost, sparkles, sheenStreaks } };
}

function renderFrame3D(canvas, hudCanvas, state) {
  if (!canvas) throw new Error('renderFrame3D: canvas is required');
  const s = state || {};
  const ctx = contexts.get(canvas) || initContext(canvas);
  const { renderer, scene, stonesGroup, peopleGroup, lanesGroup, pathsGroup } = ctx;
  // Aim screenshot uses the close house rig ('aim'); live aiming (cameraId
  // 'aim' with no shot staging) keeps the interactive hack rig ('aim-live').
  // FIX2 F5: live multicam replay drives the rig from the camera
  // state machine (CAM 1 broadcast / CAM 2 house top-down / CAM 3
  // stone-follow); the staged replay shot is frozen on CAM 2.
  const multicamRig = s.phase === 'replay' && s.replayMulticam
    ? s.replayMulticam.rig : null;
  const shotId = s.shotName
    ? ({ cover: 'broadcast', aim: 'aim', replay: 'replay', cup: 'cup' }[s.shotName] || s.cameraId || 'broadcast')
    : (multicamRig || (s.cameraId === 'aim' ? 'aim-live' : (s.cameraId || 'broadcast')));
  const followStone = s.delivery || s.replayFollowStone || null;
  if (!ctx.rigs[shotId]) ctx.rigs[shotId] = cameraRigFor(shotId, { stone: followStone });
  const rig = ctx.rigs[shotId];
  if (rig.camera && rig.camera.layers) rig.camera.layers.enable(1);
  if (rig.update && followStone) rig.update(followStone);
  ctx.rig = rig;

  const stones = Array.isArray(s.stones) ? s.stones : [];
  // FIX4 items 3/5c: numbered badges on the counting stones.
  // Cover/replay: closest three stones in the house numbered 1/2/3;
  // cup: closest two (the final scoring read beside the podium).
  const rankCount = s.shotName === 'cup' ? 2 : 3;
  const countingRanks = new Map(stones
    .filter((st) => st && st.alive !== false
      && Math.hypot(st.x - SHEET.teeX, st.y) <= SHEET.houseR)
    .sort((a, b) => Math.hypot(a.x - SHEET.teeX, a.y)
      - Math.hypot(b.x - SHEET.teeX, b.y))
    .slice(0, rankCount)
    .map((st, i) => [st.id, i + 1]));
  // Keep the stone mesh pool across frames (FIX2 F2): without it every
  // frame minted fresh meshes and a stale ability aura could never
  // switch off. syncStoneMeshes returns the pool map to hand back.
  ctx.stonePool = syncStoneMeshes(stonesGroup, stones, ctx.stonePool || undefined, cosmeticsForState(s), countingRanks);

  const staged = stagedLanes(s);
  updateLacquerLanes3D(lanesGroup, staged, 0.6);
  const paths = pathData(s);
  updateSweptVsUnsweptPaths3D(pathsGroup, paths,
    (s.shotName === 'aim' || s.phase === 'aim') ? { swept: { glow: false, widthM: 0.07 } } : {});
  // FIX9 Part J: real swept-vs-unswept endpoint distance + faint
  // ghost stone (same 3D stone, opacity 0.35) where the unswept
  // sim stops, cover only. Ghost is layer 1 (main view only, never
  // in the HOUSE CAM PiP) with cloned materials so the shared stone
  // materials stay opaque.
  const sweptEndPt = paths.sweptPoints.length
    ? paths.sweptPoints[paths.sweptPoints.length - 1] : null;
  const unsweptEndPt = paths.unsweptPoints.length
    ? paths.unsweptPoints[paths.unsweptPoints.length - 1] : null;
  const sweepDeltaM = (sweptEndPt && unsweptEndPt)
    ? Math.hypot(sweptEndPt.x - unsweptEndPt.x, sweptEndPt.y - unsweptEndPt.y)
    : null;
  if (s.shotName === 'cover' && unsweptEndPt) {
    const ghostTeam = (s.delivery && s.delivery.team) || s.thrower || 'hong';
    if (!ctx.ghostStone || ctx.ghostStone.userData.team !== ghostTeam) {
      if (ctx.ghostStone) ctx.scene.remove(ctx.ghostStone);
      const ghost = createStoneMesh(ghostTeam);
      ghost.name = 'unswept-ghost-stone';
      ghost.traverse((obj) => {
        obj.layers.set(1);
        if (obj.name === 'rank-badge' || obj.name === 'ability-aura') obj.visible = false;
        if (obj.isMesh) {
          obj.castShadow = false;
          obj.receiveShadow = false;
          obj.material = obj.material.clone();
          obj.material.transparent = true;
          obj.material.opacity = obj.name === 'contact-shadow' ? 0.18 : 0.35;
          obj.material.depthWrite = false;
          obj.renderOrder = 11;
        }
      });
      ctx.ghostStone = ghost;
      ctx.scene.add(ghost);
    }
    ctx.ghostStone.visible = true;
    ctx.ghostStone.position.set(unsweptEndPt.x, 0.01, unsweptEndPt.y);
  } else if (ctx.ghostStone) {
    ctx.ghostStone.visible = false;
  }
  // FIX2 F1/H: glowing weight bands on the ice + stop line + target
  // ring, only on the aim decision (cover stays clean).
  const bandsInfo = updateWeightZoneBands3D(ctx.bandsGroup, s);
  // FIX2 A cup: winners are Hong Hac (RED jackets). The staged state
  // thrower is Bach (hammer), which made the celebrating cast jade;
  // override the cast team only, HUD/state untouched.
  const people = syncCurlers3D(peopleGroup,
    s.shotName === 'cup' ? { ...s, thrower: 'hong' } : s) || [];

  // Frozen shot staging (M5): replay flakes/ghosts/streak, cup trophy/
  // fireworks/plates, aim forecast. Rebuilt only when the shot changes.
  const stagingKey = s.shotName || 'play';
  if (ctx.stagingKey !== stagingKey) {
    if (ctx.stagingGroup) scene.remove(ctx.stagingGroup);
    const staging = buildShotStaging3D(s);
    ctx.stagingGroup = staging.group;
    ctx.stagingInfo = staging.info;
    scene.add(ctx.stagingGroup);
    ctx.stagingKey = stagingKey;
  }

  // Hall + arena detail before the first render (was after, forcing a
  // second render). Jumbotron score comes from this same state.
  const hallId = ({ cover: 'da-lat', aim: 'ha-noi', replay: 'hue', cup: 'cuu-long' }[s.shotName]) || s.hallId || 'da-lat';
  const jumboScore = {
    hong: s.totals && Number.isFinite(s.totals.hong) ? s.totals.hong : null,
    bach: s.totals && Number.isFinite(s.totals.bach) ? s.totals.bach : null,
    end: Number.isFinite(s.end) ? s.end : null,
    thrower: s.thrower || null,
  };
  const hallKey = hallId + '|' + JSON.stringify(jumboScore);
  if (ctx.hallKey !== hallKey) {
    if (ctx.hallGroup) ctx.scene.remove(ctx.hallGroup);
    ctx.hallGroup = buildHallAtmosphere(hallId, jumboScore);
    ctx.scene.add(ctx.hallGroup);
    applyHallAtmosphere(ctx.scene, ctx.lights, hallId);
    ctx.hallId = hallId;
    ctx.hallKey = hallKey;
  }
  // Deterministic capture clock for staged shots; live play uses the
  // match clock. Celebrate (confetti) only on the cup shot.
  const bobT = s.shotName ? 1.7
    : (Number.isFinite(s.clock) ? s.clock : performance.now() / 1000);
  // FIX2 B: LED board scroll (deterministic on the frozen clock) and
  // per-hall ice tint.
  if (ctx.hallGroup && ctx.hallGroup.userData.ledTextures) {
    for (const tex of ctx.hallGroup.userData.ledTextures) {
      tex.offset.x = -((bobT * 0.035) % 1);
    }
  }
  const iceTint = (HALL_ATMOSPHERES[hallId] || {}).iceTint;
  if (iceTint && ctx.arena) {
    for (const name of ['ice', 'second-ice']) {
      const mesh = ctx.arena.getObjectByName(name);
      if (mesh && mesh.material && mesh.material.color) mesh.material.color.set(iceTint);
    }
  }
  // F3: ice weather in the world + matching ice roughness (glossy cold
  // Đà Lạt vs matte frosted Huế). Report hall is the physics hall for
  // staged shots (cover Đà Lạt) and the live hall otherwise; the art
  // hall drives it on aim/replay so frost shows on the Huế replay.
  const weatherHall = s.shotName === 'replay' ? 'hue'
    : s.shotName === 'aim' ? 'ha-noi'
      : s.shotName === 'cover' ? 'da-lat'
        : (s.hallId || hallId);
  const weatherReport = iceReportFor(weatherHall, s.end || 1, s.stonesThrown || 0);
  const weatherKey = `${weatherHall}|${weatherReport.end}`;
  if (ctx.iceWeatherKey !== weatherKey) {
    if (ctx.iceWeatherGroup) ctx.scene.remove(ctx.iceWeatherGroup);
    const built = buildIceWeather3D(weatherReport, s.seed || 1);
    ctx.iceWeatherGroup = built.group;
    ctx.iceWeatherInfo = built.info;
    ctx.scene.add(ctx.iceWeatherGroup);
    ctx.iceWeatherKey = weatherKey;
  }
  if (ctx.arena) {
    const iceMesh = ctx.arena.getObjectByName('ice');
    if (iceMesh && iceMesh.material) {
      iceMesh.material.roughness = weatherReport.gloss >= 0.8 ? 0.1
        : weatherReport.frost >= 0.5 ? 0.42 : 0.22;
    }
  }
  // FIX2 A: near-walkway Tet pots / bench coaches sit in the aim and
  // cup foregrounds covering thrower/trophy; hall Tet decor replaces
  // them on those shots. FIX3 item 7: the pink peach-blossom pots also
  // land as a stray balloon cluster at the replay bottom-right, so
  // replay hides the flower pots and the hall peach trees too (proper
  // decor stays on cover/cup, outside the sheet). Restored otherwise.
  if (ctx.arena) {
    const foregroundClear = s.shotName === 'aim' || s.shotName === 'cup'
      || s.shotName === 'replay';
    const flowers = ctx.arena.getObjectByName('tet-flowers');
    if (flowers) flowers.visible = !foregroundClear;
    const bench = ctx.arena.getObjectByName('team-bench');
    if (bench) bench.visible = s.shotName !== 'cup';
    // FIX4 item 3b: tight cup hero frame - no far second sheet and
    // no broadcast camera rig in frame; restored on every other shot.
    const secondSheet = ctx.arena.getObjectByName('second-sheet');
    if (secondSheet) secondSheet.visible = s.shotName !== 'cup';
    const camOperator = ctx.arena.getObjectByName('broadcast-camera-operator');
    if (camOperator) camOperator.visible = s.shotName !== 'cup';
    // Crowd/stands become a soft background strip on cup: pushed
    // back, lowered and compressed so the band is <= 25% of frame
    // height behind the winners (projected in layout.cupMetrics).
    const stands = ctx.arena.getObjectByName('stands');
    if (stands) {
      // Scale about the house-end pivot (36, -4), not the origin:
      // world = (0.75x + 9, 0.75y - 0.3, 0.75z - 3.2) on cup.
      const cupStrip = s.shotName === 'cup';
      stands.position.set(cupStrip ? 9 : 0, cupStrip ? -0.3 : 0, cupStrip ? -3.2 : 0);
      stands.scale.setScalar(cupStrip ? 0.75 : 1);
    }
  }
  if (ctx.hallGroup) {
    const cupShot = s.shotName === 'cup';
    const crowdFaces = ctx.hallGroup.getObjectByName('crowd-faces');
    if (crowdFaces) {
      crowdFaces.position.set(cupShot ? 9 : 0, cupShot ? -0.3 : 0, cupShot ? -3.2 : 0);
      crowdFaces.scale.setScalar(cupShot ? 0.75 : 1);
    }
    for (const name of ['cameras-photographers', 'foreground-depth']) {
      const obj = ctx.hallGroup.getObjectByName(name);
      if (obj) obj.visible = !cupShot;
    }
  }
  if (ctx.hallGroup) {
    const hidePeach = s.shotName === 'replay';
    ctx.hallGroup.traverse((obj) => {
      if (obj.name === 'peach-blossom-tree') obj.visible = !hidePeach;
    });
  }
  updateArenaSheet(ctx.arena, bobT);
  // FIX2 F4: momentum crowd reaction (standing wave/flags/phones)
  // from the same needle the cover bar draws.
  const crowdReaction = crowdReactionFor(s, bobT);
  if (ctx.hallGroup) {
    updateArenaDetail(ctx.hallGroup, bobT, {
      celebrate: s.shotName === 'cup', crowd: crowdReaction,
    });
  }
  const crowdDrawn = (ctx.hallGroup && ctx.hallGroup.userData.crowdReaction) || crowdReaction;

  let pip = null;
  // FIX2 A: House Cam top-right on cover/aim/replay; the aim thrower
  // inset is removed (the thrower is big in the main behind-hack view).
  const showPip = (s.shotName === 'cover' || s.shotName === 'aim'
    || s.shotName === 'replay' || !s.shotName)
    && !s.shopOpen && s.phase !== 'over'; // F6 shop panel owns top-right
  const showThrowerPip = false;
  const renderPips = () => {
    if (showPip) {
      if (!ctx.rigs.house) ctx.rigs.house = cameraRigFor('house');
      if (ctx.rigs.house.camera && ctx.rigs.house.camera.layers) {
        ctx.rigs.house.camera.layers.disable(1);
      }
      // FIX9 Part J: cover HOUSE CAM ~15% smaller (280x234 at
      // 988,64, top-right under the 56px linescore bar); aim/replay
      // keep 330x240. WebGL PiP viewport matches the overlay rect.
      const r = s.shotName === 'cover'
        ? { x: 988, y: 64, w: 280, h: 234 } : HOUSE_PIP_RECT;
      renderer.setScissorTest(true);
      renderer.setScissor(r.x, FRAME_H - r.y - r.h, r.w, r.h);
      renderer.setViewport(r.x, FRAME_H - r.y - r.h, r.w, r.h);
      renderer.render(scene, ctx.rigs.house.camera);
    }
    if (showThrowerPip) {
      if (!ctx.rigs.thrower) ctx.rigs.thrower = cameraRigFor('thrower');
      const r = THROWER_PIP_RECT;
      renderer.setScissorTest(true);
      renderer.setScissor(r.x, FRAME_H - r.y - r.h, r.w, r.h);
      renderer.setViewport(r.x, FRAME_H - r.y - r.h, r.w, r.h);
      renderer.render(scene, ctx.rigs.thrower.camera);
    }
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, FRAME_W, FRAME_H);
  };
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, FRAME_W, FRAME_H);
  renderer.render(scene, rig.camera);
  renderPips();
  const hudCtx = hudCanvas && hudCanvas.getContext ? hudCanvas.getContext('2d') : null;
  if (hudCtx) hudCtx.clearRect(0, 0, FRAME_W, FRAME_H);
  const sheet = layoutSheet(rig.camera);
  const peopleLayout = layoutPeople(rig.camera, people);
  const knots = knotWorldPositions(staged);
  const stoneR0 = SHEET.stoneR * SHEET.stoneScale;
  const stoneLayout = stones.map((stone) => ({
    id: stone.id, team: stone.team, x: stone.x, y: stone.y,
    rank: countingRanks.get(stone.id) || null,
    screen: projectToScreen(rig.camera, stone.x, 0.06, stone.y),
    bbox: projectBox(rig.camera, {
      min: [stone.x - stoneR0, 0, stone.y - stoneR0],
      max: [stone.x + stoneR0, 0.115, stone.y + stoneR0],
    }),
    // FIX2 F2: armed/active ability on this stone, as drawn (aura).
    ...(stone.ability ? {
      ability: {
        id: (stone.ability && typeof stone.ability === 'object')
          ? (stone.ability.id || stone.ability.skipId || null) : stone.ability,
        color: abilityColorOf(stone.ability, stone.team),
      },
    } : {}),
  }));
  // Ability aura screen boxes (ring radius stoneR + 0.19 m halo), so
  // shots-check can gate that the armed stone really glows in frame.
  const abilityAuras = stoneLayout.filter((st) => st.ability).map((st) => ({
    name: 'ability-aura',
    kind: 'ability-aura',
    stoneId: st.id,
    team: st.team,
    abilityId: st.ability.id,
    color: st.ability.color,
    screen: st.screen,
    bbox: projectBox(rig.camera, {
      min: [st.x - stoneR0 - 0.19, 0, st.y - stoneR0 - 0.19],
      max: [st.x + stoneR0 + 0.19, 0.17, st.y + stoneR0 + 0.19],
    }),
  }));
  // UI must not cover house ring, stones in/near the house, the moving
  // stone, the knot or people: HUD legend/bubble/tags place around these.
  const avoidRects = [sheet.house.bbox]
    .concat(stoneLayout.filter((st) => st.bbox
      && (Math.hypot(st.x - SHEET.teeX, st.y) <= SHEET.houseR + stoneR0
        || (s.delivery && st.id === s.delivery.id))).map((st) => st.bbox))
    .concat(knots.map((k) => projectBox(rig.camera,
      { min: [k.x - 0.55, 0, k.z - 0.55], max: [k.x + 0.55, 0.02, k.z + 0.55] })))
    .concat(peopleLayout.filter((person) => !person.offFrame && person.bbox)
      .map((person) => person.bbox))
    .filter(Boolean);
  // FIX9 Part E: clean cover ice. The lacquer lane sheen and the
  // pearl / eggshell inlay tiles stay fully visible in 3D, but no
  // floating lacquer text pills are populated on the cover shot;
  // their legend lives in the cover Tier-1 footer instead. The
  // FIX9 Part G: the FORECAST line lives inside HOUSE CAM, not on
  // the ice (see coverForecast below).
  const coverTags = [];
  // FIX5 item 5: sweep call anchor = moving stone screen point;
  // shine streaks sit under the sweepers' brooms (bbox feet).
  const sweepAnchor = s.delivery
    ? projectToScreen(rig.camera, s.delivery.x, 0.06, s.delivery.y) : null;
  const sweepStreakAnchors = peopleLayout
    .filter((p) => p.role === 'sweeper' && !p.offFrame && p.bbox)
    .map((p) => ({ x: p.bbox.x + p.bbox.w * 0.72, y: p.bbox.y + p.bbox.h - 14 }));
  const coverForecast = (() => {
      // FIX5 item 7: selected plan's real Monte Carlo forecast.
      // Path = simulatePlanOutcomes plan.path from the moving stone
      // on; ghost = plan stop (stopX/stopY); tag = stopCm + the
      // plan forecast inHousePct, same values as the plan card.
      if (s.shotName !== 'cover' || !s.delivery) return null;
      const plans = Array.isArray(s.planOutcomes) ? s.planOutcomes : [];
      const plan = plans.find((p) => p.selected || p.id === s.callId) || plans[0];
      if (!plan || !Array.isArray(plan.path) || plan.stopX == null) return null;
      const pts = plan.path.filter((p) => p && p.x >= s.delivery.x - 0.05);
      if (pts.length < 2) return null;
      const inHousePct = Math.round(plan.inHousePct != null ? plan.inHousePct
        : (plan.forecast && plan.forecast.inHousePct) || 0);
      return {
        points: pts.map((p) => projectToScreen(rig.camera, p.x, 0.03, p.y)),
        ghost: projectToScreen(rig.camera, plan.stopX, 0.03, plan.stopY),
        stopCm: plan.stopCm, inHousePct,
        label: `FORECAST \u00b7 ${plan.stopCm} cm \u00b7 ${inHousePct}% IN HOUSE`,
      };
    })();
  // FIX9 Part I/J: cover HOUSE CAM stacks header, clipped diagram,
  // FORECAST row and SHOT ROCK pill without overlap, now ~15%
  // smaller than Part I's 330x275 (280x234 at 988,64, anchored
  // top-right under the 56px linescore bar, covering no stone,
  // player or house at the from-above camera); aim/replay keep
  // the 330x240 rect.
  const pipRect = showPip
    ? (s.shotName === 'cover' ? { x: 988, y: 64, w: 280, h: 234 } : HOUSE_PIP_RECT)
    : null;
  // FIX9 Part J path tags at the real sim end points.
  const coverPathTags = (s.shotName === 'cover' && sweptEndPt && unsweptEndPt
    && sweepDeltaM != null) ? [
    { id: 'no-sweep', text: 'NO SWEEP', ink: '#FFFFFF', border: '#FFFFFF',
      anchor: projectToScreen(rig.camera, unsweptEndPt.x, 0.06, unsweptEndPt.y),
      offsets: [[-190, -64], [56, -64], [-190, 36], [56, 36], [-80, -96], [-80, 64]] },
    { id: 'swept', text: `SWEPT +${sweepDeltaM.toFixed(2)} m`,
      ink: '#F2D16B', border: '#F2C14E',
      anchor: projectToScreen(rig.camera, sweptEndPt.x, 0.06, sweptEndPt.y),
      offsets: [[-210, 52], [48, 52], [-210, -84], [48, -84], [-90, 84], [-90, -116]] },
  ] : [];
  const pathTagAvoid = stoneLayout.filter((st) => st.bbox).map((st) => st.bbox)
    .concat(peopleLayout.filter((p) => !p.offFrame && p.bbox).map((p) => p.bbox));
  const hud = drawHud3D(hudCtx, s, { shot: s.shotName, cover: s.shotName === 'cover',
    hallId, // FIX9 Part L: the cover is the End 8 last stone of the Tết Cup
    // final, which the tour map (shot 4) and puzzle #36 place at Hội An;
    // the cover badge names that final venue. Hall art/lighting unchanged.
    hallName: s.shotName === 'cover' ? 'Hội An Lantern Sheet'
      : (HALL_ATMOSPHERES[hallId] || {}).name || hallId,
    pip: showPip, pipRect,
    avoidRects, coverTags, inlays: staged.inlayTiles.length > 0,
    sweepAnchor, sweepStreakAnchors,
    // FIX9 Part K: every shot passes its own physics-computed
    // swept-vs-unswept endpoint distance (aim used to fall back to
    // the stale 0.84 constant in the HUD).
    sweepDeltaM: sweepDeltaM != null ? sweepDeltaM : undefined,
    pathTags: coverPathTags, pathTagAvoid,
    forecastTagRect: (() => {
      // Same tag geometry shot staging draws (anchor = forecast mean),
      // so the HUD aim detail pill sits under the real tag.
      if (s.shotName !== 'aim') return undefined;
      const fc = s.landingForecast || {};
      const mean = (fc.mean && Number.isFinite(fc.mean.x)) ? fc.mean : { x: 35.44, y: -0.22 };
      const anchor = projectToScreen(rig.camera, mean.x, 0.05, mean.y);
      if (!anchor || anchor.behind) return undefined;
      const lx = Math.max(430, Math.min(760, anchor.x - 222));
      const ly = Math.max(110, anchor.y - 64);
      return { x: lx, y: ly, w: 196, h: 44 };
    })(),
    coverForecast });
  if (showPip && hudCtx) {
    pip = drawHouseCamOverlay(hudCtx, stones, coverForecast
      ? { rect: pipRect,
        forecastLine: `FORECAST ${coverForecast.stopCm} cm \u00b7 ${coverForecast.inHousePct}% IN HOUSE` }
      : {});
  }
  const tags = hud.uiRects.filter((r) => r.name.startsWith('cover-tag-'))
    .map((r) => ({ text: r.label || r.name, x: r.x, y: r.y, w: r.w, h: r.h }));
  const stagingHud = drawShotStagingHud(hudCtx, s,
    (x, y, z) => projectToScreen(rig.camera, x, y, z));
  if (showThrowerPip && hudCtx) {
    const r = THROWER_PIP_RECT;
    hudCtx.strokeStyle = '#C9A227';
    hudCtx.lineWidth = 3;
    hudCtx.strokeRect(r.x + 1.5, r.y + 1.5, r.w - 3, r.h - 3);
    hudCtx.fillStyle = 'rgba(122,23,18,0.92)';
    hudCtx.fillRect(r.x, r.y + r.h - 26, r.w, 26);
    hudCtx.fillStyle = '#F2D16B';
    hudCtx.font = 'bold 15px system-ui, sans-serif';
    hudCtx.textAlign = 'center';
    hudCtx.textBaseline = 'middle';
    hudCtx.fillText('THROWER · HACK', r.x + r.w / 2, r.y + r.h - 12);
  }

  const throwerRect = showThrowerPip
    ? { name: 'thrower-pip', ...THROWER_PIP_RECT, opaque: 1 } : null;
  // FIX9 Part F: the Puzzle & Tournament Hub is a full-screen in-game
  // screen drawn over the HUD; while it is open it owns the UI rects,
  // texts and tap targets (the 3D scene/replay state underneath and
  // its layout fields stay recorded for the structural gates).
  const hubInfo = (s.hub && s.hub.open && hudCtx) ? drawPuzzleHub(hudCtx, s) : null;
  const allUi = hubInfo ? hubInfo.rects
    : hud.uiRects.concat(stagingHud.rects, throwerRect ? [throwerRect] : []);
  // FIX2 F1 input surface for the 3D renderer: wheel segments and the
  // vertical meter are real buttons; sheet drag aims by screen x.
  if (s.phase === 'aim' || s.shotName === 'aim') {
    const cx = SHOT_WHEEL_RECT.x + SHOT_WHEEL_RECT.w / 2;
    const cy = SHOT_WHEEL_RECT.y + SHOT_WHEEL_RECT.h / 2;
    const buttons = WHEEL_CALLS.map((call, i) => {
      const a = wheelSegmentAngle(i);
      const bx = cx + Math.cos(a) * SHOT_WHEEL_RECT.w * 0.34 - 34;
      const by = cy + Math.sin(a) * SHOT_WHEEL_RECT.h * 0.34 - 34;
      return { id: `wheel:${call.id}`, x: bx, y: by, w: 68, h: 68 };
    });
    buttons.push({ id: 'weight-meter', ...WEIGHT_METER_RECT });
    // FIX2 F2: ability cards are tap targets (id ability:<team>) for
    // the coordinator's arm/activate wiring; geometry matches the HUD.
    for (const card of hud.abilityCards || []) {
      buttons.push({ id: `ability:${card.team}`, x: card.x, y: card.y, w: card.w, h: card.h });
    }
    s.ui = {
      buttons,
      view: { sheet: { x: 0, y: 48, w: FRAME_W, h: FRAME_H - 92 } },
      cam: { toWorld: (px) => [SHEET.hackX, clampAimY((px - 640) / 350)] },
    };
  }
  // FIX2 F6: shop cells / daily row / mode strip are real tap targets.
  if (hubInfo) {
    s.ui = {
      buttons: hubInfo.buttons,
      view: { sheet: { x: 0, y: 0, w: FRAME_W, h: FRAME_H } },
      cam: { toWorld: (px) => [SHEET.hackX, clampAimY((px - 640) / 350)] },
    };
  } else if (hud.shopButtons && hud.shopButtons.length) {
    const existing = (s.ui && s.ui.buttons) || [];
    s.ui = {
      buttons: existing.concat(hud.shopButtons),
      view: (s.ui && s.ui.view) || { sheet: { x: 0, y: 48, w: FRAME_W, h: FRAME_H - 92 } },
      cam: (s.ui && s.ui.cam) || { toWorld: (px) => [SHEET.hackX, clampAimY((px - 640) / 350)] },
    };
  }
  const areaFractions = frameAreaFractions(rig.camera, allUi);
  const actualIce = areaFractions.ice;
  s.layout = {
    camera: { name: rig.name, id: rig.id, pos: rig.pos.slice(), target: rig.target.slice(), fov: rig.fov },
    ice: sheet.ice,
    house: sheet.house,
    stones: stoneLayout,
    people: peopleLayout,
    pip,
    knots: knots.map((k) => ({
      x: k.x, z: k.z,
      screen: projectToScreen(rig.camera, k.x, 0.02, k.z),
      bbox: projectBox(rig.camera, { min: [k.x - 0.55, 0, k.z - 0.55], max: [k.x + 0.55, 0.02, k.z + 0.55] }),
    })),
    lanes: staged.lanes.map((l) => ({
      team: l.team, points: l.points.length, screen: projectPath(rig.camera, l.points),
    })),
    paths: { swept: paths.sweptPoints.length, unswept: paths.unsweptPoints.length,
      sweptPoints: projectPath(rig.camera, paths.sweptPoints),
      unsweptPoints: projectPath(rig.camera, paths.unsweptPoints),
      sweptEnd: paths.sweptPoints.length ? projectToScreen(rig.camera, paths.sweptPoints[paths.sweptPoints.length-1].x, 0.02, paths.sweptPoints[paths.sweptPoints.length-1].y) : null,
      unsweptEnd: paths.unsweptPoints.length ? projectToScreen(rig.camera, paths.unsweptPoints[paths.unsweptPoints.length-1].x, 0.02, paths.unsweptPoints[paths.unsweptPoints.length-1].y) : null,
      sweptEndWorld: sweptEndPt ? { x: sweptEndPt.x, y: sweptEndPt.y } : null,
      unsweptEndWorld: unsweptEndPt ? { x: unsweptEndPt.x, y: unsweptEndPt.y } : null,
      deltaM: sweepDeltaM,
      ghostStone: (s.shotName === 'cover' && unsweptEndPt)
        ? { x: unsweptEndPt.x, y: unsweptEndPt.y, opacity: 0.35,
          team: (s.delivery && s.delivery.team) || s.thrower || 'hong' } : null,
      tags: hud.pathTags || [] },
    linescore: hud.linescore || null,
    tags: hubInfo ? [] : tags.concat(stagingHud.tags),
    hub: hubInfo ? { open: true, showcase: hubInfo.showcase, page: hubInfo.page,
      pages: hubInfo.pages, selected: hubInfo.selected,
      ladderSelected: hubInfo.ladderSelected, puzzleTotal: hubInfo.puzzleTotal,
      rivalTotal: hubInfo.rivalTotal, clubTotal: hubInfo.clubTotal,
      hallTotal: hubInfo.hallTotal, starsEarned: hubInfo.starsEarned,
      cards: hubInfo.cards, ladder: hubInfo.ladder } : null,
    staging: ctx.stagingInfo,
    throwerPip: showThrowerPip ? { ...THROWER_PIP_RECT } : null,
    houseWidthPx: sheet.house.bbox ? sheet.house.bbox.w : 0,
    // FIX3 item 1 cover gates: house diameter, stands strip area and
    // ice area (iceFraction below) recorded from the same ray sample.
    houseDiameterPx: sheet.house.bbox ? sheet.house.bbox.w : 0,
    standsFraction: areaFractions.stands,
    ui: allUi,
    // Honest gates (spec D): uiFreeFraction is the old UI-free area
    // (weighted union of every UI rect subtracted, matching the
    // shots-check recomputation); iceFraction is the actual ray-sampled
    // ice share excluding UI. actualIceFraction aliases iceFraction.
    uiFreeFraction: Math.max(0, 1 - coveredArea(allUi) / (FRAME_W * FRAME_H)),
    iceFraction: actualIce,
    actualIceFraction: actualIce,
    propTypes: ((ctx.hallGroup && ctx.hallGroup.userData.propTypes) || [])
      .concat(ctx.iceWeatherInfo && ctx.iceWeatherInfo.sparkles ? ['ice-frost-sparkle'] : [])
      .concat(ctx.iceWeatherInfo && ctx.iceWeatherInfo.sheenStreaks ? ['ice-gloss-sheen'] : []),
    texts: hubInfo ? hubInfo.texts : (hud.texts || []).concat(stagingHud.texts || [],
      pip && pip.forecastLine ? [{ text: pip.forecastLine,
        x: pip.rect.x + pip.rect.w / 2, y: pip.forecastY,
        size: 17, w: 272, align: 'center',
        bbox: { l: pip.rect.x + pip.rect.w / 2 - 136,
          t: pip.forecastY - 14,
          r: pip.rect.x + pip.rect.w / 2 + 136,
          b: pip.forecastY + 7 } }] : []),
    forecast: (ctx.stagingInfo && ctx.stagingInfo.forecast)
      || pathsGroup.userData.forecast || null,
    vietnamMap: stagingHud.vietnamMap || null,
    weightMeter: hud.weightMeter || null,
    shotWheel: hud.shotWheel || null,
    // FIX2 F2: ability cards (also in layout.ui as ability-card-*)
    // and the aura boxes of stones carrying an armed/active ability.
    abilityCards: hud.abilityCards || [],
    abilityAuras,
    weightBands: bandsInfo,
    iceReport: hud.iceReport || null,
    iceWeather: ctx.iceWeatherInfo || null,
    // FIX2 F4: momentum bar (cover/live, inside score bug) + crowd
    // reaction as drawn (standing fraction counted in the stands).
    momentum: hud.momentum || null,
    // FIX2 F5: multicam chip + three-camera plan as drawn (replay).
    replayMulticam: hud.replayMulticam || null,
    // FIX2 F6: li xi shop panel + daily challenge as drawn (cup/live).
    liXiShop: hud.liXiShop || null,
    // FIX2 F7: skins ledger / hotseat prompt as drawn (live modes;
    // cup carries SKINS + 2P in the shop panel mode strip).
    skins: hud.skins || null,
    hotseat: hud.hotseat || null,
    dailyChallenge: s.dailyChallenge || null,
    cosmetics: cosmeticsForState(s),
    crowd: {
      value: crowdDrawn.value, leader: crowdDrawn.leader,
      excitement: crowdDrawn.excitement, standing: crowdDrawn.standing,
      standingFraction: crowdDrawn.standingFraction != null
        ? crowdDrawn.standingFraction : crowdDrawn.standing,
      standingCount: crowdDrawn.standingCount || 0,
      flagCount: crowdDrawn.flagCount || 0,
      phoneCount: crowdDrawn.phoneCount || 0,
      people: crowdDrawn.people || 0,
      flags: crowdDrawn.flags, phones: crowdDrawn.phones,
      flash: crowdDrawn.flash,
    },
    trophy: (ctx.stagingInfo && ctx.stagingInfo.trophyBox)
      ? { bbox: projectBox(rig.camera, ctx.stagingInfo.trophyBox),
          world: ctx.stagingInfo.trophyBox } : null,
    // FIX4 scene metrics for the coordinator gates (items 3/3b/5c).
    countingRanks: [...countingRanks.entries()].map(([id, rank]) => ({ id, rank })),
    coverPitchDeg: Math.round(Math.atan2(rig.pos[1] - rig.target[1],
      Math.hypot(rig.pos[0] - rig.target[0], rig.pos[2] - rig.target[2])) * 1800 / Math.PI) / 10,
    cupMetrics: s.shotName === 'cup' ? {
      houseWidthPx: sheet.house.bbox ? sheet.house.bbox.w : 0,
      trophyHeightPx: (ctx.stagingInfo && ctx.stagingInfo.trophyBox)
        ? (projectBox(rig.camera, ctx.stagingInfo.trophyBox) || {}).h || 0 : 0,
      peopleHeightsPx: peopleLayout.map((person) => person.bbox ? person.bbox.h : 0),
      winners: peopleLayout.filter((person) => person.role === 'celebrating').length,
      // Projected crowd band (centre columns, cup strip transform
      // applied: y*0.75-0.3, z*0.75-3.2) as a fraction of frame height.
      crowdStripFraction: (() => {
        const band = bboxOfPoints([34, 36, 38].flatMap((x) => [
          projectToScreen(rig.camera, x, -0.3, -2.88 * 0.75 - 3.2),
          projectToScreen(rig.camera, x, 2.05 * 0.75 - 0.3, -5.81 * 0.75 - 3.2),
        ]));
        return band ? band.h / FRAME_H : null;
      })(),
      secondSheetVisible: false, cameraRigVisible: false,
      confetti: (ctx.stagingInfo && ctx.stagingInfo.confetti) || 0,
    } : null,
    ledBoard: (ctx.hallGroup && ctx.hallGroup.userData.ledBoard) || null,
    inlays: lanesGroup.userData.inlays || [],
    jumbotronScore: jumboScore,
    hall: hallId,
    cameraId: shotId,
    shot: s.shotName || 'play',
    renderer: '3d',
  };
  return s.layout;
}
