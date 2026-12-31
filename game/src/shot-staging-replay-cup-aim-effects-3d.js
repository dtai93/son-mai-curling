/** Shot staging effects: replay collision gold flakes, motion streak and before/after ghosts with an S-grade toast, cup trophy podium with frozen fireworks, eight skip plates and final banner, and a bold aim forecast line; all deterministic from fixed seeds. */

import * as THREE from '../vendor/three.module.min.js';
import { predictShotTrajectory } from './physics-sim.js';
import { SHEET } from './config.js';

export { buildShotStaging3D, drawShotStagingHud };

/** Fixed-seed PRNG (mulberry32); staging never uses ambient randomness or clocks. */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const GOLD = '#F2C14E';
const GOLD_DEEP = '#C9A227';
const LACQUER = '#7A1712';
const JADE = '#2CC4A4';
const CREAM = '#FFF6E0';

function basic(color, opacity = 1) {
  return new THREE.MeshBasicMaterial({
    color, transparent: opacity < 1, opacity, side: THREE.DoubleSide, depthWrite: opacity >= 1,
  });
}
function std(color, roughness = 0.45, metalness = 0.1, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
}
function box(w, h, d, mat, x, y, z, yaw = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.rotation.y = yaw;
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
function flatRing(radius, tube, mat, x, y, z) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 8, 56), mat);
  m.rotation.x = Math.PI / 2;
  m.position.set(x, y, z);
  return m;
}
/** Flat ribbon along sheet points [{x,y}] at height h, width w (metres). */
function ribbon(points, width, h, mat, dash = null) {
  const group = new THREE.Group();
  const pts = (points || []).filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y));
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]; const b = pts[i];
    const dx = b.x - a.x; const dz = b.y - a.y;
    const len = Math.hypot(dx, dz);
    if (len < 1e-4) continue;
    if (dash && (i % dash.period) >= dash.on) continue;
    const seg = new THREE.Mesh(new THREE.PlaneGeometry(len + width * 0.6, width), mat);
    seg.rotation.x = -Math.PI / 2;
    seg.rotation.z = -Math.atan2(dz, dx);
    seg.position.set((a.x + b.x) / 2, h, (a.y + b.y) / 2);
    group.add(seg);
  }
  return group;
}
function textPlateTexture(lines, w = 512, h = 128, bg = LACQUER, fg = '#F2D16B') {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.strokeStyle = GOLD_DEEP; g.lineWidth = 8; g.strokeRect(6, 6, w - 12, h - 12);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  const n = lines.length;
  lines.forEach((line, i) => {
    g.font = `bold ${i === 0 ? Math.floor(h * 0.42) : Math.floor(h * 0.26)}px system-ui, sans-serif`;
    g.fillText(line, w / 2, (h * (i + 0.5)) / n + (n > 1 && i === 0 ? 4 : 0));
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
function plate(lines, w, h, x, y, z, yaw = 0) {
  const tex = textPlateTexture(lines, 512, Math.max(96, Math.round(512 * h / w)));
  const mat = tex
    ? new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })
    : basic(LACQUER);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z);
  m.rotation.y = yaw;
  return m;
}

/* ------------------------------- replay ------------------------------- */

function ghostStone(pose, tint) {
  const group = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.345, 0.345, 0.115, 40),
    std(tint, 0.3, 0.05, { transparent: true, opacity: 0.35, emissive: tint, emissiveIntensity: 0.25, depthWrite: false }),
  );
  body.position.y = 0.058;
  const handle = new THREE.Mesh(
    new THREE.TorusGeometry(0.085, 0.026, 10, 24, Math.PI),
    std(tint, 0.3, 0.05, { transparent: true, opacity: 0.35, emissive: tint, emissiveIntensity: 0.4, depthWrite: false }),
  );
  handle.position.y = 0.16;
  handle.rotation.y = -(pose.handle || 0);
  group.add(body, handle, flatRing(0.46, 0.03, basic(CREAM, 0.95), 0, 0.02, 0));
  group.position.set(pose.x, 0, pose.y);
  return group;
}

function buildReplay(state) {
  const group = new THREE.Group();
  group.name = 'shot-staging-replay';
  const analysis = state.analysis || {};
  const ghosts = analysis.beforeGhosts || [];
  const marks = (state.marks && state.marks.length ? state.marks : ghosts).slice(0, 2);
  const info = { ghosts: 0, flakes: 0, streaks: 0, marks: marks.length };

  // Before ghosts at exact pre-impact spots; after ghosts ring the
  // displaced stones where they came to rest.
  for (const pose of ghosts) {
    group.add(ghostStone(pose, JADE));
    info.ghosts += 1;
    const now = (state.stones || []).find((s) => s.id === pose.id);
    if (now && Math.hypot(now.x - pose.x, now.y - pose.y) > 0.4) {
      group.add(flatRing(0.52, 0.028, basic(GOLD, 0.95), now.x, 0.025, now.y));
      group.add(flatRing(0.62, 0.014, basic(CREAM, 0.8), now.x, 0.02, now.y));
      // FIX2 A replay: dotted travel arrow ghost -> solid after position.
      const steps = 26;
      const arrowPts = Array.from({ length: steps + 1 }, (_, i) => {
        const t = i / steps;
        return { x: pose.x + (now.x - pose.x) * t, y: pose.y + (now.y - pose.y) * t };
      });
      group.add(ribbon(arrowPts, 0.09, 0.045, basic(CREAM, 0.95), { period: 3, on: 2 }));
      const ang = Math.atan2(now.y - pose.y, now.x - pose.x);
      const tipX = now.x - Math.cos(ang) * 0.38;
      const tipZ = now.y - Math.sin(ang) * 0.38;
      const baseX = now.x - Math.cos(ang) * 0.85;
      const baseZ = now.y - Math.sin(ang) * 0.85;
      const perpX = -Math.sin(ang) * 0.2;
      const perpZ = Math.cos(ang) * 0.2;
      const headGeo = new THREE.BufferGeometry();
      headGeo.setAttribute('position', new THREE.Float32BufferAttribute([
        tipX, 0.05, tipZ, baseX + perpX, 0.05, baseZ + perpZ,
        baseX - perpX, 0.05, baseZ - perpZ,
      ], 3));
      headGeo.setIndex([0, 1, 2]);
      headGeo.computeVertexNormals();
      group.add(new THREE.Mesh(headGeo, basic(GOLD, 0.98)));
      info.arrows = (info.arrows || 0) + 1;
      info.ghosts += 1;
    }
  }

  // Frozen impact bursts: concentric gold rings at each collision mark.
  for (const mark of marks) {
    for (const [r, tube, op] of [[0.5, 0.035, 0.95], [0.82, 0.022, 0.75], [1.15, 0.013, 0.5]]) {
      group.add(flatRing(r, tube, basic(GOLD, op), mark.x, 0.03, mark.y));
    }
  }

  // Gold-leaf flake particles: seeded quads frozen mid-burst at the marks.
  const rand = rng(0xC1EA4);
  const perMark = 32; // FIX2 A: halved, impact only
  const flakes = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.11, 0.07),
    std(GOLD, 0.25, 0.75, { emissive: GOLD_DEEP, emissiveIntensity: 0.85, side: THREE.DoubleSide }),
    Math.max(1, marks.length * perMark),
  );
  const dummy = new THREE.Object3D();
  let idx = 0;
  for (const mark of marks) {
    for (let i = 0; i < perMark; i++) {
      const ang = rand() * Math.PI * 2;
      const dist = 0.15 + rand() * 0.85;
      dummy.position.set(
        mark.x + Math.cos(ang) * dist,
        0.12 + rand() * 0.7 * (1 - dist / 1.6),
        mark.y + Math.sin(ang) * dist * 0.8,
      );
      dummy.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
      const s = 0.6 + rand() * 1.1;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      flakes.setMatrixAt(idx++, dummy.matrix);
    }
  }
  flakes.count = idx;
  info.flakes = idx;
  group.add(flakes);

  // Motion streak: tapered gold/white ribbons trailing the delivery stone
  // back along its recorded trail, plus speed lines at handle height.
  const trail = (state.activeTrail && state.activeTrail.points) || [];
  const delivery = state.delivery || (state.stones || []).find((s) => s.id === 99);
  if (trail.length > 3) {
    const tail = trail.slice(-46);
    group.add(ribbon(tail, 0.26, 0.035, basic(GOLD, 0.3)));
    group.add(ribbon(tail.slice(-30), 0.13, 0.05, basic(CREAM, 0.5)));
    info.streaks += 2;
  }
  if (delivery) {
    const back = Math.atan2(-(delivery.vy || 0), -(delivery.vx || 1));
    for (let i = 0; i < 7; i++) {
      const off = (i - 3) * 0.13;
      const len = 1.5 - Math.abs(i - 3) * 0.22;
      const line = box(len, 0.025, 0.045, basic(i % 2 ? GOLD : CREAM, 0.85),
        delivery.x + Math.cos(back) * (0.55 + len / 2) - Math.sin(back) * off,
        0.16 + (i % 3) * 0.07,
        delivery.y + Math.sin(back) * (0.55 + len / 2) + Math.cos(back) * off);
      line.rotation.y = -back;
      line.castShadow = false;
      group.add(line);
      info.streaks += 1;
    }
  }
  return { group, info };
}

/* -------------------------------- cup --------------------------------- */

function buildCup(state) {
  const group = new THREE.Group();
  group.name = 'shot-staging-cup';
  const ladder = (state.cup && state.cup.ladder) || [];
  // FIX2 A cup: podium in the foreground of the low hero camera,
  // trophy fully visible, nothing covering it.
  const px = 33.8; const pz = 1.8;
  const info = { trophy: 1, fireworks: 0, skipPlates: 0, bursts: 0,
    trophyBox: { min: [px - 0.95, 0, pz - 0.75], max: [px + 0.95, 2.55, pz + 0.75] } };
  const lacquerMat = std('#B3261E', 0.4, 0.08);
  const goldMat = std(GOLD, 0.22, 0.85, { emissive: GOLD_DEEP, emissiveIntensity: 0.28 });
  group.add(box(2.2, 0.22, 1.4, lacquerMat, px, 0.11, pz));
  group.add(box(1.7, 0.22, 1.1, std(LACQUER, 0.4, 0.08), px, 0.33, pz));
  group.add(box(1.2, 0.24, 0.8, lacquerMat, px, 0.56, pz));
  group.add(box(2.24, 0.06, 1.44, goldMat, px, 0.24, pz));

  // Procedural gold trophy: lathe cup, stem, foot, twin handles, red gems.
  const trophy = new THREE.Group();
  const profile = [
    [0.001, 0], [0.42, 0], [0.44, 0.08], [0.16, 0.16], [0.13, 0.42],
    [0.3, 0.58], [0.52, 0.78], [0.6, 1.12], [0.62, 1.34], [0.56, 1.4], [0.001, 1.4],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const cupMesh = new THREE.Mesh(new THREE.LatheGeometry(profile, 44), goldMat);
  cupMesh.castShadow = true;
  trophy.add(cupMesh);
  for (const side of [-1, 1]) {
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.055, 12, 28, Math.PI), goldMat);
    handle.position.set(side * 0.62, 1.05, 0);
    handle.rotation.z = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    handle.castShadow = true;
    trophy.add(handle);
  }
  const gemMat = std('#D7263D', 0.2, 0.2, { emissive: '#D7263D', emissiveIntensity: 0.55 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const gem = new THREE.Mesh(new THREE.SphereGeometry(0.07, 14, 12), gemMat);
    gem.position.set(Math.cos(a) * 0.58, 1.22, Math.sin(a) * 0.58);
    trophy.add(gem);
  }
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.17), goldMat);
  star.position.y = 1.62;
  trophy.add(star);
  trophy.scale.setScalar(0.95);
  trophy.position.set(px, 0.68, pz);
  group.add(trophy);
  const yawToCamera = Math.atan2(28.5 - px, 8.2 - pz);
  group.add(plate(['TẾT CUP', 'LACQUER CUP 2027'], 1.9, 0.52, px - 0.2, 0.36, pz + 0.78, yawToCamera));

  // Eight skip name plates along the far boards, facing the camera.
  ladder.slice(0, 8).forEach((entry, i) => {
    const x = 30.2 + i * 1.78;
    group.add(box(1.68, 0.52, 0.1, std(LACQUER, 0.45, 0.05), x, 0.62, -2.86));
    group.add(plate([entry.name, entry.result], 1.6, 0.46, x, 0.62, -2.79));
    info.skipPlates += 1;
  });

  // Frozen fireworks above the stands: seeded radial spark bursts.
  const rand = rng(0xF17E);
  const bursts = [
    { x: 30, y: 3.6, z: -5.5, color: '#FF4B3E', r: 1.5 },
    { x: 35, y: 4.2, z: -6, color: GOLD, r: 1.8 },
    { x: 40, y: 3.8, z: -5.5, color: JADE, r: 1.6 },
    { x: 43, y: 4.4, z: -6, color: '#FFC94A', r: 1.7 },
    { x: 32.5, y: 4.5, z: -5, color: CREAM, r: 1.2 },
  ];
  const perBurst = 44;
  const sparks = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.52, 0.06, 0.06),
    new THREE.MeshBasicMaterial({ color: '#FFFFFF' }),
    bursts.length * perBurst,
  );
  const dummy = new THREE.Object3D();
  const colour = new THREE.Color();
  let idx = 0;
  for (const burst of bursts) {
    for (let i = 0; i < perBurst; i++) {
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(2 * rand() - 1);
      const dist = burst.r * (0.45 + rand() * 0.55);
      const dx = Math.sin(phi) * Math.cos(theta);
      const dy = Math.cos(phi);
      const dz = Math.sin(phi) * Math.sin(theta) * 0.35;
      dummy.position.set(burst.x + dx * dist, burst.y + dy * dist, burst.z + dz * dist);
      dummy.rotation.set(0, -Math.atan2(dz, dx), Math.atan2(dy, Math.hypot(dx, dz)));
      const s = 0.7 + rand() * 0.9;
      dummy.scale.set(s, 1, 1);
      dummy.updateMatrix();
      sparks.setMatrixAt(idx, dummy.matrix);
      sparks.setColorAt(idx, colour.set(i % 5 === 0 ? CREAM : burst.color));
      idx += 1;
    }
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), basic(burst.color, 0.95));
    core.position.set(burst.x, burst.y, burst.z);
    group.add(core);
    info.bursts += 1;
  }
  sparks.count = idx;
  info.fireworks = idx;
  group.add(sparks);
  // FIX2 A cup: confetti + li xi envelopes frozen around podium/team.
  const confetti = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.13, 0.19),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
    140,
  );
  const confCols = ['#D7263D', '#FFC94A', '#1FA88B', '#E84393', '#2E7FD9', '#FF7A45'];
  const cRand = rng(0xC09F);
  const cDummy = new THREE.Object3D();
  const cCol = new THREE.Color();
  for (let i = 0; i < 140; i++) {
    const nearTrophy = i < 70;
    cDummy.position.set(
      nearTrophy ? px + (cRand() - 0.5) * 4.4 : 38.6 + (cRand() - 0.5) * 2.6,
      0.4 + cRand() * 2.8,
      nearTrophy ? pz + (cRand() - 0.5) * 3.2 : (cRand() - 0.5) * 3.6,
    );
    cDummy.rotation.set(cRand() * Math.PI, cRand() * Math.PI, cRand() * Math.PI);
    cDummy.updateMatrix();
    confetti.setMatrixAt(i, cDummy.matrix);
    confetti.setColorAt(i, cCol.set(i % 6 === 0 ? '#C81E3A' : confCols[i % confCols.length]));
  }
  confetti.name = 'cup-confetti-li-xi';
  group.add(confetti);
  info.confetti = 140;
  return { group, info };
}

/* -------------------------------- aim --------------------------------- */

function buildAim(state) {
  // FIX2 A aim: ONE clean gradient forecast cone (no scattered dots)
  // from the hack stone along the unswept trajectory, widening to an
  // oval landing zone at the Monte Carlo mean. Swept/unswept ribbons
  // are drawn by swept-vs-unswept-paths from render pathData.
  const group = new THREE.Group();
  group.name = 'shot-staging-aim-cone';
  const fc = state.landingForecast || {};
  const mean = (fc.mean && Number.isFinite(fc.mean.x)) ? fc.mean : { x: 35.44, y: -0.22 };
  let pts = [];
  try {
    pts = predictShotTrajectory({ x: SHEET.hackX, y: 0,
      aimY: state.aimY == null ? -1.3 : state.aimY,
      weight: state.weight == null ? 0.39 : state.weight,
      spin: state.spin == null ? 1 : state.spin, sweep: 0 }) || [];
  } catch (e) { pts = []; }
  const sampled = pts.filter((_, i) => i % 12 === 0);
  if (pts.length && sampled[sampled.length - 1] !== pts[pts.length - 1]) {
    sampled.push(pts[pts.length - 1]);
  }
  if (sampled.length > 2) {
    const positions = [];
    const colors = [];
    const indices = [];
    const cNear = new THREE.Color('#FFD95E');
    const cFar = new THREE.Color('#F2762E');
    sampled.forEach((pt, i) => {
      const t = i / (sampled.length - 1);
      const next = sampled[Math.min(sampled.length - 1, i + 1)];
      const prev = sampled[Math.max(0, i - 1)];
      let dx = next.x - prev.x; let dz = next.y - prev.y;
      const len = Math.hypot(dx, dz) || 1; dx /= len; dz /= len;
      const half = 0.12 + Math.pow(t, 1.5) * 1.7;
      positions.push(pt.x - dz * half, 0.03, pt.y + dx * half,
        pt.x + dz * half, 0.03, pt.y - dx * half);
      const c = cNear.clone().lerp(cFar, t);
      colors.push(c.r, c.g, c.b, c.r, c.g, c.b);
      if (i > 0) {
        const a = (i - 1) * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    const cone = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, opacity: 0.68,
      depthWrite: false, side: THREE.DoubleSide,
    }));
    cone.name = 'forecast-cone';
    cone.renderOrder = 2;
    group.add(cone);
  }
  // Oval landing zone at the forecast mean.
  const oval = new THREE.Mesh(new THREE.CircleGeometry(1, 48),
    basic('#F2762E', 0.4));
  oval.rotation.x = -Math.PI / 2;
  oval.scale.set(1.6, 0.9, 1);
  oval.position.set(mean.x, 0.035, mean.y);
  oval.name = 'forecast-oval';
  group.add(oval);
  const ovalRing = flatRing(1, 0.035, basic('#FFF3CF', 0.95), mean.x, 0.04, mean.y);
  ovalRing.scale.set(1.6, 0.9, 1);
  group.add(ovalRing);
  return { group, info: {
    forecastPoints: sampled.length, arrowheads: 0,
    forecast: { kind: 'gradient-cone', mean,
      inHousePct: fc.inHousePct != null ? fc.inHousePct : null,
      label: fc.inHousePct != null ? `${fc.inHousePct}% IN HOUSE` : 'IN HOUSE' },
  } };
}

/** Build the frozen staging group for a shot scene (empty for cover/live). */
function buildShotStaging3D(state) {
  const s = state || {};
  if (s.shotName === 'replay') return buildReplay(s);
  if (s.shotName === 'cup') return buildCup(s);
  if (s.shotName === 'aim') return buildAim(s);
  return { group: new THREE.Group(), info: {} };
}

/* ------------------------------ HUD bits ------------------------------ */

function panel(g, x, y, w, h, alpha = 0.94) {
  g.fillStyle = `rgba(122,23,18,${alpha})`;
  g.beginPath(); g.roundRect(x, y, w, h, 12); g.fill();
  g.strokeStyle = GOLD_DEEP; g.lineWidth = 2.5; g.stroke();
}
let drawnTexts = [];
function text(g, value, x, y, size, color = '#F2D16B', align = 'center', weight = 'bold') {
  g.font = `${weight} ${size}px system-ui, sans-serif`;
  drawnTexts.push({ text: String(value), x, y, size,
    w: g.measureText(String(value)).width, align });
  g.fillStyle = color;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillText(value, x, y);
}

/**
 * Compact Vietnam tour map for the cup shot: recognizable S-shaped
 * country (wide north, long thin central coast, wider Mekong delta
 * foot), gold outline on deep red lacquer, dashed route and markers
 * north to south (Hà Nội, Huế, Hội An, Đà Lạt, Cửu Long) with leader
 * lines to labels that never overlap.
 */
function drawVietnamTourMap(g, addRect, out) {
  const x = 12; const y = 64; const w = 196; const h = 452; // FIX2 A: >=300px tall
  panel(g, x, y, w, h, 0.97);
  text(g, 'VIETNAM TOUR', x + w / 2, y + 18, 17);
  // Country box inside the panel; labels live in the right column.
  const box = { x: x + 10, y: y + 34, w: 92, h: 376 };
  const px = (nx) => box.x + nx * box.w;
  const py = (ny) => box.y + ny * box.h;
  // S-curve outline, normalized 0..1 (x east, y south): broad
  // northern bulge, pinched central coast, delta foot flaring west.
  const outline = [
    [0.02, 0.04], [0.34, 0.00], [0.70, 0.01], [0.98, 0.07], [0.94, 0.16],
    [0.72, 0.24], [0.60, 0.33], [0.64, 0.43], [0.76, 0.53], [0.80, 0.62],
    [0.68, 0.72], [0.60, 0.80], [0.78, 0.89], [0.62, 0.98], [0.32, 1.00],
    [0.06, 0.95], [0.08, 0.87], [0.30, 0.80], [0.44, 0.71], [0.46, 0.60],
    [0.44, 0.50], [0.46, 0.40], [0.36, 0.30], [0.18, 0.21], [0.04, 0.12],
  ];
  g.beginPath();
  outline.forEach(([nx, ny], i) => {
    if (i) g.lineTo(px(nx), py(ny)); else g.moveTo(px(nx), py(ny));
  });
  g.closePath();
  g.fillStyle = '#A52A1B';
  g.fill();
  g.lineWidth = 2.5;
  g.strokeStyle = '#F2D16B';
  g.lineJoin = 'round';
  g.stroke();
  // Markers north to south at each city's real relative spot.
  const stops = [
    { name: 'HÀ NỘI', nx: 0.66, ny: 0.10, colour: '#D7263D' },
    { name: 'HUẾ', nx: 0.60, ny: 0.42, colour: '#6C4AB0' },
    { name: 'HỘI AN', nx: 0.70, ny: 0.54, final: true, colour: '#E8B33C' },
    { name: 'ĐÀ LẠT', nx: 0.50, ny: 0.74, colour: '#2E6B4F' },
    { name: 'CỬU LONG', nx: 0.36, ny: 0.92, colour: '#1F5FBF' },
  ];
  // Dashed gold route through the markers in north-to-south order.
  g.save();
  g.setLineDash([4, 4]);
  g.lineWidth = 2;
  g.strokeStyle = 'rgba(242,209,107,0.85)';
  g.beginPath();
  stops.forEach((stop, i) => {
    if (i) g.lineTo(px(stop.nx), py(stop.ny)); else g.moveTo(px(stop.nx), py(stop.ny));
  });
  g.stroke();
  g.restore();
  const labelX = x + 118;
  stops.forEach((stop) => {
    const cx = px(stop.nx);
    const cy = py(stop.ny);
    // Leader line from the marker to its label, clear of the country.
    g.beginPath();
    g.moveTo(cx + 6, cy);
    g.lineTo(labelX - 4, cy);
    g.lineWidth = 1.5;
    g.strokeStyle = 'rgba(255,243,214,0.8)';
    g.stroke();
    // Hall medallion: coloured disc, gold rim, star core.
    g.beginPath();
    g.arc(cx, cy, stop.final ? 13 : 11, 0, Math.PI * 2);
    g.fillStyle = stop.colour;
    g.fill();
    g.lineWidth = 3;
    g.strokeStyle = '#F2D16B';
    g.stroke();
    text(g, '★', cx, cy + 1, stop.final ? 15 : 13, '#FFF8EC');
    text(g, stop.name, labelX, cy, 14, stop.final ? '#F2D16B' : CREAM, 'left');
  });
  text(g, 'HỘI AN · FINAL', x + w / 2, y + h - 16, 14);
  addRect('vietnam-tour-map', x, y, w, h);
  out.tags.push({ text: 'VIETNAM TOUR', x, y, w, h });
}

/**
 * HUD staging drawn over the clean HUD: replay grade toast + ghost tags,
 * cup final banner / scoreboard / roster strip, aim forecast tag.
 * Returns layout rects, tags and extra opaque area (px^2) for ice fraction.
 */
function drawShotStagingHud(g, state, project) {
  const out = { rects: [], tags: [], opaqueArea: 0, texts: drawnTexts = [] };
  if (!g || !state) return out;
  const addRect = (name, x, y, w, h, countsArea = true) => {
    out.rects.push({ name, x, y, w, h, opaque: 1 });
    if (countsArea) out.opaqueArea += w * h;
  };

  if (state.shotName === 'replay') {
    const removed = (state.analysis && state.analysis.removed) || 0;
    const grade = removed >= 2 ? 'S · CLEAN DOUBLE' : removed === 1 ? 'A · CLEAN TAKEOUT' : 'REPLAY';
    const trial = state.trial || {};
    panel(g, 300, 64, 470, 72);
    text(g, grade, 535, 92, 34, '#F2D16B');
    const stars = '★'.repeat(trial.stars || 0) + '☆'.repeat(Math.max(0, 3 - (trial.stars || 0)));
    text(g, `TRIAL ${trial.n || 5}/${trial.total || 12} · ${trial.name || 'DOUBLE TROUBLE'} · ${stars} ${trial.earned || ''}/${trial.of || 36}`,
      535, 122, 16, CREAM);
    addRect('grade-toast', 300, 64, 470, 72);
    out.tags.push({ text: grade, x: 300, y: 64, w: 470, h: 72 });
    void project; // single BEFORE/AFTER legend lives in the HUD
  }

  if (state.shotName === 'cup') {
    const totals = state.totals || { hong: 6, bach: 5 };
    const progress = state.progress || {};
    panel(g, 360, 60, 540, 62, 0.98);
    text(g, 'HỒNG HẠC WINS THE LACQUER CUP', 630, 82, 31);
    text(g, `FINAL ${totals.hong}–${totals.bach} · ★ TRIALS ${progress.trials || 28}/${progress.trialsTotal || 36}`
      + ` · FEATS ${progress.feats || 12}/${progress.featsTotal || 18} · KNOTS ${progress.knots || 3}`,
    630, 108, 16, CREAM);
    addRect('final-banner', 360, 60, 540, 62);
    out.tags.push({ text: 'HỒNG HẠC WINS THE LACQUER CUP', x: 360, y: 60, w: 540, h: 62 });

    // FIX2 A cup: compact final score card at the right side, clear
    // of the trophy (foreground centre) and the celebrating team.
    panel(g, 958, 448, 310, 176, 0.97);
    text(g, 'FINAL SCORE · TẾT CUP 2027', 1113, 472, 17);
    text(g, `HỒNG ${totals.hong} – ${totals.bach} BẠCH`, 1113, 506, 30, CREAM);
    (state.endScores || []).slice(0, 8).forEach((end, i) => {
      const cx = 1000 + (i % 4) * 76;
      const cy = i < 4 ? 548 : 592;
      text(g, `E${i + 1}`, cx, cy - 14, 14, CREAM);
      text(g, `${end.hong}–${end.bach}`, cx, cy + 10, 20, '#F2D16B');
    });
    addRect('final-scoreboard', 958, 448, 310, 176);

    // Eight-skip roster strip as the single celebratory footer,
    // inside the hint-bar band: the cup shot needs no gameplay
    // control hints, and folding the roster into that band frees
    // the UI area the Vietnam tour map panel occupies.
    const ladder = (state.cup && state.cup.ladder) || [];
    panel(g, 12, 760, 1256, 34, 1);
    ladder.slice(0, 8).forEach((entry, i) => {
      const cx = 12 + (i + 0.5) * (1256 / 8);
      if (i > 0) {
        g.strokeStyle = 'rgba(201,162,39,0.55)'; g.lineWidth = 1.5;
        g.beginPath(); g.moveTo(12 + i * (1256 / 8), 766); g.lineTo(12 + i * (1256 / 8), 788); g.stroke();
      }
      g.font = 'bold 22px system-ui, sans-serif';
      const nameW = g.measureText(entry.name).width;
      g.font = 'bold 16px system-ui, sans-serif';
      const resultW = g.measureText(entry.result).width;
      const startX = cx - (nameW + 6 + resultW) / 2;
      text(g, entry.name, startX, 778, 22, '#F2D16B', 'left');
      text(g, entry.result, startX + nameW + 6, 779, 16, CREAM, 'left');
    });
    addRect('skip-roster', 12, 760, 1256, 34);

    drawVietnamTourMap(g, addRect, out);
  }

  if (state.shotName === 'aim') {
    // FIX2 A: cone label beside the oval landing zone (honest Monte
    // Carlo %), leader line to the oval; no top forecast panel.
    const fc = state.landingForecast || {};
    const pct = fc.inHousePct != null ? fc.inHousePct : 98;
    const label = `${pct}% IN HOUSE`;
    const mean = (fc.mean && Number.isFinite(fc.mean.x)) ? fc.mean : { x: 35.44, y: -0.22 };
    const anchor = project ? project(mean.x, 0.05, mean.y) : { x: 720, y: 280 };
    const lx = Math.max(430, Math.min(900, anchor.x + 36));
    const ly = Math.max(120, anchor.y - 74);
    g.strokeStyle = 'rgba(255,243,207,0.95)';
    g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(lx + 20, ly + 22); g.lineTo(anchor.x, anchor.y); g.stroke();
    panel(g, lx, ly, 196, 44, 0.95);
    text(g, label, lx + 98, ly + 23, 24);
    addRect('forecast-tag', lx, ly, 196, 44);
    out.tags.push({ text: label, x: lx, y: ly, w: 196, h: 44 });
  }
  return out;
}
