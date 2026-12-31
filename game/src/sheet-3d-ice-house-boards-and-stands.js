/** Lacquer arena sheet in 3D: pebbled ice, painted lines, twin houses, banner boards, stepped stands and a seeded crowd. */
import * as THREE from '../vendor/three.module.min.js';
import { SHEET, PALETTE } from './config.js';
import { mulberry32 } from './random.js';

export { buildArenaSheet };

const ICE_X0 = -2;
const ICE_X1 = 42;
const ICE_CX = (ICE_X0 + ICE_X1) / 2; // 20
const ICE_LEN = ICE_X1 - ICE_X0; // 44
const ICE_HALF = 2.5;
const NEAR_TEE_X = SHEET.hackX + 1.22; // 2.44, mirror of the far house
const BOARD_H = 0.45;
const BOARD_T = 0.12;

const BANNERS = ['SƠN MÀI CURLING', 'LIVING LACQUER ICE', 'TẾT CUP 2027', '8 SKIPS · 4 HALLS'];
const CROWD_COLOURS = ['#D7263D', '#C9A227', '#F4E9D8', '#1FA88B', '#1F5FBF', '#FFFFFF', '#7A1712', '#F2D16B'];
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
  arena.add(buildStands());
  arena.add(buildCrowd());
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
  const tex = canvasTexture(512, 512, (ctx, w, h) => {
    const rand = mulberry32(20270101);
    ctx.fillStyle = '#E8D3AE';
    ctx.fillRect(0, 0, w, h);
    const plank = h / 8;
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(160,110,55,0.10)' : 'rgba(255,246,220,0.12)';
      ctx.fillRect(0, i * plank, w, plank);
      ctx.fillStyle = 'rgba(120,80,40,0.45)';
      ctx.fillRect(0, i * plank, w, 2);
      for (let g = 0; g < 26; g++) {
        ctx.fillStyle = `rgba(150,105,55,${0.05 + rand() * 0.1})`;
        ctx.fillRect(rand() * w, i * plank + rand() * plank, 30 + rand() * 90, 1.5);
      }
    }
  });
  if (tex) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(10, 4);
  }
  const deck = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 24),
    std('#E8D3AE', 0.9, tex ? { map: tex } : {}),
  );
  deck.rotation.x = -Math.PI / 2;
  deck.position.set(ICE_CX, -0.02, 0);
  deck.receiveShadow = true;
  deck.name = 'wood-deck';
  return deck;
}

function buildIce() {
  const tex = canvasTexture(512, 128, (ctx, w, h) => {
    const rand = mulberry32(987654321);
    ctx.fillStyle = '#EAF4FB';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 5200; i++) {
      ctx.fillStyle = rand() < 0.5 ? 'rgba(214,232,245,0.55)' : 'rgba(255,255,255,0.6)';
      const r = 0.6 + rand() * 1.7;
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
    std('#EAF4FB', 0.32, tex ? { map: tex } : {}),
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
  // Tee lines (blue) and back lines (ink), both ends.
  for (const x of [SHEET.teeX, NEAR_TEE_X]) {
    g.add(flatStrip(0.05, across, x, 0, 0.0045, PALETTE.houseBlue));
  }
  g.add(flatStrip(0.05, across, SHEET.backX, 0, 0.0015, PALETTE.ink));
  g.add(flatStrip(0.05, across, NEAR_TEE_X - (SHEET.backX - SHEET.teeX), 0, 0.0015, PALETTE.ink));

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
  const rings = [
    [SHEET.houseR, PALETTE.houseBlue, 0.002],
    [SHEET.ring8, PALETTE.houseWhite, 0.003],
    [SHEET.ring4, PALETTE.houseRed, 0.004],
    [SHEET.buttonR, PALETTE.houseWhite, 0.005],
  ];
  for (const [r, color, y] of rings) {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(r, 64), std(color, 0.45));
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(teeX, y, 0);
    disc.receiveShadow = true;
    g.add(disc);
  }
  // Gold ring around the button.
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(SHEET.buttonR, SHEET.buttonR + 0.035, 48),
    std(PALETTE.gold, 0.35, { metalness: 0.35 }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(teeX, 0.0055, 0);
  ring.receiveShadow = true;
  g.add(ring);
  return g;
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

// ---------------------------------------------------------------- stands + crowd

const ROWS = 6;
const ROW_DEPTH = 0.8;
const ROW_RISE = 0.45;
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
  const platformMat = std('#D9C49A', 0.9);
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
    const back = new THREE.Mesh(new THREE.BoxGeometry(42, 0.34, 0.06), seatMat);
    back.position.set(21, top + 0.24, rowCentreZ(row) - 0.16);
    back.castShadow = true;
    g.add(bench, back);
  }
  return g;
}

function buildCrowd() {
  const rand = mulberry32(20271225);
  const perRow = 100;
  const count = ROWS * perRow; // 600 spectators
  const bodyGeo = new THREE.CapsuleGeometry(0.13, 0.09, 3, 10); // 0.35 m tall
  const headGeo = new THREE.SphereGeometry(0.09, 10, 8); // 0.18 m across
  const bodies = new THREE.InstancedMesh(bodyGeo, std('#FFFFFF', 0.8), count);
  const heads = new THREE.InstancedMesh(headGeo, std('#FFFFFF', 0.65), count);
  bodies.name = 'crowd-bodies';
  heads.name = 'crowd-heads';
  bodies.receiveShadow = true;
  heads.receiveShadow = true;

  const m = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const scale = new THREE.Vector3();
  const colour = new THREE.Color();
  let i = 0;
  for (let row = 0; row < ROWS; row++) {
    const seatY = rowTopY(row) + 0.07;
    for (let n = 0; n < perRow; n++, i++) {
      const x = 0.7 + (n / (perRow - 1)) * 40.6 + (rand() - 0.5) * 0.14;
      const z = rowCentreZ(row) + 0.08 + (rand() - 0.5) * 0.1;
      const s = 0.92 + rand() * 0.16;
      euler.set((rand() - 0.5) * 0.14, (rand() - 0.5) * 0.5, (rand() - 0.5) * 0.16);
      quat.setFromEuler(euler);
      scale.set(s, s, s);
      // Body sits on the bench: capsule centre half its height above the seat.
      pos.set(x, seatY + 0.175 * s, z);
      m.compose(pos, quat, scale);
      bodies.setMatrixAt(i, m);
      bodies.setColorAt(i, colour.set(CROWD_COLOURS[Math.floor(rand() * CROWD_COLOURS.length)]));
      // Head rides the same lean, just above the shoulders.
      const up = new THREE.Vector3(0, 0.27 * s, 0).applyQuaternion(quat);
      pos.add(up);
      m.compose(pos, quat, scale);
      heads.setMatrixAt(i, m);
      heads.setColorAt(i, colour.set(SKIN_TONES[Math.floor(rand() * SKIN_TONES.length)]));
    }
  }
  bodies.instanceMatrix.needsUpdate = true;
  heads.instanceMatrix.needsUpdate = true;
  if (bodies.instanceColor) bodies.instanceColor.needsUpdate = true;
  if (heads.instanceColor) heads.instanceColor.needsUpdate = true;

  const g = new THREE.Group();
  g.name = 'crowd';
  g.add(bodies, heads);
  return g;
}
