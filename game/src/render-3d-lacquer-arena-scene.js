/** Lacquer Arena 3D scene entry: WebGL renderer, bright hall lighting with soft shadows, per-frame stone sync and a temporary scoreboard overlay. */

import * as THREE from '../vendor/three.module.min.js';
import { coverCameraRig, cameraRigFor, projectToScreen, FRAME_W, FRAME_H } from './broadcast-cameras-3d-follow-aim-house-pip-replay.js';
import { buildLacquerLanes3D, updateLacquerLanes3D, knotWorldPositions } from './lacquer-memory-lanes-and-gold-jade-knot-3d-inlay.js';
import { buildSweptVsUnsweptPaths3D, updateSweptVsUnsweptPaths3D } from './swept-vs-unswept-paths-3d.js';
import { drawHouseCamOverlay, HOUSE_PIP_RECT } from './house-cam-measures-cm-distances.js';
import { predictShotTrajectory } from './physics.js';
import { SHEET } from './config.js';
import { buildArenaSheet } from './sheet-3d-ice-house-boards-and-stands.js';
import { syncStoneMeshes } from './stones-3d-granite-with-team-handles.js';
import { syncCurlers3D } from './low-poly-curlers-3d-jackets-pants-two-legs.js';

export { coverCameraRig, projectToScreen };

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

  scene.add(new THREE.HemisphereLight('#FFFFFF', '#C8B8A0', 0.9));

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
  const ctx = { renderer, scene, rig, stonesGroup, peopleGroup, lanesGroup, pathsGroup, rigs: {} };
  contexts.set(canvas, ctx);
  return ctx;
}

function drawScoreboard(hudCanvas, state) {
  if (!hudCanvas || typeof hudCanvas.getContext !== 'function') return;
  const g = hudCanvas.getContext('2d');
  if (!g) return;
  g.clearRect(0, 0, FRAME_W, FRAME_H);

  const totals = state.totals || { hong: 0, bach: 0 };
  const hammerName = state.hammer === 'hong' ? 'HỒNG' : 'BẠCH';
  const clock = state.shotClock == null ? null : Math.max(0, Math.round(state.shotClock));
  const clockText = clock == null ? '' : `SHOT CLOCK ${Math.floor(clock / 60)}:${String(clock % 60).padStart(2, '0')}`;

  g.fillStyle = '#7A1712';
  g.fillRect(0, 0, FRAME_W, 52);
  g.fillStyle = '#C9A227';
  g.fillRect(0, 52, FRAME_W, 3);

  g.textBaseline = 'middle';
  g.fillStyle = '#F2D16B';
  g.font = 'bold 24px system-ui, sans-serif';
  g.textAlign = 'left';
  g.fillText('SƠN MÀI CURLING', 20, 27);
  if (state.hallName) {
    const titleWidth = g.measureText('SƠN MÀI CURLING').width;
    g.font = 'bold 16px system-ui, sans-serif';
    g.fillStyle = '#FFF8EC';
    g.fillText(String(state.hallName).toUpperCase(), 36 + titleWidth, 28);
  }

  g.textAlign = 'center';
  g.font = 'bold 22px system-ui, sans-serif';
  g.fillStyle = '#FFFFFF';
  g.fillText(`HỒNG HẠC ${totals.hong} — ${totals.bach} BẠCH NGỌC`, FRAME_W / 2, 27);
  // Team colour chips flanking the centre score.
  g.fillStyle = '#D7263D';
  g.fillRect(FRAME_W / 2 - 218, 17, 18, 18);
  g.fillStyle = '#1FA88B';
  g.fillRect(FRAME_W / 2 + 200, 17, 18, 18);

  g.textAlign = 'right';
  g.font = 'bold 20px system-ui, sans-serif';
  g.fillStyle = '#F2D16B';
  const right = [`END ${state.end == null ? 1 : state.end}`, `HAMMER: ${hammerName}`, clockText]
    .filter(Boolean)
    .join('  ·  ');
  g.fillText(right, FRAME_W - 20, 27);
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
  g.font = 'bold 15px system-ui, sans-serif'; g.textAlign = 'left';
  g.fillStyle = 'rgba(20,16,12,0.82)'; g.beginPath(); g.roundRect(16, 716, 250, 34, 8); g.fill();
  g.fillStyle = '#F2D16B'; g.fillText('SWEPT \u25AC / UNSWEPT \u2544', 30, 734);
  return tags;
}

/** Render one 3D frame: arena, stones synced from state, scoreboard overlay, layout record. */
export function renderFrame3D(canvas, hudCanvas, state) {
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
  drawScoreboard(hudCanvas, s);
  const hudCtx = hudCanvas && hudCanvas.getContext ? hudCanvas.getContext('2d') : null;
  if (showPip && hudCtx) pip = drawHouseCamOverlay(hudCtx, stones);
  const knots = knotWorldPositions(staged);
  const tags = drawTags(hudCtx, s, rig.camera, knots);

  s.layout = {
    camera: { pos: rig.pos.slice(), target: rig.target.slice(), fov: rig.fov },
    stones: stones.map((stone) => ({
      id: stone.id,
      team: stone.team,
      x: stone.x,
      y: stone.y,
      screen: projectToScreen(rig.camera, stone.x, 0.06, stone.y),
    })),
    people: layoutPeople(rig.camera, people),
    pip,
    knots: knots.map((k) => ({ x: k.x, z: k.z, screen: projectToScreen(rig.camera, k.x, 0.02, k.z) })),
    lanes: staged.lanes.map((l) => ({ team: l.team, points: l.points.length })),
    paths: { swept: paths.sweptPoints.length, unswept: paths.unsweptPoints.length,
      sweptEnd: paths.sweptPoints.length ? projectToScreen(rig.camera, paths.sweptPoints[paths.sweptPoints.length-1].x, 0.02, paths.sweptPoints[paths.sweptPoints.length-1].y) : null,
      unsweptEnd: paths.unsweptPoints.length ? projectToScreen(rig.camera, paths.unsweptPoints[paths.unsweptPoints.length-1].x, 0.02, paths.unsweptPoints[paths.unsweptPoints.length-1].y) : null },
    tags,
    cameraId: shotId,
    shot: s.shotName || 'play',
    renderer: '3d',
  };
  return s.layout;
}
