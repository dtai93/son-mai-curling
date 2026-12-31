/** Lacquer Arena 3D scene entry: WebGL renderer, bright hall lighting with soft shadows, per-frame stone sync and a clean HUD overlay and four hall atmospheres. */

import * as THREE from '../vendor/three.module.min.js';
import { coverCameraRig, cameraRigFor, projectToScreen, FRAME_W, FRAME_H } from './broadcast-cameras-3d-follow-aim-house-pip-replay.js';
import { buildLacquerLanes3D, updateLacquerLanes3D, knotWorldPositions } from './lacquer-memory-lanes-and-gold-jade-knot-3d-inlay.js';
import { buildSweptVsUnsweptPaths3D, updateSweptVsUnsweptPaths3D } from './swept-vs-unswept-paths-3d.js';
import { drawHouseCamOverlay, HOUSE_PIP_RECT } from './house-cam-measures-cm-distances.js';
import { predictShotTrajectory } from './physics-sim.js';
import { SHEET } from './config.js';
import { buildArenaSheet } from './sheet-3d-ice-house-boards-and-stands.js';
import { syncStoneMeshes } from './stones-3d-granite-with-team-handles.js';
import { syncCurlers3D } from './low-poly-curlers-3d-jackets-pants-two-legs.js';
import { drawHud3D, coveredArea } from './hud-3d-clean-scoreboard-call-card-hints.js';
import { buildHallAtmosphere, applyHallAtmosphere, HALL_ATMOSPHERES } from './halls-3d-dalat-hanoi-hue-lanterns-hoian.js';
import { buildShotStaging3D, drawShotStagingHud } from './shot-staging-replay-cup-aim-effects-3d.js';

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
  const pathsGroup = buildSweptVsUnsweptPaths3D({}); scene.add(pathsGroup);
  const rig = coverCameraRig();
  const ctx = { renderer, scene, rig, stonesGroup, peopleGroup, lanesGroup, pathsGroup, rigs: {}, lights: { hemisphere, sun }, hallGroup: null, hallId: null, stagingGroup: null, stagingKey: null, stagingInfo: {} };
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
  const icePolygon = clipToFrame(projectPolygon(camera, [[-2, 0, -2.5], [42, 0, -2.5], [42, 0, 2.5], [-2, 0, 2.5]]));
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
      offFrame, bbox, parts: offFrame ? {} : parts,
    };
  });
}

/** 3D-only cover staging: lanes cross under the moving stone (spec M3). */
function stagedLanes(s) {
  const d = s.delivery;
  if (s.shotName !== 'cover' || !d) return { lanes: s.lanes || [], knots: s.knots || [] };
  const cx = d.x + 0.25; const cy = d.y;
  const mk = (team, sign, age, strength) => ({ ownerId: team === 'hong' ? 31 : 32, team, age, strength,
    points: Array.from({length: 9}, (_, i) => { const t = i / 8;
      return { x: cx - 3.2 + 6.4 * t, y: cy + sign * (0.85 - 1.7 * t) }; }) });
  return { lanes: [mk('hong', 1, 0, 1.0), mk('bach', -1, 4, 0.35)], knots: [{ x: cx, y: cy, boost: 0.22 }] };
}
function pathData(s) {
  const trail = (s.activeTrail && s.activeTrail.points) || [];
  let swept = trail.slice();
  let unswept = [];
  if (s.shotName === 'cover' || s.shotName === 'aim' || s.delivery) {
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
  return { sweptPoints: swept, unsweptPoints: unswept, brushPoints: brush };
}
function drawTags(g, s, camera, knots) {
  if (!g || s.shotName !== 'cover') return [];
  const tags = [];
  const tag = (text, x, y, lx, ly) => {
    g.font = 'bold 16px system-ui, sans-serif';
    const w = g.measureText(text).width + 20;
    g.strokeStyle = '#C9A227'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(x + w / 2, y + 30); g.lineTo(lx, ly); g.stroke();
    g.fillStyle = 'rgba(122,23,18,0.92)';
    g.beginPath(); g.roundRect(x, y, w, 30, 8); g.fill();
    g.strokeStyle = '#C9A227'; g.stroke();
    g.fillStyle = '#F2D16B'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, x + w / 2, y + 16);
    tags.push({ text, x, y, w, h: 30 });
  };
  if (knots.length) {
    const k = projectToScreen(camera, knots[0].x, 0.02, knots[0].z);
    tag('LACQUER LANE: +GLIDE', Math.max(16, k.x - 260), Math.max(70, k.y - 130), k.x, k.y);
    tag('SWEPT', Math.max(16, k.x - 330), Math.min(700, k.y + 60), k.x - 60, k.y + 24);
    tag('UNSWEPT', Math.max(16, k.x - 180), Math.min(730, k.y + 105), k.x - 30, k.y + 45);
  }
  return tags;
}

/** Render one 3D frame: arena, stones synced from state, scoreboard overlay, layout record. */
function renderFrame3D(canvas, hudCanvas, state) {
  if (!canvas) throw new Error('renderFrame3D: canvas is required');
  const s = state || {};
  const ctx = contexts.get(canvas) || initContext(canvas);
  const { renderer, scene, stonesGroup, peopleGroup, lanesGroup, pathsGroup } = ctx;
  const shotId = s.cameraId || ({ cover: 'broadcast', aim: 'aim', replay: 'replay', cup: 'cup' }[s.shotName] || 'broadcast');
  if (!ctx.rigs[shotId]) ctx.rigs[shotId] = cameraRigFor(shotId, { stone: s.delivery });
  const rig = ctx.rigs[shotId];
  if (rig.update && s.delivery) rig.update(s.delivery);
  ctx.rig = rig;

  const stones = Array.isArray(s.stones) ? s.stones : [];
  const synced = syncStoneMeshes(stonesGroup, stones);
  if (synced && synced.isObject3D && synced.parent !== scene) scene.add(synced);

  const staged = stagedLanes(s);
  updateLacquerLanes3D(lanesGroup, staged, 0.6);
  const paths = pathData(s);
  updateSweptVsUnsweptPaths3D(pathsGroup, paths);
  const people = syncCurlers3D(peopleGroup, s) || [];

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

  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, FRAME_W, FRAME_H);
  renderer.render(scene, rig.camera);
  let pip = null;
  const showPip = s.shotName === 'cover' || s.shotName === 'replay' || !s.shotName;
  if (showPip) {
    if (!ctx.rigs.house) ctx.rigs.house = cameraRigFor('house');
    const r = HOUSE_PIP_RECT;
    renderer.setScissorTest(true);
    renderer.setScissor(r.x, FRAME_H - r.y - r.h, r.w, r.h);
    renderer.setViewport(r.x, FRAME_H - r.y - r.h, r.w, r.h);
    renderer.render(scene, ctx.rigs.house.camera);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, FRAME_W, FRAME_H);
  }
  const hallId = ({ cover: 'da-lat', aim: 'ha-noi', replay: 'hue', cup: 'cuu-long' }[s.shotName]) || s.hallId || 'da-lat';
  if (ctx.hallId !== hallId) {
    if (ctx.hallGroup) ctx.scene.remove(ctx.hallGroup);
    ctx.hallGroup = buildHallAtmosphere(hallId);
    ctx.scene.add(ctx.hallGroup);
    applyHallAtmosphere(ctx.scene, ctx.lights, hallId);
    ctx.hallId = hallId;
    renderer.render(scene, rig.camera);
    if (showPip) { const r = HOUSE_PIP_RECT; renderer.setScissorTest(true);
      renderer.setScissor(r.x, FRAME_H - r.y - r.h, r.w, r.h);
      renderer.setViewport(r.x, FRAME_H - r.y - r.h, r.w, r.h);
      renderer.render(scene, ctx.rigs.house.camera);
      renderer.setScissorTest(false); renderer.setViewport(0, 0, FRAME_W, FRAME_H); }
  }
  const hudCtx = hudCanvas && hudCanvas.getContext ? hudCanvas.getContext('2d') : null;
  if (hudCtx) hudCtx.clearRect(0, 0, FRAME_W, FRAME_H);
  const hud = drawHud3D(hudCtx, s, { shot: s.shotName, cover: s.shotName === 'cover',
    hallId, hallName: (HALL_ATMOSPHERES[hallId] || {}).name || hallId,
    pip: showPip, pipRect: showPip ? HOUSE_PIP_RECT : null });
  if (showPip && hudCtx) pip = drawHouseCamOverlay(hudCtx, stones);
  const knots = knotWorldPositions(staged);
  const tags = drawTags(hudCtx, s, rig.camera, knots);
  const stagingHud = drawShotStagingHud(hudCtx, s,
    (x, y, z) => projectToScreen(rig.camera, x, y, z));

  const sheet = layoutSheet(rig.camera);
  const stoneR = SHEET.stoneR * SHEET.stoneScale;
  s.layout = {
    camera: { pos: rig.pos.slice(), target: rig.target.slice(), fov: rig.fov },
    ice: sheet.ice,
    house: sheet.house,
    stones: stones.map((stone) => ({
      id: stone.id,
      team: stone.team,
      x: stone.x,
      y: stone.y,
      screen: projectToScreen(rig.camera, stone.x, 0.06, stone.y),
      bbox: projectBox(rig.camera, {
        min: [stone.x - stoneR, 0, stone.y - stoneR],
        max: [stone.x + stoneR, 0.115, stone.y + stoneR],
      }),
    })),
    people: layoutPeople(rig.camera, people),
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
      unsweptEnd: paths.unsweptPoints.length ? projectToScreen(rig.camera, paths.unsweptPoints[paths.unsweptPoints.length-1].x, 0.02, paths.unsweptPoints[paths.unsweptPoints.length-1].y) : null },
    tags: tags.concat(stagingHud.tags),
    staging: ctx.stagingInfo,
    ui: hud.uiRects.concat(stagingHud.rects),
    // Weighted union of every UI rect (staging panels overlap the call
    // card on cup), matching the shots-check recomputation exactly.
    iceFraction: Math.max(0, 1 - coveredArea(hud.uiRects.concat(stagingHud.rects)) / (FRAME_W * FRAME_H)),
    hall: hallId,
    cameraId: shotId,
    shot: s.shotName || 'play',
    renderer: '3d',
  };
  return s.layout;
}
