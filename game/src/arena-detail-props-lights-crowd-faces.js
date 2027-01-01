/** Arena detail layer (3D FIX1 B2 crowd + B3 rich detail): instanced crowd with
 * readable faces/hair/hats/arms/poses, hall architecture, truss + spot cones,
 * LED boards, jumbotron, banners/flags, Tet dressing, broadcast cameras,
 * photographers, referee, bench, Zamboni, confetti/li xi, twinkles and motes.
 * Core three.js only, no shadow-casting lights added, bright palette.
 * FIX6 PART5: slim proportioned crowd (head 0.75x the old chibi radius,
 * tapered torso, two slim legs on prop figures), raised ambient +
 * hemisphere fill, near-zero haze (faint cones/motes only).
 * Wired in through halls-3d-*.js buildHallAtmosphere; the render loop may call
 * updateArenaDetail(group, tSeconds, {celebrate}) — if it never does, a small
 * self-drive rAF animates bob/scroll/twinkles (frozen for shot/capture URLs). */
import * as THREE from '../vendor/three.module.min.js';

export {
  buildArenaDetail, updateArenaDetail, setArenaCelebration,
  ARENA_PROP_TYPES, buildIceDetailOverlay,
};

const ARENA_PROP_TYPES = Object.freeze([
  'crowd-faces-hair-hats', 'hall-architecture', 'truss-spotlights',
  'light-cones-glow', 'led-ad-boards', 'jumbotron-scoreboard',
  'hanging-banners', 'vietnam-flags', 'tet-peach-kumquat-couplets',
  'broadcast-cameras-tripods', 'photographers-flash', 'referee',
  'team-bench-coaches', 'zamboni-ice-machine', 'red-lacquer-gold-border',
  'ice-logos-sheen-scuffs', 'confetti-li-xi', 'phone-flash-twinkles',
  'momentum-crowd-roar-standing-wave-flags',
  'dust-motes-in-beams', 'ao-contact-blobs',
]);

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
const rand = seeded(20261231);
const pick = (arr) => arr[Math.floor(rand() * arr.length) % arr.length];

function canvasTexture(w, h, draw) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
const std = (color, rough = 0.65, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra });
const basic = (color, extra = {}) => new THREE.MeshBasicMaterial({ color, ...extra });

let _glow = null;
function glowTexture() {
  if (!_glow) _glow = canvasTexture(128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.32)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
  return _glow;
}
function glowSprite(color, scale, opacity = 0.6) {
  const tex = glowTexture();
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex || undefined, color, transparent: true, opacity,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  }));
  s.scale.set(scale, scale, 1);
  return s;
}
function aoBlob(x, z, rx, rz, opacity = 0.28, y = 0.015) {
  const m = new THREE.Mesh(
    new THREE.CircleGeometry(1, 24),
    basic('#1A1420', { transparent: true, opacity, depthWrite: false }),
  );
  m.rotation.x = -Math.PI / 2;
  m.scale.set(rx, rz, 1);
  m.position.set(x, y, z);
  m.renderOrder = 1;
  m.name = 'ao-blob';
  return m;
}
function box(w, h, d, mat, x, y, z, name = '') {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  if (name) m.name = name;
  return m;
}
/** Capsule limb stretched between two local points. */
function limb(from, to, r, mat) {
  const dir = new THREE.Vector3().subVectors(to, from);
  const len = Math.max(0.01, dir.length());
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 3, 8), mat);
  m.position.copy(from).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return m;
}
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

// --------------------------------------------------------------------- crowd
const SKINS = ['#F2C49B', '#E8B088', '#D99A6C', '#C98A5E', '#F6D2B0', '#B87A52'];
// Festive áo dài / jacket palette: crimson, gold, teal, ivory first.
const SHIRTS = ['#D7263D', '#FFC94A', '#1FA88B', '#F5F0E6', '#C0392B', '#16A085',
  '#F2D16B', '#0E7C6B', '#FFF8EC', '#E84393', '#2E7FD9', '#FF7A45', '#27AE60', '#00B8D4'];
const HAIRS = ['#1C1410', '#2E1D12', '#4A2E1B', '#6B4423', '#9A9A9A', '#D9B36A', '#7A2E1D'];
// variant: 0 cap hair, 1 bun, 2 long, 3 non la, 4 brim hat, 5 scarf, 6 ponytail,
// 7 grey bun+glasses, 8 mohawk, 9 twin buns (10 hairstyles/hats, 3D FIX2 D)
// pose: 0 clap, 1 wave, 2 both up, 3 hold flag, 4 hold sign, 5 fist pump, 6 phone up
function crowdPeople() {
  // Compressed strip (3D FIX3 item 1 support): row rise cut
  // 0.36 -> 0.27 m and row depth 0.75 -> 0.62 m so the whole crowd
  // band is about 0.83 m of tier rise instead of 1.10 m, letting the
  // cover camera hold the stands to a <= 22% frame strip with the
  // ice >= 55%. Head scale is kept (back rows even slightly larger
  // than before, 0.88 -> 0.94) so faces stay readable in the strip;
  // the x stagger between rows keeps heads clear of the row in front.
  // Top-row head centre is now ~y1.79 (was ~2.0).
  // Round3: the front row sits immediately behind the far boards
  // (board outer face z -2.62, walkway to -3.61), in front of the LED
  // board at z -3.62. At z -3.95 every head projected above the cover
  // frame (y -25 at x36) and no camera tilt could show faces while
  // holding ice >= 56% and stands <= 22%; at z -2.88 the x35..38
  // segment's faces land in the cover top strip (y ~45..90).
  // FIX7 PART4: tiers compressed and lowered (top head centre
  // ~y1.44, was ~1.79) so complete faces sit below the top bar and
  // the hall landmark roofline shows above the crowd.
  const rows = [
    { z: -2.85, y: 0.04, s: 0.86, step: 0.60 },
    { z: -3.22, y: 0.06, s: 0.84, step: 0.58 },
    { z: -3.59, y: 0.08, s: 0.82, step: 0.56 },
  ]; // FIX7 PART4 three slim lowered rows: complete faces under the top bar
  const people = [];
  rows.forEach((row, ri) => {
    for (let x = 17.5 + (ri % 2) * 0.3; x <= 44.5; x += row.step) {
      if (rand() < 0.06) continue; // a few empty seats
      people.push({
        x: x + (rand() - 0.5) * 0.08, y: row.y, z: row.z + (rand() - 0.5) * 0.06,
        s: row.s * (0.9 + rand() * 0.2), row: ri, // random scale 0.9-1.1
        skin: pick(SKINS), shirt: pick(SHIRTS), hair: pick(HAIRS),
        variant: Math.floor(rand() * 10), pose: Math.floor(rand() * 7),
        phase: rand() * Math.PI * 2,
        hat: pick(['#E8C87A', '#D7263D', '#1FA88B', '#F5F0E6', '#2E7FD9']),
      });
    }
  });
  return people;
}

function instanced(geo, mat, count, name) {
  const m = new THREE.InstancedMesh(geo, mat, Math.max(1, count));
  m.name = name;
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  m.frustumCulled = false;
  return m;
}

function buildCrowd() {
  const g = new THREE.Group();
  g.name = 'crowd-faces';
  const people = crowdPeople();
  const N = people.length;
  // Tier platforms + seat backs, bright lacquer red / teal alternating.
  const tierMats = [std('#B03A2E', 0.7), std('#148F77', 0.7)];
  [[-2.99, 0.04], [-3.36, 0.06], [-3.73, 0.08]].forEach(([z, y], i) => {
    g.add(box(29, y + 0.25, 0.80, tierMats[i % 2], 31, (y - 0.25) / 2 + 0.0, z, 'stand-tier'));
    g.add(box(29, 0.09, 0.83, std('#F2C14E', 0.5), 31, y + 0.02, z, 'stand-trim'));
  });

  const white = std('#FFFFFF', 0.6);
  const parts = {
    head: instanced(new THREE.SphereGeometry(1, 14, 12), std('#FFFFFF', 0.55), N, 'crowd-heads'),
    neck: instanced(new THREE.CylinderGeometry(1, 1, 1, 8), white, N, 'crowd-necks'),
    // Tapered torso (shoulders 0.92, waist 0.68 in unit space): slim
    // jacket/áo dài silhouette, never a fat cylinder.
    torso: instanced(new THREE.CylinderGeometry(0.92, 0.68, 2.6, 12), std('#FFFFFF', 0.7), N, 'crowd-torsos'),
    hairCap: instanced(new THREE.SphereGeometry(1, 14, 10), std('#FFFFFF', 0.8), N, 'crowd-hair'),
    bun: instanced(new THREE.SphereGeometry(1, 10, 8), white, N, 'crowd-buns'),
    longHair: instanced(new THREE.BoxGeometry(1, 1, 1), white, N, 'crowd-long-hair'),
    nonLa: instanced(new THREE.ConeGeometry(1, 1, 18), std('#E8C87A', 0.85), N, 'crowd-non-la'),
    hatTop: instanced(new THREE.CylinderGeometry(1, 1, 1, 14), white, N, 'crowd-hats'),
    hatBrim: instanced(new THREE.CylinderGeometry(1, 1, 1, 18), white, N, 'crowd-hat-brims'),
    scarf: instanced(new THREE.TorusGeometry(1, 0.32, 8, 16), white, N, 'crowd-scarves'),
    glasses: instanced(new THREE.TorusGeometry(1, 0.16, 6, 14), std('#222222', 0.4), N * 2, 'crowd-glasses'),
    eyes: instanced(new THREE.SphereGeometry(1, 8, 8), basic('#1A1210'), N * 2, 'crowd-eyes'),
    brows: instanced(new THREE.BoxGeometry(1, 1, 1), basic('#2B1B12'), N * 2, 'crowd-eyebrows'),
    mohawk: instanced(new THREE.BoxGeometry(1, 1, 1), white, N, 'crowd-mohawks'),
    mouth: instanced(new THREE.BoxGeometry(1, 1, 1), basic('#8E3B2F'), N, 'crowd-mouths'),
    cheeks: instanced(new THREE.SphereGeometry(1, 8, 8),
      basic('#F49AC1', { transparent: true, opacity: 0.75 }), N * 2, 'crowd-cheeks'),
    arms: instanced(new THREE.CapsuleGeometry(1, 1, 3, 8), std('#FFFFFF', 0.7), N * 2, 'crowd-arms'),
    hands: instanced(new THREE.SphereGeometry(1, 10, 8), white, N * 2, 'crowd-hands'),
    phones: instanced(new THREE.BoxGeometry(1, 1, 1),
      std('#222831', 0.3, { emissive: '#BFE3FF', emissiveIntensity: 0.7 }), N, 'crowd-phones'),
  };
  // Held signs / small flags (subset instanced, two sign textures).
  const signTex = (text, bg) => canvasTexture(256, 128, (ctx, w, h) => {
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#FFD95E'; ctx.lineWidth = 10; ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = '#FFFFFF'; ctx.font = 'bold 40px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2 + 2);
  });
  const flagTex = vietnamFlagTexture();
  parts.signHong = instanced(new THREE.PlaneGeometry(1, 0.5),
    new THREE.MeshBasicMaterial({ map: signTex('HỒNG HẠC', '#C81E3A') || undefined, side: THREE.DoubleSide }),
    N, 'crowd-signs-hong');
  parts.signBach = instanced(new THREE.PlaneGeometry(1, 0.5),
    new THREE.MeshBasicMaterial({ map: signTex('BẠCH NGỌC', '#0E7C6B') || undefined, side: THREE.DoubleSide }),
    N, 'crowd-signs-bach');
  parts.flags = instanced(new THREE.PlaneGeometry(1, 0.66),
    new THREE.MeshBasicMaterial({ map: flagTex || undefined, side: THREE.DoubleSide }), N, 'crowd-flags');

  const col = new THREE.Color();
  people.forEach((p, i) => {
    parts.head.setColorAt(i, col.set(p.skin));
    parts.neck.setColorAt(i, col.set(p.skin));
    parts.hands.setColorAt(i * 2, col.set(p.skin));
    parts.hands.setColorAt(i * 2 + 1, col.set(p.skin));
    parts.torso.setColorAt(i, col.set(p.shirt));
    parts.arms.setColorAt(i * 2, col.set(p.shirt));
    parts.arms.setColorAt(i * 2 + 1, col.set(p.shirt));
    const hairCol = p.variant === 7 ? '#CFCFCF' : p.hair;
    parts.hairCap.setColorAt(i, col.set(hairCol));
    parts.mohawk.setColorAt(i, col.set(p.variant === 8 ? pick(['#D7263D', '#1FA88B', '#FFC94A', '#8E44AD']) : hairCol));
    if (p.variant === 9) parts.hatTop.setColorAt(i, col.set(hairCol)); // twin bun #2
    parts.bun.setColorAt(i, col.set(hairCol));
    parts.longHair.setColorAt(i, col.set(hairCol));
    parts.hatTop.setColorAt(i, col.set(p.hat));
    parts.hatBrim.setColorAt(i, col.set(p.hat));
    parts.scarf.setColorAt(i, col.set(pick(['#FFC94A', '#E84393', '#1FA88B', '#D7263D'])));
    p.signTeam = i % 2;
  });
  for (const m of Object.values(parts)) {
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    g.add(m);
  }
  g.userData.crowd = { people, parts };
  layoutCrowd(g, 0);
  return g;
}

const _m4 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
function setInst(mesh, idx, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
  _e.set(rx, ry, rz); _q.setFromEuler(_e);
  _m4.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
  mesh.setMatrixAt(idx, _m4);
}
const HIDE = [0, -50, 0, 0.0001, 0.0001, 0.0001];

// Hand targets (local, unscaled; +z toward ice/camera) per pose, [left, right].
function handTargets(pose, sway) {
  switch (pose) {
    case 0: return [[-0.06, 0.72, 0.24], [0.06, 0.72, 0.24]];            // clapping
    case 1: return [[-0.24, 0.38, 0.10], [0.27 + sway, 1.22, 0.08]];      // waving
    case 2: return [[-0.29, 1.22, 0.06], [0.29, 1.22, 0.06]];             // both up
    case 3: return [[-0.24, 0.38, 0.10], [0.24, 1.04, 0.14]];             // flag
    case 4: return [[-0.27, 1.08, 0.16], [0.27, 1.08, 0.16]];             // sign
    case 5: return [[-0.24, 0.38, 0.10], [0.26, 1.14 + sway * 0.5, 0.12]]; // fist pump
    default: return [[-0.24, 0.38, 0.10], [0.13, 1.10, 0.22]];            // phone up
  }
}

function layoutCrowd(g, t, reaction) {
  const { people, parts } = g.userData.crowd;
  // FIX2 F4: momentum crowd reaction. Excitement puts a deterministic
  // share of the stands on their feet in a travelling wave (lift
  // sweeps along +x), arms up, extra flags and phones; seated poses
  // are the calm baseline. No reaction = calm crowd, as before.
  const react = reaction || { standing: 0, wave: 0, flags: 0.12, phones: 0.1, excitement: 0.16 };
  let standingCount = 0;
  let flagCount = 0;
  let phoneCount = 0;
  people.forEach((p, i) => {
    const hash = ((Math.sin(p.phase * 12.9898 + p.x * 0.7) * 43758.5453) % 1 + 1) % 1;
    const wavePhase = Math.sin(t * 2.4 - (p.x - 17.5) * 0.30 + p.row * 0.7);
    const standing = hash < react.standing;
    if (standing) standingCount += 1;
    // Lift is modest (heads must stay in frame under the score bug);
    // standing reads from the stretched torso + arms/flags below.
    const lift = standing
      ? (0.15 + 0.08 * Math.max(0, wavePhase)) * (0.55 + react.excitement * 0.55)
      : 0;
    const bob = Math.sin(t * 2.3 + p.phase) * (p.pose >= 1 && p.pose <= 5 ? 0.045 : 0.025)
      * (1 + react.excitement * 1.6);
    const sway = Math.sin(t * 5.2 + p.phase) * (0.07 + react.excitement * 0.09);
    const s = p.s;
    const bx = p.x, by = p.y + lift * s + bob * s, bz = p.z;
    const L = (lx, ly, lz) => [bx + lx * s, by + ly * s, bz + lz * s];
    // FIX6 PART5 slim spectator: head radius 0.75x the old chibi head
    // (0.205 -> 0.154 wide), tapered torso shoulders 0.35 / waist 0.26
    // on a longer trunk, seated cleanly on the bench tier.
    // FIX7 PART4 slim spectator: narrower tapered torso, smaller
    // oval head (0.256 wide vs 0.308), face features rescaled.
    setInst(parts.torso, i, ...L(0, standing ? 0.50 : 0.42, 0),
      0.165 * s, (standing ? 0.27 : 0.24) * s, 0.11 * s);
    setInst(parts.neck, i, ...L(0, 0.78, 0.01), 0.034 * s, 0.12 * s, 0.034 * s);
    setInst(parts.head, i, ...L(0, 1.0, 0.02), 0.128 * s, 0.146 * s, 0.12 * s);
    // Face: eyebrows, dark eyes, mouth, rosy cheeks (0.75x spacing).
    for (const side of [-1, 1]) {
      const k = i * 2 + (side < 0 ? 0 : 1);
      setInst(parts.brows, k, ...L(side * 0.049, 1.075, 0.128), 0.036 * s, 0.010 * s, 0.010 * s, 0, 0, side * -0.12);
      setInst(parts.eyes, k, ...L(side * 0.049, 1.025, 0.128), 0.020 * s, 0.026 * s, 0.013 * s);
      setInst(parts.cheeks, k, ...L(side * 0.078, 0.95, 0.112), 0.029 * s, 0.019 * s, 0.011 * s);
      if (p.variant === 7) {
        setInst(parts.glasses, k, ...L(side * 0.049, 1.025, 0.136), 0.035 * s, 0.035 * s, 0.035 * s);
      } else setInst(parts.glasses, k, ...HIDE);
    }
    const smile = p.pose === 2 || p.pose === 5 ? 0.068 : 0.052;
    setInst(parts.mouth, i, ...L(0, 0.92, 0.132), smile * 0.85 * s, 0.014 * s, 0.010 * s);
    // Hair / hat / scarf variants (scale-0 hides the rest).
    const v = p.variant;
    if (v === 3) { // non la
      setInst(parts.nonLa, i, ...L(0, 1.13, 0.01), 0.23 * s, 0.12 * s, 0.23 * s);
      setInst(parts.hairCap, i, ...HIDE);
      setInst(parts.hatBrim, i, ...HIDE);
      setInst(parts.hatTop, i, ...HIDE);
    } else if (v === 4) { // brim hat
      setInst(parts.nonLa, i, ...HIDE);
      setInst(parts.hatBrim, i, ...L(0, 1.11, 0.01), 0.185 * s, 0.02 * s, 0.185 * s);
      setInst(parts.hatTop, i, ...L(0, 1.175, 0.01), 0.118 * s, 0.09 * s, 0.118 * s);
      setInst(parts.hairCap, i, ...HIDE);
    } else {
      setInst(parts.nonLa, i, ...HIDE);
      setInst(parts.hatBrim, i, ...HIDE);
      setInst(parts.hatTop, i, ...HIDE);
      // Hair cap sits up/back so the face stays clear.
      setInst(parts.hairCap, i, ...L(0, 1.05, -0.03), 0.134 * s, 0.15 * s, 0.127 * s);
    }
    if (v === 1 || v === 7) setInst(parts.bun, i, ...L(0, 1.21, -0.075), 0.068 * s, 0.068 * s, 0.068 * s);
    else if (v === 6) setInst(parts.bun, i, ...L(0.083, 1.08, -0.13), 0.049 * s, 0.13 * s, 0.049 * s, 0.5, 0, -0.3);
    else if (v === 9) { // twin buns: bun + hatTop sphere pair at the sides
      setInst(parts.bun, i, ...L(-0.145, 1.16, -0.02), 0.064 * s, 0.064 * s, 0.064 * s);
      setInst(parts.hatTop, i, ...L(0.145, 1.16, -0.02), 0.064 * s, 0.128 * s, 0.064 * s);
    } else setInst(parts.bun, i, ...HIDE);
    if (v === 8) setInst(parts.mohawk, i, ...L(0, 1.24, -0.02), 0.034 * s, 0.13 * s, 0.23 * s, -0.15, 0, 0);
    else setInst(parts.mohawk, i, ...HIDE);
    if (v === 2) setInst(parts.longHair, i, ...L(0, 0.80, -0.12), 0.26 * s, 0.50 * s, 0.07 * s);
    else setInst(parts.longHair, i, ...HIDE);
    if (v === 5) setInst(parts.scarf, i, ...L(0, 0.80, 0.02), 0.115 * s, 0.115 * s, 0.115 * s, Math.PI / 2.3, 0, 0);
    else setInst(parts.scarf, i, ...HIDE);
    // Arms + hands per pose; standing fans throw both arms up in the
    // wave (alternating reach), flag/phone holders keep one hand up.
    const hands = standing && hash < react.wave
      ? [[-0.29, 1.24 + Math.max(0, wavePhase) * 0.12, 0.08],
         [0.29 + sway, 1.24 + Math.max(0, -wavePhase) * 0.12, 0.08]]
      : handTargets(p.pose, sway);
    hands.forEach(([hx, hy, hz], sideIdx) => {
      const side = sideIdx === 0 ? -1 : 1;
      const shoulder = V3(...L(side * 0.145, 0.68, 0.02));
      const hand = V3(...L(hx, hy, hz));
      const dir = new THREE.Vector3().subVectors(hand, shoulder);
      const len = dir.length();
      _q.setFromUnitVectors(UP, dir.clone().normalize());
      _m4.compose(shoulder.clone().addScaledVector(dir, 0.5), _q,
        _s.set(0.034 * s, len / 3, 0.034 * s));
      parts.arms.setMatrixAt(i * 2 + sideIdx, _m4);
      setInst(parts.hands, i * 2 + sideIdx, hand.x, hand.y, hand.z,
        0.042 * s, 0.042 * s, 0.042 * s);
    });
    // Held props.
    if (p.pose === 4) {
      const mesh = p.signTeam ? parts.signBach : parts.signHong;
      const other = p.signTeam ? parts.signHong : parts.signBach;
      setInst(mesh, i, ...L(0, 1.20, 0.18), 0.62 * s, 0.62 * s, 1, 0, 0, Math.sin(t * 2.3 + p.phase) * 0.05);
      setInst(other, i, ...HIDE);
    } else {
      setInst(parts.signHong, i, ...HIDE);
      setInst(parts.signBach, i, ...HIDE);
    }
    const showFlag = p.pose === 3 || (standing && hash > 1 - react.flags * 0.55);
    if (showFlag) {
      flagCount += 1;
      const flagScale = standing ? 0.46 : 0.36;
      setInst(parts.flags, i, ...L(0.38, 1.18 + Math.max(0, wavePhase) * 0.08, 0.16),
        flagScale * s, flagScale * s, 1, 0, 0.25, sway * (0.8 + react.excitement));
    } else setInst(parts.flags, i, ...HIDE);
    const showPhone = p.pose === 6 || (standing && hash < react.phones * 0.5);
    if (showPhone) {
      phoneCount += 1;
      setInst(parts.phones, i, ...L(0.13, 1.16, 0.24), 0.075 * s, 0.135 * s, 0.02 * s, -0.25, 0, 0);
    } else setInst(parts.phones, i, ...HIDE);
  });
  for (const m of Object.values(parts)) m.instanceMatrix.needsUpdate = true;
  g.userData.crowdReaction = {
    ...react,
    people: people.length,
    standingCount, flagCount, phoneCount,
    standingFraction: people.length ? standingCount / people.length : 0,
  };
  return g.userData.crowdReaction;
}

// ------------------------------------------------------------------- textures
function vietnamFlagTexture() {
  return canvasTexture(192, 128, (ctx, w, h) => {
    ctx.fillStyle = '#DA251D'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#FFDE00';
    const cx = w / 2, cy = h / 2, R = h * 0.30, r = R * 0.382;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rad = i % 2 ? r : R;
      const a = -Math.PI / 2 + i * Math.PI / 5;
      const x = cx + Math.cos(a) * rad, y = cy + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath(); ctx.fill();
  });
}
function textBannerTexture(lines, bg, fg, vertical = false) {
  return canvasTexture(vertical ? 160 : 512, vertical ? 640 : 160, (ctx, w, h) => {
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#FFD95E'; ctx.lineWidth = 8; ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (vertical) {
      const chars = lines.join(' ').split('');
      ctx.font = `bold ${Math.min(54, Math.floor((h - 90) / Math.max(1, chars.length) * 1.35))}px sans-serif`;
      chars.forEach((ch, i) => ctx.fillText(ch, w / 2, 52 + i * ((h - 90) / Math.max(1, chars.length - 1 || 1))));
    } else {
      ctx.font = 'bold 62px sans-serif';
      lines.forEach((ln, i) => ctx.fillText(ln, w / 2, h * (i + 0.5) / lines.length));
    }
  });
}

// ---------------------------------------------------------------- ice detail
/** Transparent detail sheet just above the ice: pebble/scratch speckle, gloss
 * sheen streaks, under-ice logos, centre/side lines and sweep scuff trails.
 * Mostly clear so house rings, lacquer inlays and forecast stay visible. */
function buildIceDetailOverlay() {
  const tex = canvasTexture(2048, 256, (ctx, w, h) => {
    const r = seeded(777);
    ctx.clearRect(0, 0, w, h);
    // Pebble speckle + fine scratches.
    for (let i = 0; i < 5200; i++) {
      ctx.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.16)' : 'rgba(120,175,220,0.14)';
      ctx.beginPath(); ctx.arc(r() * w, r() * h, 1.1 + r() * 1.1, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 1;
    for (let i = 0; i < 260; i++) {
      const x = r() * w, y = r() * h, a = (r() - 0.5) * 0.5, l = 14 + r() * 60;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke();
    }
    // Gloss sheen streaks (fake light/stand reflections).
    for (const [x, ww, alpha] of [[0.30, 130, 0.08], [0.55, 200, 0.10], [0.78, 130, 0.07]]) {
      const g = ctx.createLinearGradient(w * x - ww, 0, w * x + ww, 0);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.5, `rgba(255,250,230,${alpha})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(w * x - ww, 0, ww * 2, h);
    }
    // Sweep scuff trails: soft white arcs along the sheet.
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      const y = h * (0.22 + r() * 0.56);
      ctx.beginPath();
      ctx.moveTo(w * (0.35 + r() * 0.2), y);
      ctx.quadraticCurveTo(w * 0.72, y + (r() - 0.5) * 46, w * (0.86 + r() * 0.1), y + (r() - 0.5) * 30);
      ctx.stroke();
    }
    // Crisp lines: centre + side lines (house rings belong to the base ice).
    ctx.fillStyle = 'rgba(38,92,150,0.55)';
    ctx.fillRect(0, h / 2 - 2, w, 4);
    ctx.fillStyle = 'rgba(200,30,58,0.50)';
    ctx.fillRect(0, 6, w, 5); ctx.fillRect(0, h - 11, w, 5);
    // Centre-ice logo text (x=20 of -2..42 -> u=0.5), readable from +z camera.
    ctx.save();
    ctx.translate(w * 0.5, h * 0.5);
    ctx.fillStyle = 'rgba(165,31,22,0.62)';
    ctx.font = 'bold 54px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('SƠN MÀI CURLING', 0, -34);
    ctx.fillStyle = 'rgba(14,124,107,0.62)';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText('TẾT CUP 2027', 0, 26);
    ctx.restore();
    // Lotus emblem under the ice at centre, above the centre-ice logo
    // text (was cut off at the right edge behind the house, 3D FIX2 C).
    const ex = w * 0.5, ey = h * 0.5 - 86;
    ctx.fillStyle = 'rgba(232,67,147,0.55)';
    for (let i = -2; i <= 2; i++) {
      ctx.save(); ctx.translate(ex, ey + 20); ctx.rotate(i * 0.42);
      ctx.beginPath(); ctx.ellipse(0, -26, 12, 30, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = 'rgba(255,201,74,0.75)';
    ctx.beginPath(); ctx.arc(ex, ey + 6, 10, 0, Math.PI * 2); ctx.fill();
  });
  const mat = new THREE.MeshPhysicalMaterial({
    map: tex || undefined, transparent: true, roughness: 0.12, metalness: 0,
    clearcoat: 0.9, clearcoatRoughness: 0.18, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(44, 5), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(20, 0.012, 0);
  mesh.renderOrder = 2;
  mesh.name = 'ice-detail-overlay';
  return mesh;
}

// ------------------------------------------------------- border / LED / screen
function lacquerBorder() {
  const g = new THREE.Group(); g.name = 'lacquer-border';
  const tex = canvasTexture(512, 128, (ctx, w, h) => {
    ctx.fillStyle = '#8E1B12'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#A51F16'; ctx.fillRect(0, 10, w, h - 20);
    ctx.strokeStyle = '#E8B33C'; ctx.lineWidth = 4;
    for (let x = 32; x < w; x += 64) { // gold inlay diamonds
      ctx.beginPath();
      ctx.moveTo(x, 22); ctx.lineTo(x + 24, h / 2); ctx.lineTo(x, h - 22); ctx.lineTo(x - 24, h / 2);
      ctx.closePath(); ctx.stroke();
      ctx.fillStyle = '#FFD95E';
      ctx.beginPath(); ctx.arc(x, h / 2, 6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#FFD95E'; ctx.fillRect(0, 0, w, 6); ctx.fillRect(0, h - 6, w, 6);
  });
  if (tex) { tex.wrapS = THREE.RepeatWrapping; tex.repeat.set(7, 1); }
  const mat = std('#FFFFFF', 0.35, { map: tex || undefined });
  const front = new THREE.Mesh(new THREE.PlaneGeometry(30, 1.55), mat);
  front.rotation.x = -Math.PI / 2;
  front.position.set(31, 0.02, 3.45); front.name = 'lacquer-border-front';
  const back = front.clone();
  back.position.set(31, 0.02, -3.05); back.name = 'lacquer-walkway-back';
  back.scale.y = 0.55;
  g.add(front, back);
  return g;
}

function ledBoards() {
  const g = new THREE.Group(); g.name = 'led-boards';
  const tex = canvasTexture(1024, 96, (ctx, w, h) => {
    ctx.fillStyle = '#101828'; ctx.fillRect(0, 0, w, h);
    ctx.font = 'bold 58px sans-serif'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFD95E'; ctx.fillText('SƠN MÀI CURLING', 24, h / 2);
    ctx.fillStyle = '#FF4B3E'; ctx.fillText('★', 560, h / 2);
    ctx.fillStyle = '#3EE6C4'; ctx.fillText('TẾT CUP 2027', 620, h / 2);
  });
  if (tex) { tex.wrapS = THREE.RepeatWrapping; tex.repeat.set(3, 1); }
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(21, 0.5),
    new THREE.MeshBasicMaterial({ map: tex || undefined, color: tex ? '#FFFFFF' : '#101828' }));
  screen.position.set(31.5, 0.42, -3.62); screen.name = 'led-screen';
  const frame = box(21.3, 0.62, 0.14, std('#1B2432', 0.5), 31.5, 0.4, -3.72, 'led-frame');
  g.add(frame, screen);
  g.userData.ledTexture = tex;
  return g;
}

function jumbotron(score) {
  const g = new THREE.Group(); g.name = 'jumbotron';
  const tex = canvasTexture(640, 360, (ctx, w, h) => {
    ctx.fillStyle = '#0E1B2E'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#A51F16'; ctx.fillRect(0, 0, w, 64);
    ctx.fillStyle = '#FFD95E'; ctx.font = 'bold 40px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('TẾT CUP 2027 · SƠN MÀI CURLING', w / 2, 34);
    ctx.fillStyle = '#FF5A6E'; ctx.font = 'bold 54px sans-serif';
    ctx.fillText('HỒNG HẠC', w * 0.27, 128);
    ctx.fillStyle = '#3EE6C4';
    ctx.fillText('BẠCH NGỌC', w * 0.73, 128);
    ctx.fillStyle = '#FFFFFF'; ctx.font = 'bold 110px sans-serif';
    const hasScore = score && Number.isFinite(score.hong) && Number.isFinite(score.bach);
    ctx.fillText(hasScore ? `${score.hong} — ${score.bach}` : '— —', w / 2, 228);
    ctx.font = 'bold 34px sans-serif'; ctx.fillStyle = '#BFE3FF';
    ctx.fillText(hasScore && Number.isFinite(score.end)
      ? `END ${score.end} · ${score.thrower === 'bach' ? 'BẠCH NGỌC' : 'HỒNG HẠC'} TO PLAY`
      : 'SƠN MÀI CURLING', w / 2, 316);
    // Live close-up inset: house rings + stone.
    ctx.save(); ctx.beginPath(); ctx.arc(w - 84, 268, 62, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = '#EAF4FA'; ctx.fillRect(w - 146, 206, 124, 124);
    for (const [rr, cc] of [[56, '#2E7FD9'], [42, '#FFFFFF'], [28, '#D7263D'], [13, '#FFFFFF']]) {
      ctx.fillStyle = cc; ctx.beginPath(); ctx.arc(w - 84, 268, rr, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#8A9099'; ctx.beginPath(); ctx.arc(w - 70, 252, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#D7263D'; ctx.fillRect(w - 79, 238, 18, 7);
    ctx.restore();
  });
  const frame = box(5.0, 2.9, 0.22, std('#1B2432', 0.45), 0, 0, -0.08, 'jumbotron-frame');
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(4.7, 2.62),
    new THREE.MeshBasicMaterial({ map: tex || undefined, color: tex ? '#FFFFFF' : '#0E1B2E', fog: false }));
  screen.name = 'jumbotron-screen';
  g.add(frame, screen);
  g.position.set(27.5, 6.15, -7.85);
  g.rotation.x = 0.10;
  // Support struts down to the stands.
  const steel = std('#3A4452', 0.45, { metalness: 0.5 });
  g.add(limb(V3(-2.1, -1.4, -0.1), V3(-2.4, -3.4, -0.7), 0.06, steel));
  g.add(limb(V3(2.1, -1.4, -0.1), V3(2.4, -3.4, -0.7), 0.06, steel));
  return g;
}

// ------------------------------------------------------------ truss + lights
function trussAndSpots(hallId) {
  const g = new THREE.Group(); g.name = 'truss-spotlights';
  const beamMat = hallId === 'da-lat' ? std('#6E4A2F', 0.8) : std('#39424F', 0.4, { metalness: 0.55 });
  const lampMat = std('#1B2432', 0.4, { metalness: 0.4 });
  const cones = [];
  // Truss stays behind the far boards. A beam at z 4.5 crossed the
  // overhead view as a wooden bar through the house.
  const farZ = -3.2;
  for (const x of [24, 30, 39.5, 44]) {
    g.add(limb(V3(x, 7.7, -7.5), V3(x, 7.7, farZ), 0.09, beamMat));
    g.add(limb(V3(x, 8.3, -7.5), V3(x, 8.3, farZ), 0.07, beamMat));
    for (let z = -7; z < farZ; z += 1.9) {
      g.add(limb(V3(x, 7.7, z), V3(x, 8.3, z + 1.9), 0.035, beamMat));
    }
    for (const [z, warm] of [[-5.5, true], [-4.2, false]]) {
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.20, 0.34, 12), lampMat);
      lamp.position.set(x, 7.45, z); lamp.name = 'spotlight';
      g.add(lamp);
      const lens = glowSprite(warm ? '#FFE9B8' : '#BFE3FF', 0.9, 0.7);
      lens.position.set(x, 7.25, z); lens.name = 'spot-glow';
      g.add(lens);
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(2.5, 7.2, 24, 1, true),
        basic(warm ? '#FFDF9E' : '#A8D8FF', {
          transparent: true, opacity: 0.022, blending: THREE.AdditiveBlending,
          depthWrite: false, side: THREE.DoubleSide, fog: false,
        }),
      );
      cone.position.set(x + (z < 0 ? 0.7 : -0.4), 3.65, z * 0.55);
      cone.rotation.z = z < 0 ? 0.09 : -0.05;
      cone.renderOrder = 3; cone.name = 'light-cone';
      cones.push(cone); g.add(cone);
    }
  }
  for (const z of [-7.5, farZ]) g.add(limb(V3(20, 7.7, z), V3(45, 7.7, z), 0.08, beamMat));
  g.userData.cones = cones;
  return g;
}

// --------------------------------------------------------- banners and flags
function bannersAndFlags() {
  const g = new THREE.Group(); g.name = 'banners-flags';
  const flags = [];
  const bannerDefs = [
    ['AN KHANG THỊNH VƯỢNG', '#A51F16', '#FFD95E', 33.5],
    ['SƠN MÀI CURLING', '#0E7C6B', '#FFFFFF', 39.5],
    ['TẾT CUP 2027', '#A51F16', '#FFD95E', 21.5],
  ];
  for (const [text, bg, fg, x] of bannerDefs) {
    const tex = textBannerTexture([text], bg, fg, true);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 3.4),
      new THREE.MeshBasicMaterial({ map: tex || undefined, side: THREE.DoubleSide }));
    m.position.set(x, 5.9, -7.7); m.name = 'hanging-banner';
    const rod = limb(V3(x - 0.55, 7.65, -7.7), V3(x + 0.55, 7.65, -7.7), 0.03, std('#C9A227', 0.4));
    g.add(m, rod);
    flags.push({ mesh: m, phase: x, amp: 0.05 });
  }
  const flagTex = vietnamFlagTexture();
  for (const x of [23.8, 43.2]) {
    const pole = limb(V3(x, 3.4, -7.6), V3(x, 8.3, -7.6), 0.035, std('#8A9099', 0.35, { metalness: 0.6 }));
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.13, 8, 1),
      new THREE.MeshBasicMaterial({ map: flagTex || undefined, side: THREE.DoubleSide }));
    flag.position.set(x + 0.88, 7.65, -7.6); flag.name = 'vietnam-flag';
    g.add(pole, flag);
    flags.push({ mesh: flag, phase: x * 1.7, amp: 0.16 });
  }
  g.userData.flags = flags;
  return g;
}

// ------------------------------------------------------------------ Tet props
function peachTree(x, z, s = 1) {
  const g = new THREE.Group(); g.name = 'peach-blossom-tree';
  const trunk = limb(V3(0, 0, 0), V3(0.12, 1.15, 0), 0.07, std('#4A2E1B', 0.9));
  g.add(trunk);
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.26, 0.42, 14), std('#A51F16', 0.55));
  pot.position.y = 0.21; g.add(pot);
  const pink = std('#F7A8C4', 0.8), deep = std('#E84393', 0.8);
  for (let i = 0; i < 26; i++) {
    const a = rand() * Math.PI * 2, rr = 0.18 + rand() * 0.5;
    const blossom = new THREE.Mesh(new THREE.SphereGeometry(0.10 + rand() * 0.09, 8, 8),
      rand() < 0.4 ? deep : pink);
    blossom.position.set(Math.cos(a) * rr + 0.12, 1.35 + rand() * 0.75, Math.sin(a) * rr * 0.8);
    g.add(blossom);
  }
  // Red li xi envelopes tied in the branches.
  for (let i = 0; i < 7; i++) {
    const env = box(0.09, 0.15, 0.015, std('#D7263D', 0.5),
      (rand() - 0.5) * 0.9 + 0.12, 1.25 + rand() * 0.7, 0.3 + rand() * 0.2, 'li-xi');
    env.rotation.z = (rand() - 0.5) * 0.5;
    g.add(env);
  }
  g.position.set(x, 0, z); g.scale.setScalar(s);
  g.add(aoBlob(0, 0, 0.55, 0.55, 0.3, 0.02));
  return g;
}
function kumquatPot(x, z, s = 1) {
  const g = new THREE.Group(); g.name = 'kumquat-pot';
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.23, 0.38, 14), std('#0E7C6B', 0.55));
  pot.position.y = 0.19; g.add(pot);
  const bush = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), std('#1E7A46', 0.85));
  bush.position.y = 0.82; bush.scale.y = 1.15; g.add(bush);
  const fruit = std('#FF8C1A', 0.45);
  for (let i = 0; i < 22; i++) {
    const a = rand() * Math.PI * 2, yy = 0.55 + rand() * 0.6;
    const rr = 0.40 * Math.sqrt(Math.max(0.05, 1 - ((yy - 0.82) / 0.5) ** 2));
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), fruit);
    f.position.set(Math.cos(a) * rr, yy, Math.sin(a) * rr);
    g.add(f);
  }
  g.position.set(x, 0, z); g.scale.setScalar(s);
  g.add(aoBlob(0, 0, 0.5, 0.5, 0.3, 0.02));
  return g;
}
function tetDressing() {
  const g = new THREE.Group(); g.name = 'tet-dressing';
  g.add(peachTree(22.6, -3.55, 1.15), peachTree(43.6, -3.55, 1.15));
  g.add(peachTree(24.2, 3.85, 0.95), peachTree(41.8, 3.85, 0.95));
  for (const x of [26.5, 31, 35.5, 40]) g.add(kumquatPot(x, 3.95, 0.72));
  for (const x of [24.5, 42.5]) g.add(kumquatPot(x, -3.6, 0.8));
  // Red couplets flanking the jumbotron end.
  for (const [x, text] of [[24.6, 'AN KHANG'], [30.4, 'THỊNH VƯỢNG']]) {
    const tex = textBannerTexture([text], '#C81E3A', '#FFD95E', true);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 2.2),
      new THREE.MeshBasicMaterial({ map: tex || undefined, side: THREE.DoubleSide }));
    m.position.set(x, 4.6, -7.65); m.name = 'tet-couplet';
    g.add(m);
  }
  return g;
}

// ------------------------------------------------------------- people props
/** Small standing/seated figure for referee, coaches, photographers. */
function figure({ shirt, skin = '#E8B088', hair = '#1C1410', pants = '#2B3440',
  seated = false, kneeling = false, armL, armR, hat = null }) {
  const g = new THREE.Group();
  const baseY = seated ? 0.52 : kneeling ? 0.34 : 0;
  // FIX6 PART5 slim human: H = 0.21 head, tapered torso shoulders
  // 0.40 (= 1.90H <= 2.3H), waist 0.31 (= 1.48H <= 1.9H), two legs.
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.155, 0.66, 12), std(shirt, 0.65));
  torso.name = 'figure-torso';
  torso.position.y = baseY + 0.62; torso.scale.z = 0.72; g.add(torso);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.12, 8), std(skin, 0.55));
  neck.position.y = baseY + 0.99; g.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 12), std(skin, 0.55));
  head.position.y = baseY + 1.18; head.scale.y = 1.12; g.add(head);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.109, 14, 10), std(hair, 0.85));
  cap.position.set(0, baseY + 1.225, -0.025); cap.scale.y = 1.05; g.add(cap);
  for (const side of [-1, 1]) { // eyes so faces read
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), basic('#1A1210'));
    eye.position.set(side * 0.04, baseY + 1.20, 0.10); g.add(eye);
  }
  if (hat) {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.022, 16), std(hat, 0.7));
    brim.position.y = baseY + 1.28; g.add(brim);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.125, 0.12, 14), std(hat, 0.7));
    top.position.y = baseY + 1.34; g.add(top);
  }
  const armMat = std(shirt, 0.65), handMat = std(skin, 0.55);
  const targets = [armL || V3(-0.29, baseY + 0.35, 0.08), armR || V3(0.29, baseY + 0.35, 0.08)];
  targets.forEach((target, i) => {
    const side = i === 0 ? -1 : 1;
    g.add(limb(V3(side * 0.185, baseY + 0.88, 0.02), target, 0.042, armMat));
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), handMat);
    hand.position.copy(target); g.add(hand);
  });
  const legMat = std(pants, 0.75);
  if (seated) {
    for (const side of [-1, 1]) { // two separate pant legs
      g.add(limb(V3(side * 0.095, 0.52, 0.05), V3(side * 0.11, 0.50, 0.42), 0.058, legMat));
      g.add(limb(V3(side * 0.11, 0.50, 0.42), V3(side * 0.11, 0.03, 0.44), 0.05, legMat));
    }
  } else if (kneeling) {
    g.add(limb(V3(-0.095, 0.36, 0), V3(-0.11, 0.04, 0.34), 0.058, legMat));
    g.add(limb(V3(0.095, 0.36, 0), V3(0.13, 0.05, -0.30), 0.058, legMat));
  } else {
    for (const side of [-1, 1]) { // two separate pant legs
      g.add(limb(V3(side * 0.09, 0.48, 0), V3(side * 0.105, 0.03, 0.02), 0.058, legMat));
    }
  }
  return g;
}

function refereeAndBench() {
  const g = new THREE.Group(); g.name = 'referee-bench';
  // Referee in stripes by the house-end boards, one arm raised.
  const stripeTex = canvasTexture(128, 128, (ctx, w, h) => {
    for (let x = 0; x < w; x += 32) {
      ctx.fillStyle = '#F5F5F5'; ctx.fillRect(x, 0, 16, h);
      ctx.fillStyle = '#1B2432'; ctx.fillRect(x + 16, 0, 16, h);
    }
  });
  const ref = figure({ shirt: '#F5F5F5', armR: V3(0.38, 1.72, 0.10), hat: '#1B2432' });
  ref.traverse((o) => { if (o.isMesh && o.name === 'figure-torso' && stripeTex) o.material = std('#FFFFFF', 0.65, { map: stripeTex }); });
  ref.position.set(34.6, 0, -3.95); ref.name = 'referee';
  g.add(ref, aoBlob(34.6, -3.95, 0.42, 0.42));
  const whistle = glowSprite('#FFD95E', 0.35, 0.5);
  whistle.position.set(34.6, 1.32, -3.72); g.add(whistle);
  // Team bench with three coaches (clipboard, pointing, arms crossed-ish).
  const bench = new THREE.Group(); bench.name = 'team-bench';
  bench.add(box(3.4, 0.10, 0.55, std('#6E4A2F', 0.8), 0, 0.48, 0));
  bench.add(box(3.4, 0.55, 0.08, std('#8A5A38', 0.8), 0, 0.85, -0.28));
  for (const x of [-1.5, 1.5]) bench.add(box(0.10, 0.48, 0.5, std('#39424F', 0.5), x, 0.24, 0));
  const coaches = [
    { shirt: '#D7263D', armL: V3(-0.16, 0.95, 0.34), armR: V3(0.16, 0.95, 0.34) },
    { shirt: '#1FA88B', armR: V3(0.42, 1.45, 0.30) },
    { shirt: '#2E7FD9', hat: '#FFC94A' },
  ];
  coaches.forEach((c, i) => {
    const f = figure({ ...c, seated: true, skin: SKINS[i * 2 % SKINS.length] });
    f.position.set(-1.1 + i * 1.1, 0.02, 0.02);
    f.name = 'coach';
    bench.add(f);
  });
  const clipboard = box(0.34, 0.44, 0.03, std('#F5F0E6', 0.6), -1.1, 1.02, 0.38, 'clipboard');
  clipboard.rotation.x = -0.5; bench.add(clipboard);
  bench.position.set(27.8, 0, -4.05);
  g.add(bench, aoBlob(27.8, -4.0, 1.9, 0.6));
  // Spare brooms leaning on the bench end.
  for (let i = 0; i < 3; i++) {
    const broom = limb(V3(29.7 + i * 0.14, 0, -3.7), V3(29.45 + i * 0.14, 1.35, -4.15),
      0.025, std(['#D7263D', '#1FA88B', '#FFC94A'][i], 0.5));
    broom.name = 'spare-broom'; g.add(broom);
    g.add(box(0.30, 0.09, 0.12, std('#39424F', 0.6), 29.7 + i * 0.14, 0.05, -3.68));
  }
  return g;
}

function camerasAndPhotographers() {
  const g = new THREE.Group(); g.name = 'cameras-photographers';
  const flashes = [];
  const bodyMat = std('#1B2432', 0.4), steel = std('#39424F', 0.4, { metalness: 0.5 });
  for (const [x, z, ry] of [[25.2, -3.95, 0.35], [40.6, -3.95, -0.3], [42.8, 3.9, 2.75]]) {
    const cam = new THREE.Group(); cam.name = 'broadcast-camera';
    cam.add(box(0.62, 0.34, 0.34, bodyMat, 0, 1.52, 0));
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.34, 14), steel);
    lens.rotation.z = Math.PI / 2; lens.position.set(0.46, 1.52, 0); cam.add(lens);
    const tally = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8),
      std('#FF2A2A', 0.3, { emissive: '#FF2A2A', emissiveIntensity: 2 }));
    tally.position.set(-0.1, 1.76, 0.12); cam.add(tally);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.5;
      cam.add(limb(V3(0, 1.38, 0), V3(Math.cos(a) * 0.5, 0.02, Math.sin(a) * 0.5), 0.03, steel));
    }
    const operator = figure({ shirt: '#39424F', armL: V3(-0.18, 1.42, 0.22), armR: V3(0.14, 1.50, 0.20), hat: '#1B2432' });
    operator.position.set(-0.55, 0, 0.1); operator.rotation.y = Math.PI / 2.4;
    operator.name = 'camera-operator';
    cam.add(operator);
    cam.position.set(x, 0, z); cam.rotation.y = ry;
    g.add(cam, aoBlob(x, z, 0.75, 0.75));
  }
  for (const [x, shirt] of [[30.8, '#FF7A45'], [37.8, '#8E44AD']]) {
    const ph = figure({
      shirt, kneeling: true,
      armL: V3(-0.14, 1.42, 0.30), armR: V3(0.14, 1.42, 0.30),
    });
    ph.position.set(x, 0, -3.95); ph.name = 'photographer';
    const camBody = box(0.30, 0.20, 0.22, bodyMat, x, 1.55, -3.62, 'photo-camera');
    const flash = glowSprite('#FFFFFF', 0.9, 0);
    flash.position.set(x + 0.12, 1.72, -3.55); flash.name = 'photo-flash';
    flashes.push({ sprite: flash, phase: x });
    g.add(ph, camBody, flash, aoBlob(x, -3.95, 0.45, 0.45));
  }
  g.userData.flashes = flashes;
  return g;
}

function zamboni() {
  const g = new THREE.Group(); g.name = 'zamboni';
  const bodyMat = std('#2E7FD9', 0.35, { metalness: 0.15 });
  g.add(box(2.6, 0.95, 1.5, bodyMat, 0, 0.85, 0, 'zamboni-body'));
  g.add(box(1.15, 0.85, 1.35, std('#BFE3FF', 0.15, { metalness: 0.3 }), -0.55, 1.72, 0, 'zamboni-cab'));
  g.add(box(2.7, 0.16, 1.6, std('#F5F0E6', 0.5), 0, 1.40, 0));
  g.add(box(0.5, 0.55, 1.7, std('#39424F', 0.5), 1.45, 0.38, 0, 'zamboni-blade'));
  const labelTex = canvasTexture(512, 128, (ctx, w, h) => {
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#A51F16'; ctx.font = 'bold 62px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('SƠN MÀI ICE', w / 2, h / 2);
  });
  const label = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.55),
    new THREE.MeshBasicMaterial({ map: labelTex || undefined }));
  label.position.set(0, 0.9, 0.76); g.add(label);
  const wheelMat = std('#1B2432', 0.8);
  for (const [x, z] of [[-0.85, 0.72], [0.85, 0.72], [-0.85, -0.72], [0.85, -0.72]]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.18, 18), wheelMat);
    wheel.rotation.x = Math.PI / 2; wheel.position.set(x, 0.34, z); g.add(wheel);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.20, 12), std('#FFD95E', 0.4));
    hub.rotation.x = Math.PI / 2; hub.position.set(x, 0.34, z); g.add(hub);
  }
  const beacon = glowSprite('#FF8C1A', 0.65, 0.8);
  beacon.position.set(-0.55, 2.3, 0); beacon.name = 'zamboni-beacon';
  g.add(beacon);
  const driver = figure({ shirt: '#FFC94A', seated: true, hat: '#D7263D' });
  driver.position.set(-0.55, 0.85, 0); driver.rotation.y = Math.PI / 2;
  driver.scale.setScalar(0.92); g.add(driver);
  g.position.set(44.6, 0, -3.4);
  g.rotation.y = -0.5;
  g.add(aoBlob(0, 0, 1.7, 1.05, 0.32, 0.02));
  g.userData.beacon = beacon;
  return g;
}

// ---------------------------------------------------------- hall architecture
function hallArchitecture(hallId) {
  const g = new THREE.Group(); g.name = `hall-architecture-${hallId}`;
  if (hallId === 'da-lat') {
    // Tall window frames with pine-hill glass panels behind the stands.
    const glassTex = canvasTexture(256, 384, (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#BFE3F2'); grad.addColorStop(1, '#EDF7EC');
      ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#4E8A66';
      ctx.beginPath(); ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 16) ctx.lineTo(x, h * 0.72 - Math.sin(x * 0.05) * 22);
      ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#24513B';
      for (let i = 0; i < 14; i++) {
        const x = 14 + i * 17, base = h * (0.86 + (i % 3) * 0.04), hh = 70 + (i % 4) * 16;
        ctx.beginPath(); ctx.moveTo(x - 15, base); ctx.lineTo(x + 15, base); ctx.lineTo(x, base - hh);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(0, h * 0.55, w, 14);
    });
    const frameMat = std('#5A3A22', 0.8);
    for (const x of [21, 27, 33, 39, 44]) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 4.6),
        new THREE.MeshBasicMaterial({ map: glassTex || undefined, fog: false }));
      win.position.set(x, 5.6, -8.15); win.name = 'dalat-window';
      g.add(win);
      g.add(box(2.8, 0.16, 0.12, frameMat, x, 7.95, -8.1));
      g.add(box(2.8, 0.16, 0.12, frameMat, x, 3.25, -8.1));
      g.add(box(0.14, 4.8, 0.12, frameMat, x - 1.36, 5.6, -8.1));
      g.add(box(0.14, 4.8, 0.12, frameMat, x + 1.36, 5.6, -8.1));
      g.add(box(0.09, 4.6, 0.1, frameMat, x, 5.6, -8.08));
    }
  } else if (hallId === 'ha-noi') {
    // Gold dragon reliefs spiralling the red pillars + tiled eave row.
    const gold = std('#E8B33C', 0.35, { metalness: 0.45, emissive: '#7A5510', emissiveIntensity: 0.25 });
    for (let x = 16; x <= 44; x += 7) {
      const pts = [];
      for (let i = 0; i <= 40; i++) {
        const t = i / 40, a = t * Math.PI * 5;
        pts.push(V3(x + Math.cos(a) * 0.36, 0.7 + t * 5.6, -7.9 + Math.sin(a) * 0.36));
      }
      const dragon = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 64, 0.055, 8), gold);
      dragon.name = 'gold-dragon-relief';
      g.add(dragon);
      const headBall = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), gold);
      headBall.position.set(x + 0.36, 6.45, -7.9); g.add(headBall);
    }
    const eaveMat = std('#6E4A38', 0.85);
    for (let x = 18; x <= 44; x += 4.4) {
      const eave = box(4.6, 0.14, 1.5, eaveMat, x, 8.35, -7.7, 'tiled-eave');
      eave.rotation.x = 0.38; g.add(eave);
      const ridge = box(4.6, 0.16, 0.3, std('#A51F16', 0.6), x, 8.62, -8.25);
      g.add(ridge);
    }
  } else if (hallId === 'hue') {
    // Extra glowing silk lantern rows + warm light pools on the walkway.
    const cols = ['#FF4B3E', '#FFC94A', '#E84393', '#3EE6C4'];
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i < 22; i++) {
        const x = 19 + i * 1.25;
        const y = 6.9 - row * 1.15 - Math.sin(i * 0.9 + row) * 0.22;
        const c = cols[(i + row) % cols.length];
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10),
          std(c, 0.5, { emissive: c, emissiveIntensity: 1.5 }));
        bulb.scale.y = 1.2; bulb.position.set(x, y, -7.55 + row * 0.5);
        bulb.name = 'silk-lantern';
        const glow = glowSprite(c, 1.25, 0.5);
        glow.position.copy(bulb.position);
        g.add(bulb, glow);
      }
    }
    for (const x of [25, 31, 37, 42]) {
      const pool = aoBlob(x, -3.3, 1.7, 0.75, 0.20, 0.03);
      pool.material = basic('#FFC94A', { transparent: true, opacity: 0.20, depthWrite: false, blending: THREE.AdditiveBlending });
      pool.name = 'warm-light-pool';
      g.add(pool);
    }
  } else { // cuu-long / Hoi An
    // Yellow wall panels + wooden balconies with rails behind the stands.
    const wallMat = std('#E8B33C', 0.8), wood = std('#6E4A2F', 0.85);
    for (let x = 19; x <= 44; x += 5) {
      g.add(box(4.7, 3.4, 0.18, wallMat, x, 5.9, -8.25, 'hoian-yellow-wall'));
      g.add(box(4.7, 0.14, 0.95, wood, x, 4.85, -7.85, 'balcony-floor'));
      for (let bx = -2.2; bx <= 2.2; bx += 0.44) {
        g.add(box(0.06, 0.62, 0.06, wood, x + bx, 5.22, -7.42));
      }
      g.add(box(4.7, 0.09, 0.09, wood, x, 5.55, -7.42, 'balcony-rail'));
      const winGlow = box(1.1, 1.5, 0.06,
        std('#FFD95E', 0.4, { emissive: '#FFB84A', emissiveIntensity: 0.9 }), x, 6.3, -8.13, 'lit-window');
      g.add(winGlow);
    }
  }
  return g;
}

// ------------------------------------------------- confetti, twinkles, motes
function atmosphere() {
  const g = new THREE.Group(); g.name = 'atmosphere';
  // Confetti + li xi (cup celebration; hidden until setArenaCelebration).
  const COUNT = 130; // FIX4 item 3b: half the confetti
  const confetti = instanced(new THREE.PlaneGeometry(0.11, 0.16),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), COUNT, 'confetti-li-xi');
  const cols = ['#D7263D', '#FFC94A', '#1FA88B', '#E84393', '#2E7FD9', '#FF7A45'];
  const col = new THREE.Color();
  const seeds = [];
  for (let i = 0; i < COUNT; i++) {
    confetti.setColorAt(i, col.set(i % 5 === 0 ? '#C81E3A' : cols[i % cols.length]));
    seeds.push({ x: 32.5 + rand() * 7, z: -2.2 + rand() * 3.4, off: rand(), spin: 1 + rand() * 3, drift: rand() * 6.28 });
  }
  if (confetti.instanceColor) confetti.instanceColor.needsUpdate = true;
  confetti.visible = false;
  g.add(confetti);
  // Phone-flash twinkles sprinkled through the crowd.
  const twinkles = [];
  for (let i = 0; i < 26; i++) {
    const s = glowSprite('#FFFFFF', 0.42, 0);
    s.position.set(20 + rand() * 23, 1.6 + rand() * 3.4, -4.2 - rand() * 2.6);
    s.name = 'phone-twinkle';
    twinkles.push({ sprite: s, phase: rand() * 20 });
    g.add(s);
  }
  // Sparse dust motes in the beams, kept faint: zero haze look.
  const MOTES = 320;
  const pos = new Float32Array(MOTES * 3);
  const moteSeeds = [];
  for (let i = 0; i < MOTES; i++) {
    const x = 22 + rand() * 22, y = 0.4 + rand() * 7, z = -3 + rand() * 5.5;
    pos.set([x, y, z], i * 3);
    moteSeeds.push({ x, y, z, phase: rand() * 6.28 });
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const motes = new THREE.Points(moteGeo, new THREE.PointsMaterial({
    color: '#FFF3CF', size: 0.032, transparent: true, opacity: 0.22,
    depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  motes.name = 'dust-motes';
  motes.frustumCulled = false;
  g.add(motes);
  g.userData.atmo = { confetti, seeds, twinkles, motes, moteSeeds };
  return g;
}

// ---------------------------------------------------------------- public API
function buildArenaDetail(hallId, score) {
  const g = new THREE.Group();
  g.name = 'arena-detail';
  const crowd = buildCrowd();
  const led = ledBoards();
  const truss = trussAndSpots(hallId);
  const banners = bannersAndFlags();
  const cams = camerasAndPhotographers();
  const zam = zamboni();
  const atmo = atmosphere();
  g.add(
    buildIceDetailOverlay(), lacquerBorder(), led, crowd,
    hallArchitecture(hallId), truss, banners, jumbotron(score), tetDressing(),
    refereeAndBench(), cams, zam, atmo,
  );
  // Foreground depth cue: low board edge + broom near the camera corner.
  const fg = new THREE.Group(); fg.name = 'foreground-depth';
  fg.add(box(7, 0.34, 0.16, std('#A51F16', 0.5), 40.5, 0.17, 4.55, 'foreground-board'));
  fg.add(box(7, 0.07, 0.20, std('#FFD95E', 0.45), 40.5, 0.37, 4.55));
  const fgBroom = limb(V3(37.6, 0, 4.35), V3(38.15, 1.5, 4.6), 0.032, std('#D7263D', 0.5));
  fgBroom.name = 'foreground-broom';
  fg.add(fgBroom, box(0.42, 0.11, 0.16, std('#39424F', 0.6), 37.58, 0.06, 4.33));
  g.add(fg);
  // Warm/cool rim accents (no shadows; the scene keeps its single shadow light).
  const warm = new THREE.PointLight('#FFB36B', 26, 36, 1.8);
  warm.position.set(38, 5.5, -5.5); warm.name = 'warm-rim';
  const cool = new THREE.PointLight('#8FC7FF', 20, 36, 1.8);
  cool.position.set(26, 5.5, 3.5); cool.name = 'cool-rim';
  // FIX6 PART5 bright fill: raised ambient + hemisphere so every hall
  // (Huế included) stays sunlit/lantern-lit with zero muddy haze.
  const ambient = new THREE.AmbientLight('#FFF4E0', 0.38);
  ambient.name = 'bright-ambient';
  const hemi = new THREE.HemisphereLight('#EAF6FF', '#FFE0B8', 0.5);
  hemi.name = 'bright-hemisphere';
  g.add(warm, cool, ambient, hemi);

  g.userData.propTypes = [...ARENA_PROP_TYPES];
  g.userData.parts = { crowd, led, truss, banners, cams, zam, atmo };
  g.userData.celebrate = false;
  // Sidecar hook: record prop types if the capture pipeline exposes one.
  if (typeof globalThis !== 'undefined') {
    globalThis.__arenaPropTypes = [...ARENA_PROP_TYPES];
    if (typeof globalThis.__recordPropTypes === 'function') {
      try { globalThis.__recordPropTypes([...ARENA_PROP_TYPES]); } catch { /* sidecar optional */ }
    }
  }
  // Cup-shot URLs turn the confetti on; shot/capture URLs freeze the clock.
  const search = (typeof location !== 'undefined' && location.search) || '';
  if (/cup|celebrat/i.test(search)) setArenaCelebration(g, true);
  if (/shot|capture|deterministic|freeze/i.test(search)) {
    updateArenaDetail(g, 1.7);
  } else if (typeof requestAnimationFrame === 'function') {
    const start = performance.now();
    const tick = () => {
      if (g.userData.externalClock) return; // render loop took over
      updateArenaDetail(g, (performance.now() - start) / 1000, null, true);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  return g;
}

function setArenaCelebration(group, on) {
  if (!group) return;
  if (group.userData.arenaDetail) group = group.userData.arenaDetail;
  group.userData.celebrate = !!on;
  const atmo = group.userData.parts && group.userData.parts.atmo;
  if (atmo) atmo.userData.atmo.confetti.visible = !!on;
}

/** Advance bob/scroll/wave/twinkle/confetti. Render loop may call this with
 * its own clock (first external call stops the self-drive rAF). */
function updateArenaDetail(group, t, opts = null, selfDriven = false) {
  const root = group;
  if (group && group.userData.arenaDetail) group = group.userData.arenaDetail;
  if (!group || !group.userData.parts) return;
  if (!selfDriven) group.userData.externalClock = true;
  if (opts && typeof opts.celebrate === 'boolean') setArenaCelebration(group, opts.celebrate);
  const { crowd, led, banners, cams, zam, atmo } = group.userData.parts;
  const reaction = layoutCrowd(crowd, t, opts && opts.crowd ? opts.crowd : null);
  group.userData.crowdReaction = reaction;
  if (root && root !== group) root.userData.crowdReaction = reaction;
  const ledTex = led.userData.ledTexture;
  if (ledTex) ledTex.offset.x = -(t * 0.055) % 1;
  for (const f of banners.userData.flags) {
    f.mesh.rotation.y = Math.sin(t * 2.1 + f.phase) * f.amp;
    f.mesh.rotation.z = Math.sin(t * 1.6 + f.phase) * f.amp * 0.35;
  }
  for (const fl of cams.userData.flashes) {
    const pulse = Math.max(0, Math.sin(t * 1.3 + fl.phase * 2.7));
    fl.sprite.material.opacity = pulse > 0.965 ? 0.95 : 0;
    const sc = 0.7 + pulse * 0.5;
    fl.sprite.scale.set(sc, sc, 1);
  }
  if (zam.userData.beacon) {
    zam.userData.beacon.material.opacity = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(t * 6));
  }
  const a = atmo.userData.atmo;
  // F4: phone flashes pop far more often as excitement rises.
  const flash = reaction ? reaction.flash || 0 : 0;
  for (const tw of a.twinkles) {
    const pulse = Math.sin(t * (2.6 + flash * 3.2) + tw.phase * 3.1);
    const threshold = 0.93 - flash * 0.34;
    tw.sprite.material.opacity = pulse > threshold ? 0.55 + flash * 0.45 : 0.04;
    const sc = 0.42 * (1 + flash * 0.9);
    tw.sprite.scale.set(sc, sc, 1);
  }
  const posAttr = a.motes.geometry.attributes.position;
  a.moteSeeds.forEach((m, i) => {
    posAttr.setXYZ(i,
      m.x + Math.sin(t * 0.35 + m.phase) * 0.35,
      m.y + Math.sin(t * 0.5 + m.phase * 1.7) * 0.28,
      m.z + Math.cos(t * 0.3 + m.phase) * 0.3);
  });
  posAttr.needsUpdate = true;
  if (a.confetti.visible) {
    a.seeds.forEach((sd, i) => {
      const fall = (sd.off + t * 0.085) % 1;
      // FIX4 item 3b: confetti lives in the top third of the cup
      // frame (y 2.0..4.6 m over the house), never raining through
      // the trophy/winners/house hero band.
      const y = 4.6 - fall * 2.6;
      setInst(a.confetti, i,
        sd.x + Math.sin(t * 1.4 + sd.drift) * 0.45, y,
        sd.z + Math.cos(t * 1.1 + sd.drift) * 0.3,
        1, 1, 1, t * sd.spin + sd.drift, t * sd.spin * 0.7, sd.drift);
    });
    a.confetti.instanceMatrix.needsUpdate = true;
  }
}
