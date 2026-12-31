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
    accent: '#2E6B4F', iceTint: '#DCEFF5',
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
    accent: '#A51F16', iceTint: '#F5EAD8',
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
    accent: '#FFC94A', iceTint: '#D8DCF2',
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
    accent: '#E8B33C', iceTint: '#F7E3C2',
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


// ------------------------------------------------------------------ FIX2 B
// Slim 0.5m LED board + distinct hall facade behind it + Tet decor +
// truss light cones. The old tall red banner wall read as a barrier
// hiding the hall; now the board is 0.5m and the facade (windows /
// pillars / lanterns / yellow walls) shows above/behind the stands.
const LED_TEXT = 'SƠN MÀI CURLING · TẾT CUP 2027 · ';

function ledTextureFix2() {
  const tex = canvasTexture(1536, 96, (ctx, w, h) => {
    ctx.fillStyle = '#101828'; ctx.fillRect(0, 0, w, h);
    ctx.font = 'bold 62px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    let x = 10;
    for (const [word, colour] of [['SƠN MÀI CURLING', '#FFD95E'], [' · ', '#FF4B3E'], ['TẾT CUP 2027', '#3EE6C4'], [' · ', '#FF4B3E']]) {
      ctx.fillStyle = colour;
      ctx.fillText(word, x, h / 2 + 2);
      x += ctx.measureText(word).width;
    }
  });
  if (tex) { tex.wrapS = THREE.RepeatWrapping; tex.repeat.set(2, 1); }
  return tex;
}

function buildLedBoards() {
  const g = new THREE.Group();
  g.name = 'led-board-0.5m';
  const tex = ledTextureFix2();
  const mat = new THREE.MeshBasicMaterial({
    color: tex ? '#FFFFFF' : '#101828', ...(tex ? { map: tex } : {}),
  });
  const frameMat = new THREE.MeshStandardMaterial({ color: '#1B2432', roughness: 0.5 });
  // Far side board: exactly 0.5m tall, in front of the old banner wall.
  const side = new THREE.Mesh(new THREE.PlaneGeometry(32, 0.5), mat);
  side.position.set(29, 0.25, -2.47);
  side.name = 'led-screen-side';
  const sideFrame = new THREE.Mesh(new THREE.BoxGeometry(32.1, 0.56, 0.07), frameMat);
  sideFrame.position.set(29, 0.26, -2.52);
  g.add(sideFrame, side);
  // End board behind the house (aim/cup cameras look at it).
  const endTex = ledTextureFix2();
  if (endTex) endTex.repeat.set(1, 1);
  const end = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 0.5),
    new THREE.MeshBasicMaterial({ color: endTex ? '#FFFFFF' : '#101828', ...(endTex ? { map: endTex } : {}) }));
  end.rotation.y = -Math.PI / 2;
  end.position.set(42.75, 0.25, 0);
  end.name = 'led-screen-end';
  const endFrame = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.56, 8.5), frameMat);
  endFrame.position.set(42.8, 0.26, 0);
  g.add(endFrame, end);
  g.userData.textures = [tex, endTex].filter(Boolean);
  return g;
}

function stdMat(color, roughness = 0.65, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, ...extra });
}
function boxMesh(w, h, d, mat, x, y, z, name = '') {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  if (name) m.name = name;
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function limbMesh(from, to, r, mat) {
  const dir = new THREE.Vector3().subVectors(to, from);
  const len = dir.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), mat);
  m.position.copy(from).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return m;
}

/** Distinct facade band behind the stands + end wall, per hall. */
function buildHallFacade(hall) {
  const g = new THREE.Group();
  g.name = `hall-facade-${hall.id}`;
  const tex = canvasTexture(1536, 320, (ctx, w, h) => paintBackdrop(ctx, w, h, hall));
  const mat = new THREE.MeshBasicMaterial({
    color: tex ? '#FFFFFF' : hall.sky, ...(tex ? { map: tex } : {}), fog: false,
  });
  const side = new THREE.Mesh(new THREE.PlaneGeometry(38, 3.4), mat);
  side.position.set(27, 1.7, -6.95);
  side.name = 'hall-facade-side';
  g.add(side);
  const end = new THREE.Mesh(new THREE.PlaneGeometry(15, 3.6), mat);
  end.rotation.y = -Math.PI / 2;
  end.position.set(45.6, 1.8, 0);
  end.name = 'hall-facade-end';
  g.add(end);

  const gold = stdMat('#C9A227', 0.4, { metalness: 0.35 });
  // End-wall motifs so the aim camera's far wall is never blank:
  // accent pillars + lantern row across the house end.
  const accentMat = stdMat(hall.accent, 0.55);
  for (const z of [-5.4, -2.7, 0, 2.7, 5.4]) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 3.4, 12), accentMat);
    pillar.position.set(45.35, 1.7, z);
    pillar.name = 'end-wall-pillar';
    g.add(pillar);
    g.add(boxMesh(0.5, 0.28, 0.9, gold, 45.35, 3.5, z));
  }
  for (let i = 0; i < 11; i++) {
    const c = i % 2 ? '#FFC94A' : '#FF4B3E';
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10),
      stdMat(c, 0.5, { emissive: c, emissiveIntensity: 1.4 }));
    bulb.scale.y = 1.2;
    bulb.position.set(45.2, 2.95 - Math.sin(i * 0.9) * 0.16, -5 + i);
    bulb.name = 'end-wall-lantern';
    g.add(bulb);
  }
  if (hall.id === 'da-lat') {
    // Big windows with pine hills + mist, wooden truss top beam.
    const frame = stdMat('#5A3A22', 0.8);
    const glassTex = canvasTexture(256, 320, (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#DFF2FA'); grad.addColorStop(1, '#EDF7EC');
      ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#4E8A66';
      ctx.beginPath(); ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 16) ctx.lineTo(x, h * 0.68 - Math.sin(x * 0.05) * 20);
      ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
      for (let i = 0; i < 12; i++) pine(ctx, 16 + i * 20, h * 0.94, 90 + (i % 4) * 18, '#24513B');
      ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.fillRect(0, h * 0.5, w, 24);
    });
    for (const x of [21, 27, 33, 39, 44]) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.9),
        new THREE.MeshBasicMaterial({ map: glassTex || undefined, fog: false }));
      win.position.set(x, 1.95, -6.88); win.name = 'dalat-window';
      g.add(win);
      g.add(boxMesh(3.6, 0.16, 0.12, frame, x, 2.96, -6.84));
      g.add(boxMesh(3.6, 0.16, 0.12, frame, x, 0.34, -6.84));
      g.add(boxMesh(0.14, 2.7, 0.12, frame, x - 1.76, 1.65, -6.84));
      g.add(boxMesh(0.14, 2.7, 0.12, frame, x + 1.76, 1.65, -6.84));
      g.add(boxMesh(0.09, 2.5, 0.1, frame, x, 1.65, -6.82));
    }
    // Wooden truss ceiling beam + diagonals.
    g.add(limbMesh(new THREE.Vector3(16, 3.25, -6.6), new THREE.Vector3(46, 3.25, -6.6), 0.11, frame));
    for (let x = 17; x < 45; x += 3.5) {
      g.add(limbMesh(new THREE.Vector3(x, 3.25, -6.6), new THREE.Vector3(x + 1.75, 3.85, -6.6), 0.06, frame));
      g.add(limbMesh(new THREE.Vector3(x + 1.75, 3.85, -6.6), new THREE.Vector3(x + 3.5, 3.25, -6.6), 0.06, frame));
    }
    g.add(buildDaLatMist());
  } else if (hall.id === 'ha-noi') {
    // Red lacquer pillars, gold dragon rings, curved eaves, lanterns.
    const red = stdMat('#A51F16', 0.45);
    for (let x = 18; x <= 44; x += 4.35) {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 3.1, 14), red);
      pillar.position.set(x, 1.55, -6.7); pillar.name = 'red-pillar';
      g.add(pillar);
      g.add(boxMesh(1.0, 0.3, 1.0, gold, x, 3.2, -6.7));
      for (let i = 0; i < 5; i++) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.045, 8, 20),
          stdMat('#E8B33C', 0.35, { metalness: 0.45, emissive: '#7A5510', emissiveIntensity: 0.3 }));
        ring.rotation.x = Math.PI / 2;
        ring.position.set(x, 0.55 + i * 0.55, -6.7);
        ring.name = 'gold-dragon-relief';
        g.add(ring);
      }
      const eave = boxMesh(4.5, 0.14, 1.6, stdMat('#6E4A38', 0.85), x + 2.1, 3.45, -6.55, 'tiled-eave');
      eave.rotation.x = 0.34;
      g.add(eave);
    }
    g.add(boxMesh(31, 0.4, 0.5, red, 31, 3.18, -6.7, 'pavilion-beam'));
    g.add(buildLanterns(0.17));
  } else if (hall.id === 'hue') {
    // Citadel gate silhouette + glowing silk lantern rows + warm pools.
    const dark = stdMat('#1D1F4A', 0.8);
    g.add(boxMesh(2.2, 2.6, 0.5, dark, 33.2, 1.3, -6.75, 'citadel-gate'));
    g.add(boxMesh(2.2, 2.6, 0.5, dark, 38.8, 1.3, -6.75, 'citadel-gate'));
    g.add(boxMesh(7.8, 0.9, 0.5, dark, 36, 2.95, -6.75, 'citadel-gate-top'));
    const roof = boxMesh(8.6, 0.16, 1.3, stdMat('#17193F', 0.85), 36, 3.55, -6.6, 'citadel-roof');
    roof.rotation.x = 0.3;
    g.add(roof);
    const cols = ['#FF4B3E', '#FFC94A', '#E84393', '#3EE6C4'];
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i < 24; i++) {
        const c = cols[(i + row) % cols.length];
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10),
          stdMat(c, 0.5, { emissive: c, emissiveIntensity: 1.6 }));
        bulb.scale.y = 1.2;
        bulb.position.set(19 + i * 1.15, 2.55 - row * 0.62 - Math.sin(i * 0.9 + row) * 0.14, -6.45 + row * 0.35);
        bulb.name = 'silk-lantern';
        g.add(bulb);
      }
    }
    for (const x of [25, 31, 37, 42]) {
      const pool = new THREE.Mesh(new THREE.CircleGeometry(1.5, 28),
        new THREE.MeshBasicMaterial({ color: '#FFC94A', transparent: true, opacity: 0.2,
          depthWrite: false, blending: THREE.AdditiveBlending }));
      pool.rotation.x = -Math.PI / 2;
      pool.scale.set(1.2, 0.55, 1);
      pool.position.set(x, 0.03, -3.35);
      pool.name = 'warm-light-pool';
      g.add(pool);
    }
    g.add(buildLanterns(0.16));
  } else {
    // Hoi An: yellow walls, wooden balconies, lantern strings, river.
    const wall = stdMat('#E8B33C', 0.8);
    const wood = stdMat('#6E4A2F', 0.85);
    for (let x = 20; x <= 44; x += 4.8) {
      g.add(boxMesh(4.5, 2.9, 0.2, wall, x, 1.55, -6.85, 'hoian-yellow-wall'));
      g.add(boxMesh(4.5, 0.14, 0.95, wood, x, 1.35, -6.45, 'balcony-floor'));
      for (let bx = -2.1; bx <= 2.1; bx += 0.42) {
        g.add(boxMesh(0.06, 0.6, 0.06, wood, x + bx, 1.7, -6.05));
      }
      g.add(boxMesh(4.5, 0.09, 0.09, wood, x, 2.02, -6.05, 'balcony-rail'));
      g.add(boxMesh(1.1, 1.4, 0.08,
        stdMat('#FFD95E', 0.4, { emissive: '#FFB84A', emissiveIntensity: 0.9 }),
        x, 2.25, -6.72, 'lit-window'));
      const roof = boxMesh(4.8, 0.13, 1.4, stdMat('#7A4A30', 0.85), x, 3.18, -6.6, 'tiled-eave');
      roof.rotation.x = 0.32;
      g.add(roof);
    }
    // River reflection band on the far walkway.
    const river = new THREE.Mesh(new THREE.PlaneGeometry(32, 0.95),
      stdMat('#2E7F7A', 0.25, { emissive: '#1D5A5E', emissiveIntensity: 0.35 }));
    river.rotation.x = -Math.PI / 2;
    river.position.set(30, 0.025, -3.4);
    river.name = 'river-reflection';
    g.add(river);
    const rand = seeded(20270115);
    for (let i = 0; i < 36; i++) {
      const streak = new THREE.Mesh(new THREE.PlaneGeometry(0.5 + rand() * 0.9, 0.05),
        new THREE.MeshBasicMaterial({ color: '#FFC98A', transparent: true, opacity: 0.65, depthWrite: false }));
      streak.rotation.x = -Math.PI / 2;
      streak.position.set(16 + rand() * 29, 0.04, -3.75 + rand() * 0.7);
      g.add(streak);
    }
    g.add(buildLanterns(0.15));
  }
  return g;
}

/** Tet decor in every hall: peach, kumquat, couplets, flags. */
function buildTetDecorFix2(hall) {
  const g = new THREE.Group();
  g.name = `tet-decor-${hall.id}`;
  const rand = seeded(20270201);
  const peach = (x, z, s) => {
    const t = new THREE.Group(); t.name = 'peach-blossom-tree';
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.26, 0.42, 14), stdMat('#A51F16', 0.55));
    pot.position.y = 0.21; t.add(pot);
    t.add(limbMesh(new THREE.Vector3(0, 0.35, 0), new THREE.Vector3(0.12, 1.25, 0), 0.07, stdMat('#4A2E1B', 0.9)));
    const pink = stdMat('#F7A8C4', 0.8); const deep = stdMat('#E84393', 0.8);
    for (let i = 0; i < 24; i++) {
      const a = rand() * Math.PI * 2; const rr = 0.18 + rand() * 0.52;
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.1 + rand() * 0.09, 8, 8), rand() < 0.4 ? deep : pink);
      b.position.set(Math.cos(a) * rr + 0.12, 1.45 + rand() * 0.8, Math.sin(a) * rr * 0.8);
      t.add(b);
    }
    for (let i = 0; i < 6; i++) {
      const env = boxMesh(0.1, 0.17, 0.02, stdMat('#D7263D', 0.5),
        (rand() - 0.5) * 0.9 + 0.12, 1.3 + rand() * 0.7, 0.32, 'li-xi');
      t.add(env);
    }
    t.position.set(x, 0, z); t.scale.setScalar(s);
    return t;
  };
  const kumquat = (x, z, s) => {
    const t = new THREE.Group(); t.name = 'kumquat-pot';
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.23, 0.38, 14), stdMat('#0E7C6B', 0.55));
    pot.position.y = 0.19; t.add(pot);
    const bush = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), stdMat('#1E7A46', 0.85));
    bush.position.y = 0.82; bush.scale.y = 1.15; t.add(bush);
    const fruit = stdMat('#FF8C1A', 0.45);
    for (let i = 0; i < 20; i++) {
      const a = rand() * Math.PI * 2; const yy = 0.55 + rand() * 0.6;
      const rr = 0.4 * Math.sqrt(Math.max(0.05, 1 - ((yy - 0.82) / 0.5) ** 2));
      const f = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), fruit);
      f.position.set(Math.cos(a) * rr, yy, Math.sin(a) * rr);
      t.add(f);
    }
    t.position.set(x, 0, z); t.scale.setScalar(s);
    return t;
  };
  g.add(peach(44.9, -3.25, 1.3), peach(24.8, -3.25, 1.3));
  g.add(kumquat(24.6, 3.9, 0.7), kumquat(41.2, 3.65, 0.85), kumquat(44.6, 2.6, 0.8));
  // Red couplets on the facade.
  for (const [x, text] of [[29.2, 'AN KHANG'], [42.8, 'THỊNH VƯỢNG']]) {
    const tex = canvasTexture(128, 512, (ctx, w, h) => {
      ctx.fillStyle = '#C81E3A'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#FFD95E'; ctx.lineWidth = 6; ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.fillStyle = '#FFD95E'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = 'bold 44px system-ui, sans-serif';
      text.split(' ').forEach((word, i, arr) => {
        ctx.fillText(word, w / 2, h * ((i + 0.5) / arr.length));
      });
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 2.3),
      new THREE.MeshBasicMaterial({ map: tex || undefined, side: THREE.DoubleSide, fog: false }));
    m.position.set(x, 1.65, -6.5);
    m.name = 'tet-couplet';
    g.add(m);
  }
  // Vietnam flags.
  for (const x of [26.2, 45.2]) {
    g.add(limbMesh(new THREE.Vector3(x, 0.6, -6.4), new THREE.Vector3(x, 3.6, -6.4), 0.035,
      stdMat('#8A9099', 0.35, { metalness: 0.6 })));
    const tex = canvasTexture(256, 170, (ctx, w, h) => {
      ctx.fillStyle = '#D7263D'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#FFD95E';
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? 18 : 44;
        const a = -Math.PI / 2 + i * Math.PI / 5;
        const px2 = w / 2 + Math.cos(a) * r; const py2 = h / 2 + Math.sin(a) * r;
        if (i) ctx.lineTo(px2, py2); else ctx.moveTo(px2, py2);
      }
      ctx.closePath(); ctx.fill();
    });
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.0),
      new THREE.MeshBasicMaterial({ map: tex || undefined, side: THREE.DoubleSide, fog: false }));
    flag.position.set(x + 0.78, 3.15, -6.4);
    flag.name = 'vietnam-flag';
    g.add(flag);
  }
  return g;
}

/** Truss + visible light cones (all indoor halls), at the sheet ends. */
function buildTrussConesFix2(hall) {
  const g = new THREE.Group();
  g.name = 'truss-light-cones';
  const beam = hall.id === 'da-lat' ? stdMat('#6E4A2F', 0.8) : stdMat('#39424F', 0.4, { metalness: 0.55 });
  for (const x of [26, 44]) {
    g.add(limbMesh(new THREE.Vector3(x, 4.1, -6.2), new THREE.Vector3(x, 4.1, 4.2), 0.08, beam));
    g.add(limbMesh(new THREE.Vector3(x, 4.65, -6.2), new THREE.Vector3(x, 4.65, 4.2), 0.06, beam));
    for (let z = -6; z < 4; z += 1.7) {
      g.add(limbMesh(new THREE.Vector3(x, 4.1, z), new THREE.Vector3(x, 4.65, z + 1.7), 0.03, beam));
    }
    for (const z of [-1.8, 1.6]) {
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.2, 0.34, 12), stdMat('#1B2432', 0.4));
      lamp.position.set(x, 3.9, z); lamp.name = 'spotlight';
      g.add(lamp);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(2.1, 3.9, 24, 1, true),
        new THREE.MeshBasicMaterial({ color: '#FFDF9E', transparent: true, opacity: 0.07,
          blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      cone.position.set(x, 1.95, z * 0.7);
      cone.renderOrder = 3;
      cone.name = 'light-cone';
      g.add(cone);
    }
  }
  return g;
}

// ------------------------------------------------------------------ public API
/** Build the backdrop + hall dressing group for `hallId` (unknown ids fall back to Đà Lạt). */
function buildHallAtmosphere(hallId, score) {
  const hall = hallFor(hallId);
  const g = new THREE.Group();
  g.name = `hall-atmosphere-${hall.id}`;
  g.add(buildBackdrop(hall));
  if (hall.id === 'ha-noi') g.add(buildHaNoiPillars());
  // FIX2 B: distinct facade, slim LED board, Tet decor, truss cones.
  const facade = buildHallFacade(hall);
  const led = buildLedBoards();
  g.add(facade, led, buildTetDecorFix2(hall), buildTrussConesFix2(hall));
  g.userData.ledTextures = led.userData.textures;
  g.userData.ledBoard = { heightM: 0.5, text: LED_TEXT.trim() };
  // B2 crowd + B3 arena detail (faces, truss/spots, LED, jumbotron, props).
  const detail = buildArenaDetail(hall.id, score);
  // FIX2 B: one LED board only; hide the arena-detail duplicate band
  // that stacked a second black wall above the 0.5m board.
  detail.traverse((obj) => {
    if (obj.name === 'led-screen' || obj.name === 'led-frame') obj.visible = false;
    // Arena Tet pots sat in the cup/aim foreground covering the
    // trophy; FIX2 Tet decor (ends + far side) replaces them.
    if (obj.name === 'kumquat-pot' || obj.name === 'peach-blossom-tree') obj.visible = false;
  });
  g.add(detail);
  g.userData.arenaDetail = detail;
  g.userData.propTypes = [...detail.userData.propTypes,
    'led-board-0.5m', `hall-facade-${hall.id}`, 'tet-peach-blossom',
    'tet-kumquat', 'tet-couplet', 'vietnam-flag', 'truss-light-cones',
    hall.id === 'da-lat' ? 'pine-window-mist'
      : hall.id === 'ha-noi' ? 'dragon-pillar-eave'
      : hall.id === 'hue' ? 'citadel-lantern-rows' : 'yellow-balcony-river'];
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
