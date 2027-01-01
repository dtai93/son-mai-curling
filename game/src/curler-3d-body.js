/** Code-drawn slim curler body: head H = 0.42 x stone diameter, */
import * as THREE from '../vendor/three.module.min.js';

export const TEE_X = 36.02;
export const HOUSE_R = 1.829;
export const HACK_X = 1.22;
export const TEAM_JACKET = { hong: 0xe8112d, bach: 0x00a67e }; // saturated red / jade
export const BRUSH_COLOUR = { 'gold-leaf': 0xf2c14e, bamboo: 0xd2a679, jade: 0x2cc4a4 };
export const GOLD = 0xe7b53c;
export const PANTS = 0x1c1a2a;
export const SKIN = 0xe9b98f;
export const HAIR = 0x141010;
// FIX6 PART5 proportion constants (see figure contract above).
export const STONE_DIAMETER = 0.50;
export const HEAD_D = 0.42 * STONE_DIAMETER; // H = 0.21
export const SHOULDER_W = 0.46; // outer pad to outer pad = 2.19H (<= 2.3H)
export const WAIST_W = 0.31; // = 1.48H (<= 1.9H)
export const SWEEP_PERIOD = 0.36; // seconds per sweeping cycle (spec M2)
export const SWEEP_SWING = 0.35; // broom head side-to-side amplitude, metres

// Shared geometries and materials: figures are created and removed as
const geometryCache = new Map();
export const materialCache = new Map();

export function geometry(key, build) {
  if (!geometryCache.has(key)) geometryCache.set(key, build());
  return geometryCache.get(key);
}

export function material(colour, roughness, emissiveIntensity = 0) {
  const key = colour + '/' + roughness + '/' + emissiveIntensity;
  if (!materialCache.has(key)) {
    materialCache.set(key, new THREE.MeshStandardMaterial({
      color: colour, roughness, metalness: 0.05,
      emissive: colour, emissiveIntensity,
    }));
  }
  return materialCache.get(key);
}

/** Jacket material: saturated team colour with a slight self-glow so
 * the figure reads as an athlete at broadcast / 0.6 scale. */
export function jacketMaterial(team) {
  return material(TEAM_JACKET[team], 0.45, 0.22);
}

/** FIX2 F6: jacket pattern accent (shop cosmetics). The Hong jacket */
export function accentMaterial(team, cosmetics) {
  if (team !== 'hong' || !cosmetics || !cosmetics.jacket
    || cosmetics.jacket.id === 'lacquer-red') return material(GOLD, 0.55);
  const hex = parseInt(String(cosmetics.jacket.accent || '#E7B53C').replace('#', ''), 16);
  return material(Number.isFinite(hex) ? hex : GOLD, 0.45, 0.18);
}

export function mesh(parent, geo, mat, name) {
  const m = new THREE.Mesh(geo, mat);
  m.name = name;
  m.castShadow = true;
  parent.add(m);
  return m;
}

// Capsule whose total span (cylinder + both caps) is `nominal`, built
export function capsule(parent, radius, nominal, mat, name) {
  const geo = geometry('cap/' + radius + '/' + nominal,
    () => new THREE.CapsuleGeometry(radius, Math.max(0.01, nominal - 2 * radius), 3, 10));
  const m = mesh(parent, geo, mat, name);
  m.userData.nominal = nominal;
  return m;
}

export function buildTorso(team, cosmetics) {
  const group = new THREE.Group();
  group.name = 'torso';
  const jacket = jacketMaterial(team);
  const gold = accentMaterial(team, cosmetics);
  // Jacket as a lathe: profile radius is half the width (shoulder
  const profile = [
    [0.17, 0.0], [0.166, 0.05], [WAIST_W / 2, 0.18], [0.164, 0.32],
    [0.19, 0.47], [0.184, 0.52], [0.125, 0.55], [0.001, 0.56],
  ].map((p) => new THREE.Vector2(p[0], p[1]));
  const body = mesh(group, geometry('jacket', () => new THREE.LatheGeometry(profile, 12)), jacket, 'jacket');
  body.scale.set(0.58, 1, 1);
  // Hips under the hem (standing Y 0.86..0.94), pants colour.
  const hips = mesh(group, geometry('hips', () => new THREE.SphereGeometry(0.155, 10, 8)), material(PANTS, 0.8), 'hips');
  hips.position.set(0, -0.02, 0);
  hips.scale.set(0.62, 0.5, 0.95);
  // Gold hem stripe, 0.02 tall.
  const hem = mesh(group, geometry('hem', () => new THREE.CylinderGeometry(0.173, 0.173, 0.02, 12)), gold, 'gold-hem');
  hem.position.y = 0.012;
  hem.scale.set(0.58, 1, 1);
  // Gold collar ring at the neck and the neck itself (Y 1.47..1.53).
  const collar = mesh(group, geometry('collar', () => new THREE.TorusGeometry(0.082, 0.02, 6, 12)), gold, 'gold-collar');
  collar.position.y = 0.545;
  collar.rotation.x = Math.PI / 2;
  collar.scale.set(0.8, 1, 1);
  const neck = mesh(group, geometry('neck', () => new THREE.CylinderGeometry(0.045, 0.045, 0.09, 8)), material(SKIN, 0.55), 'neck');
  neck.position.y = 0.585;
  // Shoulder pads: slim athlete line, outer edge at SHOULDER_W/2 =
  for (const side of [-1, 1]) {
    const pad = mesh(group, geometry('shoulder-pad', () => new THREE.SphereGeometry(0.065, 10, 8)), jacket, 'shoulder-pad');
    pad.position.set(0, 0.475, side * 0.165);
    pad.scale.set(0.85, 0.72, 1.0);
    const stripe = mesh(group, geometry('shoulder-stripe', () => new THREE.TorusGeometry(0.058, 0.010, 6, 14)), gold, 'shoulder-stripe');
    stripe.position.set(0, 0.475, side * 0.16);
    stripe.rotation.y = Math.PI / 2;
    stripe.scale.set(1, 0.78, 1);
  }
  // Gold chest stripe down the front (+X face) so facing reads instantly.
  const chest = mesh(group, geometry('chest-stripe', () => new THREE.BoxGeometry(0.02, 0.4, 0.045)), gold, 'chest-stripe');
  chest.position.set(0.104, 0.28, 0);
  chest.rotation.z = -0.06;
  if (team === 'hong' && cosmetics && cosmetics.jacket
    && cosmetics.jacket.pattern === 'double-band') {
    const band2 = mesh(group, geometry('chest-band2', () => new THREE.BoxGeometry(0.02, 0.05, 0.27)), gold, 'pattern-band');
    band2.position.set(0.1, 0.14, 0);
  } else if (team === 'hong' && cosmetics && cosmetics.jacket
    && cosmetics.jacket.pattern === 'band') {
    const band2 = mesh(group, geometry('chest-band', () => new THREE.BoxGeometry(0.02, 0.07, 0.27)), gold, 'pattern-band');
    band2.position.set(0.1, 0.18, 0);
  }
  // Two gold cloud-swirl decals on the back (-X face of the jacket).
  for (const side of [-1, 1]) {
    const swirl = mesh(group, geometry('swirl-plane', () => new THREE.PlaneGeometry(0.14, 0.14)), (cosmetics && cosmetics.swirlMaterial) || material(GOLD, 0.55), 'back-swirl');
    swirl.position.set(-0.108, 0.36, side * 0.078);
    swirl.rotation.y = -Math.PI / 2;
  }
  return group;
}

export function buildHead() {
  const group = new THREE.Group();
  group.name = 'head';
  mesh(group, geometry('head', () => new THREE.SphereGeometry(HEAD_D / 2, 12, 10)), material(SKIN, 0.55), 'head-sphere');
  // Hair cap: slightly larger sphere shell over the top and back.
  const cap = mesh(group,
    geometry('hair-cap', () => new THREE.SphereGeometry(0.109, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58)),
    material(HAIR, 0.8), 'hair-cap');
  cap.position.set(-0.012, 0.014, 0);
  cap.rotation.z = 0.5; // tip the cap toward the back of the head
  // Bun at the back top and a red band with gold trim.
  const bun = mesh(group, geometry('bun', () => new THREE.SphereGeometry(0.045, 8, 8)), material(HAIR, 0.8), 'hair-bun');
  bun.position.set(-0.088, 0.078, 0);
  const band = mesh(group, geometry('band', () => new THREE.TorusGeometry(0.108, 0.013, 6, 14)), material(0xc4162a, 0.55), 'hair-band');
  band.position.set(-0.008, 0.038, 0);
  band.rotation.x = Math.PI / 2 - 0.42;
  const bandTrim = mesh(group, geometry('band-trim', () => new THREE.TorusGeometry(0.108, 0.005, 5, 14)), material(GOLD, 0.55), 'hair-band-gold');
  bandTrim.position.set(-0.014, 0.052, 0);
  bandTrim.rotation.x = Math.PI / 2 - 0.42;
  return group;
}

export function buildLeg(sideName) {
  const group = new THREE.Group();
  group.name = sideName + 'Leg';
  const pants = material(PANTS, 0.8);
  // Two separate slim pant legs (r 0.054, hip centres +-0.087..0.10
  const thigh = capsule(group, 0.054, 0.4, pants, 'pant-thigh');
  const shin = capsule(group, 0.054, 0.4, pants, 'pant-shin');
  // Shoe 0.26 long x 0.10 wide x 0.07 high, gold sole line; the sole
  const shoe = new THREE.Group();
  shoe.name = 'shoe';
  const upper = mesh(shoe, geometry('shoe', () => new THREE.BoxGeometry(0.26, 0.055, 0.09)), material(0x111111, 0.8), 'shoe-upper');
  upper.position.y = 0.0125;
  const sole = mesh(shoe, geometry('sole', () => new THREE.BoxGeometry(0.26, 0.015, 0.09)), material(GOLD, 0.55), 'shoe-sole');
  sole.position.y = -0.0275;
  group.add(shoe);
  return { group, thigh, shin, shoe, sole };
}

