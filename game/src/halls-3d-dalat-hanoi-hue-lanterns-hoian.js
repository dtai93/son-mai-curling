/** Four hall atmospheres: curved canvas-painted backdrops (Đà Lạt pines and mist, Hà Nội red pillars and tiled roofs, Huế indigo night with glowing lantern strings, Hội An/Cửu Long sunset over a river band) plus matching sky, fog and light colours that keep the ice bright. */
import * as THREE from '../vendor/three.module.min.js';
import { buildArenaDetail, updateArenaDetail, setArenaCelebration, ARENA_PROP_TYPES } from './arena-detail-props-lights-crowd-faces.js';

export { HALL_ATMOSPHERES, buildHallAtmosphere, applyHallAtmosphere, updateArenaDetail, setArenaCelebration, ARENA_PROP_TYPES };

/**
 * Per-hall atmosphere table. `sky` is the scene background colour, `skyTop` /
 * `skyBottom` paint the backdrop gradient, `fog` (when present) is a gentle
 * distance fog, and `hemisphere` / `sun` drive the arena lights. Intensities
 * stay high in every hall, including Huế at night, so the ice never goes muddy.
 */
const HALL_ATMOSPHERES = Object.freeze({
  'da-lat': Object.freeze({
    id: 'da-lat',
    name: 'Đà Lạt Pine Sheet',
    sky: '#BFE3F2',
    skyTop: '#BFE3F2',
    skyBottom: '#EDF7EC',
    fog: Object.freeze({ color: '#DCEFEA', near: 55, far: 130 }),
    hemisphere: Object.freeze({ sky: '#EAF6FF', ground: '#B9CBA8', intensity: 1.0 }),
    sun: Object.freeze({ color: '#FFF6E0', intensity: 2.2 }),
    accent: '#2E6B4F',
  }),
  'ha-noi': Object.freeze({
    id: 'ha-noi',
    name: 'Hà Nội Red Pavilion',
    sky: '#FFD9A0',
    skyTop: '#FFD9A0',
    skyBottom: '#FFF1D4',
    fog: Object.freeze({ color: '#FFE4B8', near: 60, far: 140 }),
    hemisphere: Object.freeze({ sky: '#FFF0D6', ground: '#C89B6A', intensity: 1.0 }),
    sun: Object.freeze({ color: '#FFE3B0', intensity: 2.3 }),
    accent: '#A51F16',
  }),
  hue: Object.freeze({
    id: 'hue',
    name: 'Huế Imperial Rink',
    sky: '#2B2F6B',
    skyTop: '#23265C',
    skyBottom: '#4A3A7A',
    fog: Object.freeze({ color: '#34386E', near: 65, far: 150 }),
    hemisphere: Object.freeze({ sky: '#B9C4FF', ground: '#5A4A6B', intensity: 0.85 }),
    sun: Object.freeze({ color: '#FFD9A8', intensity: 1.7 }),
    accent: '#FFC94A',
  }),
  'cuu-long': Object.freeze({
    id: 'cuu-long',
    name: 'Hội An · Cửu Long',
    sky: '#FFB36B',
    skyTop: '#FFB36B',
    skyBottom: '#FFE3B3',
    fog: Object.freeze({ color: '#FFD9A3', near: 60, far: 140 }),
    hemisphere: Object.freeze({ sky: '#FFE8C4', ground: '#B98A5A', intensity: 1.0 }),
    sun: Object.freeze({ color: '#FFCE8A', intensity: 2.2 }),
    accent: '#E8B33C',
  }),
});

const HALL_ALIASES = {
  dalat: 'da-lat', 'da_lat': 'da-lat', 'đà lạt': 'da-lat',
  hanoi: 'ha-noi', 'ha_noi': 'ha-noi', 'hà nội': 'ha-noi',
  'huế': 'hue',
  hoian: 'cuu-long', 'hoi-an': 'cuu-long', 'hội an': 'cuu-long',
  cuulong: 'cuu-long', 'cuu_long': 'cuu-long', 'cửu long': 'cuu-long',
};

function hallFor(hallId) {
  const key = String(hallId || 'da-lat').toLowerCase();
  return HALL_ATMOSPHERES[key] || HALL_ATMOSPHERES[HALL_ALIASES[key]] || HALL_ATMOSPHERES['da-lat'];
}

// Deterministic PRNG (mulberry32) so every capture paints identically.
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ------------------------------------------------------------------ backdrop
// Sheet runs x -2..42 with stands on the -z side, so the backdrop is a wide
// plane centred x=20 at z=-9, bent so its edges curl toward the viewer.
const BACKDROP_W = 60;
const BACKDROP_H = 16;
const BACKDROP_CX = 20;
const BACKDROP_Z = -9;

function buildBackdrop(hall) {
  const geo = new THREE.PlaneGeometry(BACKDROP_W, BACKDROP_H, 48, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const t = x / (BACKDROP_W / 2);
    pos.setZ(i, t * t * 5.5); // edges swing 5.5 m toward the ice
  }
  geo.computeVertexNormals();
  const tex = canvasTexture(1024, 288, (ctx, w, h) => paintBackdrop(ctx, w, h, hall));
  const mat = new THREE.MeshBasicMaterial({
    color: tex ? '#FFFFFF' : hall.sky,
    ...(tex ? { map: tex } : {}),
    fog: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(BACKDROP_CX, BACKDROP_H / 2 - 0.5, BACKDROP_Z);
  mesh.name = `hall-backdrop-${hall.id}`;
  return mesh;
}

function paintBackdrop(ctx, w, h, hall) {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, hall.skyTop);
  grad.addColorStop(1, hall.skyBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  if (hall.id === 'da-lat') paintDaLat(ctx, w, h);
  else if (hall.id === 'ha-noi') paintHaNoi(ctx, w, h);
  else if (hall.id === 'hue') paintHue(ctx, w, h);
  else paintCuuLong(ctx, w, h);
}

function pine(ctx, x, baseY, height, colour) {
  ctx.fillStyle = colour;
  ctx.fillRect(x - height * 0.02, baseY - height * 0.18, height * 0.04, height * 0.18);
  for (let tier = 0; tier < 3; tier++) {
    const tw = height * (0.42 - tier * 0.1);
    const ty = baseY - height * (0.12 + tier * 0.26);
    ctx.beginPath();
    ctx.moveTo(x - tw / 2, ty);
    ctx.lineTo(x + tw / 2, ty);
    ctx.lineTo(x, ty - height * 0.42);
    ctx.closePath();
    ctx.fill();
  }
}

function paintDaLat(ctx, w, h) {
  const rand = seeded(20270111);
  // Soft morning sun glow, upper left.
  const sun = ctx.createRadialGradient(w * 0.18, h * 0.2, 4, w * 0.18, h * 0.2, h * 0.55);
  sun.addColorStop(0, 'rgba(255,250,220,0.85)');
  sun.addColorStop(1, 'rgba(255,250,220,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, w, h);
  // Rolling pine hills, far then near.
  for (const [base, amp, colour] of [[0.72, 0.1, '#8FBF9F'], [0.86, 0.08, '#4E8A66']]) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 32) {
      ctx.lineTo(x, h * base - Math.sin(x * 0.008 + base * 9) * h * amp - rand() * 6);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
  }
  // Pine silhouettes: a pale far row, a dark near row.
  for (let i = 0; i < 46; i++) pine(ctx, rand() * w, h * (0.8 + rand() * 0.06), h * (0.16 + rand() * 0.14), 'rgba(70,130,95,0.75)');
  for (let i = 0; i < 34; i++) pine(ctx, rand() * w, h * (0.97 + rand() * 0.03), h * (0.3 + rand() * 0.24), '#24513B');
  // Pale mist bands, alpha never above 0.25.
  for (const [y, alpha] of [[0.62, 0.22], [0.78, 0.25], [0.9, 0.18]]) {
    const mist = ctx.createLinearGradient(0, h * (y - 0.07), 0, h * (y + 0.07));
    mist.addColorStop(0, 'rgba(255,255,255,0)');
    mist.addColorStop(0.5, `rgba(255,255,255,${alpha})`);
    mist.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = mist;
    ctx.fillRect(0, h * (y - 0.07), w, h * 0.14);
  }
}

function tiledRoof(ctx, cx, topY, width, rise, colour) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(cx - width / 2, topY + rise);
  ctx.quadraticCurveTo(cx - width * 0.28, topY + rise * 0.25, cx, topY);
  ctx.quadraticCurveTo(cx + width * 0.28, topY + rise * 0.25, cx + width / 2, topY + rise);
  ctx.lineTo(cx + width * 0.42, topY + rise * 1.25);
  ctx.lineTo(cx - width * 0.42, topY + rise * 1.25);
  ctx.closePath();
  ctx.fill();
  // Tile ribs.
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 1.5;
  for (let i = -4; i <= 4; i++) {
    ctx.beginPath();
    ctx.moveTo(cx + i * width * 0.09, topY + rise * 0.18);
    ctx.lineTo(cx + i * width * 0.105, topY + rise * 1.2);
    ctx.stroke();
  }
}

function paintHaNoi(ctx, w, h) {
  const rand = seeded(20270112);
  // Old-quarter shophouse row: warm walls under layered tiled roofs.
  let x = -20;
  while (x < w + 20) {
    const bw = 90 + rand() * 90;
    const wallTop = h * (0.52 + rand() * 0.14);
    ctx.fillStyle = ['#E8C48A', '#DFAF6E', '#EFD3A0'][Math.floor(rand() * 3)];
    ctx.fillRect(x, wallTop, bw, h - wallTop);
    // Windows.
    ctx.fillStyle = 'rgba(90,50,25,0.55)';
    for (let wy = wallTop + 16; wy < h - 24; wy += 34) {
      for (let wx = x + 12; wx < x + bw - 18; wx += 30) ctx.fillRect(wx, wy, 15, 22);
    }
    tiledRoof(ctx, x + bw / 2, wallTop - h * 0.13, bw * 1.18, h * 0.13, '#6E4A38');
    x += bw + 6;
  }
  // Lacquer-red pavilion pillars with gold capitals, in front of the roofs.
  for (let i = 0; i < 9; i++) {
    const px = (i + 0.5) * (w / 9);
    ctx.fillStyle = '#A51F16';
    ctx.fillRect(px - 9, h * 0.3, 18, h * 0.7);
    ctx.fillStyle = '#C9A227';
    ctx.fillRect(px - 15, h * 0.3, 30, 10);
    ctx.fillRect(px - 13, h * 0.94, 26, 8);
  }
  ctx.fillStyle = '#8E1B12';
  ctx.fillRect(0, h * 0.26, w, h * 0.045); // beam across the pillar tops
  tiledRoof(ctx, w / 2, h * 0.02, w * 0.72, h * 0.22, '#5C3D2E');
}

function paintHue(ctx, w, h) {
  const rand = seeded(20270113);
  // Stars.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 150; i++) {
    const r = rand() < 0.12 ? 1.8 : 1;
    ctx.beginPath();
    ctx.arc(rand() * w, rand() * h * 0.55, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Moon with halo.
  const moon = ctx.createRadialGradient(w * 0.82, h * 0.18, 6, w * 0.82, h * 0.18, h * 0.4);
  moon.addColorStop(0, 'rgba(255,244,205,0.9)');
  moon.addColorStop(0.25, 'rgba(255,244,205,0.35)');
  moon.addColorStop(1, 'rgba(255,244,205,0)');
  ctx.fillStyle = moon;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#FFF3CF';
  ctx.beginPath();
  ctx.arc(w * 0.82, h * 0.18, h * 0.055, 0, Math.PI * 2);
  ctx.fill();
  // Imperial roofline silhouettes, deep indigo on indigo.
  let x = -30;
  while (x < w + 30) {
    const bw = 150 + rand() * 130;
    const wallTop = h * (0.66 + rand() * 0.1);
    ctx.fillStyle = '#1D1F4A';
    ctx.fillRect(x, wallTop, bw, h - wallTop);
    tiledRoof(ctx, x + bw / 2, wallTop - h * 0.17, bw * 1.22, h * 0.17, '#17193F');
    // Warm lit windows.
    ctx.fillStyle = 'rgba(255,201,74,0.9)';
    for (let wx = x + 16; wx < x + bw - 16; wx += 34) {
      if (rand() < 0.75) ctx.fillRect(wx, wallTop + 18 + rand() * 30, 12, 17);
    }
    x += bw + 10;
  }
  // Painted lantern dots low over the roofline (3D strings carry the glow).
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = i % 2 ? '#FFC94A' : '#FF4B3E';
    ctx.beginPath();
    ctx.arc((i + 0.5) * (w / 60), h * (0.6 + Math.sin(i * 1.7) * 0.03), 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function paintCuuLong(ctx, w, h) {
  const rand = seeded(20270114);
  // Low sun disc.
  const sun = ctx.createRadialGradient(w * 0.5, h * 0.52, 8, w * 0.5, h * 0.52, h * 0.6);
  sun.addColorStop(0, 'rgba(255,236,190,0.95)');
  sun.addColorStop(0.3, 'rgba(255,205,130,0.45)');
  sun.addColorStop(1, 'rgba(255,205,130,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#FFE9BC';
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.52, h * 0.09, 0, Math.PI * 2);
  ctx.fill();
  // Hội An yellow walls with tiled roofs.
  let x = -16;
  while (x < w + 16) {
    const bw = 84 + rand() * 80;
    const wallTop = h * (0.5 + rand() * 0.12);
    ctx.fillStyle = ['#E8B33C', '#DFA32E', '#F0C04E'][Math.floor(rand() * 3)];
    ctx.fillRect(x, wallTop, bw, h * 0.84 - wallTop);
    ctx.fillStyle = 'rgba(90,55,20,0.6)';
    for (let wy = wallTop + 14; wy < h * 0.8; wy += 32) {
      for (let wx = x + 11; wx < x + bw - 16; wx += 28) ctx.fillRect(wx, wy, 14, 20);
    }
    tiledRoof(ctx, x + bw / 2, wallTop - h * 0.12, bw * 1.16, h * 0.12, '#7A4A30');
    x += bw + 5;
  }
  // River band along the bottom with sunset reflection streaks.
  const river = ctx.createLinearGradient(0, h * 0.84, 0, h);
  river.addColorStop(0, '#3E8E8A');
  river.addColorStop(1, '#256B6E');
  ctx.fillStyle = river;
  ctx.fillRect(0, h * 0.84, w, h * 0.16);
  for (let i = 0; i < 130; i++) {
    const rx = rand() * w;
    const nearSun = 1 - Math.min(1, Math.abs(rx - w * 0.5) / (w * 0.4));
    ctx.fillStyle = `rgba(255,${190 + Math.floor(rand() * 40)},110,${0.25 + nearSun * 0.55})`;
    ctx.fillRect(rx, h * (0.855 + rand() * 0.13), 14 + rand() * 46, 2.2);
  }
}

// ------------------------------------------------------------------ textures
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

let glowTexture = null;
function lanternGlowTexture() {
  if (!glowTexture) {
    glowTexture = canvasTexture(128, 128, (ctx, w, h) => {
      const g = ctx.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(255,255,255,0.9)');
      g.addColorStop(0.35, 'rgba(255,255,255,0.35)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });
  }
  return glowTexture;
}

// ------------------------------------------------------------------ lanterns
const LANTERN_RED = '#FF4B3E';
const LANTERN_GOLD = '#FFC94A';
const lanternGeo = new THREE.SphereGeometry(1, 12, 10);
const lanternMats = {
  [LANTERN_RED]: new THREE.MeshStandardMaterial({
    color: LANTERN_RED, emissive: LANTERN_RED, emissiveIntensity: 1.6, roughness: 0.5,
  }),
  [LANTERN_GOLD]: new THREE.MeshStandardMaterial({
    color: LANTERN_GOLD, emissive: LANTERN_GOLD, emissiveIntensity: 1.6, roughness: 0.5,
  }),
};

/** One sagging lantern string between two anchors, alternating red and gold. */
function lanternString(from, to, count, radius) {
  const g = new THREE.Group();
  g.name = 'lantern-string';
  const glow = lanternGlowTexture();
  const wirePts = [];
  const sag = 0.45;
  for (let i = 0; i <= count * 4; i++) {
    const t = i / (count * 4);
    wirePts.push(new THREE.Vector3(
      from.x + (to.x - from.x) * t,
      from.y + (to.y - from.y) * t - Math.sin(t * Math.PI) * sag,
      from.z + (to.z - from.z) * t,
    ));
  }
  const wire = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(wirePts),
    new THREE.LineBasicMaterial({ color: '#3A2A20' }),
  );
  g.add(wire);
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const colour = i % 2 ? LANTERN_GOLD : LANTERN_RED;
    const x = from.x + (to.x - from.x) * t;
    const y = from.y + (to.y - from.y) * t - Math.sin(t * Math.PI) * sag - radius * 1.15;
    const z = from.z + (to.z - from.z) * t;
    const bulb = new THREE.Mesh(lanternGeo, lanternMats[colour]);
    bulb.scale.set(radius, radius * 1.18, radius);
    bulb.position.set(x, y, z);
    bulb.name = 'lantern';
    g.add(bulb);
    if (glow) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glow, color: colour, transparent: true, opacity: 0.55,
        blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
      }));
      sprite.scale.set(radius * 6, radius * 6, 1);
      sprite.position.set(x, y, z);
      sprite.name = 'lantern-glow';
      g.add(sprite);
    }
  }
  return g;
}

/** Lantern strings along the far boards and above the stands. */
function buildLanterns(radius) {
  const g = new THREE.Group();
  g.name = 'hall-lanterns';
  // Along the far boards (z just behind the board line), in 9 m spans.
  for (let x = 2; x < 38; x += 9) {
    g.add(lanternString(
      new THREE.Vector3(x, 1.75, -3.05),
      new THREE.Vector3(x + 9, 1.75, -3.05),
      6, radius,
    ));
  }
  // Above the stands, higher and larger.
  for (let x = 0; x < 40; x += 10) {
    g.add(lanternString(
      new THREE.Vector3(x, 5.6, -6.4),
      new THREE.Vector3(x + 10, 5.6, -6.4),
      7, radius * 1.35,
    ));
  }
  return g;
}

// ------------------------------------------------------------------ extras
function buildDaLatMist() {
  const g = new THREE.Group();
  g.name = 'da-lat-mist';
  const tex = canvasTexture(256, 64, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.85)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  });
  // Mist sheets across the far end and in front of the backdrop, alpha <= 0.25.
  const sheets = [
    { w: 14, h: 2.6, pos: [40.5, 1.5, 0], rotY: Math.PI / 2, alpha: 0.22 },
    { w: 44, h: 3.2, pos: [20, 2.2, -7.6], rotY: 0, alpha: 0.25 },
    { w: 44, h: 2.2, pos: [20, 4.4, -8.2], rotY: 0, alpha: 0.16 },
  ];
  for (const s of sheets) {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(s.w, s.h),
      new THREE.MeshBasicMaterial({
        color: '#FFFFFF', ...(tex ? { map: tex } : {}),
        transparent: true, opacity: s.alpha, depthWrite: false, fog: false,
        side: THREE.DoubleSide,
      }),
    );
    mesh.position.set(...s.pos);
    mesh.rotation.y = s.rotY;
    mesh.name = 'mist-band';
    g.add(mesh);
  }
  return g;
}

function buildHaNoiPillars() {
  const g = new THREE.Group();
  g.name = 'ha-noi-pillars';
  const red = new THREE.MeshStandardMaterial({ color: '#A51F16', roughness: 0.45 });
  const gold = new THREE.MeshStandardMaterial({ color: '#C9A227', roughness: 0.4 });
  const pillarGeo = new THREE.CylinderGeometry(0.27, 0.3, 7.2, 12);
  const capitalGeo = new THREE.BoxGeometry(0.95, 0.32, 0.95);
  for (let x = 0; x <= 40; x += 8) {
    const pillar = new THREE.Mesh(pillarGeo, red);
    pillar.position.set(x, 3.6, -7.9);
    pillar.name = 'red-pillar';
    g.add(pillar);
    const capital = new THREE.Mesh(capitalGeo, gold);
    capital.position.set(x, 7.35, -7.9);
    g.add(capital);
    const base = new THREE.Mesh(capitalGeo, gold);
    base.scale.y = 0.7;
    base.position.set(x, 0.12, -7.9);
    g.add(base);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(44, 0.42, 0.5), red);
  beam.position.set(20, 7.75, -7.9);
  beam.name = 'pavilion-beam';
  g.add(beam);
  return g;
}

// ------------------------------------------------------------------ public API
/** Build the backdrop + hall dressing group for `hallId` (unknown ids fall back to Đà Lạt). */
function buildHallAtmosphere(hallId, score) {
  const hall = hallFor(hallId);
  const g = new THREE.Group();
  g.name = `hall-atmosphere-${hall.id}`;
  g.add(buildBackdrop(hall));
  if (hall.id === 'da-lat') g.add(buildDaLatMist());
  else if (hall.id === 'ha-noi') g.add(buildHaNoiPillars());
  else if (hall.id === 'hue') g.add(buildLanterns(0.16));
  else if (hall.id === 'cuu-long') g.add(buildLanterns(0.14));
  // B2 crowd + B3 arena detail (faces, truss/spots, LED, jumbotron, props).
  const detail = buildArenaDetail(hall.id, score);
  g.add(detail);
  g.userData.arenaDetail = detail;
  g.userData.propTypes = detail.userData.propTypes;
  return g;
}

/**
 * Apply a hall's sky, fog and light colours to the scene. `lights` may be
 * `{ hemisphere, sun }`, an array of lights, or omitted (lights are then
 * found by traversing the scene). Returns the atmosphere that was applied.
 */
function applyHallAtmosphere(scene, lights, hallId) {
  const hall = hallFor(hallId);
  if (scene) {
    scene.background = new THREE.Color(hall.sky);
    scene.fog = hall.fog ? new THREE.Fog(hall.fog.color, hall.fog.near, hall.fog.far) : null;
  }
  let hemisphere = null;
  let sun = null;
  const pool = [];
  if (Array.isArray(lights)) pool.push(...lights);
  else if (lights && typeof lights === 'object') {
    if (lights.hemisphere) hemisphere = lights.hemisphere;
    if (lights.sun) sun = lights.sun;
    pool.push(...Object.values(lights));
  }
  if ((!hemisphere || !sun) && scene && typeof scene.traverse === 'function') {
    scene.traverse((obj) => { if (obj && obj.isLight) pool.push(obj); });
  }
  for (const light of pool) {
    if (!light) continue;
    if (!hemisphere && light.isHemisphereLight) hemisphere = light;
    else if (!sun && light.isDirectionalLight) sun = light;
  }
  if (hemisphere) {
    hemisphere.color.set(hall.hemisphere.sky);
    hemisphere.groundColor.set(hall.hemisphere.ground);
    hemisphere.intensity = hall.hemisphere.intensity;
  }
  if (sun) {
    sun.color.set(hall.sun.color);
    sun.intensity = hall.sun.intensity;
  }
  return hall;
}
