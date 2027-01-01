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
  // FIX3 item 7: no ring around the ghost; 35% body+handle only.
  group.add(body, handle);
  group.position.set(pose.x, 0, pose.y);
  return group;
}

function buildReplay(state) {
  const group = new THREE.Group();
  group.name = 'shot-staging-replay';
  const analysis = state.analysis || {};
  const ghosts = analysis.beforeGhosts || [];
  // FIX3 item 7: ONE impact point only, however many marks the state
  // carries; the burst below is the single collision read.
  const marks = (state.marks && state.marks.length ? state.marks : ghosts).slice(0, 1);
  const info = { ghosts: 0, flakes: 0, streaks: 0, marks: marks.length,
    arrows: 0, rings: 0, impactPoints: marks.length, ghostAlpha: 0.35 };

  // Before ghosts (35% alpha) at exact pre-impact spots; ONE dotted
  // travel arrow per moved stone to where it came to rest. No rings
  // around ghosts or after positions (FIX3 item 7).
  for (const pose of ghosts) {
    group.add(ghostStone(pose, JADE));
    info.ghosts += 1;
    const now = (state.stones || []).find((s) => s.id === pose.id);
    if (now && Math.hypot(now.x - pose.x, now.y - pose.y) > 0.4) {
      // Dotted travel arrow ghost -> solid after position.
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
      info.arrows += 1;
    }
  }
  // FIX3 item 7: extra gold circle rings removed entirely; the flake
  // burst at the single impact point carries the collision.

  // Gold-leaf flake particles: seeded quads frozen mid-burst at the marks.
  const rand = rng(0xC1EA4);
  const perMark = 44; // FIX3: single impact point, slightly denser burst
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

  // FIX3 item 7 / FIX2 G anti-clutter: motion-streak ribbons and speed
  // lines removed; ghosts + dotted arrows + one burst tell the story.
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

  // FIX3 item 9: the big red foreground board (near board of the
  // neighbouring sheet, z 4.54, filling the cup foreground) is no
  // longer empty: TẾT CUP 2027 emblem plate centred on it, peach
  // blossom sprigs at both ends and a lì xì unlock row along its
  // face. All below the trophy sightline, clear of the podium.
  const board = new THREE.Group();
  board.name = 'cup-foreground-board-dressing';
  const emblem = plate(['TẾT CUP 2027', '★ LACQUER CUP ★'], 3.4, 0.72, 33.1, 0.46, 4.72, -0.32);
  board.add(emblem);
  let blossoms = 0;
  const bRand = rng(0xB10550);
  for (const cx of [30.9, 35.3]) {
    // Peach sprig: short branch + pink blossom cluster in a small pot
    // standing on the board line.
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.13, 0.24, 12), std('#A51F16', 0.55));
    pot.position.set(cx, 0.12, 4.78);
    board.add(pot);
    const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.85, 8), std('#4A2E1B', 0.9));
    branch.position.set(cx, 0.6, 4.78);
    branch.rotation.z = cx < 33 ? -0.22 : 0.22;
    board.add(branch);
    for (let i = 0; i < 14; i++) {
      const a = bRand() * Math.PI * 2;
      const rr = 0.08 + bRand() * 0.3;
      const bloom = new THREE.Mesh(
        new THREE.SphereGeometry(0.07 + bRand() * 0.055, 10, 8),
        std(bRand() < 0.4 ? '#E84393' : '#F7A8C4', 0.8));
      bloom.position.set(cx + Math.cos(a) * rr, 0.78 + bRand() * 0.5, 4.78 + Math.sin(a) * rr * 0.6);
      board.add(bloom);
      blossoms += 1;
    }
  }
  // Lì xì unlock row: six red envelopes with gold seals under emblem.
  let liXi = 0;
  for (let i = 0; i < 6; i++) {
    const ex = 31.55 + i * 0.62;
    const env = box(0.34, 0.46, 0.035, std('#C81E3A', 0.45), ex, 0.24, 4.8, -0.1);
    env.castShadow = false;
    board.add(env);
    const seal = new THREE.Mesh(new THREE.CircleGeometry(0.075, 20), basic('#FFD95E', 0.98));
    seal.position.set(ex + 0.02, 0.3, 4.83);
    seal.rotation.y = -0.1;
    board.add(seal);
    liXi += 1;
  }
  group.add(board);
  info.cupBoard = { emblem: 'TẾT CUP 2027', peachBlossoms: blossoms, liXi };
  return { group, info };
}

/* -------------------------------- aim --------------------------------- */

/** Simple practice figure for the neighbouring sheet (FIX3 item 6):
 * legs, torso, head+hairs, broom; pose 'sweep'|'stand'|'point'. */
function practiceFigure(x, z, yaw, shirt, pose) {
  const g = new THREE.Group();
  const pants = std('#22242A', 0.7);
  const skin = std('#E9B98F', 0.6);
  for (const side of [-1, 1]) {
    const leg = box(0.13, 0.78, 0.15, pants, side * 0.11, 0.39, 0);
    if (pose === 'sweep') leg.rotation.x = side * 0.18;
    g.add(leg);
  }
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.42, 4, 12), std(shirt, 0.55));
  torso.position.y = pose === 'sweep' ? 1.02 : 1.12;
  torso.rotation.x = pose === 'sweep' ? 0.42 : 0.06;
  torso.castShadow = true;
  g.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 12), skin);
  head.position.set(0, pose === 'sweep' ? 1.38 : 1.56, pose === 'sweep' ? 0.2 : 0.03);
  head.castShadow = true;
  g.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.152, 16, 10), std('#2E1D12', 0.85));
  hair.scale.set(1, 0.72, 1);
  hair.position.copy(head.position); hair.position.y += 0.055;
  g.add(hair);
  // Broom: shaft from hands to ice ahead, brush head flat on the ice.
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.45, 8), std('#8A5A2B', 0.6));
  shaft.position.set(0.24, 0.72, 0.42);
  shaft.rotation.x = 0.62;
  g.add(shaft);
  g.add(box(0.3, 0.07, 0.12, std(GOLD_DEEP, 0.5), 0.24, 0.05, 0.82));
  if (pose === 'point') {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.42, 3, 8), std(shirt, 0.55));
    arm.position.set(-0.3, 1.32, 0.28);
    arm.rotation.x = 1.25;
    g.add(arm);
  }
  g.position.set(x, 0, z);
  g.rotation.y = yaw;
  return g;
}

function practiceStone(x, z, colour) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.32, 0.12, 28), std('#8A8F96', 0.35, 0.15));
  body.position.y = 0.06;
  body.castShadow = true;
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.028, 10, 24, Math.PI), std(colour, 0.4));
  handle.position.y = 0.15;
  g.add(body, handle);
  g.position.set(x, 0, z);
  return g;
}

function buildAim(state) {
  // FIX4 item 2: curved Monte-Carlo gradient FAN following the curl
  // (not a straight lane). The spine is the real predicted
  // trajectory bowed laterally so the curl reads at the far house;
  // across the fan the colour runs gold core -> red edge and down
  // the sheet gold -> orange -> red, alpha >= 0.5 everywhere,
  // ending in a concentric gold-core / red-edge oval landing zone
  // at the forecast mean. The "% IN HOUSE" label is drawn beside
  // the oval by drawShotStagingHud (label hook: info.forecast
  // .labelAnchor = oval centre, info.forecast.label = the text).
  const group = new THREE.Group();
  group.name = 'shot-staging-aim-cone';
  const fc = state.landingForecast || {};
  const mean = (fc.mean && Number.isFinite(fc.mean.x)) ? fc.mean : { x: 35.44, y: -0.22 };
  let pts = [];
  try {
    pts = predictShotTrajectory({ x: SHEET.hackX, y: 0,
      aimY: state.aimY == null ? -1.3 : state.aimY,
      weight: state.weight == null ? 0.39 : state.weight,
      spin: state.spin == null ? 1 : state.spin, sweep: 0,
      hall: state.hallId || state.hall, hallId: state.hallId,
      end: state.end, stonesThrown: state.stonesThrown,
      lanes: state.lanes, seed: state.seed }) || [];
  } catch (e) { pts = []; }
  let sampled = pts.filter((_, i) => i % 3 === 0);
  if (pts.length && sampled[sampled.length - 1] !== pts[pts.length - 1]) {
    sampled.push(pts[pts.length - 1]);
  }
  if (!sampled.length || Math.hypot(sampled[0].x - SHEET.hackX, sampled[0].y) > 0.4) {
    sampled.unshift({ x: SHEET.hackX, y: 0 });
  }
  const lastPt = sampled[sampled.length - 1];
  if (Math.hypot(lastPt.x - mean.x, lastPt.y - mean.y) > 0.35) {
    sampled.push({ x: mean.x, y: mean.y });
  }
  // Bow the spine against the curl direction so the fan visibly
  // curves: zero at the hack stone and at the oval, max ~0.95 m
  // of lateral bow mid-sheet (spin sign flips the bow).
  const spinSign = (state.spin == null ? 1 : state.spin) >= 0 ? 1 : -1;
  const bowM = 0.95;
  const spine = sampled.map((pt, i) => {
    const t = sampled.length > 1 ? i / (sampled.length - 1) : 0;
    return { x: pt.x, y: pt.y - spinSign * bowM * Math.sin(Math.PI * Math.pow(t, 0.92)) };
  });
  spine[0] = { x: SHEET.hackX, y: 0 };
  spine[spine.length - 1] = { x: mean.x, y: mean.y };
  if (spine.length > 2) {
    const ACROSS = [-1, -0.55, 0, 0.55, 1]; // edge .. core .. edge
    const positions = [];
    const colors = [];
    const indices = [];
    const gold = new THREE.Color('#FFC93D');
    const orange = new THREE.Color('#FF7A1E');
    const red = new THREE.Color('#E83A1E');
    const edgeL = [];
    const edgeR = [];
    spine.forEach((pt, i) => {
      const t = i / (spine.length - 1);
      const next = spine[Math.min(spine.length - 1, i + 1)];
      const prev = spine[Math.max(0, i - 1)];
      let dx = next.x - prev.x; let dz = next.y - prev.y;
      const len = Math.hypot(dx, dz) || 1; dx /= len; dz /= len;
      const half = 0.20 + Math.pow(t, 1.15) * 1.62;
      // Down-sheet colour: gold at the stone, red at the house.
      const along = t < 0.55
        ? gold.clone().lerp(orange, t / 0.55)
        : orange.clone().lerp(red, (t - 0.55) / 0.45);
      ACROSS.forEach((a) => {
        const vx = pt.x - dz * half * a;
        const vz = pt.y + dx * half * a;
        positions.push(vx, 0.055, vz);
        // Across colour: gold core -> red edge; alpha core 0.90,
        // edge 0.55 (always >= 0.5 per spec).
        const c = along.clone().lerp(red, Math.pow(Math.abs(a), 1.4) * 0.85);
        if (Math.abs(a) < 0.1) c.lerp(gold, 0.55 * (1 - t * 0.6));
        colors.push(c.r, c.g, c.b, 0.90 - Math.abs(a) * 0.35);
        if (a === -1) edgeL.push({ x: vx, y: vz });
        if (a === 1) edgeR.push({ x: vx, y: vz });
      });
      if (i > 0) {
        const a0 = (i - 1) * ACROSS.length;
        for (let k = 0; k < ACROSS.length - 1; k++) {
          indices.push(a0 + k, a0 + k + 1, a0 + ACROSS.length + k,
            a0 + k + 1, a0 + ACROSS.length + k + 1, a0 + ACROSS.length + k);
        }
      }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
    geo.setIndex(indices);
    const fan = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, opacity: 1,
      depthWrite: false, side: THREE.DoubleSide,
    }));
    fan.name = 'forecast-fan';
    fan.renderOrder = 6; // above weight bands (1-3), below paths (8)
    fan.layers.set(1); // main view only: House Cam stays a clean house
    group.add(fan);
    for (const edge of [edgeL, edgeR]) {
      const rim = ribbon(edge, 0.09, 0.066, basic('#FFF3CF', 0.95));
      rim.traverse((o) => { o.renderOrder = 7; o.layers.set(1); });
      group.add(rim);
    }
  }
  // Concentric oval landing zone at the forecast mean: red edge
  // (alpha 0.55) -> orange -> gold core (alpha 0.92), cream ring.
  const ovalLayers = [
    { sx: 1.95, sz: 1.08, colour: '#E83A1E', alpha: 0.55, y: 0.058 },
    { sx: 1.38, sz: 0.76, colour: '#FF7A1E', alpha: 0.70, y: 0.062 },
    { sx: 0.80, sz: 0.45, colour: '#FFC93D', alpha: 0.92, y: 0.066 },
  ];
  for (const layer of ovalLayers) {
    const oval = new THREE.Mesh(new THREE.CircleGeometry(1, 48),
      basic(layer.colour, layer.alpha));
    oval.rotation.x = -Math.PI / 2;
    oval.scale.set(layer.sx, layer.sz, 1);
    oval.position.set(mean.x, layer.y, mean.y);
    oval.name = 'forecast-oval';
    oval.renderOrder = 6;
    oval.layers.set(1);
    group.add(oval);
  }
  const ovalRing = flatRing(1, 0.04, basic('#FFF3CF', 0.98), mean.x, 0.07, mean.y);
  ovalRing.scale.set(1.95, 1.08, 1);
  ovalRing.renderOrder = 7;
  ovalRing.traverse((o) => o.layers.set(1));
  group.add(ovalRing);

  // FIX3 item 6: neighbouring sheet (right of frame, centre z 7.1) is
  // in use: two sweepers practising a draw, a skip calling it, their
  // stones, and a coach with the group. All clear of the main sheet
  // (z >= 5.8) and below the House Cam PiP in the aim framing.
  const neighbour = new THREE.Group();
  neighbour.name = 'neighbour-sheet-practice';
  neighbour.add(practiceFigure(11.2, 6.3, -Math.PI / 2.3, '#D7263D', 'sweep'));
  neighbour.add(practiceFigure(12.6, 7.9, -Math.PI / 1.8, '#D7263D', 'sweep'));
  neighbour.add(practiceFigure(16.8, 6.6, Math.PI, '#1FA88B', 'point'));
  neighbour.add(practiceFigure(14.6, 8.6, -Math.PI / 2, '#2B2F36', 'stand')); // coach
  neighbour.add(practiceStone(11.9, 7.05, '#D7263D'));
  neighbour.add(practiceStone(15.9, 7.3, '#1FA88B'));
  neighbour.add(practiceStone(17.6, 7.6, '#D7263D'));
  neighbour.add(practiceStone(13.4, 6.1, '#1FA88B'));
  group.add(neighbour);

  return { group, info: {
    forecastPoints: sampled.length, arrowheads: 0,
    neighbourSheet: { players: 3, coach: 1, stones: 4 },
    forecast: { kind: 'curved-gradient-fan', mean, alpha: 0.9, alphaMin: 0.55,
      curved: true, bowM, coreColour: '#FFC93D', edgeColour: '#E83A1E',
      coneFrom: { x: SHEET.hackX, y: 0 }, oval: { x: mean.x, y: mean.y },
      ovalRadii: { x: 1.95, z: 1.08 },
      labelAnchor: { x: mean.x, y: mean.y },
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
 * Compact Vietnam tour map for the cup shot (FIX3 item 8):
 * recognizable S-shaped country from a real-ish outline polygon
 * (Red River delta bulge, Quảng Bình waist, Đà Nẵng/Nha Trang east
 * bulge, Mekong widening, Cà Mau tip southwest), country box
 * w/h ~0.38, gold outline on deep red lacquer, dashed route and
 * markers north to south with leader lines to non-overlapping labels.
 */
function drawVietnamTourMap(g, addRect, out) {
  // FIX3 item 8: country box w/h ~0.38 like the real map, labels in
  // the right column. FIX2 F6/G: panel 224x412 (country 128x336, still
  // >=300 tall) so map + banner + shop panel + roster stay <=26%.
  const x = 12; const y = 64; const w = 224; const h = 412;
  panel(g, x, y, w, h, 0.97);
  text(g, 'VIETNAM TOUR', x + w / 2, y + 18, 16);
  const box = { x: x + 10, y: y + 34, w: 128, h: 336 };
  const px = (nx) => box.x + nx * box.w;
  const py = (ny) => box.y + ny * box.h;
  // Recognizable S outline, normalized 0..1 (x east, y south), traced
  // clockwise from the northwest: wide north with the Red River delta
  // bulge at Hải Phòng, coast pinching to the narrow Quảng Bình
  // waist, bulging east again past Đà Nẵng / Nha Trang, then the
  // Mekong delta widening to the Cà Mau tip pointing southwest, and
  // the western border back up through the Central Highlands.
  const outline = [
    [0.08, 0.03], [0.30, 0.00], [0.52, 0.02], [0.72, 0.06], [0.88, 0.12],
    [0.84, 0.18], [0.70, 0.22], [0.62, 0.27], [0.58, 0.32], [0.55, 0.37],
    [0.52, 0.42], [0.56, 0.47], [0.68, 0.52], [0.78, 0.57], [0.82, 0.63],
    [0.86, 0.69], [0.78, 0.75], [0.72, 0.80], [0.62, 0.84], [0.48, 0.88],
    [0.30, 0.92], [0.12, 0.97], [0.16, 0.90], [0.22, 0.84], [0.30, 0.78],
    [0.38, 0.72], [0.42, 0.65], [0.44, 0.58], [0.42, 0.51], [0.38, 0.45],
    [0.34, 0.38], [0.30, 0.32], [0.28, 0.26], [0.24, 0.20], [0.16, 0.14],
    [0.06, 0.08],
  ];
  // Smooth the polygon (midpoint quadratics) so the coast curves
  // instead of faceting; the Cà Mau tip stays the southernmost point.
  const pts = outline.map(([nx, ny]) => [px(nx), py(ny)]);
  g.beginPath();
  const firstMid = [(pts[pts.length - 1][0] + pts[0][0]) / 2,
    (pts[pts.length - 1][1] + pts[0][1]) / 2];
  g.moveTo(firstMid[0], firstMid[1]);
  for (let i = 0; i < pts.length; i++) {
    const cur = pts[i];
    const next = pts[(i + 1) % pts.length];
    g.quadraticCurveTo(cur[0], cur[1],
      (cur[0] + next[0]) / 2, (cur[1] + next[1]) / 2);
  }
  g.closePath();
  g.fillStyle = '#A52A1B';
  g.fill();
  g.lineWidth = 2.5;
  g.strokeStyle = '#F2D16B';
  g.lineJoin = 'round';
  g.stroke();
  // Markers north to south at each city's real relative spot.
  const stops = [
    { name: 'HÀ NỘI', nx: 0.68, ny: 0.17, colour: '#D7263D' },
    { name: 'HUẾ', nx: 0.58, ny: 0.48, colour: '#6C4AB0' },
    { name: 'HỘI AN', nx: 0.70, ny: 0.54, final: true, colour: '#E8B33C' },
    { name: 'ĐÀ LẠT', nx: 0.62, ny: 0.72, colour: '#2E6B4F' },
    { name: 'CỬU LONG', nx: 0.38, ny: 0.88, colour: '#1F5FBF' },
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
  const labelX = x + 148;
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
    text(g, stop.name, labelX, cy, 12, stop.final ? '#F2D16B' : CREAM, 'left');
  });
  text(g, 'HỘI AN · FINAL', x + w / 2, y + h - 16, 14);
  addRect('vietnam-tour-map', x, y, w, h);
  out.tags.push({ text: 'VIETNAM TOUR', x, y, w, h });
  out.vietnamMap = { x: box.x, y: box.y, w: box.w, h: box.h,
    ratio: box.w / box.h, outlinePoints: outline.length,
    markers: stops.map((stop) => stop.name) };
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
    // FIX2 F6/G: compact banner at the top (scoreboard/hint bars are
    // consolidated away on cup); final score also in the shop panel.
    panel(g, 380, 10, 520, 52, 0.98);
    text(g, 'HỒNG HẠC WINS THE LACQUER CUP', 640, 26, 28);
    text(g, `FINAL ${totals.hong}–${totals.bach} · ★ TRIALS ${progress.trials || 28}/${progress.trialsTotal || 36}`
      + ` · FEATS ${progress.feats || 12}/${progress.featsTotal || 18} · KNOTS ${progress.knots || 3}`,
    640, 50, 15, CREAM);
    addRect('final-banner', 380, 10, 520, 52);
    out.tags.push({ text: 'HỒNG HẠC WINS THE LACQUER CUP', x: 380, y: 10, w: 520, h: 52 });

    // FIX2 F6/G: the final score card is merged into the li xi shop
    // panel header (HUD, top-right) with the ends row; no second card.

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
    // Tag sits left of and just above the oval (FIX3 item 4, round3:
    // was on the right, away from the landing zone it labels), clear
    // of the cone spine/sheet centre, leader to the oval centre.
    const lx = Math.max(430, Math.min(760, anchor.x - 222));
    const ly = Math.max(110, anchor.y - 64);
    g.strokeStyle = 'rgba(255,243,207,0.95)';
    g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(lx + 188, ly + 40); g.lineTo(anchor.x, anchor.y); g.stroke();
    panel(g, lx, ly, 196, 44, 0.95);
    text(g, label, lx + 98, ly + 23, 24);
    addRect('forecast-tag', lx, ly, 196, 44);
    out.tags.push({ text: label, x: lx, y: ly, w: 196, h: 44 });
  }
  return out;
}
