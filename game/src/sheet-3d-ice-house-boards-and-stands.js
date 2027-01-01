/** Lacquer arena sheet in 3D (3D FIX1 B/B2): pebbled ice, lacquer border and walkways (no empty wood), a filled near side (second sheet, bench, LED boards, Tet flowers, camera operator), stepped stands and a seeded instanced crowd with faces, hair, arms, signs and flags. */
import * as THREE from '../vendor/three.module.min.js';
import { SHEET, PALETTE } from './config.js';
import { mulberry32 } from './random.js';
import {
  BURNISHED_MM, ICE_WEAR_BOUNDS, ICE_WEAR_COLS, ICE_WEAR_ROWS,
} from './ice-wear-end-evolution.js';

export { buildArenaSheet, updateArenaSheet, buildIceWearOverlay, updateIceWearOverlay };

const ICE_X0 = -2;
const ICE_X1 = 42;
const ICE_CX = (ICE_X0 + ICE_X1) / 2; // 20
const ICE_LEN = ICE_X1 - ICE_X0; // 44
const ICE_HALF = 2.5;
const NEAR_TEE_X = SHEET.hackX + 1.22; // 2.44, mirror of the far house
const BOARD_H = 0.45;
const BOARD_T = 0.12;

const BANNERS = ['SƠN MÀI CURLING', 'LIVING LACQUER ICE', 'TẾT CUP 2027', '8 SKIPS · 5 HALLS'];
const CROWD_COLOURS = ['#D7263D', '#C9A227', '#F4E9D8', '#1FA88B', '#1F5FBF', '#FFFFFF', '#7A1712', '#F2D16B', '#E86AA8', '#F2762E', '#6C4AB0', '#15917B'];
const HAIR_COLOURS = ['#1C1410', '#2E1D12', '#4A2E18', '#6B4423', '#9A9A9A', '#D8C9A3', '#7A1712'];
const HAT_COLOURS = ['#D7263D', '#1F5FBF', '#C9A227', '#1FA88B', '#F4E9D8'];
const SKIN_TONES = ['#E9B98F', '#D9A06B', '#C68642', '#F1C27D', '#8D5524'];

/** Build the whole static arena: deck, ice, markings, houses, boards, banners, stands, crowd. */
function buildArenaSheet() {
  const arena = new THREE.Group();
  arena.name = 'lacquer-arena-sheet';
  arena.add(buildDeck());
  arena.add(buildIce());
  arena.add(buildMarkings());
  arena.add(buildHouse(SHEET.teeX));
  arena.add(buildHouse(NEAR_TEE_X));
  arena.add(buildBoards());
  arena.add(buildWalkways());
  arena.add(buildSecondSheet());
  // LED boards live in arena-detail; sheet LED duplicated them in a second black band.
  arena.add(buildBenchAndCoaches());
  arena.add(buildFlowers());
  arena.add(buildCameraOperator());
  arena.add(buildStands());
  // Crowd lives in arena-detail (bigger readable faces); the sheet's own
  // instanced crowd duplicated it in the same stands, so it is not built.
  return arena;
}

// ---------------------------------------------------------------- materials

function std(color, roughness = 0.7, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, ...extra });
}

function canvasTexture(width, height, draw) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// ---------------------------------------------------------------- deck + ice

function buildDeck() {
  // 3D FIX1 B2: no empty wooden floor. The whole surround is bright red
  // lacquer with a gold diamond inlay pattern; props and the second sheet
  // sit on it, so no large flat or empty region remains in frame.
  const tex = canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#9E2015';
    ctx.fillRect(0, 0, w, h);
    const cell = 128;
    for (let gy = 0; gy < h / cell; gy++) {
      for (let gx = 0; gx < w / cell; gx++) {
        const cx = gx * cell + cell / 2;
        const cy = gy * cell + cell / 2;
        ctx.strokeStyle = 'rgba(242,209,107,0.55)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx, cy - cell * 0.42);
        ctx.lineTo(cx + cell * 0.42, cy);
        ctx.lineTo(cx, cy + cell * 0.42);
        ctx.lineTo(cx - cell * 0.42, cy);
        ctx.closePath();
        ctx.stroke();
        ctx.fillStyle = 'rgba(242,209,107,0.8)';
        ctx.beginPath();
        ctx.arc(cx, cy, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,235,190,0.16)';
        ctx.fillRect(gx * cell, gy * cell, cell, 3);
      }
    }
  });
  if (tex) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(14, 6);
  }
  const deck = new THREE.Mesh(
    new THREE.PlaneGeometry(66, 28),
    std('#9E2015', 0.5, tex ? { map: tex } : {}),
  );
  deck.rotation.x = -Math.PI / 2;
  deck.position.set(ICE_CX, -0.02, 1.5);
  deck.receiveShadow = true;
  deck.name = 'lacquer-border-deck';
  return deck;
}

function buildIce() {
  // Saturated blue-white ice with a fine pebble grain (3D FIX2 D):
  // smooth shading only, no flat/polygonal light patches; the same
  // grain doubles as a subtle bump so the pebble catches the light.
  const tex = canvasTexture(512, 128, (ctx, w, h) => {
    const rand = mulberry32(987654321);
    ctx.fillStyle = '#EEF6FC'; // bright glacial ice (FIX6 PART3)
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      ctx.fillStyle = rand() < 0.5 ? 'rgba(170,210,240,0.35)' : 'rgba(255,255,255,0.8)';
      const r = 0.5 + rand() * 1.3;
      ctx.beginPath();
      ctx.arc(rand() * w, rand() * h, r, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  if (tex) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(9, 1);
  }
  const ice = new THREE.Mesh(
    new THREE.PlaneGeometry(ICE_LEN, ICE_HALF * 2),
    std('#FFFFFF', 0.22, tex
      ? { map: tex, bumpMap: tex, bumpScale: 0.35, flatShading: false }
      : { flatShading: false }),
  );
  ice.rotation.x = -Math.PI / 2;
  ice.position.set(ICE_CX, 0, 0);
  ice.receiveShadow = true;
  ice.name = 'ice';
  return ice;
}

// ---------------------------------------------------------------- markings

function flatStrip(width, depth, x, z, y, color, opacity = 1) {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth),
    std(color, 0.5, opacity < 1 ? { transparent: true, opacity } : {}),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y, z);
  mesh.receiveShadow = true;
  return mesh;
}

function buildMarkings() {
  const g = new THREE.Group();
  g.name = 'ice-markings';
  const across = SHEET.sideLine * 2; // lines run between the side lines

  // Centre line, gold at 40% alpha, hack to back board and beyond.
  g.add(flatStrip(ICE_LEN, 0.05, ICE_CX, 0, 0.001, PALETTE.gold, 0.4));
  // Side lines.
  for (const s of [-1, 1]) {
    g.add(flatStrip(ICE_LEN, 0.05, ICE_CX, s * SHEET.sideLine, 0.001, PALETTE.houseLine, 0.75));
  }
  // Hog lines, both ends.
  for (const x of [SHEET.nearHogX, SHEET.hogX]) {
    g.add(flatStrip(0.12, across, x, 0, 0.0015, '#D7263D'));
  }
  // Tee lines (thin saturated blue) and back lines (blue-grey), both ends.
  for (const x of [SHEET.teeX, NEAR_TEE_X]) {
    g.add(flatStrip(0.04, across, x, 0, 0.0045, '#1E6FE8'));
  }
  g.add(flatStrip(0.04, across, SHEET.backX, 0, 0.0015, '#3E6FA8'));
  g.add(flatStrip(0.04, across, NEAR_TEE_X - (SHEET.backX - SHEET.teeX), 0, 0.0015, '#3E6FA8'));

  // Hack marks: two footholds straddling the centre line at the delivery end,
  // mirrored at the far end for symmetry.
  const hackMat = std(PALETTE.ink, 0.6);
  for (const hx of [SHEET.hackX, SHEET.teeX + 1.22]) {
    for (const s of [-1, 1]) {
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.03, 0.09), hackMat);
      foot.position.set(hx, 0.015, s * 0.14);
      foot.castShadow = true;
      foot.receiveShadow = true;
      g.add(foot);
    }
  }
  return g;
}

function buildHouse(teeX) {
  const g = new THREE.Group();
  g.name = `house-${teeX}`;
  // FIX6 PART3 spec rings, opaque above the translucent under-ice
  // inlay/wear sheen (y <= 0.0018): 12-ft blue, 8-ft white, 4-ft
  // vermilion, gold-ringed white button, razor-sharp from above.
  const rings = [
    [SHEET.houseR, '#1C64B8', 0.002],
    [SHEET.ring8, '#F7FAFF', 0.003],
    [SHEET.ring4, '#D93829', 0.004],
    [SHEET.buttonR, '#F7FAFF', 0.005],
  ];
  for (const [r, color, y] of rings) {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(r, 96),
      std(color, 0.3, {
        emissive: color, emissiveIntensity: 0.16, flatShading: false,
        polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
      }));
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(teeX, y, 0);
    disc.renderOrder = 2;
    disc.receiveShadow = true;
    g.add(disc);
  }
  // Gold ring around the button.
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(SHEET.buttonR, SHEET.buttonR + 0.035, 48),
    std('#E8B931', 0.35, { metalness: 0.35 }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(teeX, 0.0055, 0);
  ring.renderOrder = 2;
  ring.receiveShadow = true;
  g.add(ring);
  return g;
}

// ------------------------------------------------------- ice wear sheen

/** Translucent wear overlay (hogline->backline): burnished centre
 * gleams warm gold, untouched frost wings (end >= 4) tint pale blue.
 * Painted from the real ice-wear grid; repainted only on version/end
 * change. Sits under the house rings (y 0.0018, renderOrder 1). */
function buildIceWearOverlay(state) {
  const group = new THREE.Group();
  group.name = 'ice-wear-overlay';
  const { x0, x1, y0, y1 } = ICE_WEAR_BOUNDS;
  let canvas = null;
  let tex = null;
  if (typeof document !== 'undefined' && document.createElement) {
    canvas = document.createElement('canvas');
    canvas.width = ICE_WEAR_ROWS * 10;
    canvas.height = ICE_WEAR_COLS * 10;
    tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
  }
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(x1 - x0, y1 - y0),
    new THREE.MeshBasicMaterial({
      map: tex, transparent: true, depthWrite: false,
    }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set((x0 + x1) / 2, 0.0018, 0);
  mesh.renderOrder = 1;
  mesh.name = 'ice-wear-sheen';
  group.add(mesh);
  group.userData = { canvas, tex, signature: null };
  updateIceWearOverlay(group, state);
  return group;
}

function updateIceWearOverlay(group, state) {
  if (!group || !group.userData) return group;
  const grid = state && state.iceWear && Array.isArray(state.iceWear.cells)
    ? state.iceWear : null;
  const end = state && Number.isFinite(state.end) ? state.end : grid ? grid.end : 1;
  const signature = grid ? `${grid.hallId}|${grid.version}|${end}` : 'none';
  if (group.userData.signature === signature) return group;
  group.userData.signature = signature;
  const { canvas, tex } = group.userData;
  if (!canvas || !tex) return group;
  const g = canvas.getContext('2d');
  if (!g) return group;
  g.clearRect(0, 0, canvas.width, canvas.height);
  if (grid) {
    const cw = canvas.width / ICE_WEAR_ROWS;
    const ch = canvas.height / ICE_WEAR_COLS;
    const late = end < 4 ? 0 : Math.min(1, (end - 3) / 5);
    for (let r = 0; r < ICE_WEAR_ROWS; r++) {
      for (let c = 0; c < ICE_WEAR_COLS; c++) {
        const v = grid.cells[r * ICE_WEAR_COLS + c];
        if (v < BURNISHED_MM) {
          const a = 0.10 + 0.26 * Math.min(1, (BURNISHED_MM - v) / 0.33);
          g.fillStyle = `rgba(232,185,49,${a.toFixed(3)})`; // gold sheen
        } else if (v < grid.basePebbleMm - 0.08) {
          g.fillStyle = 'rgba(232,185,49,0.07)'; // polishing channel
        } else if (late > 0 && (c < 2 || c >= ICE_WEAR_COLS - 2)
          && v >= grid.basePebbleMm - 0.02) {
          g.fillStyle = `rgba(150,200,245,${(0.20 * late).toFixed(3)})`;
        } else continue;
        g.fillRect(r * cw - 1, c * ch - 1, cw + 2, ch + 2);
      }
    }
  }
  tex.needsUpdate = true;
  group.userData.end = end;
  return group;
}

// ---------------------------------------------------------------- boards

function boardRun(length, x, z, rotY) {
  const g = new THREE.Group();
  const wall = new THREE.Mesh(
    new THREE.BoxGeometry(length, BOARD_H, BOARD_T),
    std(PALETTE.lacquer, 0.45),
  );
  wall.position.y = BOARD_H / 2;
  wall.castShadow = true;
  wall.receiveShadow = true;
  const rail = new THREE.Mesh(
    new THREE.BoxGeometry(length, 0.05, BOARD_T + 0.05),
    std(PALETTE.gold, 0.35, { metalness: 0.3 }),
  );
  rail.position.y = BOARD_H + 0.025;
  rail.castShadow = true;
  g.add(wall, rail);
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  return g;
}

function bannerTexture(text) {
  return canvasTexture(1024, 128, (ctx, w, h) => {
    ctx.fillStyle = PALETTE.deep;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 5;
    ctx.strokeRect(9, 9, w - 18, h - 18);
    ctx.fillStyle = PALETTE.goldBright;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let size = 74;
    ctx.font = `700 ${size}px Georgia, 'Times New Roman', serif`;
    while (ctx.measureText(text).width > w - 90 && size > 30) {
      size -= 4;
      ctx.font = `700 ${size}px Georgia, 'Times New Roman', serif`;
    }
    ctx.fillText(text, w / 2, h / 2 + 3);
  });
}

function buildBoards() {
  const g = new THREE.Group();
  g.name = 'boards-and-banners';
  const sideZ = ICE_HALF + BOARD_T / 2;
  g.add(boardRun(ICE_LEN + BOARD_T * 2, ICE_CX, -sideZ, 0)); // far side
  g.add(boardRun(ICE_LEN + BOARD_T * 2, ICE_CX, sideZ, 0)); // near side
  g.add(boardRun(ICE_HALF * 2, ICE_X0 - BOARD_T / 2, 0, Math.PI / 2));
  g.add(boardRun(ICE_HALF * 2, ICE_X1 + BOARD_T / 2, 0, Math.PI / 2));

  // Banner panels on the far board's inner face, facing the +Z camera.
  const panelW = 8.6;
  const panelH = 0.38;
  BANNERS.forEach((text, i) => {
    const tex = bannerTexture(text);
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(panelW, panelH),
      std(PALETTE.deep, 0.5, tex ? { map: tex } : {}),
    );
    panel.position.set(6.3 + i * 9.0, BOARD_H / 2, -ICE_HALF + 0.008);
    panel.receiveShadow = true;
    panel.name = `banner-${i}`;
    g.add(panel);
  });
  return g;
}


// ---------------------------------------------------------------- scene fill (B2)

function box(w, h, d, color, x, y, z, rough = 0.6) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), std(color, rough));
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function ball(r, color, x, y, z, rough = 0.65) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), std(color, rough));
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Simple standing figure: legs, torso, arms, head, hair. Pose: 'stand'|'sweep'|'point'|'sit'. */
function personFigure(x, z, yaw, shirt, pants, pose = 'stand', skin = '#E9B98F') {
  const g = new THREE.Group();
  const legGeo = new THREE.BoxGeometry(0.13, 0.78, 0.15);
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(legGeo, std(pants, 0.8));
    leg.position.set(s * 0.1, pose === 'sit' ? 0.24 : 0.39, pose === 'sit' ? 0.18 : 0);
    if (pose === 'sit') leg.rotation.x = Math.PI / 2.4;
    leg.castShadow = true;
    g.add(leg);
  }
  const torsoY = pose === 'sit' ? 0.78 : 1.12;
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.34, 4, 12), std(shirt, 0.65));
  torso.position.y = torsoY;
  torso.castShadow = true;
  g.add(torso);
  const armGeo = new THREE.CapsuleGeometry(0.055, 0.42, 3, 8);
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(armGeo, std(shirt, 0.65));
    arm.position.set(s * 0.27, torsoY + 0.08, 0);
    if (pose === 'sweep') { arm.rotation.z = s * 0.35; arm.rotation.x = -0.95; arm.position.z = 0.24; }
    else if (pose === 'point' && s > 0) { arm.rotation.z = -1.85; }
    else arm.rotation.z = s * 0.22;
    arm.castShadow = true;
    g.add(arm);
    g.add(ball(0.055, skin, s * 0.33, torsoY - 0.24 + (pose === 'point' && s > 0 ? 0.62 : 0), pose === 'sweep' ? 0.48 : 0));
  }
  g.add(ball(0.125, skin, 0, torsoY + 0.52, 0));
  const hair = ball(0.132, '#241610', 0, torsoY + 0.575, -0.018);
  hair.scale.set(1, 0.72, 1);
  g.add(hair);
  g.position.set(x, 0, z);
  g.rotation.y = yaw;
  return g;
}

function simpleStone(x, z, handle) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.25, 0.12, 24), std('#8B939C', 0.35));
  body.position.y = 0.06;
  body.castShadow = true;
  body.receiveShadow = true;
  const grip = box(0.3, 0.05, 0.07, handle, 0, 0.19, 0, 0.4);
  const post = box(0.06, 0.09, 0.06, handle, -0.1, 0.14, 0, 0.4);
  g.add(body, grip, post);
  g.position.set(x, 0, z);
  return g;
}

/** Bright walkways either side of the boards; kills the dark gap to the stands. */
function buildWalkways() {
  const g = new THREE.Group();
  g.name = 'lacquer-walkways';
  for (const [z, depth] of [[-3.11, 1.0], [3.05, 0.85]]) {
    const walk = flatStrip(46, depth, ICE_CX, z, 0.002, '#F4E3BC');
    walk.name = 'walkway';
    g.add(walk);
    for (const s of [-1, 1]) {
      g.add(flatStrip(46, 0.07, ICE_CX, z + s * (depth / 2 - 0.035), 0.004, PALETTE.gold));
    }
  }
  return g;
}


/** Simple broom: angled shaft + brush head flat on the ice. */
function simpleBroom(x, z, yaw, brushColour) {
  const g = new THREE.Group();
  g.name = 'practice-broom';
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.35, 8), std('#3A2616', 0.8));
  shaft.position.set(0, 0.52, 0.28);
  shaft.rotation.x = 0.72;
  shaft.castShadow = true;
  const brush = box(0.26, 0.05, 0.1, brushColour, 0, 0.035, 0.72, 0.8);
  g.add(shaft, brush);
  g.position.set(x, 0, z);
  g.rotation.y = yaw;
  return g;
}

/** Elongated practice delivery slide (local forward +Z): sliding foot
 * tucked under the low torso, trailing leg straight back, throwing
 * arm reaching to a stone ahead, broom stabilizer in the other hand. */
function practiceSlider(x, z, yaw, shirt) {
  const g = new THREE.Group();
  g.name = 'practice-slider';
  const pants = '#22242A';
  const limb = (r, len, colour, px, py, pz, rx, rz = 0) => {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 3, 8), std(colour, 0.7));
    m.position.set(px, py, pz);
    m.rotation.x = rx;
    m.rotation.z = rz;
    m.castShadow = true;
    g.add(m);
    return m;
  };
  // Torso low and pitched far forward over the sliding foot.
  limb(0.17, 0.34, shirt, 0, 0.48, 0.18, 1.15);
  g.add(ball(0.125, '#E9B98F', 0, 0.60, 0.52));
  const hair = ball(0.132, '#241610', 0, 0.66, 0.48);
  hair.scale.set(1, 0.72, 1);
  g.add(hair);
  // Sliding leg: knee forward, foot flat under the body.
  limb(0.062, 0.26, pants, -0.1, 0.26, 0.16, 1.25);
  limb(0.062, 0.22, pants, -0.1, 0.14, 0.30, -0.7);
  g.add(box(0.1, 0.06, 0.26, '#111111', -0.1, 0.035, 0.12, 0.8));
  // Trailing leg extended straight back, toe on the ice.
  limb(0.062, 0.62, pants, 0.1, 0.20, -0.42, 1.42);
  g.add(box(0.1, 0.06, 0.26, '#111111', 0.1, 0.05, -0.86, 0.8));
  // Throwing arm extended ahead to the stone; other arm to the broom.
  limb(0.05, 0.4, shirt, 0.16, 0.34, 0.62, 1.35, -0.15);
  g.add(ball(0.055, '#E9B98F', 0.2, 0.18, 0.92));
  limb(0.05, 0.34, shirt, -0.24, 0.40, 0.34, 0.8, 0.45);
  g.add(ball(0.055, '#E9B98F', -0.38, 0.30, 0.52));
  g.position.set(x, 0, z);
  g.rotation.y = yaw;
  return g;
}

/** Adjacent second sheet on the near side, with its own house, stones and players. */
function buildSecondSheet() {
  const g = new THREE.Group();
  g.name = 'second-sheet';
  const cz = 7.1;
  const border = flatStrip(46.5, 6.6, ICE_CX, cz, -0.008, '#7A1712');
  g.add(border);
  const ice = flatStrip(ICE_LEN, ICE_HALF * 2, ICE_CX, cz, -0.002, '#C4E2F7');
  ice.name = 'second-ice';
  g.add(ice);
  for (const s of [-1, 1]) {
    g.add(flatStrip(ICE_LEN, 0.05, ICE_CX, cz + s * SHEET.sideLine, 0.001, PALETTE.houseLine, 0.75));
  }
  g.add(flatStrip(ICE_LEN, 0.05, ICE_CX, cz, 0.001, PALETTE.gold, 0.4));
  for (const hx of [SHEET.hogX, SHEET.nearHogX]) {
    g.add(flatStrip(0.12, SHEET.sideLine * 2, hx, cz, 0.0015, '#D7263D'));
  }
  for (const teeX of [SHEET.teeX, NEAR_TEE_X]) {
    const rings = [[SHEET.houseR, PALETTE.houseBlue], [SHEET.ring8, PALETTE.houseWhite],
      [SHEET.ring4, PALETTE.houseRed], [SHEET.buttonR, PALETTE.houseWhite]];
    rings.forEach(([r, color], i) => {
      const disc = new THREE.Mesh(new THREE.CircleGeometry(r, 48), std(color, 0.45));
      disc.rotation.x = -Math.PI / 2;
      disc.position.set(teeX, 0.002 + i * 0.001, cz);
      disc.receiveShadow = true;
      g.add(disc);
    });
  }
  // Near board of the second sheet faces the broadcast camera: banner it.
  const board = boardRun(ICE_LEN + BOARD_T * 2, ICE_CX, cz - ICE_HALF - BOARD_T / 2, 0);
  g.add(board);
  BANNERS.forEach((text, i) => {
    const tex = bannerTexture(text);
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(8.6, 0.38),
      std(PALETTE.deep, 0.5, tex ? { map: tex } : {}),
    );
    panel.position.set(6.3 + i * 9.0, BOARD_H / 2, cz - ICE_HALF + 0.008);
    panel.name = `second-banner-${i}`;
    g.add(panel);
  });
  g.add(simpleStone(34.6, cz - 0.7, '#D7263D'));
  g.add(simpleStone(36.8, cz + 0.55, '#1FA88B'));
  g.add(simpleStone(24.2, cz - 0.4, '#D7263D'));
  g.add(personFigure(23.4, cz - 0.9, -Math.PI / 2.4, '#D7263D', '#22242A', 'sweep'));
  g.add(personFigure(25.6, cz + 0.7, -Math.PI / 2, '#1FA88B', '#22242A', 'sweep'));
  g.add(personFigure(39.6, cz - 0.8, Math.PI / 1.6, '#1FA88B', '#22242A', 'point'));
  g.add(personFigure(4.2, cz + 0.4, Math.PI / 2, '#D7263D', '#22242A', 'stand'));
  // Practice cluster at the hack end (3D FIX3 item 6): this is the
  // stretch of the neighbouring sheet the aim camera actually sees,
  // and it was empty. A slider delivering toward +x with the stone
  // under the throwing hand, two sweepers with brooms beside a stone
  // further down, spare stones by the near house, and a coach in a
  // gold top pointing the line from the side.
  const practice = new THREE.Group();
  practice.name = 'second-sheet-practice';
  practice.add(practiceSlider(5.6, cz - 0.5, Math.PI / 2, '#1FA88B'));
  practice.add(simpleStone(6.55, cz - 0.72, '#1FA88B'));
  practice.add(simpleBroom(5.75, cz - 0.35, Math.PI / 2, '#F2C14E'));
  practice.add(personFigure(8.3, cz - 1.15, -Math.PI / 2.4, '#D7263D', '#22242A', 'sweep'));
  practice.add(simpleBroom(8.3, cz - 1.15, -Math.PI / 2.4, '#D7263D'));
  practice.add(personFigure(8.9, cz + 0.35, -Math.PI / 1.8, '#1FA88B', '#22242A', 'sweep'));
  practice.add(simpleBroom(8.9, cz + 0.35, -Math.PI / 1.8, '#1FA88B'));
  practice.add(simpleStone(9.35, cz - 0.45, '#D7263D'));
  practice.add(simpleStone(3.3, cz + 0.85, '#D7263D'));
  practice.add(simpleStone(3.75, cz + 1.15, '#1FA88B'));
  practice.add(simpleStone(2.9, cz - 1.0, '#F2C14E'));
  const coach = personFigure(10.6, cz + 1.25, Math.PI / 1.35, '#F2C14E', '#3A2616', 'point');
  coach.name = 'practice-coach';
  practice.add(coach);
  g.add(practice);
  return g;
}

function ledTexture(lines, bg = '#101828') {
  return canvasTexture(1024, 160, (ctx, w, h) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#F2D16B';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#FFE9A8';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    lines.forEach((line, i) => {
      let size = lines.length > 1 ? 56 : 76;
      ctx.font = `800 ${size}px system-ui, sans-serif`;
      while (ctx.measureText(line).width > w - 80 && size > 26) {
        size -= 4;
        ctx.font = `800 ${size}px system-ui, sans-serif`;
      }
      ctx.fillText(line, w / 2, (h / (lines.length + 1)) * (i + 1) + 2);
    });
  });
}

/** LED ad boards along the far walkway plus a Tet Cup scoreboard panel. */
function buildLedBoards() {
  const g = new THREE.Group();
  g.name = 'led-boards';
  const texts = ['SƠN MÀI CURLING', 'TẾT CUP 2027', 'HỒNG HẠC · BẠCH NGỌC', 'SƠN MÀI CURLING', 'TẾT CUP 2027'];
  texts.forEach((text, i) => {
    const x = 5.6 + i * 7.7;
    g.add(box(7.4, 0.72, 0.12, '#101828', x, 0.36, -3.18, 0.4));
    const tex = ledTexture([text]);
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(7.3, 0.66),
      std('#101828', 0.35, tex ? { map: tex, emissive: '#FFFFFF', emissiveMap: tex, emissiveIntensity: 0.55 } : {}),
    );
    face.position.set(x, 0.36, -3.115);
    face.name = `led-${i}`;
    g.add(face);
  });
  // Scoreboard above the far boards at the house end.
  const sbTex = ledTexture(['TẾT CUP 2027', 'SƠN MÀI CURLING'], '#7A1712');
  g.add(box(3.6, 1.7, 0.14, '#7A1712', 40.1, 3.35, -4.6, 0.45));
  const sb = new THREE.Mesh(
    new THREE.PlaneGeometry(3.5, 1.6),
    std('#7A1712', 0.4, sbTex ? { map: sbTex, emissive: '#FFFFFF', emissiveMap: sbTex, emissiveIntensity: 0.4 } : {}),
  );
  sb.position.set(40.1, 3.35, -4.52);
  sb.name = 'scoreboard';
  g.add(sb);
  for (const s of [-1, 1]) g.add(box(0.12, 2.6, 0.12, '#3A3F47', 40.1 + s * 1.4, 1.3, -4.6, 0.5));
  return g;
}

/** Team bench with seated players, a standing coach and a referee, near side. */
function buildBenchAndCoaches() {
  const g = new THREE.Group();
  g.name = 'team-bench';
  const bx = 28.7;
  const bz = 3.5;
  g.add(box(3.4, 0.09, 0.48, PALETTE.lacquer, bx, 0.46, bz, 0.5));
  g.add(box(3.4, 0.42, 0.07, PALETTE.gold, bx, 0.78, bz + 0.24, 0.45));
  for (const s of [-1, 1]) g.add(box(0.09, 0.46, 0.42, '#3A3F47', bx + s * 1.55, 0.23, bz, 0.5));
  const shirts = ['#D7263D', '#1FA88B', '#D7263D'];
  shirts.forEach((shirt, i) => {
    const fig = personFigure(bx - 1.05 + i * 1.05, bz, Math.PI, shirt, '#22242A', 'sit', SKIN_TONES[i % SKIN_TONES.length]);
    fig.position.y = 0.06;
    g.add(fig);
  });
  g.add(personFigure(bx + 2.15, bz + 0.1, Math.PI * 0.92, '#1F5FBF', '#22242A', 'point'));
  g.add(personFigure(bx - 2.2, bz, Math.PI, '#F4E9D8', '#22242A', 'stand'));
  // Kit bags and spare brooms by the bench.
  g.add(box(0.72, 0.34, 0.34, '#1FA88B', bx - 1.5, 0.17, bz + 0.62, 0.7));
  g.add(box(0.72, 0.34, 0.34, '#D7263D', bx + 1.35, 0.17, bz + 0.62, 0.7));
  for (let i = 0; i < 3; i++) {
    const broom = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.45, 8), std('#C9A227', 0.5));
    broom.position.set(bx + 1.85 + i * 0.14, 0.72, bz + 0.5);
    broom.rotation.z = 0.32;
    broom.castShadow = true;
    g.add(broom);
  }
  return g;
}

function flowerPot(x, z, kind) {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.2, 0.4, 14), std('#B03A1E', 0.6));
  pot.position.y = 0.2;
  pot.castShadow = true;
  pot.receiveShadow = true;
  g.add(pot);
  g.add(box(0.58, 0.06, 0.58, PALETTE.gold, 0, 0.42, 0, 0.45));
  const rand = mulberry32(Math.floor(x * 977 + z * 131));
  if (kind === 'kumquat') {
    g.add(ball(0.34, '#1E7A46', 0, 0.78, 0));
    g.add(ball(0.26, '#2E9E5B', 0.18, 0.98, 0.08));
    g.add(ball(0.24, '#17603A', -0.2, 0.95, -0.06));
    for (let i = 0; i < 14; i++) {
      const a = rand() * Math.PI * 2;
      const r = 0.26 + rand() * 0.14;
      g.add(ball(0.045, '#F2762E', Math.cos(a) * r, 0.72 + rand() * 0.42, Math.sin(a) * r, 0.45));
    }
  } else {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.055, 0.85, 8), std('#4A2E18', 0.85));
    trunk.position.y = 0.8;
    trunk.rotation.z = 0.16;
    trunk.castShadow = true;
    g.add(trunk);
    for (let i = 0; i < 16; i++) {
      const a = rand() * Math.PI * 2;
      const r = 0.14 + rand() * 0.3;
      g.add(ball(0.07 + rand() * 0.05, i % 3 ? '#F6A8C1' : '#FBD3E0',
        Math.cos(a) * r + 0.08, 1.12 + rand() * 0.42, Math.sin(a) * r, 0.7));
    }
  }
  g.position.set(x, 0, z);
  g.name = `tet-${kind}`;
  return g;
}

/** Tet kumquat and peach-blossom pots along both walkways. */
function buildFlowers() {
  const g = new THREE.Group();
  g.name = 'tet-flowers';
  [5.5, 13.5, 21.5, 25.9, 32.1, 38.9, 41.9].forEach((x, i) => {
    g.add(flowerPot(x, 3.32, i % 2 ? 'peach' : 'kumquat'));
  });
  [2.6, 42.2].forEach((x, i) => g.add(flowerPot(x, -3.15, i ? 'kumquat' : 'peach')));
  return g;
}

/** Broadcast camera on a tripod with its operator, foreground house end. */
function buildCameraOperator() {
  const g = new THREE.Group();
  g.name = 'broadcast-camera-operator';
  const x = 41.4;
  const z = 3.6;
  for (let i = 0; i < 3; i++) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 8), std('#2B2F36', 0.5));
    const a = (i / 3) * Math.PI * 2 + 0.5;
    leg.position.set(x + Math.cos(a) * 0.3, 0.72, z + Math.sin(a) * 0.3);
    leg.rotation.z = Math.cos(a) * 0.42;
    leg.rotation.x = -Math.sin(a) * 0.42;
    leg.castShadow = true;
    g.add(leg);
  }
  g.add(box(0.62, 0.36, 0.85, '#22242A', x, 1.62, z, 0.45));
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.3, 14), std('#101216', 0.3));
  lens.rotation.x = Math.PI / 2;
  lens.position.set(x, 1.62, z - 0.55);
  g.add(lens);
  g.add(ball(0.045, '#D7263D', x + 0.2, 1.86, z + 0.2, 0.35));
  g.add(personFigure(x + 0.15, z + 0.85, Math.PI, '#3A3F47', '#22242A', 'stand'));
  return g;
}

// ---------------------------------------------------------------- stands + crowd

// Compressed to match the arena-detail crowd strip (3D FIX3 item 1
// support): 4 rows at 0.27 m rise / 0.62 m depth (was 6 x 0.45/0.8,
// top 2.7 m) so the stands read as a low strip, top platform 1.08 m,
// behind the crowd tiers instead of filling the top of the frame.
const ROWS = 4;
const ROW_DEPTH = 0.62;
const ROW_RISE = 0.27;
const STAND_Z0 = -3.6; // front edge of row 0, behind the far boards

function rowTopY(row) {
  return ROW_RISE * (row + 1);
}
function rowCentreZ(row) {
  return STAND_Z0 - ROW_DEPTH * (row + 0.5);
}

function buildStands() {
  const g = new THREE.Group();
  g.name = 'stands';
  const platformMat = std('#8A3324', 0.75);
  for (let row = 0; row < ROWS; row++) {
    const top = rowTopY(row);
    const platform = new THREE.Mesh(
      new THREE.BoxGeometry(42, top, ROW_DEPTH),
      platformMat,
    );
    platform.position.set(21, top / 2, rowCentreZ(row));
    platform.castShadow = true;
    platform.receiveShadow = true;
    g.add(platform);

    // Seat bench + backrest, lacquer red and gold alternating by row.
    const seatMat = std(row % 2 ? PALETTE.gold : PALETTE.lacquer, 0.55);
    const bench = new THREE.Mesh(new THREE.BoxGeometry(42, 0.07, 0.42), seatMat);
    bench.position.set(21, top + 0.035, rowCentreZ(row) + 0.08);
    bench.castShadow = true;
    bench.receiveShadow = true;
    const back = new THREE.Mesh(new THREE.BoxGeometry(42, 0.26, 0.06), seatMat);
    back.position.set(21, top + 0.17, rowCentreZ(row) - 0.14);
    back.castShadow = true;
    g.add(bench, back);
  }
  return g;
}

function signTexture(text, bg, fg) {
  return canvasTexture(512, 288, (ctx, w, h) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = fg;
    ctx.lineWidth = 10;
    ctx.strokeRect(14, 14, w - 28, h - 28);
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let size = 104;
    ctx.font = `800 ${size}px system-ui, sans-serif`;
    while (ctx.measureText(text).width > w - 70 && size > 40) {
      size -= 6;
      ctx.font = `800 ${size}px system-ui, sans-serif`;
    }
    ctx.fillText(text, w / 2, h / 2 + 4);
  });
}

/**
 * Seeded crowd (3D FIX1 B2): instanced torso, neck, head, hair/hat or non la,
 * eyes, mouth, cheeks and two posed arms (clapping, waving, raised, holding a
 * team sign or flag, resting). Front rows are scaled up so faces read at 0.6
 * screenshot scale. Every part instance is recorded with its base transform
 * so updateArenaSheet can apply a subtle deterministic idle bob.
 */
function buildCrowd() {
  const rand = mulberry32(20271225);
  const perRow = 72;
  const count = ROWS * perRow; // 432 spectators
  const parts = []; // {mesh, index, pos, quat, scale, person}
  const phases = new Float32Array(count);
  const mk = (geo, mat, n, name) => {
    const mesh = new THREE.InstancedMesh(geo, mat, Math.max(n, 1));
    mesh.name = name;
    mesh.receiveShadow = true;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    return mesh;
  };
  const torsos = mk(new THREE.CapsuleGeometry(0.19, 0.26, 4, 12), std('#FFFFFF', 0.75), count, 'crowd-torsos');
  const necks = mk(new THREE.CylinderGeometry(0.045, 0.05, 0.1, 8), std('#FFFFFF', 0.65), count, 'crowd-necks');
  const heads = mk(new THREE.SphereGeometry(0.125, 14, 12), std('#FFFFFF', 0.6), count, 'crowd-heads');
  const hairs = mk(new THREE.SphereGeometry(0.132, 14, 10), std('#FFFFFF', 0.8), count, 'crowd-hair');
  const nonLa = mk(new THREE.ConeGeometry(0.25, 0.13, 16), std('#E3C878', 0.85), count, 'crowd-non-la');
  const arms = mk(new THREE.CapsuleGeometry(0.05, 0.3, 3, 8), std('#FFFFFF', 0.75), count * 2, 'crowd-arms');
  const eyes = mk(new THREE.SphereGeometry(0.017, 8, 6), std('#1C1410', 0.5), count * 2, 'crowd-eyes');
  const mouths = mk(new THREE.BoxGeometry(0.055, 0.014, 0.012), std('#8A3B2E', 0.6), count, 'crowd-mouths');
  const cheeks = mk(new THREE.SphereGeometry(0.03, 8, 6), std('#F2A0A0', 0.7), count * 2, 'crowd-cheeks');
  const signTexA = signTexture('HỒNG HẠC', '#F4E9D8', '#C1272D');
  const signTexB = signTexture('BẠCH NGỌC', '#EAF6F1', '#14705A');
  const flagTex = canvasTexture(256, 160, (ctx, w, h) => {
    ctx.fillStyle = '#D7263D';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#F2D16B';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 34, 0, Math.PI * 2);
    ctx.fill();
  });
  const signsA = mk(new THREE.PlaneGeometry(0.56, 0.32),
    std('#FFFFFF', 0.7, signTexA ? { map: signTexA, side: THREE.DoubleSide } : { side: THREE.DoubleSide }), 40, 'crowd-signs-hong');
  const signsB = mk(new THREE.PlaneGeometry(0.56, 0.32),
    std('#FFFFFF', 0.7, signTexB ? { map: signTexB, side: THREE.DoubleSide } : { side: THREE.DoubleSide }), 40, 'crowd-signs-bach');
  const flags = mk(new THREE.PlaneGeometry(0.32, 0.2),
    std('#FFFFFF', 0.7, flagTex ? { map: flagTex, side: THREE.DoubleSide } : { side: THREE.DoubleSide }), 48, 'crowd-flags');
  let signAi = 0; let signBi = 0; let flagI = 0;

  const colour = new THREE.Color();
  const upVec = new THREE.Vector3(0, 1, 0);
  const addPart = (mesh, index, pos, quat, scale, person) => {
    parts.push({ mesh, index, pos, quat, scale, person });
  };
  const zeroScale = new THREE.Vector3(0.0001, 0.0001, 0.0001);
  const identity = new THREE.Quaternion();

  let i = 0;
  for (let row = 0; row < ROWS; row++) {
    const seatY = rowTopY(row) + 0.07;
    for (let n = 0; n < perRow; n++, i++) {
      const x = 1.2 + (n / (perRow - 1)) * 39.6 + (rand() - 0.5) * 0.12;
      const z = rowCentreZ(row) + 0.08 + (rand() - 0.5) * 0.08;
      const s = (row === 0 ? 1.14 : row === 1 ? 1.06 : 0.97) + rand() * 0.13;
      phases[i] = rand() * Math.PI * 2;
      const lean = new THREE.Quaternion().setFromEuler(
        new THREE.Euler((rand() - 0.5) * 0.1, (rand() - 0.5) * 0.45, (rand() - 0.5) * 0.12));
      const shirt = CROWD_COLOURS[Math.floor(rand() * CROWD_COLOURS.length)];
      const skin = SKIN_TONES[Math.floor(rand() * SKIN_TONES.length)];
      const torsoPos = new THREE.Vector3(x, seatY + 0.34 * s, z);
      const headPos = new THREE.Vector3(x, seatY + 0.8 * s, z + 0.02);
      addPart(torsos, i, torsoPos, lean, new THREE.Vector3(s, s, s), i);
      torsos.setColorAt(i, colour.set(shirt));
      addPart(necks, i, new THREE.Vector3(x, seatY + 0.66 * s, z + 0.01), lean,
        new THREE.Vector3(s, s, s), i);
      necks.setColorAt(i, colour.set(skin));
      addPart(heads, i, headPos, lean, new THREE.Vector3(s, s, s), i);
      heads.setColorAt(i, colour.set(skin));
      const hatRoll = rand();
      if (hatRoll < 0.14) {
        addPart(nonLa, i, headPos.clone().add(new THREE.Vector3(0, 0.1 * s, 0)), lean,
          new THREE.Vector3(s, s, s), i);
        addPart(hairs, i, headPos.clone(), lean, zeroScale, i);
        hairs.setColorAt(i, colour.set('#1C1410'));
      } else {
        addPart(nonLa, i, headPos.clone(), lean, zeroScale, i);
        addPart(hairs, i, headPos.clone().add(new THREE.Vector3(0, 0.045 * s, -0.02 * s)), lean,
          new THREE.Vector3(s, s * 0.72, s), i);
        hairs.setColorAt(i, colour.set(hatRoll < 0.34
          ? HAT_COLOURS[Math.floor(rand() * HAT_COLOURS.length)]
          : HAIR_COLOURS[Math.floor(rand() * HAIR_COLOURS.length)]));
      }
      // Face: eyes, mouth, cheeks on the +Z side of the head.
      for (const side of [-1, 1]) {
        const ei = i * 2 + (side > 0 ? 1 : 0);
        addPart(eyes, ei, headPos.clone().add(new THREE.Vector3(side * 0.047 * s, 0.012 * s, 0.118 * s)),
          lean, new THREE.Vector3(s, s, s), i);
        addPart(cheeks, ei, headPos.clone().add(new THREE.Vector3(side * 0.078 * s, -0.04 * s, 0.1 * s)),
          lean, new THREE.Vector3(s, s * 0.8, s * 0.4), i);
      }
      addPart(mouths, i, headPos.clone().add(new THREE.Vector3(0, -0.055 * s, 0.12 * s)),
        lean, new THREE.Vector3(s, s, s), i);
      // Arms by pose: 0 clap, 1 wave, 2 both up, 3 sign/flag, 4 rest.
      const pose = Math.floor(rand() * 5);
      const dirs = {
        0: [new THREE.Vector3(-0.35, 0.25, 0.9), new THREE.Vector3(0.35, 0.25, 0.9)],
        1: [new THREE.Vector3(-0.3, -0.9, 0.15), new THREE.Vector3(0.55, 0.95, 0.1)],
        2: [new THREE.Vector3(-0.6, 0.95, 0.1), new THREE.Vector3(0.6, 0.95, 0.1)],
        3: [new THREE.Vector3(-0.3, -0.9, 0.15), new THREE.Vector3(0.45, 0.9, 0.15)],
        4: [new THREE.Vector3(-0.35, -0.92, 0.1), new THREE.Vector3(0.35, -0.92, 0.1)],
      }[pose];
      const handPos = [];
      dirs.forEach((dir, k) => {
        const side = k === 0 ? -1 : 1;
        const shoulder = new THREE.Vector3(x + side * 0.21 * s, seatY + 0.55 * s, z + 0.02);
        const d = dir.clone().normalize();
        const quat = new THREE.Quaternion().setFromUnitVectors(upVec, d);
        const centre = shoulder.clone().add(d.clone().multiplyScalar(0.2 * s));
        addPart(arms, i * 2 + k, centre, quat, new THREE.Vector3(s, s, s), i);
        arms.setColorAt(i * 2 + k, colour.set(shirt));
        handPos.push(shoulder.clone().add(d.clone().multiplyScalar(0.42 * s)));
      });
      if (pose === 3 && rand() < 0.55 && (signAi < 40 || signBi < 40)) {
        const useA = signAi <= signBi && signAi < 40;
        const mesh = useA ? signsA : signsB;
        const idx = useA ? signAi++ : signBi++;
        addPart(mesh, idx, headPos.clone().add(new THREE.Vector3(0, 0.42 * s, 0.1)),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.08, (rand() - 0.5) * 0.3, (rand() - 0.5) * 0.12)),
          new THREE.Vector3(s, s, s), i);
      } else if (pose === 3 && flagI < 48) {
        addPart(flags, flagI++, handPos[1].clone().add(new THREE.Vector3(0.14, 0.12, 0)),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0, (rand() - 0.5) * 0.5, 0.15)),
          new THREE.Vector3(s, s, s), i);
      }
    }
  }
  // Park unused sign/flag instances at zero scale.
  for (let k = signAi; k < 40; k++) addPart(signsA, k, new THREE.Vector3(0, -5, 0), identity, zeroScale, 0);
  for (let k = signBi; k < 40; k++) addPart(signsB, k, new THREE.Vector3(0, -5, 0), identity, zeroScale, 0);
  for (let k = flagI; k < 48; k++) addPart(flags, k, new THREE.Vector3(0, -5, 0), identity, zeroScale, 0);

  const meshes = [torsos, necks, heads, hairs, nonLa, arms, eyes, mouths, cheeks, signsA, signsB, flags];
  for (const mesh of meshes) {
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
  const g = new THREE.Group();
  g.name = 'crowd';
  g.add(...meshes);
  g.userData.crowd = { parts, phases, meshes, count };
  applyCrowdBob(g.userData.crowd, 0);
  return g;
}

const _bobMatrix = new THREE.Matrix4();
const _bobPos = new THREE.Vector3();

function applyCrowdBob(crowd, t) {
  if (!crowd) return;
  const { parts, phases, meshes } = crowd;
  for (const part of parts) {
    const bob = Math.sin(t * 2.2 + phases[part.person]) * 0.018;
    _bobPos.copy(part.pos);
    _bobPos.y += bob;
    _bobMatrix.compose(_bobPos, part.quat, part.scale);
    part.mesh.setMatrixAt(part.index, _bobMatrix);
  }
  for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
}

/**
 * Per-frame arena animation: subtle crowd idle bob. Pass a deterministic
 * state time for screenshots (same t, same frame); live play passes its
 * clock. Safe to call with the arena group returned by buildArenaSheet.
 */
function updateArenaSheet(arena, t) {
  if (!arena || !Number.isFinite(t)) return;
  applyCrowdBob(arena.userData && arena.userData.crowd, t);
}

