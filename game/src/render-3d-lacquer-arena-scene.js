import * as THREE from '../vendor/three.module.min.js';
import { SHEET, PALETTE } from './config.js';
import { HOUSE_PIP_RECT, HOUSE_CAM_HALF_HEIGHT_M, HOUSE_CAM_HALF_WIDTH_M, BUTTON, PLAN_ARROW_COLOURS, houseCamPlans, houseCamThrower, setHouseCamPlans, measureStoneCm, measureHouseStones, measureEndLines, nearestTwoStones, measureLabel, houseMeasureSummary, housePipPxPerMetre, projectHousePip, housePipStoneRadiusPx } from './camera/house-cam.js';
import { findLacquerKnots, inlayTilesForState, INLAY_LEGEND } from './lacquer-lanes-remember-every-path.js';
import { goldSeamsForState, generateGoldSeams, GOLD_SEAM_RULE } from './gold-seam-lanes.js';
import { mulberry32 } from './random.js';
import { BURNISHED_MM, ICE_WEAR_BOUNDS, ICE_WEAR_COLS, ICE_WEAR_ROWS } from './ice-wear-end-evolution.js';
import { cosmeticsForState } from './li-xi-shop-cosmetics.js';
import { predictShotTrajectory, bendPathByLanes, broadcastTelemetry, formatTacticalRail, laneCurlDelta, simulateSweepOutcomes } from './physics-sim.js';
import { buildSweptVsUnsweptPaths3D, updateSweptVsUnsweptPaths3D } from './swept-vs-unswept-paths-3d.js';
import { computeSweepDecisionSplit, sweepDecisionLabel } from './sweep-decision-split.js';
import { caliperMeasure, drawHud3D, coveredArea, buildWeightZoneBands3D, updateWeightZoneBands3D, WEIGHT_METER_RECT, SHOT_WHEEL_RECT, WHEEL_CALLS, wheelSegmentAngle, calledShotButtonRects, measureViewActive } from './hud-3d-clean-scoreboard-call-card-hints.js';
import { frostSparklePoints, iceReportFor } from './ice-report-hall-weather.js';
import { crowdReactionFor } from './momentum-crowd-roar.js';
import { contexts, initContext as initRendererContext } from './render/sheet-3d-renderer.js';
import { createOverheadCam } from './camera/overhead-cam.js';
import { createHackCam, applyHackCam } from './camera/hack-cam.js';
import { attachMotionStreak, createBrushFrostTrail } from './render/brush-frost-trail.js';
import { applyTopDownStoneReadability, readableStoneRadius } from './render/stone-top-readability.js';
import { hammerExpectedValue, scoreEnd } from './rules.js';
import * as khoi from './khoi-ai-reads-your-habits.js';
import { endPlanFromPlanner } from './khoi-ai-reads-your-habits.js';
import * as landingForecast from './landing-forecast-monte-carlo.js';
import { khoiReadLine, shotCallPercents } from './ai/khoi-shot-planner.js';

/** Code-drawn slim curler body: head H = 0.42 x stone diameter, */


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

/** Jacket material: saturated team cloth, no self-glow. */
export function jacketMaterial(team) {
  return material(TEAM_JACKET[team], 0.62, 0.02);
}

/** FIX2 F6: jacket pattern accent (shop cosmetics). The Hong jacket */
export function accentMaterial(team, cosmetics) {
  if (team !== 'hong' || !cosmetics || !cosmetics.jacket
    || cosmetics.jacket.id === 'lacquer-red') return material(GOLD, 0.55);
  const hex = parseInt(String(cosmetics.jacket.accent || '#E7B53C').replace('#', ''), 16);
  return material(Number.isFinite(hex) ? hex : GOLD, 0.5, 0.02);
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
    [0.155, 0.0], [0.15, 0.05], [WAIST_W / 2 * 0.92, 0.16], [0.145, 0.30],
    [0.155, 0.40], [0.11, 0.46], [0.001, 0.48],
  ].map((p) => new THREE.Vector2(p[0], p[1]));
  const body = mesh(group, geometry('jacket', () => new THREE.LatheGeometry(profile, 12)), jacket, 'jacket');
  body.scale.set(0.48, 1, 0.86);
  // Hips under the hem (standing Y 0.86..0.94), pants colour.
  const hips = mesh(group, geometry('hips', () => new THREE.SphereGeometry(0.155, 10, 8)), material(PANTS, 0.8), 'hips');
  hips.position.set(0, -0.02, 0);
  hips.scale.set(0.62, 0.5, 0.95);
  // Gold hem stripe, 0.02 tall.
  const hem = mesh(group, geometry('hem', () => new THREE.CylinderGeometry(0.173, 0.173, 0.02, 12)), gold, 'gold-hem');
  hem.position.y = 0.012;
  hem.scale.set(0.48, 1, 0.86);
  // Gold collar ring at the neck and the neck itself (Y 1.47..1.53).
  const collar = mesh(group, geometry('collar', () => new THREE.TorusGeometry(0.07, 0.014, 6, 12)), gold, 'gold-collar');
  collar.position.y = 0.455;
  collar.rotation.x = Math.PI / 2;
  collar.scale.set(0.72, 1, 0.86);
  const neck = mesh(group, geometry('neck', () => new THREE.CylinderGeometry(0.04, 0.044, 0.16, 8)), material(SKIN, 0.55), 'neck');
  neck.position.y = 0.56;
  // Shoulder pads sit inside a narrower line than the old 0.46 m span.
  for (const side of [-1, 1]) {
    const pad = mesh(group, geometry('shoulder-pad', () => new THREE.SphereGeometry(0.048, 10, 8)), jacket, 'shoulder-pad');
    pad.position.set(0, 0.40, side * 0.125);
    pad.scale.set(0.8, 0.7, 0.9);
    const stripe = mesh(group, geometry('shoulder-stripe', () => new THREE.TorusGeometry(0.042, 0.008, 6, 14)), gold, 'shoulder-stripe');
    stripe.position.set(0, 0.40, side * 0.12);
    stripe.rotation.y = Math.PI / 2;
    stripe.scale.set(1, 0.7, 1);
  }
  // Horizontal lacquer-gold sash plus a lotus crest. A vertical bar
  // crossed the shop "band" pattern and read as a medical cross.
  const leaf = material(GOLD, 0.42, 0.05);
  const sash = mesh(group, geometry('chest-sash', () => new THREE.BoxGeometry(0.012, 0.022, 0.18)), leaf, 'chest-sash');
  sash.position.set(0.100, 0.24, 0);
  const crest = mesh(group, geometry('team-crest', () => new THREE.CylinderGeometry(0.036, 0.036, 0.008, 12)), jacket, 'team-crest');
  crest.position.set(0.104, 0.32, 0);
  crest.rotation.z = Math.PI / 2;
  const ring = mesh(group, geometry('crest-ring', () => new THREE.TorusGeometry(0.038, 0.0045, 5, 14)), leaf, 'crest-ring');
  ring.position.set(0.110, 0.32, 0);
  ring.rotation.y = Math.PI / 2;
  const petalGeo = geometry('lotus-petal', () => new THREE.SphereGeometry(0.016, 6, 5));
  for (let i = 0; i < 6; i++) {
    const petal = mesh(group, petalGeo, leaf, 'lotus-petal');
    const a = (i / 6) * Math.PI * 2;
    petal.position.set(0.114, 0.32 + Math.sin(a) * 0.020, Math.cos(a) * 0.020);
    petal.scale.set(0.45, 1.35, 0.7);
  }
  const heart = mesh(group, geometry('lotus-heart', () => new THREE.SphereGeometry(0.008, 8, 6)), material(0xfff3c4, 0.28, 0.12), 'lotus-heart');
  heart.position.set(0.120, 0.32, 0);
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
  // Horizontal forehead band, above the eyes. A tilted band at y 0.04
  // crossed the eye line and read as a blindfold.
  const band = mesh(group, geometry('band', () => new THREE.TorusGeometry(0.100, 0.016, 6, 14)), material(0xc4162a, 0.55), 'hair-band');
  band.position.set(0.016, 0.062, 0);
  band.rotation.x = Math.PI / 2;
  const bandTrim = mesh(group, geometry('band-trim', () => new THREE.TorusGeometry(0.100, 0.006, 5, 14)), material(GOLD, 0.55), 'hair-band-gold');
  bandTrim.position.set(0.018, 0.080, 0);
  bandTrim.rotation.x = Math.PI / 2;
  const eyeMat = material(0x1a120c, 0.35);
  for (const side of [-1, 1]) {
    const eye = mesh(group, geometry('eye', () => new THREE.SphereGeometry(0.022, 8, 6)), eyeMat, 'eye');
    eye.position.set(0.100, 0.012, side * 0.040);
    const catchlight = mesh(group, geometry('eye-light', () => new THREE.SphereGeometry(0.007, 6, 5)), material(0xfff6e8, 0.25), 'eye-light');
    catchlight.position.set(0.118, 0.022, side * 0.032);
  }
  const smile = mesh(group, geometry('smile', () => new THREE.TorusGeometry(0.042, 0.010, 5, 14, Math.PI)), material(0x5a2e28, 0.5), 'smile');
  smile.position.set(0.102, -0.040, 0);
  smile.rotation.set(Math.PI, Math.PI / 2, 0);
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


export { buildArenaDetail, updateArenaDetail, setArenaCelebration, ARENA_PROP_TYPES, buildIceDetailOverlay };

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

/** House Cam tactical overlay: rings, numbered stones, plan arrows
 * with decluttered win-% bubbles and the cm summary pill, drawn over
 * the PiP from the house-cam core measures. */



const TEAM_COLOURS = { hong: PALETTE.cinnabar, bach: PALETTE.jade };
function roundedRectPath(g, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + rr, y);
  g.lineTo(x + w - rr, y);
  g.arcTo(x + w, y, x + w, y + rr, rr);
  g.lineTo(x + w, y + h - rr);
  g.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  g.lineTo(x + rr, y + h);
  g.arcTo(x, y + h, x, y + h - rr, rr);
  g.lineTo(x, y + rr);
  g.arcTo(x, y, x + rr, y, rr);
  g.closePath();
}

/** Largest font size <= size at which the whole string fits maxW (no truncation). */
function fitFont(g, str, size, maxW) {
  let fitted = size;
  g.font = `bold ${fitted}px system-ui, sans-serif`;
  while (fitted > 12 && g.measureText(str).width > maxW) {
    fitted -= 0.5;
    g.font = `bold ${fitted}px system-ui, sans-serif`;
  }
  return fitted;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

/** Sheet-space target of one plan arrow: its real simulated stop point,
 * except a takeout, whose arrow ends on the shot rock it removes (the
 * nearest live stone of the other team), and a freeze with no stop
 * point, which bites the front of that same stone. */
function planArrowTarget(plan, ranked, thrower) {
  const id = plan.id || plan.callId || '';
  const opp = thrower === 'bach' ? 'hong' : 'bach';
  const shotRock = ranked.find((entry) => entry.team === opp) || ranked[0] || null;
  if ((id === 'takeout' || id === 'double') && shotRock) {
    return { x: shotRock.x, y: shotRock.y };
  }
  if (Number.isFinite(plan.stopX) && Number.isFinite(plan.stopY)) {
    return { x: plan.stopX, y: plan.stopY };
  }
  if (id === 'freeze' && shotRock) {
    return { x: shotRock.x - SHEET.stoneR * 1.7, y: shotRock.y };
  }
  return { x: BUTTON.x, y: BUTTON.y };
}




export { HOUSE_PIP_RECT, HOUSE_CAM_HALF_HEIGHT_M, HOUSE_CAM_HALF_WIDTH_M, BUTTON, PLAN_ARROW_COLOURS, setHouseCamPlans, measureStoneCm, measureHouseStones, nearestTwoStones, measureLabel, houseMeasureSummary, housePipPxPerMetre, projectHousePip, housePipStoneRadiusPx };
export { drawHouseCamOverlay };

export const HOUSE_BUBBLE_GAP_PX = 6;

function bubbleBox(cx, cy, w, h) {
  return { x: cx - w / 2, y: cy - h / 2, w, h, cx, cy };
}

/** Distance from a point to a rect (0 when inside). */
function distPointRect(px, py, b) {
  const dx = Math.max(b.x - px, 0, px - (b.x + b.w));
  const dy = Math.max(b.y - py, 0, py - (b.y + b.h));
  return Math.hypot(dx, dy);
}

/** Separation between two rects (0 when they overlap or touch). */
function rectGap(a, b) {
  const dx = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w), 0);
  const dy = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h), 0);
  return Math.hypot(dx, dy);
}

function distPointSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax; const vy = by - ay;
  const len2 = vx * vx + vy * vy;
  const t = len2 ? clamp(((px - ax) * vx + (py - ay) * vy) / len2, 0, 1) : 0;
  return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
}

/** Distance from a segment to a rect (0 when they cross/touch). */
function distSegmentRect(ax, ay, bx, by, b) {
  if (distPointRect(ax, ay, b) === 0 || distPointRect(bx, by, b) === 0) return 0;
  let d = Math.min(distPointRect(ax, ay, b), distPointRect(bx, by, b));
  for (const [cx, cy] of [[b.x, b.y], [b.x + b.w, b.y],
    [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]]) {
    d = Math.min(d, distPointSegment(cx, cy, ax, ay, bx, by));
  }
  // A segment can cross the rect with both ends outside and every
  // corner far from it only by passing through; sample the middle.
  if (distPointRect((ax + bx) / 2, (ay + by) / 2, b) === 0) return 0;
  return d;
}

/** Sampled polyline of one plan arrow, exactly as drawn below. */
function arrowCurvePoints(arrow) {
  const bend = 26 * (arrow.spin >= 0 ? 1 : -1);
  const cx = (arrow.from.x + arrow.tip.x) / 2 + bend;
  const cy = (arrow.from.y + arrow.tip.y) / 2;
  const pts = [];
  for (let i = 0; i <= 24; i += 1) {
    const t = i / 24; const u = 1 - t;
    pts.push({
      x: u * u * arrow.from.x + 2 * u * t * cx + t * t * arrow.tip.x,
      y: u * u * arrow.from.y + 2 * u * t * cy + t * t * arrow.tip.y,
    });
  }
  return pts;
}

/**
 * FIX5 item 6 declutter: place each plan win % bubble at its arrow
 * END, outside the rings, never overlapping another bubble, a stone
 * disc, an arrow stroke, a measure line, the footer/title pill or
 * the frame, with at least HOUSE_BUBBLE_GAP_PX of clear space.
 *
 * Search order per bubble (selected plan first, so the hero plan
 * keeps the prime spot): nudge along the arrow's own line (entry
 * point -> tip, extended past the tip) in 2 px steps until free;
 * then the same ray shifted sideways by growing offsets; then a
 * 4 px grid over the whole PiP ordered by distance to the ray's
 * exit point. The first fully-free candidate wins, so a free spot
 * is always found when one exists on the grid; if the PiP were so
 * crowded that none exists, the least-violating grid spot is used.
 *
 * env: { rect, button, ringRPx, stones:[{x,y,r}], arrows:[{from,
 * tip, spin, selected, win, label, w, h}], lines:[{from,to}],
 * pills:[{x,y,w,h}] }. Returns one box {x,y,w,h,cx,cy,label} (or
 * null for a plan with no win %) per arrow, in arrow order.
 */
export function placeHouseCamBubbles(env) {
  const { rect, button, ringRPx } = env;
  const gap = HOUSE_BUBBLE_GAP_PX;
  const curves = env.arrows.map(arrowCurvePoints);
  const placed = [];
  const boxes = env.arrows.map(() => null);

  // 0 when the box is fully clear; otherwise the summed shortfall
  // in px, used only to rank spots when nothing is fully clear.
  const violation = (box) => {
    let v = 0;
    const short = (need, have) => { if (have < need) v += need - have; };
    short(8, box.x - rect.x);
    short(8, box.y - rect.y);
    short(8, (rect.x + rect.w) - (box.x + box.w));
    short(8, (rect.y + rect.h) - (box.y + box.h));
    // Whole bubble outside the outer ring, plus the gap.
    short(ringRPx + gap, distPointRect(button.x, button.y, box));
    for (const stone of env.stones) {
      if (stone.x < rect.x - stone.r || stone.x > rect.x + rect.w + stone.r
        || stone.y < rect.y - stone.r || stone.y > rect.y + stone.h + stone.r) continue;
      short(stone.r + gap + 1, distPointRect(stone.x, stone.y, box));
    }
    env.arrows.forEach((arrow, ai) => {
      // Gap is measured from the stroke edge, not the centreline:
      // selected arrows paint an 8 px white under-stroke.
      const need = gap + (arrow.selected ? 4 : 2);
      const pts = curves[ai];
      for (let i = 0; i + 1 < pts.length; i += 1) {
        const d = distSegmentRect(pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y, box);
        if (d < need) { v += need - d; break; }
      }
    });
    for (const line of env.lines || []) {
      short(gap + 2, distSegmentRect(line.from.x, line.from.y, line.to.x, line.to.y, box));
    }
    for (const pill of env.pills || []) short(gap + 1, rectGap(box, pill));
    for (const other of placed) short(gap + 2, rectGap(box, other));
    return v;
  };

  const order = env.arrows.map((arrow, i) => i)
    .sort((a, b) => (env.arrows[b].selected ? 1 : 0) - (env.arrows[a].selected ? 1 : 0));
  for (const i of order) {
    const arrow = env.arrows[i];
    if (arrow.win == null) continue;
    // Direction of travel along the arrow: entry -> tip, extended
    // past the tip so the bubble lands beyond the arrow END. The
    // entry points are spread by aim line, so the three extensions
    // fan out to different sides of the house instead of stacking.
    let dx = arrow.tip.x - arrow.from.x;
    let dy = arrow.tip.y - arrow.from.y;
    if (Math.hypot(dx, dy) < 1) { dx = arrow.tip.x - button.x; dy = arrow.tip.y - button.y; }
    if (Math.hypot(dx, dy) < 1) { dx = 0; dy = -1; }
    const len = Math.hypot(dx, dy); dx /= len; dy /= len;

    let best = null;
    const tryAt = (cx, cy) => {
      const box = bubbleBox(cx, cy, arrow.w, arrow.h);
      const v = violation(box);
      if (!best || v < best.v) best = { box, v };
      return v === 0;
    };
    let done = false;
    // 1) Nudge along the arrow line until free.
    for (let t = 14; t <= 440 && !done; t += 2) {
      done = tryAt(arrow.tip.x + dx * t, arrow.tip.y + dy * t);
    }
    // 2) Same ray, shifted sideways by growing offsets.
    for (const off of [10, -10, 18, -18, 26, -26, 36, -36, 48, -48, 64, -64, 84, -84]) {
      if (done) break;
      for (let t = 14; t <= 440 && !done; t += 4) {
        done = tryAt(arrow.tip.x + dx * t - dy * off, arrow.tip.y + dy * t + dx * off);
      }
    }
    // 3) Whole-PiP grid, nearest the ray exit point first.
    if (!done) {
      const idealX = clamp(arrow.tip.x + dx * 150, rect.x + arrow.w / 2 + 8, rect.x + rect.w - arrow.w / 2 - 8);
      const idealY = clamp(arrow.tip.y + dy * 150, rect.y + arrow.h / 2 + 8, rect.y + rect.h - arrow.h / 2 - 8);
      const grid = [];
      for (let cy = rect.y + arrow.h / 2 + 8; cy <= rect.y + rect.h - arrow.h / 2 - 8; cy += 4) {
        for (let cx = rect.x + arrow.w / 2 + 8; cx <= rect.x + rect.w - arrow.w / 2 - 8; cx += 4) {
          grid.push([Math.hypot(cx - idealX, cy - idealY), cx, cy]);
        }
      }
      grid.sort((a, b) => a[0] - b[0]);
      for (const [, cx, cy] of grid) { if (tryAt(cx, cy)) break; }
    }
    best.box.label = arrow.label;
    boxes[i] = best.box;
    placed.push(best.box);
  }
  return boxes;
}

/**
 * Draw the FIX4 tactical House Cam on a 2D canvas context: a clean
 * top-down house (pale ice, blue/white/red rings, tee and centre
 * lines) painted over the WebGL PiP, every live stone as a
 * team-coloured disc with a dark outline, the three counting stones
 * numbered 1/2/3 on the disc, measure lines from the button to the
 * two nearest, the three plan paths as curved arrows (come-around
 * gold, takeout red, freeze jade) ending at their real stop/target
 * with the plan win % in a bubble past the arrow end, outside the
 * rings and clear of everything else (FIX5 item 6; no decorative
 * title text inside the PiP unless a caller passes options.title),
 * and the cm summary pill (shot rock, #2 and #3). Plans come from
 * options.plans or setHouseCamPlans (the HUD hands over the real
 * planOutcomes each frame; the renderer passes only stones).
 * Returns layout data for the sidecar: rect, summary, per-stone
 * measures (nearest two, the cm gate contract) and tactical
 * { stones: ranked discs with numbers, arrows: plan arrows drawn }.
 */
function drawHouseCamOverlay(g, stones, options = {}) {
  const rect = options.rect || HOUSE_PIP_RECT;
  // FIX5 item 6: no decorative text inside the House Cam by default
  // (numbered stones, % bubbles and the footer distances only); a
  // caller may still pass options.title to draw one explicitly.
  const title = options.title == null ? 'HOUSE CAM' : String(options.title);
  const ranked = measureHouseStones(stones);
  const nearest = ranked.slice(0, 2);
  const summary = ranked.length
    ? ranked.slice(0, 3).map(measureLabel).join(' · ')
    : 'NO MEASURE';
  const buttonPx = projectHousePip(BUTTON.x, BUTTON.y, rect);
  const stoneRPx = housePipStoneRadiusPx(rect);
  const scale = housePipPxPerMetre(rect);
  const plans = (Array.isArray(options.plans) && options.plans.length
    ? options.plans : houseCamPlans) || [];
  const thrower = options.thrower || houseCamThrower || 'hong';

  const measures = nearest.map((entry) => {
    const to = projectHousePip(entry.x, entry.y, rect);
    return {
      rank: entry.rank,
      id: entry.id,
      team: entry.team,
      cm: entry.cm,
      inHouse: entry.inHouse,
      label: measureLabel(entry),
      from: { x: buttonPx.x, y: buttonPx.y },
      to: { x: to.x, y: to.y },
    };
  });
  const tacticalStones = ranked.map((entry) => {
    const at = projectHousePip(entry.x, entry.y, rect);
    return {
      rank: entry.rank, id: entry.id, team: entry.team, cm: entry.cm,
      inHouse: entry.inHouse,
      number: entry.rank <= 3 && entry.inHouse ? entry.rank : null,
      x: at.x, y: at.y, r: stoneRPx,
    };
  });
  const arrows = plans.slice(0, 3).map((plan, i) => {
    const id = plan.id || plan.callId || '';
    const target = planArrowTarget(plan, ranked, thrower);
    const tip = projectHousePip(target.x, target.y, rect);
    // Entry at the front (bottom) edge of the tactical view, spread by
    // the plan's real aim line so the three paths stay separate.
    const aimY = Number.isFinite(plan.aimY) ? plan.aimY : (i - 1) * 0.8;
    const from = projectHousePip(BUTTON.x - HOUSE_CAM_HALF_HEIGHT_M + 0.12,
      clamp(aimY * 0.55, -1.6, 1.6), rect);
    const win = plan.win != null ? plan.win
      : plan.winPct != null ? plan.winPct : null;
    return {
      id,
      color: PLAN_ARROW_COLOURS[id] || PALETTE.gold,
      win: win == null ? null : Math.round(win),
      selected: !!plan.selected,
      stopCm: plan.stopCm == null ? null : plan.stopCm,
      from, tip,
      spin: Number.isFinite(plan.spin) ? plan.spin : (i === 0 ? -1 : 1),
    };
  });
  const tactical = { w: rect.w, h: rect.h, stones: tacticalStones, arrows };

  // FIX5 item 6: win % bubble placement (see placeHouseCamBubbles).
  // Widths are measured on the real context when painting; without
  // one (layout-only call) a 15 px bold estimate keeps the sidecar
  // geometry representative. The footer pill (and an explicit title
  // pill, if any) are obstacles, so bubbles never touch them.
  const footerRect = { x: rect.x + 8, y: rect.y + rect.h - 34, w: rect.w - 16, h: 26 };
  const pills = [footerRect];
  if (title) {
    let titleW;
    if (g) { fitFont(g, title, 17, rect.w - 40); titleW = g.measureText(title).width + 24; }
    else titleW = title.length * 11 + 24;
    pills.push({ x: rect.x + 8, y: rect.y + 8, w: titleW, h: 26 });
  }
  const bubbleBoxes = placeHouseCamBubbles({
    rect,
    button: buttonPx,
    ringRPx: SHEET.houseR * scale,
    stones: tacticalStones,
    lines: measures,
    pills,
    arrows: arrows.map((arrow) => {
      const label = arrow.win == null ? '' : `${arrow.win}%`;
      let w = Math.ceil(label.length * 9) + 14;
      if (g && label) {
        g.font = 'bold 15px system-ui, sans-serif';
        w = g.measureText(label).width + 14;
      }
      return { ...arrow, label, w, h: 22 };
    }),
  });
  arrows.forEach((arrow, i) => { arrow.bubble = bubbleBoxes[i]; });

  if (!g) return { rect: { ...rect }, title, summary, button: buttonPx, measures, tactical };

  g.save();
  // Clean top-down ice + rings, clipped to the PiP interior. This
  // covers the WebGL PiP with the readable tactical drawing.
  g.save();
  roundedRectPath(g, rect.x + 3, rect.y + 3, rect.w - 6, rect.h - 6, 10);
  g.clip();
  const iceGrad = g.createLinearGradient
    ? g.createLinearGradient(rect.x, rect.y, rect.x, rect.y + rect.h) : null;
  if (iceGrad && iceGrad.addColorStop) {
    iceGrad.addColorStop(0, '#F7FBFF');
    iceGrad.addColorStop(1, '#DCEBF5');
    g.fillStyle = iceGrad;
  } else {
    g.fillStyle = PALETTE.ice;
  }
  g.fillRect(rect.x, rect.y, rect.w, rect.h);
  // Sheet lines: centre line (vertical, sheet +X is up), tee line and
  // back line (horizontal).
  g.strokeStyle = 'rgba(31,95,191,0.35)';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(buttonPx.x, rect.y);
  g.lineTo(buttonPx.x, rect.y + rect.h);
  g.moveTo(rect.x, buttonPx.y);
  g.lineTo(rect.x + rect.w, buttonPx.y);
  const backY = projectHousePip(SHEET.backX, 0, rect).y;
  g.moveTo(rect.x, backY);
  g.lineTo(rect.x + rect.w, backY);
  g.stroke();
  // House rings, outside in: blue 12-ft, white 8-ft, red 4-ft, button.
  const ring = (radiusM, colour) => {
    g.beginPath();
    g.arc(buttonPx.x, buttonPx.y, radiusM * scale, 0, Math.PI * 2);
    g.fillStyle = colour;
    g.fill();
  };
  ring(SHEET.houseR, PALETTE.houseBlue);
  ring(SHEET.ring8, PALETTE.houseWhite);
  ring(SHEET.ring4, PALETTE.houseRed);
  ring(SHEET.buttonR, PALETTE.houseWhite);
  g.beginPath();
  g.arc(buttonPx.x, buttonPx.y, SHEET.houseR * scale, 0, Math.PI * 2);
  g.lineWidth = 2;
  g.strokeStyle = PALETTE.houseLine;
  g.stroke();

  // Plan arrows under the stones: curved path from the front edge to
  // the real stop/target, curling with the plan's spin, arrowhead at
  // the tip. Selected plan drawn thicker with a white under-stroke.
  for (const arrow of arrows) {
    const bend = 26 * (arrow.spin >= 0 ? 1 : -1);
    const cx = (arrow.from.x + arrow.tip.x) / 2 + bend;
    const cy = (arrow.from.y + arrow.tip.y) / 2;
    const path = () => {
      g.beginPath();
      g.moveTo(arrow.from.x, arrow.from.y);
      g.quadraticCurveTo(cx, cy, arrow.tip.x, arrow.tip.y);
    };
    g.lineCap = 'round';
    if (arrow.selected) {
      path();
      g.strokeStyle = 'rgba(255,255,255,0.9)';
      g.lineWidth = 8;
      g.stroke();
    }
    path();
    g.strokeStyle = arrow.color;
    g.lineWidth = arrow.selected ? 5 : 4;
    g.stroke();
    const ang = Math.atan2(arrow.tip.y - cy, arrow.tip.x - cx);
    g.beginPath();
    g.moveTo(arrow.tip.x, arrow.tip.y);
    g.lineTo(arrow.tip.x - 13 * Math.cos(ang - 0.42), arrow.tip.y - 13 * Math.sin(ang - 0.42));
    g.lineTo(arrow.tip.x - 13 * Math.cos(ang + 0.42), arrow.tip.y - 13 * Math.sin(ang + 0.42));
    g.closePath();
    g.fillStyle = arrow.color;
    g.fill();
    g.lineWidth = 1.5;
    g.strokeStyle = 'rgba(43,27,18,0.65)';
    g.stroke();
  }

  // Measure lines button -> two nearest, under the discs.
  for (const m of measures) {
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(255,255,255,0.85)';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(m.from.x, m.from.y);
    g.lineTo(m.to.x, m.to.y);
    g.stroke();
    g.strokeStyle = TEAM_COLOURS[m.team] || PALETTE.gold;
    g.lineWidth = 2.5;
    g.stroke();
  }

  // Stones: team-coloured discs, dark outline, white inner ring,
  // counting stones numbered 1/2/3 on the disc.
  for (const stone of tacticalStones) {
    if (stone.x < rect.x - stone.r || stone.x > rect.x + rect.w + stone.r
      || stone.y < rect.y - stone.r || stone.y > rect.y + rect.h + stone.r) continue;
    g.beginPath();
    g.arc(stone.x, stone.y, stone.r, 0, Math.PI * 2);
    g.fillStyle = TEAM_COLOURS[stone.team] || PALETTE.stone;
    g.fill();
    g.lineWidth = 2.5;
    g.strokeStyle = '#2B1B12';
    g.stroke();
    g.beginPath();
    g.arc(stone.x, stone.y, stone.r * 0.62, 0, Math.PI * 2);
    g.lineWidth = 2;
    g.strokeStyle = 'rgba(255,248,236,0.9)';
    g.stroke();
    if (stone.number != null) {
      const numPx = Math.max(11, Math.round(stone.r * 1.45));
      g.font = `bold ${numPx}px system-ui, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineWidth = 3;
      g.strokeStyle = '#2B1B12';
      g.strokeText(String(stone.number), stone.x, stone.y + 1);
      g.fillStyle = '#FFFFFF';
      g.fillText(String(stone.number), stone.x, stone.y + 1);
    }
  }
  // Button marker.
  g.beginPath();
  g.arc(buttonPx.x, buttonPx.y, 4, 0, Math.PI * 2);
  g.fillStyle = PALETTE.goldBright;
  g.fill();
  g.lineWidth = 1.5;
  g.strokeStyle = PALETTE.deep;
  g.stroke();
  if (options.measure) {
    const ruled = measureEndLines(stones);
    g.font = '800 14px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (let i = 0; i < ruled.lines.length; i++) {
      const entry = ruled.lines[i];
      const at = projectHousePip(entry.x, entry.y, rect);
      const dx = at.x - buttonPx.x;
      const dy = at.y - buttonPx.y;
      const span = Math.hypot(dx, dy) || 1;
      const lx = at.x + (dx / span) * (stoneRPx + 16);
      const ly = at.y + (dy / span) * (stoneRPx + 14);
      const label = `${entry.cm} cm`;
      g.lineWidth = 3;
      g.strokeStyle = '#FFF8EC';
      g.strokeText(label, lx, ly);
      g.fillStyle = '#3A2410';
      g.fillText(label, lx, ly);
    }
  }
  g.restore();

  // Win % bubbles (FIX5 item 6): placed past each arrow end,
  // outside the rings, clear of bubbles/stones/arrows/footer.
  for (const arrow of arrows) {
    if (arrow.win == null || !arrow.bubble) continue;
    const label = arrow.bubble.label;
    const { x, y, w, h, cx, cy } = arrow.bubble;
    g.font = 'bold 15px system-ui, sans-serif';
    roundedRectPath(g, x, y, w, h, h / 2);
    g.fillStyle = arrow.color;
    g.fill();
    g.lineWidth = 1.5;
    g.strokeStyle = 'rgba(43,27,18,0.7)';
    g.stroke();
    g.fillStyle = arrow.id === 'come' || arrow.id === 'draw' ? '#2B1B12' : '#FFFFFF';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(label, cx, cy + 1);
  }

  // Clean captures keep a small HOUSE CAM label and drop the cm
  // sentence so the pip stays a picture of the rings.
  const quiet = !!options.quiet;
  if (title && quiet) {
    g.font = '600 11px system-ui, sans-serif';
    const label = 'HOUSE CAM';
    const tw = g.measureText(label).width + 12;
    roundedRectPath(g, rect.x + 8, rect.y + 6, tw, 16, 4);
    g.fillStyle = 'rgba(122,23,18,0.9)';
    g.fill();
    g.fillStyle = '#F2D16B';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText(label, rect.x + 14, rect.y + 14);
  }
  if (title && !quiet) {
    fitFont(g, title, 17, rect.w - 40);
    const w = g.measureText(title).width + 24;
    roundedRectPath(g, rect.x + 8, rect.y + 8, w, 26, 13);
    g.fillStyle = 'rgba(122,23,18,0.92)';
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = PALETTE.gold;
    g.stroke();
    g.fillStyle = PALETTE.goldBright;
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText(title, rect.x + 20, rect.y + 22);
  }

  // Cm summary pill along the bottom inside the frame; the whole
  // measure line always fits by shrinking, never by truncating.
  if (!quiet) {
  fitFont(g, summary, 17, rect.w - 36);
  roundedRectPath(g, footerRect.x, footerRect.y, footerRect.w, footerRect.h, 13);
  g.fillStyle = 'rgba(122,23,18,0.92)';
  g.fill();
  g.lineWidth = 2;
  g.strokeStyle = PALETTE.gold;
  g.stroke();
  g.fillStyle = '#FFFFFF';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(summary, rect.x + rect.w / 2, rect.y + rect.h - 20);
  }

  // Rounded lacquer frame (4px) with gold border (2px), kept inside rect.
  roundedRectPath(g, rect.x + 2, rect.y + 2, rect.w - 4, rect.h - 4, 12);
  g.lineWidth = 4;
  g.strokeStyle = PALETTE.deep;
  g.stroke();
  roundedRectPath(g, rect.x + 5, rect.y + 5, rect.w - 10, rect.h - 10, 10);
  g.lineWidth = 2;
  g.strokeStyle = PALETTE.gold;
  g.stroke();

  g.restore();
  return { rect: { ...rect }, title, summary, button: buttonPx, measures, tactical };
}

/** Broadcast cameras: cover, aim, replay, cup, house-top orthographic and live-follow rigs over the lacquer arena, plus world-to-screen projection for layout sidecars. */





export { cameraRigFor, nextCameraId, coverCameraRig, projectToScreen };

export const FRAME_W = 1280;
export const FRAME_H = 800;

/** House Cam PiP rectangle, re-exported so the integrator wires viewport and overlay from one place. */


/**
 * Live-play camera cycle for the C key (spec M3):
 * broadcast -> aim -> house top -> replay -> broadcast ...
 */
export const CAMERA_CYCLE_ORDER = Object.freeze(['overhead', 'broadcast', 'aim', 'hack', 'house', 'replay']);

/** Live-follow target clamp and per-frame lerp factor (spec section 5). */
export const LIVE_FOLLOW = Object.freeze({ minTargetX: 12, maxTargetX: 34, lerp: 0.04, stoneLeadX: 2 });

/** Aim-screenshot thrower picture-in-picture (3D FIX1 B): hack delivery pose. */
export const THROWER_PIP_RECT = Object.freeze({ x: 12, y: 64, w: 260, h: 170 });

/**
 * Rig definitions, metres, Y up (3D FIX2 A: four DIFFERENT shot cameras,
 * recorded by name in the layout so gates can fail on a shared rig).
 * - broadcast (cover, Da Lat): high south-east broadcast rig (3D FIX3
 *   item 1, round2 reframe). The round1 low rig put the house and
 *   skip under the House Cam PiP and only delivered 51.1% ice after
 *   UI exclusion. From south-east of the house looking north-west
 *   down the sheet the house sits left/down of the PiP (bbox about
 *   x 484..947, y 238..617), the skip stands fully visible below the
 *   PiP, both sweepers are in frame at the left, the stands/LED band
 *   is ~21% of frame (layout.standsFraction <= 0.22) and the main
 *   ice is ~60% after UI exclusion (layout.iceFraction >= 0.55),
 *   house diameter ~462 px (>= 360). Bottom UI sits mostly over the
 *   near carpet, not the ice, which is what buys the ice margin.
 *   Round3: target raised 0.5 -> 0.68 (slight tilt up) and the crowd
 *   front row moved to just behind the far boards (arena-detail), so
 *   front-row faces read in the top strip right of the banner tag;
 *   camera-only searches showed faces + ice >= 56% + stands <= 22%
 *   are jointly impossible with the crowd at z -3.95 (frontier:
 *   stands ~29% at ice 56%), hence the front-row move, not more tilt.
 * - aim (Ha Noi): NEW low behind-the-thrower rig behind the hack looking
 *   down the sheet; delivery thrower >=220px long in the foreground,
 *   hand on the hack stone, house + forecast cone at the far end.
 *   Round3: pulled back/up a touch (-3.8,2.2,1.8 -> -4.4,2.35,1.95,
 *   target y -1.0) so the whole delivery bbox (incl. broom shaft and
 *   trailing toe AABB corners) sits inside 1280x800; it previously
 *   ran to y 875 even though the visible figure was in frame.
 *   Live aiming keeps the interactive hack rig as `aim-live`.
 * - replay (Hue night): high near-top-down on the house, tilted
 *   ~24 degrees from vertical, before/after ghosts readable.
 * - cup (Hoi An): FIX4 item 3b tight hero shot from south-southwest,
 *   elevated enough to read the final house beside the podium:
 *   trophy on its podium west of the house, four red winners in an
 *   arc north/east of the house, house ~440 px wide, winners
 *   ~190 px tall (arms up), all between the map and shop panels.
 * - broadcast cover pitch (FIX4 item 5c): pos y 8.5 -> 8.92 and
 *   z 6.0 -> 6.10 raises the pitch to ~55.5 degrees down (spec
 *   55-60) so stone caps read from above; z stays >= 6.0, inside
 *   the near-stands volume as before (z 5.72 put the camera in
 *   front of its fascia wall, which filled the frame top).
 *   House stays ~445 px wide (>= 360), people keep their size.
 * House is the orthographic top-down PiP camera; see
 * house-cam-measures-cm-distances.js for its half-width.
 */
export const CAMERA_RIGS = Object.freeze({
  broadcast: Object.freeze({ type: 'perspective', label: 'broadcast-dalat', pos: [36.45, 9.2, 6.4], target: [35.3, 0.35, 0.35], fov: 33.5 }), // FIX7 PART4 stands<=22% + ice>=52% with lowered slim crowd, pine mural/chalet beside it
  aim: Object.freeze({ type: 'perspective', label: 'behind-thrower-hanoi', pos: [-4.4, 2.35, 1.95], target: [12, -1.0, -0.2], fov: 45 }),
  'aim-live': Object.freeze({ type: 'perspective', pos: [-8.0, 4.0, 6.0], target: [14.0, 0.0, -1.0], fov: 44 }),
  thrower: Object.freeze({ type: 'perspective', pos: [2.7, 1.7, 2.3], target: [0.45, 0.35, 0], fov: 38 }),
  replay: Object.freeze({ type: 'perspective', label: 'house-topdown-hue', pos: [32.9, 9.2, 6.4], target: [35.7, 0.1, -0.75], fov: 38 }), // FIX7 PART4 lower/north: citadel gate upper background, less red foreground
  cup: Object.freeze({ type: 'perspective', label: 'podium-hero-hoian', pos: [31.4, 5.0, 8.4], target: [36.0, 0.65, -0.25], fov: 41.5 }), // FIX7 PART4 wider hero: trophy+winners+whole house, no cover
  house: Object.freeze({
    type: 'orthographic',
    pos: [SHEET.teeX, 12, 0.001],
    target: [SHEET.teeX, 0, 0],
    // Screen up is sheet +X (throw direction up in the PiP). The spec table
    // writes up (-1,0,0) for this, but that points +X down the PiP; the
    // stated intent ("+X points up") needs up (+1,0,0).
    up: [1, 0, 0],
    halfWidth: HOUSE_CAM_HALF_WIDTH_M,
    halfHeight: HOUSE_CAM_HALF_HEIGHT_M,
  }),
});

/** Broadcast pos-minus-target offset; live follow keeps this exact offset. */
export const BROADCAST_OFFSET = Object.freeze([
  CAMERA_RIGS.broadcast.pos[0] - CAMERA_RIGS.broadcast.target[0],
  CAMERA_RIGS.broadcast.pos[1] - CAMERA_RIGS.broadcast.target[1],
  CAMERA_RIGS.broadcast.pos[2] - CAMERA_RIGS.broadcast.target[2],
]);

/** Shot name / alias -> rig id. Unknown names fall back to broadcast. */
const RIG_ALIASES = {
  cover: 'broadcast',
  broadcast: 'broadcast',
  aim: 'aim',
  'aim-shot': 'aim',
  'aim-live': 'aim-live',
  thrower: 'thrower',
  replay: 'replay',
  cup: 'cup',
  house: 'house',
  'house-top': 'house',
  'house-ortho': 'house',
  pip: 'house',
  'live-follow': 'live-follow',
  follow: 'live-follow',
  live: 'live-follow',
  overhead: 'overhead',
  'overhead-cam': 'overhead',
  hack: 'hack',
  'hack-cam': 'hack',
};

export function resolveCameraId(name) {
  return RIG_ALIASES[String(name || '').toLowerCase()] || 'broadcast';
}

/** Next rig id in the C-key cycle; non-cycle rigs (cup, live-follow) restart at broadcast. */
function nextCameraId(current) {
  const id = resolveCameraId(current);
  const i = CAMERA_CYCLE_ORDER.indexOf(id);
  return CAMERA_CYCLE_ORDER[(i + 1) % CAMERA_CYCLE_ORDER.length];
}

function perspectiveRig(id, existingCamera, aspect = FRAME_W / FRAME_H) {
  const def = CAMERA_RIGS[id];
  const camera = existingCamera && existingCamera.isPerspectiveCamera
    ? existingCamera
    : new THREE.PerspectiveCamera(def.fov, aspect, 0.1, 200);
  camera.fov = def.fov;
  camera.aspect = aspect;
  camera.near = 0.1;
  camera.far = 200;
  camera.up.set(0, 1, 0);
  camera.position.set(def.pos[0], def.pos[1], def.pos[2]);
  camera.lookAt(def.target[0], def.target[1], def.target[2]);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  return {
    id, name: def.label || id, type: def.type, camera,
    pos: def.pos.slice(), target: def.target.slice(), fov: def.fov,
  };
}

/** M1 cover camera: elevated broadcast view, house right of centre (tuned values, see CAMERA_RIGS). */
function coverCameraRig(existingCamera) {
  return perspectiveRig('broadcast', existingCamera);
}

/** Broadcast rig; same camera as the cover rig, named for live play. */
export function broadcastCameraRig(existingCamera) {
  return perspectiveRig('broadcast', existingCamera);
}

/** Aim-screenshot camera: low behind the thrower, down the sheet to the house. */
export function aimCameraRig(existingCamera) {
  return perspectiveRig('aim', existingCamera);
}

/** Live-aiming camera behind the hack (interactive mouse aim, thrower visible). */
export function aimLiveCameraRig(existingCamera) {
  return perspectiveRig('aim-live', existingCamera);
}

/**
 * Thrower PiP camera for the aim screenshot: hack delivery pose framed for
 * THROWER_PIP_RECT (260x170 at x 12, y 64). Render with that viewport/scissor
 * (WebGL y from bottom: FRAME_H - rect.y - rect.h); rig.pipRect carries it.
 */
export function throwerCameraRig(existingCamera) {
  const rig = perspectiveRig('thrower', existingCamera, THROWER_PIP_RECT.w / THROWER_PIP_RECT.h);
  rig.pipRect = { ...THROWER_PIP_RECT };
  return rig;
}

/** Replay camera: high near-top-down on the house (~24deg from vertical). */
export function replayCameraRig(existingCamera) {
  return perspectiveRig('replay', existingCamera);
}

/** Cup camera: low hero angle on the foreground trophy podium. */
export function cupCameraRig(existingCamera) {
  return perspectiveRig('cup', existingCamera);
}

/**
 * House Cam orthographic camera straight down above the button, sheet +X up
 * in the PiP. Render it into HOUSE_PIP_RECT (note: WebGL viewport y is from
 * the bottom, so viewport y = FRAME_H - rect.y - rect.h) and draw
 * drawHouseCamOverlay from house-cam-measures-cm-distances.js on the HUD.
 */
export function houseOrthoCameraRig(existingCamera) {
  const def = CAMERA_RIGS.house;
  const camera = existingCamera && existingCamera.isOrthographicCamera
    ? existingCamera
    : new THREE.OrthographicCamera(-def.halfWidth, def.halfWidth, def.halfHeight, -def.halfHeight, 0.1, 40);
  camera.left = -def.halfWidth;
  camera.right = def.halfWidth;
  camera.top = def.halfHeight;
  camera.bottom = -def.halfHeight;
  camera.near = 0.1;
  camera.far = 40;
  camera.up.set(def.up[0], def.up[1], def.up[2]);
  camera.position.set(def.pos[0], def.pos[1], def.pos[2]);
  camera.lookAt(def.target[0], def.target[1], def.target[2]);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  return {
    id: 'house', name: 'house', type: def.type, camera,
    pos: def.pos.slice(), target: def.target.slice(), fov: null,
    up: def.up.slice(), halfWidth: def.halfWidth, halfHeight: def.halfHeight,
    pipRect: { ...HOUSE_PIP_RECT },
  };
}

/** Alias matching the C-key cycle name for the house-top rig. */
export function houseCameraRig(existingCamera) {
  return houseOrthoCameraRig(existingCamera);
}

function stoneXOf(stone) {
  if (Number.isFinite(stone)) return stone;
  if (stone && Number.isFinite(stone.x)) return stone.x;
  return null;
}

function clampFollowX(x) {
  return Math.max(LIVE_FOLLOW.minTargetX, Math.min(LIVE_FOLLOW.maxTargetX, x));
}

/**
 * One live-follow step (3D FIX1 B): the camera keeps the broadcast rig's
 * exact offset from its target while the target X lerps (0.04/frame) toward
 * stone X + lead, clamped to [12, 34] so the house stays in frame at the end
 * of the delivery (house clear of the PiP at the clamp, FIX3 round2 rig).
 * Pass the previous
 * rig (or its target X) to continue the lerp. Mouse picking raycasts through
 * rig.camera, which is re-aimed every update, so picking follows the pan.
 */
export function liveFollowCameraRig(stone, previous) {
  const prevTargetX = previous && Array.isArray(previous.target)
    ? previous.target[0]
    : (Number.isFinite(previous) ? previous : CAMERA_RIGS.broadcast.target[0]);
  const rig = perspectiveRig('broadcast', previous && previous.camera);
  rig.id = 'live-follow';
  rig.name = 'live-follow';
  rig.target = [prevTargetX, CAMERA_RIGS.broadcast.target[1], CAMERA_RIGS.broadcast.target[2]];
  rig.pos = [
    rig.target[0] + BROADCAST_OFFSET[0],
    rig.target[1] + BROADCAST_OFFSET[1],
    rig.target[2] + BROADCAST_OFFSET[2],
  ];
  rig.update = (nextStone) => updateLiveFollowRig(rig, nextStone);
  return updateLiveFollowRig(rig, stone);
}

/** Advance a live-follow rig one frame toward the stone; no stone holds the target. */
export function updateLiveFollowRig(rig, stone) {
  const x = stoneXOf(stone);
  if (x != null) {
    rig.target[0] += (clampFollowX(x + LIVE_FOLLOW.stoneLeadX) - rig.target[0]) * LIVE_FOLLOW.lerp;
  }
  rig.pos = [
    rig.target[0] + BROADCAST_OFFSET[0],
    rig.target[1] + BROADCAST_OFFSET[1],
    rig.target[2] + BROADCAST_OFFSET[2],
  ];
  rig.camera.position.set(rig.pos[0], rig.pos[1], rig.pos[2]);
  rig.camera.lookAt(rig.target[0], rig.target[1], rig.target[2]);
  rig.camera.updateMatrixWorld(true);
  return rig;
}

/**
 * Rig by name for shots and live play: 'cover'/'broadcast', 'aim' (screenshot
 * house rig; 'aim-live' for interactive aiming), 'thrower' (aim PiP),
 * 'replay', 'cup', 'house' (aliases 'house-top', 'house-ortho', 'pip') and
 * 'live-follow' (options: { stone, previous }). An existing camera of the
 * matching type is reused when passed as options.camera.
 */
function hackCameraRig(existingCamera) {
  const camera = existingCamera && existingCamera.isPerspectiveCamera
    ? existingCamera
    : new THREE.PerspectiveCamera(46, FRAME_W / FRAME_H, 0.1, 200);
  applyHackCam(camera, null, SHEET, { aspect: FRAME_W / FRAME_H, fov: 46 });
  return {
    id: 'hack',
    name: 'hack-cam',
    type: 'perspective',
    camera,
    pos: [camera.position.x, camera.position.y, camera.position.z],
    target: [SHEET.teeX - 2, 0.45, 0],
    fov: camera.fov,
  };
}

function cameraRigFor(name, options = {}) {
  const id = resolveCameraId(name);
  if (id === 'live-follow') return liveFollowCameraRig(options.stone, options.previous);
  if (id === 'house') return houseOrthoCameraRig(options.camera);
  if (id === 'thrower') return throwerCameraRig(options.camera);
  if (id === 'hack') return hackCameraRig(options.camera);
  // The overhead rig is built by createOverheadCam. Callers that ask
  // for it by name get the broadcast rig only as a last resort; the
  // renderer substitutes the overhead camera before this runs.
  if (id === 'overhead') return perspectiveRig('broadcast', options.camera);
  return perspectiveRig(id, options.camera);
}

/**
 * Project a world point (metres, Y up) to frame pixels. Without a rect this
 * is the full 1280x800 frame (unchanged M1 behaviour); pass HOUSE_PIP_RECT
 * with the house camera to get PiP pixels.
 */
function projectToScreen(camera, x, y, z, rect) {
  camera.updateMatrixWorld(true);
  const view = new THREE.Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse);
  const behind = view.z > 0;
  const ndc = new THREE.Vector3(x, y, z).project(camera);
  const r = rect || { x: 0, y: 0, w: FRAME_W, h: FRAME_H };
  return {
    x: r.x + (ndc.x * 0.5 + 0.5) * r.w,
    y: r.y + (0.5 - ndc.y * 0.5) * r.h,
    behind,
  };
}

/** Gold-Jade Knot + lacquer inlay. Crisp poured bands on the ice (opacity about 0.92, bright core stripe), stones drawn above them. Knot = emerald-gold braid where lanes cross; tiles = xà cừ pearl / vỏ trứng eggshell from real state. */






export { INLAY_LEGEND, buildLacquerLanes3D, updateLacquerLanes3D, knotWorldPositions, laneOpacityFor, disposeLacquerLanes3D, LANE_WIDTH_M, LANE_Y, KNOT_DISC_R_M, KNOT_GLOW_R_M };

// Spec M3 dimensions (metres). Sheet (x, y) maps to world (x, Y, y): Z = sheet y.
const LANE_WIDTH_M = 0.55;
const LANE_Y = 0.003;
const KNOT_DISC_R_M = 0.42;
const KNOT_GLOW_R_M = 0.55;
// Under-ice layer: below house discs (y 0.002-0.005) and lanes, above
// the ice plane, so rings/stones render crisp over the translucent art.
const KNOT_GLOW_Y = 0.0014;
const KNOT_DISC_Y = 0.0016;
const INLAY_Y = 0.0012;
const FILIGREE = '#E8B931'; // delicate gold linework, never a brown rim
const INLAY_STYLE = {
  pearl: { color: '#F0F7FF', emissive: '#D8ECFF', opacity: 0.42, seed: 0x9ea1 },
  eggshell: { color: '#FFF3D6', emissive: '#F5D98A', opacity: 0.46, seed: 0xe665 },
};

// Hong lays the gold-leaf lane, Bach the jade lane (lacquer-lanes.js teams).
const LANE_STYLE = {
  hong: { color: '#E8B423', emissive: '#FFE28A', emissiveIntensity: 0.55, core: '#FFF6D0', seed: 0x90d1 },
  bach: { color: '#14967C', emissive: '#7DFFD8', emissiveIntensity: 0.5, core: '#D8FFF4', seed: 0x9ade },
};
const DEFAULT_STYLE = LANE_STYLE.hong;

/**
 * Knot positions for a lane list (or a state with .lanes), braided by
 * findLacquerKnots from lacquer-lanes.js. Falls back to state.knots only
 * when the lanes braid no knot (screenshot staging); live main.js recomputes
 * state.knots from the lanes, so the fallback cannot resurrect a wiped knot.
 * Each entry: { sheet: {x, y}, world: {x, y, z}, x, z, boost } where the flat
 * x/z pair feeds projectToScreen(camera, knot.x, 0.01, knot.z) directly.
 */
function knotWorldPositions(stateOrLanes) {
  const lanes = lanesOf(stateOrLanes);
  let knots = findLacquerKnots(lanes);
  if (!knots.length && stateOrLanes && !Array.isArray(stateOrLanes)
    && Array.isArray(stateOrLanes.knots)) {
    knots = stateOrLanes.knots.filter(
      (k) => k && Number.isFinite(k.x) && Number.isFinite(k.y),
    );
  }
  return knots.map((k) => ({
    sheet: { x: k.x, y: k.y },
    world: { x: k.x, y: KNOT_DISC_Y, z: k.y },
    x: k.x,
    z: k.y,
    boost: typeof k.boost === 'number' ? k.boost : 0.22,
  }));
}

/** Crisp inlay, not a haze. Fresh lanes sit near 0.96; age only dulls them to 0.88. */
function laneOpacityFor(lane) {
  const strength = clamp01(strengthOf(lane));
  const age = Math.max(0, (lane && lane.age) || 0);
  const opacity = 0.96 - 0.08 * (1 - strength) - Math.min(0.06, age * 0.012);
  return Math.max(0.88, Math.min(0.96, opacity));
}

/**
 * Build the lanes + knots group from game state (state.lanes) or a bare lane
 * array [{ ownerId, team: 'hong'|'bach', points: [{x, y}], age, strength }].
 * Add the returned group to the scene once, then call updateLacquerLanes3D
 * per frame. group.userData.knots / .lanes carry the layout facts.
 * timeSec drives the knot pulse; pass a fixed value for frozen shots.
 */
function buildLacquerLanes3D(stateOrLanes, timeSec = 0.6) {
  const group = new THREE.Group();
  group.name = 'lacquer-memory-lanes-and-gold-jade-knot';
  rebuild(group, stateOrLanes);
  pulse(group, timeSec);
  return group;
}

/**
 * Per-frame sync. Rebuilds ribbon/knot meshes only when the lane signature
 * (team, age, strength, points) changes; otherwise just advances the knot
 * emissive pulse. Deterministic: phase derives solely from timeSec, so a
 * shot passing a constant timeSec freezes the glow. Returns the group.
 */
function updateLacquerLanes3D(group, stateOrLanes, timeSec = 0.6) {
  if (!group) return buildLacquerLanes3D(stateOrLanes, timeSec);
  if (group.userData.signature !== signatureOf(stateOrLanes)) {
    rebuild(group, stateOrLanes);
  }
  pulse(group, timeSec);
  return group;
}

/** Free geometries and cloned materials (shared canvas textures are kept). */
function disposeLacquerLanes3D(group) {
  if (!group) return;
  clearChildren(group);
  group.userData.signature = null;
  group.userData.knots = [];
  group.userData.lanes = [];
  group.userData.pulse = [];
  group.userData.inlays = [];
}

/** Inlay tiles from state: preset inlayTiles/inlays win, else derive
 * from seed/end/wear exactly as physics does (inlayTilesForState).
 * A bare lane array or a staged {lanes,knots} object without tiles,
 * seed or end yields no patches rather than invented ones: callers
 * staging lanes must pass inlayTiles through (see report hook). */
function inlayTilesOf(stateOrLanes) {
  if (!stateOrLanes || Array.isArray(stateOrLanes)) return [];
  const preset = Array.isArray(stateOrLanes.inlayTiles) ? stateOrLanes.inlayTiles
    : Array.isArray(stateOrLanes.inlays) ? stateOrLanes.inlays : null;
  const tiles = preset || inlayTilesForState(stateOrLanes);
  return (tiles || []).filter((t) => t && Number.isFinite(t.x) && Number.isFinite(t.y)
    && t.rx > 0 && t.ry > 0 && INLAY_STYLE[t.kind]);
}

// ------------------------------------------------------------------ build

function rebuild(group, stateOrLanes) {
  clearChildren(group);
  const lanes = lanesOf(stateOrLanes)
    .filter((lane) => lane && Array.isArray(lane.points) && lane.points.length >= 2);
  const knots = knotWorldPositions(stateOrLanes);
  const pulseRefs = [];

  lanes.forEach((lane, index) => {
    const style = LANE_STYLE[lane.team] || DEFAULT_STYLE;
    const opacity = laneOpacityFor(lane);
    const material = new THREE.MeshStandardMaterial({
      color: style.color,
      emissive: style.emissive,
      emissiveIntensity: style.emissiveIntensity,
      roughness: 0.28,
      metalness: 0.25,
      transparent: true,
      opacity,
      depthWrite: false,
      // Lanes sit at spec Y 0.003, level with the 8-ft house disc; pull the
      // depth forward so the inlay still reads over the house rings.
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      side: THREE.DoubleSide,
    });
    const tex = fleckTexture(lane.team);
    if (tex) {
      material.map = tex;
      material.emissiveMap = tex;
    }
    const ribbon = new THREE.Mesh(ribbonGeometry(lane.points, LANE_WIDTH_M), material);
    ribbon.name = `lane-${lane.team || 'hong'}-${lane.ownerId ?? index}`;
    ribbon.position.y = LANE_Y;
    ribbon.renderOrder = lane.team === 'bach' ? 3 : 2;
    ribbon.receiveShadow = true;
    ribbon.userData = {
      kind: 'lacquer-lane',
      team: lane.team,
      ownerId: lane.ownerId,
      age: lane.age || 0,
      strength: strengthOf(lane),
      opacity,
      widthM: LANE_WIDTH_M,
    };
    group.add(ribbon);
    // Bright core so the band reads as poured lacquer, not a tinted haze.
    // renderOrder 4 stays under the stone tops (6+).
    const core = new THREE.Mesh(
      ribbonGeometry(lane.points, 0.1),
      new THREE.MeshBasicMaterial({
        color: style.core || '#FFF6D0',
        transparent: true,
        opacity: 1,
        depthWrite: false,
        toneMapped: false,
        side: THREE.DoubleSide,
      }),
    );
    core.name = `${ribbon.name}-core`;
    core.position.y = LANE_Y + 0.001;
    core.renderOrder = 4;
    group.add(core);
    // Rounded end caps so a lane reads as poured lacquer, not a cut strip.
    for (const end of [lane.points[0], lane.points[lane.points.length - 1]]) {
      const cap = new THREE.Mesh(
        new THREE.CircleGeometry(LANE_WIDTH_M / 2, 24),
        material,
      );
      cap.rotation.x = -Math.PI / 2;
      cap.position.set(end.x, LANE_Y, end.y);
      cap.renderOrder = ribbon.renderOrder;
      cap.name = `${ribbon.name}-cap`;
      group.add(cap);
    }
  });

  // Inlay tiles under the ice, sized/rotated exactly as the physics
  // tiles: translucent pearl/eggshell mosaic, hairline gold filigree
  // edge, soft alpha fade. Legend is HUD-side: INLAY_LEGEND.
  const inlayTiles = inlayTilesOf(stateOrLanes);
  inlayTiles.forEach((tile, index) => {
    const style = INLAY_STYLE[tile.kind];
    const material = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      emissive: '#FFFFFF',
      emissiveIntensity: 0.04,
      roughness: tile.kind === 'pearl' ? 0.12 : 0.45,
      metalness: tile.kind === 'pearl' ? 0.25 : 0.05,
      transparent: true,
      opacity: style.opacity, // 0.42 pearl / 0.46 eggshell, under-ice
      depthWrite: false, // Y (0.0012) keeps it under house discs
      side: THREE.DoubleSide,
    });
    const tex = inlayTexture(tile.kind);
    if (tex) {
      material.map = tex;
      material.emissiveMap = tex;
    } else {
      material.color.set(style.color);
      material.emissive.set(style.emissive);
    }
    const patch = new THREE.Mesh(new THREE.CircleGeometry(1, 40), material);
    patch.name = `inlay-${tile.kind}-${tile.id || index}`;
    patch.rotation.set(-Math.PI / 2, 0, -(tile.angle || 0));
    patch.scale.set(tile.rx, tile.ry, 1);
    patch.position.set(tile.x, INLAY_Y, tile.y);
    patch.renderOrder = 1;
    patch.receiveShadow = true;
    patch.userData = {
      kind: 'lacquer-inlay', inlayKind: tile.kind, id: tile.id,
      x: tile.x, y: tile.y, rx: tile.rx, ry: tile.ry, angle: tile.angle || 0,
      opacity: style.opacity, filigree: FILIGREE,
    };
    group.add(patch);
    // Hairline gold filigree only (3.5% of radius): no brown border.
    const rim = new THREE.Mesh(
      new THREE.RingGeometry(0.965, 1, 64),
      new THREE.MeshBasicMaterial({
        color: FILIGREE, transparent: true, opacity: 0.22,
        depthWrite: false, side: THREE.DoubleSide,
      }),
    );
    rim.name = `${patch.name}-filigree`;
    rim.rotation.copy(patch.rotation);
    rim.scale.copy(patch.scale);
    rim.position.set(tile.x, INLAY_Y + 0.0002, tile.y);
    rim.renderOrder = 1;
    group.add(rim);
  });

  knots.forEach((knot, index) => {
    const knotGroup = new THREE.Group();
    knotGroup.name = `gold-jade-knot-${index}`;
    knotGroup.position.set(knot.world.x, 0, knot.world.z);
    knotGroup.userData = {
      kind: 'gold-jade-knot',
      sheet: knot.sheet,
      world: knot.world,
      boost: knot.boost,
      discRM: KNOT_DISC_R_M,
      glowRM: KNOT_GLOW_R_M,
    };

    const glowMaterial = new THREE.MeshBasicMaterial({
      color: '#F2C14E',
      transparent: true,
      opacity: 0.06,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const glowTex = glowTexture_jade_knot_3d_inlay();
    if (glowTex) glowMaterial.map = glowTex;
    const glow = new THREE.Mesh(new THREE.CircleGeometry(KNOT_GLOW_R_M, 48), glowMaterial);
    glow.name = `gold-jade-knot-glow-${index}`;
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = KNOT_GLOW_Y;
    glow.renderOrder = 1;
    knotGroup.add(glow);

    const braidMaterial = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      emissive: '#FFFFFF',
      emissiveIntensity: 0.06,
      roughness: 0.3,
      metalness: 0.3,
      transparent: true,
      opacity: 0.82, // crisp emerald-gold braid on the ice
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const braidTex = braidTexture();
    if (braidTex) {
      braidMaterial.map = braidTex;
      braidMaterial.emissiveMap = braidTex;
    } else {
      braidMaterial.color.set('#F2C14E');
      braidMaterial.emissive.set('#C9A227');
    }
    const disc = new THREE.Mesh(new THREE.CircleGeometry(KNOT_DISC_R_M, 56), braidMaterial);
    disc.name = `gold-jade-knot-disc-${index}`;
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = KNOT_DISC_Y;
    disc.renderOrder = 1;
    disc.receiveShadow = true;
    knotGroup.add(disc);

    // Hairline gold filigree ring, translucent like the braid.
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(KNOT_DISC_R_M, 0.006, 8, 64),
      new THREE.MeshStandardMaterial({
        color: FILIGREE,
        emissive: '#C9A227',
        emissiveIntensity: 0.45,
        roughness: 0.25,
        metalness: 0.5,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
      }),
    );
    rim.name = `gold-jade-knot-filigree-${index}`;
    rim.rotation.x = Math.PI / 2;
    rim.position.y = KNOT_DISC_Y + 0.002;
    rim.renderOrder = 1;
    knotGroup.add(rim);

    // Bright outer ring so the knot centre reads even with the stone
    // sitting on it and sweepers offset to the sides.
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(KNOT_DISC_R_M + 0.02, KNOT_DISC_R_M + 0.045, 64),
      new THREE.MeshBasicMaterial({
        color: '#FFF8EC', transparent: true, opacity: 0.85,
        depthWrite: false, side: THREE.DoubleSide,
      }),
    );
    halo.name = `gold-jade-knot-halo-${index}`;
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = KNOT_DISC_Y + 0.002;
    halo.renderOrder = 1;
    knotGroup.add(halo);

    group.add(knotGroup);
    pulseRefs.push({ braidMaterial, glowMaterial, glow });
  });

  group.userData.signature = signatureOf(stateOrLanes);
  group.userData.knots = knots;
  group.userData.lanes = lanes.map((lane) => ({
    team: lane.team,
    ownerId: lane.ownerId,
    age: lane.age || 0,
    strength: strengthOf(lane),
    opacity: laneOpacityFor(lane),
    points: lane.points.map((p) => ({ x: p.x, y: p.y })),
  }));
  group.userData.pulse = pulseRefs;
  group.userData.inlays = inlayTiles.map((t) => ({
    id: t.id, kind: t.kind, x: t.x, y: t.y, rx: t.rx, ry: t.ry, angle: t.angle || 0,
  }));
  group.userData.inlayLegend = inlayTiles.length ? INLAY_LEGEND : null;
}

/** Deterministic pulse: period 2.4 s, phase purely from timeSec. */
function pulse(group, timeSec) {
  const t = Number.isFinite(timeSec) ? timeSec : 0.6;
  const wave = 0.5 + 0.5 * Math.sin((t / 2.4) * Math.PI * 2);
  for (const ref of group.userData.pulse || []) {
    ref.braidMaterial.emissiveIntensity = 0.35 + 0.1 * wave;
    ref.glowMaterial.opacity = 0.08 + 0.04 * wave;
    const s = 1 + 0.05 * wave;
    ref.glow.scale.set(s, s, 1);
  }
  group.userData.pulsePhase = wave;
}

// ---------------------------------------------------------------- geometry

/**
 * Flat ribbon along sheet points [{x, y}], centred, widthM across, in the
 * XZ plane at local Y 0 (caller sets mesh.position.y). UV u runs in metres
 * along the path so the fleck texture repeats evenly; v runs across.
 */
function ribbonGeometry(points, widthM) {
  const pts = dedupe(points, 0.02);
  const half = widthM / 2;
  const positions = [];
  const uvs = [];
  const indices = [];
  let arc = 0;
  for (let i = 0; i < pts.length; i++) {
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    let tx = next.x - prev.x;
    let tz = next.y - prev.y;
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;
    if (i > 0) arc += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    // Normal in the sheet plane, perpendicular to travel.
    const nx = -tz;
    const nz = tx;
    positions.push(
      pts[i].x + nx * half, 0, pts[i].y + nz * half,
      pts[i].x - nx * half, 0, pts[i].y - nz * half,
    );
    uvs.push(arc / 1.2, 0, arc / 1.2, 1);
    if (i > 0) {
      const a = (i - 1) * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function dedupe(points, minStep) {
  const out = [];
  for (const p of points || []) {
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    const last = out[out.length - 1];
    if (!last || Math.hypot(p.x - last.x, p.y - last.y) >= minStep) {
      out.push({ x: p.x, y: p.y });
    }
  }
  if (out.length === 1) out.push({ x: out[0].x + 0.01, y: out[0].y });
  return out;
}

// ---------------------------------------------------------------- textures
// Procedural canvas textures, seeded: same flecks and braid on every run.

const textureCache = new Map();

function canvasTexture_jade_knot_3d_inlay(key, w, h, draw) {
  if (textureCache.has(key)) return textureCache.get(key);
  let tex = null;
  try {
    if (typeof document !== 'undefined' && document.createElement) {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const g = canvas.getContext('2d');
      if (g) {
        draw(g, w, h);
        tex = new THREE.CanvasTexture(canvas);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
      }
    }
  } catch (err) {
    tex = null; // headless/no-canvas: flat colour materials still render
  }
  textureCache.set(key, tex);
  return tex;
}

/** Gold-leaf / jade flecks over a soft-edged band (alpha fades at v 0 and 1). */
function fleckTexture(team) {
  const style = LANE_STYLE[team] || DEFAULT_STYLE;
  return canvasTexture_jade_knot_3d_inlay(`flecks-${team || 'hong'}`, 256, 64, (g, w, h) => {
    const rand = mulberry32(style.seed);
    const edge = g.createLinearGradient(0, 0, 0, h);
    edge.addColorStop(0, 'rgba(255,255,255,0)');
    edge.addColorStop(0.22, 'rgba(255,255,255,0.92)');
    edge.addColorStop(0.5, 'rgba(255,255,255,1)');
    edge.addColorStop(0.78, 'rgba(255,255,255,0.92)');
    edge.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = edge;
    g.fillRect(0, 0, w, h);
    // Lengthwise lacquer streaks.
    g.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < 26; i++) {
      const y = rand() * h;
      g.fillStyle = rand() < 0.5 ? 'rgba(255,244,200,0.20)' : 'rgba(90,60,10,0.14)';
      g.fillRect(0, y, w, 1 + rand() * 2.5);
    }
    // Flecks: bright leaf chips and darker mineral specks, denser mid-band.
    for (let i = 0; i < 420; i++) {
      const x = rand() * w;
      const y = h / 2 + (rand() + rand() - 1) * h * 0.46;
      const r = 0.6 + rand() * 1.9;
      const pick = rand();
      g.fillStyle = pick < 0.45
        ? 'rgba(255,250,220,0.95)'
        : pick < 0.8 ? 'rgba(255,255,255,0.55)' : 'rgba(70,45,5,0.45)';
      g.beginPath();
      g.ellipse(x, y, r * 1.7, r, rand() * Math.PI, 0, Math.PI * 2);
      g.fill();
    }
    g.globalCompositeOperation = 'source-over';
  });
}

/** Intertwined gold and jade strands: alternating arc segments in 3 rings. */
function braidTexture() {
  return canvasTexture_jade_knot_3d_inlay('knot-braid', 256, 256, (g, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const gold = '#F2C14E';
    const goldDeep = '#C9A227';
    const jade = '#2CC4A4';
    const jadeDeep = '#1FA88B';
    g.clearRect(0, 0, w, h);
    // Base disc: faint lacquer tint only, strands glow through ice.
    g.fillStyle = 'rgba(122,23,18,0.14)';
    g.beginPath();
    g.arc(cx, cy, 126, 0, Math.PI * 2);
    g.fill();
    const rings = [
      { r: 104, width: 30, segments: 12, phase: 0 },
      { r: 72, width: 26, segments: 10, phase: Math.PI / 10 },
      { r: 44, width: 22, segments: 8, phase: 0 },
    ];
    for (const ring of rings) {
      for (let i = 0; i < ring.segments; i++) {
        const a0 = ring.phase + (i / ring.segments) * Math.PI * 2;
        const a1 = ring.phase + ((i + 0.92) / ring.segments) * Math.PI * 2;
        // Alternate gold/jade; flip the pairing each ring for a woven read.
        const isGold = (i + rings.indexOf(ring)) % 2 === 0;
        g.strokeStyle = isGold ? gold : jade;
        g.lineWidth = ring.width;
        g.beginPath();
        g.arc(cx, cy, ring.r, a0, a1);
        g.stroke();
        // Thin deep edge line on each strand for definition.
        g.strokeStyle = isGold ? goldDeep : jadeDeep;
        g.lineWidth = 3;
        g.beginPath();
        g.arc(cx, cy, ring.r - ring.width / 2 + 2, a0, a1);
        g.stroke();
      }
    }
    // Centre: gold button with a jade heart.
    g.fillStyle = gold;
    g.beginPath();
    g.arc(cx, cy, 26, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = jade;
    g.beginPath();
    g.arc(cx, cy, 13, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255,250,220,0.9)';
    g.beginPath();
    g.arc(cx - 4, cy - 4, 4, 0, Math.PI * 2);
    g.fill();
  });
}

/** Pearl: iridescent pink/cream/gold flecks. Eggshell: cream crackle. */
function inlayTexture(kind) {
  const style = INLAY_STYLE[kind];
  return canvasTexture_jade_knot_3d_inlay(`inlay-${kind}`, 256, 256, (g, w, h) => {
    const rand = mulberry32(style.seed);
    g.fillStyle = style.color;
    g.beginPath();
    g.arc(w / 2, h / 2, w / 2, 0, Math.PI * 2);
    g.fill();
    g.save();
    g.beginPath();
    g.arc(w / 2, h / 2, w / 2, 0, Math.PI * 2);
    g.clip();
    if (kind === 'pearl') {
      // Iridescent mother-of-pearl: pink/blue/gold diagonal sheen,
      // mosaic tile seams, bright flecks.
      const grad = g.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#F0F7FF'); // iridescent pearl shimmer
      grad.addColorStop(0.35, '#DFF2FF');
      grad.addColorStop(0.65, '#FFF3D6');
      grad.addColorStop(1, '#E9E4FF');
      g.fillStyle = grad;
      g.fillRect(0, 0, w, h);
      const hues = ['rgba(255,190,220,0.45)', 'rgba(160,225,250,0.45)',
        'rgba(255,230,160,0.5)', 'rgba(210,190,255,0.4)', 'rgba(255,255,255,0.85)'];
      for (let i = 0; i < 320; i++) {
        g.fillStyle = hues[Math.floor(rand() * hues.length)];
        g.beginPath();
        g.ellipse(rand() * w, rand() * h, 5 + rand() * 18, 3 + rand() * 8,
          rand() * Math.PI, 0, Math.PI * 2);
        g.fill();
      }
      g.strokeStyle = 'rgba(232,185,49,0.30)'; // gold filigree seams
      g.lineWidth = 1;
      for (let i = 1; i < 6; i++) {
        g.beginPath(); g.moveTo((w / 6) * i, 0); g.lineTo((w / 6) * i, h); g.stroke();
        g.beginPath(); g.moveTo(0, (h / 6) * i); g.lineTo(w, (h / 6) * i); g.stroke();
      }
    } else {
      // Crackle eggshell: warm ivory-gold mosaic, fine gold veins.
      g.fillStyle = '#FFF3D6';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 110; i++) {
        g.fillStyle = rand() < 0.5 ? 'rgba(255,250,235,0.9)' : 'rgba(245,217,138,0.85)';
        const cx = rand() * w;
        const cy = rand() * h;
        const r = 10 + rand() * 26;
        g.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2 + rand() * 0.5;
          const px = cx + Math.cos(a) * r;
          const py = cy + Math.sin(a) * r;
          if (k === 0) g.moveTo(px, py); else g.lineTo(px, py);
        }
        g.closePath();
        g.fill();
        g.strokeStyle = 'rgba(201,162,39,0.38)'; // filigree, not brown
        g.lineWidth = 1.2;
        g.stroke();
      }
    }
    g.restore();
    // Feather the rim into the ice: alpha fades over the outer 18%.
    g.globalCompositeOperation = 'destination-in';
    const fade = g.createRadialGradient(w / 2, h / 2, w * 0.32, w / 2, h / 2, w / 2);
    fade.addColorStop(0, 'rgba(255,255,255,1)');
    fade.addColorStop(0.82, 'rgba(255,255,255,0.85)');
    fade.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = fade;
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'source-over';
  });
}

/** Soft radial falloff for the additive glow disc. */
function glowTexture_jade_knot_3d_inlay() {
  return canvasTexture_jade_knot_3d_inlay('knot-glow', 128, 128, (g, w, h) => {
    const grad = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
    grad.addColorStop(0, 'rgba(255,240,190,0.95)');
    grad.addColorStop(0.55, 'rgba(242,193,78,0.45)');
    grad.addColorStop(1, 'rgba(242,193,78,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
  });
}

// ------------------------------------------------------------------ helpers

function lanesOf(stateOrLanes) {
  if (Array.isArray(stateOrLanes)) return stateOrLanes;
  if (stateOrLanes && Array.isArray(stateOrLanes.lanes)) return stateOrLanes.lanes;
  return [];
}

function strengthOf(lane) {
  if (lane && typeof lane.strength === 'number') return lane.strength;
  if (lane && typeof lane.heat === 'number') return lane.heat;
  return 0.92;
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function signatureOf(stateOrLanes) {
  const lanes = lanesOf(stateOrLanes);
  const parts = lanes.map((lane) => {
    if (!lane || !Array.isArray(lane.points)) return 'x';
    const pts = lane.points
      .map((p) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`)
      .join(';');
    return `${lane.team}|${lane.ownerId}|${lane.age || 0}|${strengthOf(lane).toFixed(3)}|${pts}`;
  });
  for (const t of inlayTilesOf(stateOrLanes)) {
    parts.push(`inlay:${t.kind}:${t.x},${t.y},${t.rx},${t.ry},${t.angle || 0}`);
  }
  // Staged-knot fallback must also invalidate the cached build.
  if (stateOrLanes && !Array.isArray(stateOrLanes) && Array.isArray(stateOrLanes.knots)) {
    parts.push(`knots:${stateOrLanes.knots.map((k) => `${k.x},${k.y}`).join(';')}`);
  }
  return parts.join('\n');
}

function clearChildren(group) {
  const materials = new Set();
  group.traverse((obj) => {
    if (obj.isMesh) {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) materials.add(obj.material);
    }
  });
  // Material.dispose() does not dispose the shared canvas textures.
  for (const material of materials) material.dispose();
  while (group.children.length) group.remove(group.children[0]);
}

/** Lacquer arena sheet in 3D (3D FIX1 B/B2): pebbled ice, lacquer border and walkways (no empty wood), a filled near side (second sheet, bench, LED boards, Tet flowers, camera operator), stepped stands and a seeded instanced crowd with faces, hair, arms, signs and flags. */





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

function std__boards_and_stands(color, roughness = 0.7, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, ...extra });
}

function canvasTexture__boards_and_stands(width, height, draw) {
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
  const tex = canvasTexture__boards_and_stands(512, 512, (ctx, w, h) => {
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
    std__boards_and_stands('#9E2015', 0.5, tex ? { map: tex } : {}),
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
  const tex = canvasTexture__boards_and_stands(512, 128, (ctx, w, h) => {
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
    std__boards_and_stands('#FFFFFF', 0.22, tex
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
    std__boards_and_stands(color, 0.5, opacity < 1 ? { transparent: true, opacity } : {}),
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

  // Centre line: thin blue, not a gold band. Gold stays on the boards.
  g.add(flatStrip(ICE_LEN, 0.02, ICE_CX, 0, 0.001, '#2A5A8C', 0.9));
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
  const hackMat = std__boards_and_stands(PALETTE.ink, 0.6);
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
      std__boards_and_stands(color, 0.35, {
        emissive: color, emissiveIntensity: 0, flatShading: false,
        polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
      }));
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(teeX, y, 0);
    disc.renderOrder = 2;
    disc.receiveShadow = true;
    g.add(disc);
  }
  // Thin dark ring around the button so the centre stays crisp.
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(SHEET.buttonR, SHEET.buttonR + 0.02, 48),
    std__boards_and_stands('#0F2F66', 0.4),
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
 * is a faint cool grey, untouched frost wings (end >= 4) tint pale blue.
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
          const a = 0.04 + 0.08 * Math.min(1, (BURNISHED_MM - v) / 0.33);
          g.fillStyle = `rgba(90,120,150,${a.toFixed(3)})`;
        } else if (v < grid.basePebbleMm - 0.08) {
          g.fillStyle = 'rgba(90,120,150,0.035)';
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
    std__boards_and_stands(PALETTE.lacquer, 0.45),
  );
  wall.position.y = BOARD_H / 2;
  wall.castShadow = true;
  wall.receiveShadow = true;
  const rail = new THREE.Mesh(
    new THREE.BoxGeometry(length, 0.05, BOARD_T + 0.05),
    std__boards_and_stands(PALETTE.gold, 0.35, { metalness: 0.3 }),
  );
  rail.position.y = BOARD_H + 0.025;
  rail.castShadow = true;
  g.add(wall, rail);
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  return g;
}

function bannerTexture(text) {
  return canvasTexture__boards_and_stands(1024, 128, (ctx, w, h) => {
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
      std__boards_and_stands(PALETTE.deep, 0.5, tex ? { map: tex } : {}),
    );
    panel.position.set(6.3 + i * 9.0, BOARD_H / 2, -ICE_HALF + 0.008);
    panel.receiveShadow = true;
    panel.name = `banner-${i}`;
    g.add(panel);
  });
  return g;
}


// ---------------------------------------------------------------- scene fill (B2)

function box__boards_and_stands(w, h, d, color, x, y, z, rough = 0.6) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), std__boards_and_stands(color, rough));
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function ball(r, color, x, y, z, rough = 0.65) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), std__boards_and_stands(color, rough));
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
    const leg = new THREE.Mesh(legGeo, std__boards_and_stands(pants, 0.8));
    leg.position.set(s * 0.1, pose === 'sit' ? 0.24 : 0.39, pose === 'sit' ? 0.18 : 0);
    if (pose === 'sit') leg.rotation.x = Math.PI / 2.4;
    leg.castShadow = true;
    g.add(leg);
  }
  const torsoY = pose === 'sit' ? 0.78 : 1.12;
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.34, 4, 12), std__boards_and_stands(shirt, 0.65));
  torso.position.y = torsoY;
  torso.castShadow = true;
  g.add(torso);
  const armGeo = new THREE.CapsuleGeometry(0.055, 0.42, 3, 8);
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(armGeo, std__boards_and_stands(shirt, 0.65));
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
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.25, 0.12, 24), std__boards_and_stands('#8B939C', 0.35));
  body.position.y = 0.06;
  body.castShadow = true;
  body.receiveShadow = true;
  const grip = box__boards_and_stands(0.3, 0.05, 0.07, handle, 0, 0.19, 0, 0.4);
  const post = box__boards_and_stands(0.06, 0.09, 0.06, handle, -0.1, 0.14, 0, 0.4);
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
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.35, 8), std__boards_and_stands('#3A2616', 0.8));
  shaft.position.set(0, 0.52, 0.28);
  shaft.rotation.x = 0.72;
  shaft.castShadow = true;
  const brush = box__boards_and_stands(0.26, 0.05, 0.1, brushColour, 0, 0.035, 0.72, 0.8);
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
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 3, 8), std__boards_and_stands(colour, 0.7));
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
  g.add(box__boards_and_stands(0.1, 0.06, 0.26, '#111111', -0.1, 0.035, 0.12, 0.8));
  // Trailing leg extended straight back, toe on the ice.
  limb(0.062, 0.62, pants, 0.1, 0.20, -0.42, 1.42);
  g.add(box__boards_and_stands(0.1, 0.06, 0.26, '#111111', 0.1, 0.05, -0.86, 0.8));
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
  g.add(flatStrip(ICE_LEN, 0.02, ICE_CX, cz, 0.001, '#2A5A8C', 0.9));
  for (const hx of [SHEET.hogX, SHEET.nearHogX]) {
    g.add(flatStrip(0.12, SHEET.sideLine * 2, hx, cz, 0.0015, '#D7263D'));
  }
  for (const teeX of [SHEET.teeX, NEAR_TEE_X]) {
    const rings = [[SHEET.houseR, PALETTE.houseBlue], [SHEET.ring8, PALETTE.houseWhite],
      [SHEET.ring4, PALETTE.houseRed], [SHEET.buttonR, PALETTE.houseWhite]];
    rings.forEach(([r, color], i) => {
      const disc = new THREE.Mesh(new THREE.CircleGeometry(r, 48), std__boards_and_stands(color, 0.45));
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
      std__boards_and_stands(PALETTE.deep, 0.5, tex ? { map: tex } : {}),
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
  return canvasTexture__boards_and_stands(1024, 160, (ctx, w, h) => {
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
    g.add(box__boards_and_stands(7.4, 0.72, 0.12, '#101828', x, 0.36, -3.18, 0.4));
    const tex = ledTexture([text]);
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(7.3, 0.66),
      std__boards_and_stands('#101828', 0.35, tex ? { map: tex, emissive: '#FFFFFF', emissiveMap: tex, emissiveIntensity: 0.55 } : {}),
    );
    face.position.set(x, 0.36, -3.115);
    face.name = `led-${i}`;
    g.add(face);
  });
  // Scoreboard above the far boards at the house end.
  const sbTex = ledTexture(['TẾT CUP 2027', 'SƠN MÀI CURLING'], '#7A1712');
  g.add(box__boards_and_stands(3.6, 1.7, 0.14, '#7A1712', 40.1, 3.35, -4.6, 0.45));
  const sb = new THREE.Mesh(
    new THREE.PlaneGeometry(3.5, 1.6),
    std__boards_and_stands('#7A1712', 0.4, sbTex ? { map: sbTex, emissive: '#FFFFFF', emissiveMap: sbTex, emissiveIntensity: 0.4 } : {}),
  );
  sb.position.set(40.1, 3.35, -4.52);
  sb.name = 'scoreboard';
  g.add(sb);
  for (const s of [-1, 1]) g.add(box__boards_and_stands(0.12, 2.6, 0.12, '#3A3F47', 40.1 + s * 1.4, 1.3, -4.6, 0.5));
  return g;
}

/** Team bench with seated players, a standing coach and a referee, near side. */
function buildBenchAndCoaches() {
  const g = new THREE.Group();
  g.name = 'team-bench';
  const bx = 28.7;
  const bz = 3.5;
  g.add(box__boards_and_stands(3.4, 0.09, 0.48, PALETTE.lacquer, bx, 0.46, bz, 0.5));
  g.add(box__boards_and_stands(3.4, 0.42, 0.07, PALETTE.gold, bx, 0.78, bz + 0.24, 0.45));
  for (const s of [-1, 1]) g.add(box__boards_and_stands(0.09, 0.46, 0.42, '#3A3F47', bx + s * 1.55, 0.23, bz, 0.5));
  const shirts = ['#D7263D', '#1FA88B', '#D7263D'];
  shirts.forEach((shirt, i) => {
    const fig = personFigure(bx - 1.05 + i * 1.05, bz, Math.PI, shirt, '#22242A', 'sit', SKIN_TONES[i % SKIN_TONES.length]);
    fig.position.y = 0.06;
    g.add(fig);
  });
  g.add(personFigure(bx + 2.15, bz + 0.1, Math.PI * 0.92, '#1F5FBF', '#22242A', 'point'));
  g.add(personFigure(bx - 2.2, bz, Math.PI, '#F4E9D8', '#22242A', 'stand'));
  // Kit bags and spare brooms by the bench.
  g.add(box__boards_and_stands(0.72, 0.34, 0.34, '#1FA88B', bx - 1.5, 0.17, bz + 0.62, 0.7));
  g.add(box__boards_and_stands(0.72, 0.34, 0.34, '#D7263D', bx + 1.35, 0.17, bz + 0.62, 0.7));
  for (let i = 0; i < 3; i++) {
    const broom = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.45, 8), std__boards_and_stands('#C9A227', 0.5));
    broom.position.set(bx + 1.85 + i * 0.14, 0.72, bz + 0.5);
    broom.rotation.z = 0.32;
    broom.castShadow = true;
    g.add(broom);
  }
  return g;
}

function flowerPot(x, z, kind) {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.2, 0.4, 14), std__boards_and_stands('#B03A1E', 0.6));
  pot.position.y = 0.2;
  pot.castShadow = true;
  pot.receiveShadow = true;
  g.add(pot);
  g.add(box__boards_and_stands(0.58, 0.06, 0.58, PALETTE.gold, 0, 0.42, 0, 0.45));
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
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.055, 0.85, 8), std__boards_and_stands('#4A2E18', 0.85));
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
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 8), std__boards_and_stands('#2B2F36', 0.5));
    const a = (i / 3) * Math.PI * 2 + 0.5;
    leg.position.set(x + Math.cos(a) * 0.3, 0.72, z + Math.sin(a) * 0.3);
    leg.rotation.z = Math.cos(a) * 0.42;
    leg.rotation.x = -Math.sin(a) * 0.42;
    leg.castShadow = true;
    g.add(leg);
  }
  g.add(box__boards_and_stands(0.62, 0.36, 0.85, '#22242A', x, 1.62, z, 0.45));
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.3, 14), std__boards_and_stands('#101216', 0.3));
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
  const platformMat = std__boards_and_stands('#8A3324', 0.75);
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
    const seatMat = std__boards_and_stands(row % 2 ? PALETTE.gold : PALETTE.lacquer, 0.55);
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
  return canvasTexture__boards_and_stands(512, 288, (ctx, w, h) => {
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
function buildCrowd__boards_and_stands() {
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
  const torsos = mk(new THREE.CapsuleGeometry(0.19, 0.26, 4, 12), std__boards_and_stands('#FFFFFF', 0.75), count, 'crowd-torsos');
  const necks = mk(new THREE.CylinderGeometry(0.045, 0.05, 0.1, 8), std__boards_and_stands('#FFFFFF', 0.65), count, 'crowd-necks');
  const heads = mk(new THREE.SphereGeometry(0.125, 14, 12), std__boards_and_stands('#FFFFFF', 0.6), count, 'crowd-heads');
  const hairs = mk(new THREE.SphereGeometry(0.132, 14, 10), std__boards_and_stands('#FFFFFF', 0.8), count, 'crowd-hair');
  const nonLa = mk(new THREE.ConeGeometry(0.25, 0.13, 16), std__boards_and_stands('#E3C878', 0.85), count, 'crowd-non-la');
  const arms = mk(new THREE.CapsuleGeometry(0.05, 0.3, 3, 8), std__boards_and_stands('#FFFFFF', 0.75), count * 2, 'crowd-arms');
  const eyes = mk(new THREE.SphereGeometry(0.017, 8, 6), std__boards_and_stands('#1C1410', 0.5), count * 2, 'crowd-eyes');
  const mouths = mk(new THREE.BoxGeometry(0.055, 0.014, 0.012), std__boards_and_stands('#8A3B2E', 0.6), count, 'crowd-mouths');
  const cheeks = mk(new THREE.SphereGeometry(0.03, 8, 6), std__boards_and_stands('#F2A0A0', 0.7), count * 2, 'crowd-cheeks');
  const signTexA = signTexture('HỒNG HẠC', '#F4E9D8', '#C1272D');
  const signTexB = signTexture('BẠCH NGỌC', '#EAF6F1', '#14705A');
  const flagTex = canvasTexture__boards_and_stands(256, 160, (ctx, w, h) => {
    ctx.fillStyle = '#D7263D';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#F2D16B';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 34, 0, Math.PI * 2);
    ctx.fill();
  });
  const signsA = mk(new THREE.PlaneGeometry(0.56, 0.32),
    std__boards_and_stands('#FFFFFF', 0.7, signTexA ? { map: signTexA, side: THREE.DoubleSide } : { side: THREE.DoubleSide }), 40, 'crowd-signs-hong');
  const signsB = mk(new THREE.PlaneGeometry(0.56, 0.32),
    std__boards_and_stands('#FFFFFF', 0.7, signTexB ? { map: signTexB, side: THREE.DoubleSide } : { side: THREE.DoubleSide }), 40, 'crowd-signs-bach');
  const flags = mk(new THREE.PlaneGeometry(0.32, 0.2),
    std__boards_and_stands('#FFFFFF', 0.7, flagTex ? { map: flagTex, side: THREE.DoubleSide } : { side: THREE.DoubleSide }), 48, 'crowd-flags');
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

/** Granite curling stones in 3D: polished lathe body, darker striking band, fully team-coloured cap with a dark outline (FIX4 item 5c), team-coloured gooseneck handle and numbered rank badges on the counting stones. */



export { createStoneMesh, syncStoneMeshes, abilityColorOf };

const RADIUS = SHEET.stoneR * SHEET.stoneScale; // true stone radius, 0.145 m
const HEIGHT = 0.114;
const TEAM_COLOURS__with_team_handles = { hong: '#D7263D', bach: '#1FA88B' };

// FIX2 F2/H: the active skip ability reads in the world as a glowing
// aura/trail on the stone, coloured by the ability. The coordinator
// sets stone.ability = { id, color, ... } on the armed/active stone
// only; colour resolves from the ability, else the skip id / ability
// slug below, else the team colour. No ability on the stone, no aura.
const ABILITY_COLOURS = {
  mai: '#F27DA9', 'lotus-draw': '#F27DA9', lotus: '#F27DA9',
  khoi: '#9FB3C8', 'smoke-freeze': '#9FB3C8', smoke: '#9FB3C8',
  lan: '#2EE6A8', 'jade-raise': '#2EE6A8', jade: '#2EE6A8',
  binh: '#38B6FF', 'river-takeout': '#38B6FF', river: '#38B6FF',
  tung: '#3ECF6E', 'pine-guard': '#3ECF6E', pine: '#3ECF6E',
  ngoc: '#F2C6E8', 'pearl-tick': '#F2C6E8', pearl: '#F2C6E8',
  hung: '#FF8A3D', 'drum-double': '#FF8A3D', drum: '#FF8A3D',
  son: '#FFC93D', 'lacquer-corner': '#FFC93D', lacquer: '#FFC93D',
};

/** Aura colour for a stone.ability entry (object or bare id string). */
function abilityColorOf(ability, team) {
  const a = ability && typeof ability === 'object' ? ability : { id: ability };
  const raw = typeof (a.color || a.colour) === 'string'
    ? (a.color || a.colour).trim() : '';
  if (/^(#[0-9a-f]{3,8}|rgba?\(|hsla?\()/i.test(raw)) return raw;
  const key = String(a.id || a.skipId || a.skip || a.name || '')
    .toLowerCase().trim().replace(/[\s_]+/g, '-');
  return ABILITY_COLOURS[key] || TEAM_COLOURS__with_team_handles[team] || TEAM_COLOURS__with_team_handles.hong;
}

/** Alpha gradient (opaque at u=0, clear at u=1) for the aura trail. */
function trailAlphaTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128; c.height = 1;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 128, 0);
  g.addColorStop(0, '#FFFFFF');
  g.addColorStop(0.55, '#8A8A8A');
  g.addColorStop(1, '#000000');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 1);
  return new THREE.CanvasTexture(c);
}

let shared = null;

// Procedural granite: grey base, dense dark/light mineral speckle, faint veins.
function graniteTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#9AA1A9'; ctx.fillRect(0, 0, 512, 256);
  let a = 424242;
  const rnd = () => { a = (a * 1103515245 + 12345) & 0x7fffffff; return a / 0x7fffffff; };
  const tones = ['#3C424A', '#565E68', '#C9CED6', '#E8ECF0', '#7C848E', '#2E333B', '#B9C0C9'];
  for (let i = 0; i < 15000; i++) {
    ctx.fillStyle = tones[Math.floor(rnd() * tones.length)];
    const r = rnd() < 0.08 ? 2.6 : 1.3;
    ctx.fillRect(rnd() * 512, rnd() * 256, r, r);
  }
  ctx.strokeStyle = 'rgba(240,244,248,0.35)'; ctx.lineWidth = 1.4;
  for (let i = 0; i < 14; i++) { // quartz veins
    ctx.beginPath();
    let x = rnd() * 512, y = rnd() * 256;
    ctx.moveTo(x, y);
    for (let k = 0; k < 5; k++) { x += (rnd() - 0.3) * 70; y += (rnd() - 0.5) * 34; ctx.lineTo(x, y); }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.anisotropy = 4;
  return tex;
}
function contactShadowTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 64);
  g.addColorStop(0, 'rgba(18,24,34,0.55)');
  g.addColorStop(0.62, 'rgba(18,24,34,0.34)');
  g.addColorStop(1, 'rgba(18,24,34,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
function parts() {
  if (shared) return shared;
  // Lathe profile: flat running band, rounded shoulders, polished flat top.
  // Shoulders are fractions of the running radius so a true-scale
  // stone stays a granite puck, not a disc with a buried 0.32 m lip.
  const profile = [
    [0.001, 0], [RADIUS * 0.70, 0], [RADIUS * 0.92, 0.012], [RADIUS, 0.036],
    [RADIUS, 0.078], [RADIUS * 0.92, 0.102], [RADIUS * 0.70, HEIGHT], [0.001, HEIGHT],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  shared = {
    bodyGeo: new THREE.LatheGeometry(profile, 48),
    bandGeo: new THREE.CylinderGeometry(RADIUS + 0.002, RADIUS + 0.002, 0.03, 48, 1, true),
    topGeo: new THREE.CircleGeometry(RADIUS * 0.92, 48),
    capOutlineGeo: new THREE.TorusGeometry(RADIUS * 0.94, 0.008, 10, 64),
    capOutlineMat: new THREE.MeshStandardMaterial({ color: '#1A1420', roughness: 0.5 }),
    capMats: {},
    badgeMats: {},
    baseGeo: new THREE.CylinderGeometry(0.095, 0.11, 0.022, 32),
    postGeo: new THREE.CylinderGeometry(0.02, 0.024, 0.05, 12),
    archGeo: new THREE.TorusGeometry(0.08, 0.023, 12, 28, Math.PI),
    gripGeo: new THREE.CapsuleGeometry(0.033, 0.2, 4, 14),
    granite: new THREE.MeshPhysicalMaterial({
      color: PALETTE.stone, map: graniteTexture() || undefined,
      roughness: 0.34, metalness: 0.04, clearcoat: 0.55, clearcoatRoughness: 0.3,
    }),
    // Polished striking band: darker granite, high gloss.
    band: new THREE.MeshPhysicalMaterial({
      color: '#24282E', roughness: 0.16, metalness: 0.18,
      clearcoat: 1, clearcoatRoughness: 0.08,
    }),
    polished: new THREE.MeshPhysicalMaterial({
      color: '#C3C9D1', roughness: 0.14, metalness: 0.10,
      clearcoat: 1, clearcoatRoughness: 0.08,
    }),
    chrome: new THREE.MeshStandardMaterial({
      color: '#E9EEF4', roughness: 0.08, metalness: 0.95,
    }),
    rimGeo: new THREE.TorusGeometry(RADIUS + 0.001, 0.0075, 10, 64),
    // Ability aura geometry (per-stone materials carry the colour):
    // flat halo disc, two glowing rings, a translucent glow shell and
    // a tapered trail ribbon trailing along local -X (u=0 at the stone).
    auraHaloGeo: new THREE.CircleGeometry(RADIUS + 0.19, 48),
    auraRingGeo: new THREE.TorusGeometry(RADIUS + 0.085, 0.024, 10, 64),
    auraOuterGeo: new THREE.TorusGeometry(RADIUS + 0.185, 0.012, 8, 64),
    auraShellGeo: new THREE.CylinderGeometry(
      RADIUS + 0.055, RADIUS + 0.055, 0.17, 48, 1, true),
    auraTrailGeo: (() => {
      const geo = new THREE.BufferGeometry();
      const near = -(RADIUS - 0.04);
      const far = -(RADIUS + 1.05);
      geo.setAttribute('position', new THREE.Float32BufferAttribute([
        near, 0.028, -0.17, near, 0.028, 0.17,
        far, 0.028, -0.02, far, 0.028, 0.02,
      ], 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute([
        0, 0, 0, 1, 1, 0, 1, 1,
      ], 2));
      geo.setIndex([0, 2, 1, 1, 2, 3]);
      return geo;
    })(),
    auraTrailAlpha: trailAlphaTexture(),
    shadowGeo: new THREE.CircleGeometry(RADIUS * 1.28, 40),
    shadowMat: new THREE.MeshBasicMaterial({
      map: contactShadowTexture() || undefined, transparent: true,
      depthWrite: false, color: '#FFFFFF',
    }),
    teamMats: {},
  };
  return shared;
}

function teamMaterial(team, handleColour) {
  const p = parts();
  // FIX2 F6: Hong handle colour comes from the equipped shop cosmetic;
  // Bach keeps the team jade. Materials cache per colour.
  const colour = (team === 'hong' && handleColour) || TEAM_COLOURS__with_team_handles[team] || TEAM_COLOURS__with_team_handles.hong;
  const key = `${team}:${colour}`;
  if (!p.teamMats[key]) {
    p.teamMats[key] = new THREE.MeshPhysicalMaterial({
      color: colour,
      roughness: 0.22,
      metalness: 0.05,
      clearcoat: 1, // glossy handle with a bright highlight
      clearcoatRoughness: 0.10,
      emissive: colour,
      emissiveIntensity: 0.10,
    });
  }
  return p.teamMats[key];
}

/** One stone group, origin at the ice under its centre, handle along +X. */
/** Fully team-coloured cap material (never the shop handle cosmetic). */
function capMaterial(team) {
  const p = parts();
  const colour = TEAM_COLOURS__with_team_handles[team] || TEAM_COLOURS__with_team_handles.hong;
  if (!p.capMats[team]) {
    p.capMats[team] = new THREE.MeshPhysicalMaterial({
      color: colour, roughness: 0.28, metalness: 0.05,
      clearcoat: 0.8, clearcoatRoughness: 0.18,
      emissive: colour, emissiveIntensity: 0.12,
    });
  }
  return p.capMats[team];
}

/** Numbered rank badge sprite material (white disc, dark outline,
 * team ring, black numeral), cached per team+rank. */
function badgeMaterial(team, rank) {
  const p = parts();
  const key = `${team}:${rank}`;
  if (p.badgeMats[key]) return p.badgeMats[key];
  let tex = null;
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    g.beginPath(); g.arc(64, 64, 58, 0, Math.PI * 2);
    g.fillStyle = '#FFF8EC'; g.fill();
    g.lineWidth = 10; g.strokeStyle = '#1A1420'; g.stroke();
    g.beginPath(); g.arc(64, 64, 46, 0, Math.PI * 2);
    g.lineWidth = 7; g.strokeStyle = TEAM_COLOURS__with_team_handles[team] || TEAM_COLOURS__with_team_handles.hong; g.stroke();
    g.fillStyle = '#1A1420';
    g.font = 'bold 62px system-ui, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(rank), 64, 68);
    tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  p.badgeMats[key] = new THREE.SpriteMaterial({
    map: tex || undefined, transparent: true, depthWrite: false,
    depthTest: false, // rank badges always read, even behind the skip
  });
  return p.badgeMats[key];
}

function createStoneMesh(team, handleColour) {
  const p = parts();
  const mat = teamMaterial(team, handleColour);
  const stone = new THREE.Group();
  stone.name = `stone-${team}`;
  stone.userData.team = team;
  stone.userData.handleColour = (team === 'hong' && handleColour) || TEAM_COLOURS__with_team_handles[team];

  const body = new THREE.Mesh(p.bodyGeo, p.granite);
  const band = new THREE.Mesh(p.bandGeo, p.band);
  band.position.y = HEIGHT / 2;
  // FIX4 item 5c: the whole cap is team-coloured with a dark
  // outline ring, so ownership reads from the raised cover camera.
  const top = new THREE.Mesh(p.topGeo, capMaterial(team));
  top.rotation.x = -Math.PI / 2;
  top.position.y = HEIGHT + 0.002; // above the lathe top, else the cap is buried in the shoulder
  top.name = 'team-cap';
  const capOutline = new THREE.Mesh(p.capOutlineGeo, p.capOutlineMat);
  capOutline.rotation.x = Math.PI / 2;
  capOutline.position.y = HEIGHT - 0.004;
  capOutline.name = 'cap-dark-outline';
  stone.add(body, band, top, capOutline);
  // FIX4 items 3/5c: numbered badge for counting stones, shown by
  // syncStoneMeshes when the renderer passes a rank for this stone.
  // Layer 1 = main view only, so the House Cam PiP stays clean for
  // its own overlay chips.
  const badge = new THREE.Sprite(badgeMaterial(team, 1));
  badge.scale.set(0.20, 0.20, 1);
  badge.position.set(0, 0.20, 0); // centred: handle rotation must not orbit it
  badge.name = 'rank-badge';
  badge.renderOrder = 12;
  badge.visible = false;
  badge.layers.set(1);
  stone.add(badge);
  stone.userData.rankBadge = badge;
  // Chrome rim highlights above/below the striking band.
  for (const y of [HEIGHT / 2 + 0.017, HEIGHT / 2 - 0.017]) {
    const rim = new THREE.Mesh(p.rimGeo, p.chrome);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = y;
    rim.name = 'chrome-rim';
    stone.add(rim);
  }
  // Soft contact shadow blob grounding the stone on the ice.
  const contact = new THREE.Mesh(p.shadowGeo, p.shadowMat);
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.006;
  contact.renderOrder = 1;
  contact.name = 'contact-shadow';
  stone.add(contact);

  // Gooseneck handle: base plate, two posts, torus arch and a grip along X.
  const handle = new THREE.Group();
  handle.name = 'handle';
  const base = new THREE.Mesh(p.baseGeo, mat);
  base.position.y = HEIGHT + 0.011;
  handle.add(base);
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(p.postGeo, mat);
    post.position.set(s * 0.08, HEIGHT + 0.025, 0);
    handle.add(post);
  }
  const arch = new THREE.Mesh(p.archGeo, mat); // upper half-torus in the XY plane
  arch.position.y = HEIGHT + 0.045;
  const grip = new THREE.Mesh(p.gripGeo, mat);
  grip.rotation.z = Math.PI / 2; // capsule axis Y -> X
  grip.position.y = HEIGHT + 0.045 + 0.08;
  handle.add(arch, grip);
  stone.add(handle);

  // Ability aura (FIX2 F2/H), hidden until syncStoneMeshes sees a
  // stone.ability: halo + glowing rings + glow shell around the
  // stone and a fading trail ribbon behind it. Materials are cloned
  // per stone so each aura carries its own ability colour.
  const p2 = parts();
  const aura = new THREE.Group();
  aura.name = 'ability-aura';
  aura.visible = false;
  const auraMat = (opacity) => new THREE.MeshBasicMaterial({
    color: '#FFFFFF', transparent: true, opacity,
    depthWrite: false, side: THREE.DoubleSide,
  });
  const haloMat = auraMat(0.30);
  const halo = new THREE.Mesh(p2.auraHaloGeo, haloMat);
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.018;
  halo.name = 'ability-aura-halo';
  halo.renderOrder = 9;
  const ringMat = auraMat(0.95);
  const ring = new THREE.Mesh(p2.auraRingGeo, ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.035;
  ring.name = 'ability-aura-ring';
  ring.renderOrder = 10;
  const outerMat = auraMat(0.55);
  const outer = new THREE.Mesh(p2.auraOuterGeo, outerMat);
  outer.rotation.x = Math.PI / 2;
  outer.position.y = 0.022;
  outer.name = 'ability-aura-outer-ring';
  outer.renderOrder = 10;
  const shellMat = auraMat(0.16);
  const shell = new THREE.Mesh(p2.auraShellGeo, shellMat);
  shell.position.y = 0.085;
  shell.name = 'ability-aura-shell';
  shell.renderOrder = 10;
  const trailMat = auraMat(p2.auraTrailAlpha ? 0.80 : 0.45);
  if (p2.auraTrailAlpha) trailMat.alphaMap = p2.auraTrailAlpha;
  const trail = new THREE.Mesh(p2.auraTrailGeo, trailMat);
  trail.name = 'ability-aura-trail';
  trail.renderOrder = 9;
  trail.visible = false;
  aura.add(halo, ring, outer, shell, trail);
  stone.add(aura);
  stone.userData.abilityAura = aura;
  stone.userData.abilityTrail = trail;
  stone.userData.abilityMats = [haloMat, ringMat, outerMat, shellMat, trailMat];

  stone.traverse((obj) => {
    if (obj.isMesh && obj.name !== 'contact-shadow'
      && !obj.name.startsWith('ability-')) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  return stone;
}

/**
 * Sync pooled stone meshes to game state. Sheet (x, y) maps to world (x, 0, y);
 * handle rotation follows stone.rot / stone.angle / stone.rotation when present.
 * Meshes are pooled in poolMap (keyed by stone.id, else index) and reused.
 */
function syncStoneMeshes(group, stones, poolMap, cosmetics, ranks) {
  const pool = poolMap || new Map();
  const seen = new Set();
  const list = stones || [];
  list.forEach((stone, index) => {
    const key = stone && stone.id !== undefined ? stone.id : index;
    seen.add(key);
    let mesh = pool.get(key);
    const handleColour = cosmetics && cosmetics.handle ? cosmetics.handle.color : null;
    if (!mesh || mesh.userData.team !== stone.team
      || (stone.team === 'hong' && handleColour
        && mesh.userData.handleColour !== handleColour)) {
      if (mesh) group.remove(mesh);
      mesh = createStoneMesh(stone.team, handleColour);
      pool.set(key, mesh);
      group.add(mesh);
    }
    // FIX4 items 3/5c: numbered badge on counting stones. `ranks`
    // is a Map (or plain object) stone.id -> 1/2/3 from the renderer.
    const rank = ranks
      ? (typeof ranks.get === 'function' ? ranks.get(stone.id) : ranks[stone.id])
      : null;
    const badge = mesh.userData.rankBadge;
    if (badge) {
      badge.visible = !!rank && stone.alive !== false;
      if (rank) badge.material = badgeMaterial(stone.team, rank);
    }
    mesh.position.set(stone.x || 0, 0, stone.y || 0);
    const angle = stone.rot ?? stone.angle ?? stone.rotation ?? 0;
    // +Y rotation takes +X toward -Z, so negate to match sheet-plane rotation.
    mesh.rotation.y = -angle;
    mesh.visible = stone.alive !== false;
    // Ability aura: only from real state (stone.ability set by the
    // coordinator on the armed/active stone). The trail points
    // opposite the velocity and stretches with speed; a stationary
    // armed stone (aim staging) shows the ring/halo/shell alone.
    const aura = mesh.userData.abilityAura;
    if (aura) {
      const ability = stone.ability || null;
      const on = !!ability && stone.alive !== false;
      aura.visible = on;
      if (on) {
        const colour = abilityColorOf(ability, stone.team);
        for (const mat of mesh.userData.abilityMats) mat.color.set(colour);
        const speed = Math.hypot(stone.vx || 0, stone.vy || 0);
        const trail = mesh.userData.abilityTrail;
        trail.visible = speed > 0.05;
        if (trail.visible) {
          // Local +X along the velocity, countering handle rotation.
          aura.rotation.y = -Math.atan2(stone.vy || 0, stone.vx || 0)
            - mesh.rotation.y;
          trail.scale.x = 0.55 + Math.min(speed, 3) * 0.38;
        } else {
          aura.rotation.y = 0;
        }
      }
    }
  });
  for (const [key, mesh] of pool) {
    if (!seen.has(key)) mesh.visible = false;
  }
  return pool;
}

/** Low-poly curlers in 3D: slim 1.75 m figures with team jackets, gold trim, two separate pant legs, brooms, and delivery, sweeping, skip-pointing and idle poses placed from game state. */



export { syncCurlers3D, createCurler3D };

// World contract (spec section 4): three.js X = sheet x (hack 1.22,
// button 36.02), Z = sheet y, Y = up, ice at Y=0. A figure's local
// forward is +X, up is +Y and its left side is +Z, so a figure facing
// sheet direction angle a (direction cos a, sin a in sheet x/y) gets
// rotation.y = -a. Records report that rotation.y as `yaw`.
//
// Figure contract (FIX6 PART5 slim proportions), all metres:
//   head diameter H = 0.42 x stoneDiameter D (D = 0.50 nominal visual
//   stone) = 0.21, head sphere r 0.105 centre Y 1.63, height 1.75,
//   hair cap + bun + red/gold band, neck r 0.045, jacket shoulder
//   width 0.38 (outer pads 0.46 = 2.19H <= 2.3H) / chest depth 0.22 /
//   waist 0.31 (= 1.48H <= 1.9H) / hem 0.34 spanning
//   Y 0.92..1.47 with gold collar, gold hem stripe and two gold
//   cloud-swirl decals on the back, upper arm capsule r 0.046 length
//   0.28, forearm r 0.040 length 0.26, gold cuff, hand sphere r 0.042
//   skin #E9B98F, pants TWO separate legs, each capsule r 0.054 from hip
//   Y 0.88 to ankle Y 0.08 with a 0.05 gap, colour #1C1A2A, shoes
//   0.26 x 0.10 x 0.07 black with a gold sole (grey-white slider sole
//   on the delivery sliding foot), broom handle r 0.014 length 1.40
//   wood #3A2616, brush head 0.26 x 0.10 x 0.05 coloured by broom
//   style. Teams: hong jacket #E8112D, bach jacket #00A67E (saturated, slight emissive), gold trim, shoulder pads, thicker sleeves, palm+fingers+thumb hands.

const UP_ets_pants_two_legs = new THREE.Vector3(0, 1, 0);
const FINGER = new THREE.Vector3(1, 0, 0);
const tmpDir = new THREE.Vector3();
const tmpMid = new THREE.Vector3();

function setSegment(m, a, b) {
  tmpDir.subVectors(b, a);
  const len = Math.max(0.001, tmpDir.length());
  tmpMid.addVectors(a, b).multiplyScalar(0.5);
  m.position.copy(tmpMid);
  m.quaternion.setFromUnitVectors(UP_ets_pants_two_legs, tmpDir.normalize());
  m.scale.set(1, len / m.userData.nominal, 1);
}

function v(x, y, z) { return new THREE.Vector3(x, y, z); }

// Two gold cloud swirls for the jacket back, drawn on a canvas when a
// DOM is present (browser); plain gold rings stand in headlessly.
function swirlMaterial() {
  if (materialCache.has('swirl')) return materialCache.get('swirl');
  let mat;
  if (typeof document !== 'undefined' && document.createElement) {
    const canvas = document.createElement('canvas');
    canvas.width = 128; canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 128, 128);
    ctx.strokeStyle = '#F2D16B';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i <= 60; i++) {
      const t = i / 60;
      const ang = t * Math.PI * 4.2;
      const r = 6 + t * 46;
      const x = 64 + Math.cos(ang) * r;
      const y = 64 + Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.55, metalness: 0.05, depthWrite: false });
  } else {
    mat = material(GOLD, 0.55);
  }
  materialCache.set('swirl', mat);
  return mat;
}

function buildArm(team, sideName, cosmetics) {
  const group = new THREE.Group();
  group.name = sideName + 'Arm';
  const jacket = jacketMaterial(team);
  // Slim sleeves (upper r 0.032, fore r 0.028), about 30% under the old caps.
  const upper = capsule(group, 0.032, 0.28, jacket, 'upper-arm');
  const fore = capsule(group, 0.028, 0.26, jacket, 'forearm');
  const elbowPad = mesh(group, geometry('elbow', () => new THREE.SphereGeometry(0.03, 10, 8)), jacket, 'elbow');
  const cuff = mesh(group, geometry('cuff', () => new THREE.CylinderGeometry(0.034, 0.034, 0.032, 10)), accentMaterial(team, cosmetics), 'gold-cuff');
  cuff.userData.nominal = 0.032;
  // Hands ~40% smaller than the old 0.046 palm so they stop reading as blocks.
  const hand = new THREE.Group();
  hand.name = 'hand';
  const skin = material(SKIN, 0.5, 0.08);
  const palm = mesh(hand, geometry('palm', () => new THREE.SphereGeometry(0.028, 10, 8)), skin, 'palm');
  palm.scale.set(1.05, 0.72, 0.85);
  const fingers = mesh(hand, geometry('fingers', () => new THREE.BoxGeometry(0.032, 0.018, 0.04)), skin, 'fingers');
  fingers.position.set(0.028, -0.004, 0);
  const thumb = mesh(hand, geometry('thumb', () => new THREE.SphereGeometry(0.012, 8, 6)), skin, 'thumb');
  thumb.position.set(0.012, 0.006, sideName === 'left' ? 0.026 : -0.026);
  group.add(hand);
  return { group, upper, fore, elbowPad, cuff, hand };
}

function buildBroom() {
  const group = new THREE.Group();
  group.name = 'broom';
  // Local origin is the brush centre; the handle runs along +Y from
  // the brush top for its full 1.40 m.
  const brush = mesh(group, geometry('brush', () => new THREE.BoxGeometry(0.1, 0.05, 0.26)),
    material(BRUSH_COLOUR['gold-leaf'], 0.8), 'brush-head');
  const bristles = mesh(group, geometry('bristles', () => new THREE.BoxGeometry(0.09, 0.014, 0.24)),
    material(0x3a2616, 0.8), 'brush-bristles');
  bristles.position.y = -0.03;
  const handle = mesh(group, geometry('handle', () => new THREE.CylinderGeometry(0.014, 0.014, 1.4, 8)),
    material(0x3a2616, 0.8), 'broom-handle');
  handle.position.y = 0.025 + 0.7;
  const cap = mesh(group, geometry('broom-cap', () => new THREE.SphereGeometry(0.02, 8, 6)), material(GOLD, 0.55), 'broom-cap');
  cap.position.y = 1.425;
  return { group, brush, bristles };
}

// One slim curler at the origin facing +X, posed by role (sweeper
// sweeping, skip pointing, thrower delivery slide, anything else
// idle). syncCurlers3D reposes and places the figures it manages.
function createCurler3D(team, role, broomStyleId, cosmetics) {
  const safeTeam = team === 'bach' ? 'bach' : 'hong';
  const figure = new THREE.Group();
  figure.name = 'curler-' + safeTeam + '-' + (role || 'idle');
  const torso = buildTorso(safeTeam, { ...(cosmetics || {}), swirlMaterial: swirlMaterial() });
  const head = buildHead();
  const leftArm = buildArm(safeTeam, 'left', cosmetics);
  const rightArm = buildArm(safeTeam, 'right', cosmetics);
  const leftLeg = buildLeg('left');
  const rightLeg = buildLeg('right');
  const broom = buildBroom();
  figure.add(torso, head, leftArm.group, rightArm.group, leftLeg.group, rightLeg.group, broom.group);
  figure.userData.team = safeTeam;
  figure.userData.cosmeticKey = cosmetics && cosmetics.jacket ? cosmetics.jacket.id : 'lacquer-red';
  figure.userData.role = role || 'idle';
  figure.userData.parts = { torso, head, leftArm, rightArm, leftLeg, rightLeg, broom };
  const pose = role === 'sweeper' ? 'sweeping' : role === 'skip' ? 'pointing' : role === 'thrower' ? 'delivery' : role === 'celebrating' ? 'celebrating' : 'idle';
  applyPose(figure, pose, 0, broomStyleId);
  return figure;
}

// Skeleton for one pose in figure-local metres. Shoulder and head
// points are derived from the hip pivot, torso pitch (degrees forward
// from vertical) and shoulder twist, so every pose shares the same
// 0.38 m shoulder line and 1.63 m standing head centre.
function skeleton(pose, phaseAngle) {
  if (pose === 'delivery') {
    // Real delivery slide (3D FIX3 item 5), NOT a crouch/squat: hip
    // dropped to 0.34 m and torso pitched 78 degrees low over the
    // sliding foot. Sliding (left) foot is flat UNDER the body
    // (ankle x 0.10, below the hip/chest) with the knee driven
    // forward (x 0.38) so thigh and shin form the classic tucked
    // slide; trailing (right) leg is one near-straight line from hip
    // through a low knee (y 0.17) to an ankle at x -0.90 with the toe
    // dragging on the ice. Throwing (right) arm is extended almost
    // straight to the stone handle at local (1.08, 0.17, -0.02);
    // placement puts that hand on the hack stone's handle. The other
    // (left) hand grips a broom used as a stabilizer: brush head flat
    // on the ice beside the sliding foot, shaft angled low back over
    // the trailing leg, grip exactly on the shaft line. Overall
    // toe-to-hand length is about 2.16 m at only about 0.62 m tall,
    // so the silhouette reads as an elongated slide (and clears the
    // >= 220 px aim gate) instead of a squat.
    const brush = v(0.59, 0.037, 0.62);
    const dir = v(-0.80, 0.52, -0.30).normalize();
    return {
      hip: v(0, 0.34, 0), pitch: 78, twist: 6, headTwist: 0,
      legs: {
        left: { hip: v(0, 0.32, 0.09), knee: v(0.38, 0.24, 0.11), ankle: v(0.10, 0.07, 0.11), footAngle: 0, footPitch: 0, slider: true },
        right: { hip: v(0, 0.32, -0.09), knee: v(-0.45, 0.17, -0.10), ankle: v(-0.90, 0.06, -0.10), footAngle: Math.PI, footPitch: 0.65, slider: false },
      },
      arms: {
        left: { elbow: v(0.34, 0.40, 0.35), hand: brush.clone().addScaledVector(dir, 0.52) },
        right: { elbow: v(0.78, 0.30, -0.12), hand: v(1.08, 0.17, -0.02) },
      },
      broom: { brush, dir },
    };
  }
  if (pose === 'sweeping') {
    // Real brushing pose (3D FIX2 D): knees bent (hips dropped, knees
    // pushed forward), torso leaning ~34 degrees into the broom, both
    // hands gripping the handle, brush head on the ice 0.95 m ahead
    // swinging side to side; shoulders twist through the cycle and
    // the grip pushes/pulls along the handle so the arms alternate.
    // The two sweepers run half a cycle apart (see desiredCast), so
    // one brushes left while the other brushes right.
    const swing = Math.sin(phaseAngle);
    const off = swing * SWEEP_SWING;
    const brush = v(0.95, 0.037, off);
    const dir = v(-0.52, 0.85, -off * 0.5).normalize();
    const stride = Math.cos(phaseAngle) * 0.20;
    const push = swing * 0.07; // hands slide along the handle
    return {
      hip: v(0.04, 0.83, 0), pitch: 34, twist: -30 + swing * 14, headTwist: swing * 6,
      legs: {
        left: { hip: v(0.02, 0.81, 0.09), knee: v(stride * 0.5 + 0.20, 0.44, 0.11), ankle: v(stride, 0.08, 0.11), footAngle: 0, footPitch: 0, slider: false },
        right: { hip: v(0.02, 0.81, -0.09), knee: v(-stride * 0.5 + 0.20, 0.44, -0.11), ankle: v(-stride, 0.08, -0.11), footAngle: 0, footPitch: 0, slider: false },
      },
      arms: {
        left: { hand: brush.clone().addScaledVector(dir, 1.14 + push) },
        right: { hand: brush.clone().addScaledVector(dir, 0.86 - push) },
      },
      broom: { brush, dir },
    };
  }
  if (pose === 'pointing') {
    // Skip upright, weight on the left leg, right arm raised and
    // extended pointing at the target spot, broom planted vertically
    // in the left hand with the brush head on the ice (cover read).
    const brush = v(0.28, 0.037, 0.38);
    const dir = v(-0.03, 1, -0.015).normalize();
    return {
      hip: v(0, 0.92, 0), pitch: 4, twist: -6, headTwist: 0,
      legs: {
        left: { hip: v(0, 0.93, 0.087), knee: v(-0.02, 0.5, 0.087), ankle: v(-0.10, 0.07, 0.087), footAngle: 0.1, footPitch: 0, slider: false },
        right: { hip: v(0, 0.93, -0.087), knee: v(-0.04, 0.52, -0.1), ankle: v(-0.14, 0.07, -0.11), footAngle: 0.25, footPitch: 0, slider: false },
      },
      arms: {
        left: { hand: brush.clone().addScaledVector(dir, 0.92) },
        right: { elbow: v(0.34, 1.40, -0.20), hand: v(0.66, 1.30, -0.20) },
      },
      broom: { brush, dir },
    };
  }
  if (pose === 'celebrating' || pose === 'lifting-left' || pose === 'lifting-right') {
    // Cup: both feet planted. Outsiders throw both arms up. The two
    // beside the table reach the near arm forward onto the cup and
    // keep the other arm up. Local +X is the figure front.
    const reach = pose === 'lifting-left' ? 1 : pose === 'lifting-right' ? -1 : 0;
    const upArm = { elbow: v(0.08, 1.52, 0.26), hand: v(0.1, 1.78, 0.34) };
    const upArmR = { elbow: v(0.08, 1.52, -0.26), hand: v(0.1, 1.78, -0.34) };
    const hold = { elbow: v(0.22, 1.18, reach * 0.12), hand: v(0.46, 1.22, reach * 0.16) };
    return {
      hip: v(0, 0.94, 0), pitch: 2, twist: reach * -6, headTwist: 0,
      legs: {
        left: { hip: v(0, 0.93, 0.09), knee: v(0.02, 0.50, 0.10), ankle: v(0.03, 0.07, 0.11), footAngle: 0.08, footPitch: 0, slider: false },
        right: { hip: v(0, 0.93, -0.09), knee: v(-0.01, 0.50, -0.10), ankle: v(-0.02, 0.07, -0.11), footAngle: -0.08, footPitch: 0, slider: false },
      },
      arms: {
        left: reach > 0 ? hold : upArm,
        right: reach < 0 ? hold : upArmR,
      },
      broom: null,
    };
  }
  // Idle standing: arms relaxed, broom held upright beside the body.
  const brush = v(0.18, 0.037, 0.34);
  const dir = v(-0.025, 1, -0.01).normalize();
  return {
    hip: v(0, 0.92, 0), pitch: 2, twist: 0, headTwist: 0,
    legs: {
      left: { hip: v(0, 0.88, 0.087), knee: v(0, 0.48, 0.087), ankle: v(0, 0.08, 0.087), footAngle: 0, footPitch: 0, slider: false },
      right: { hip: v(0, 0.88, -0.087), knee: v(0, 0.48, -0.087), ankle: v(-0.03, 0.08, -0.1), footAngle: 0.15, footPitch: 0, slider: false },
    },
    arms: {
      left: { hand: brush.clone().addScaledVector(dir, 0.9) },
      right: { elbow: v(-0.02, 1.08, -0.26), hand: v(0.05, 0.8, -0.27) },
    },
    broom: { brush, dir },
  };
}

const qPitch = new THREE.Quaternion();
const qTwist = new THREE.Quaternion();
const axisZ = new THREE.Vector3(0, 0, 1);

function applyPose(figure, pose, phaseAngle, broomStyleId) {
  const parts = figure.userData.parts;
  const skel = skeleton(pose, phaseAngle || 0);
  const pitchRad = THREE.MathUtils.degToRad(skel.pitch);
  // Torso direction after pitching forward about Z (local +Y leans
  // toward +X); shoulder line twists about that direction.
  const torsoDir = v(Math.sin(pitchRad), Math.cos(pitchRad), 0);
  qPitch.setFromAxisAngle(axisZ, -pitchRad);
  qTwist.setFromAxisAngle(torsoDir, THREE.MathUtils.degToRad(skel.twist));
  parts.torso.position.copy(skel.hip);
  parts.torso.quaternion.copy(qTwist).multiply(qPitch);
  // Head centre 0.71 m along the torso from the hip pivot: standing
  // that is 0.92 + 0.71 = 1.63, the spec head centre. The head keeps
  // most of the pitch but only a little of the shoulder twist.
  parts.head.position.copy(skel.hip).addScaledVector(torsoDir, 0.71);
  qTwist.setFromAxisAngle(torsoDir, THREE.MathUtils.degToRad(skel.headTwist));
  parts.head.quaternion.copy(qTwist).multiply(qPitch);
  const shoulderCentre = skel.hip.clone().addScaledVector(torsoDir, 0.5);
  const shoulderAxis = v(0, 0, 1).applyAxisAngle(torsoDir, THREE.MathUtils.degToRad(skel.twist));
  const shoulders = {
    left: shoulderCentre.clone().addScaledVector(shoulderAxis, 0.19),
    right: shoulderCentre.clone().addScaledVector(shoulderAxis, -0.19),
  };
  for (const side of ['left', 'right']) {
    const arm = side === 'left' ? parts.leftArm : parts.rightArm;
    const spec = skel.arms[side];
    const shoulder = shoulders[side];
    const elbow = spec.elbow || shoulder.clone().add(spec.hand).multiplyScalar(0.5)
      .add(v(-0.04, -0.1, side === 'left' ? 0.09 : -0.09));
    setSegment(arm.upper, shoulder, elbow);
    setSegment(arm.fore, elbow, spec.hand);
    if (arm.elbowPad) arm.elbowPad.position.copy(elbow);
    // Gold cuff just behind the wrist, hand sphere on the grip point.
    const wrist = spec.hand.clone().addScaledVector(tmpDir.subVectors(spec.hand, elbow).normalize(), -0.045);
    arm.cuff.position.copy(wrist);
    arm.cuff.quaternion.setFromUnitVectors(UP_ets_pants_two_legs, tmpDir);
    arm.hand.position.copy(spec.hand);
    arm.hand.quaternion.setFromUnitVectors(FINGER, tmpDir);
    const leg = side === 'left' ? parts.leftLeg : parts.rightLeg;
    const legSpec = skel.legs[side];
    setSegment(leg.thigh, legSpec.hip, legSpec.knee);
    setSegment(leg.shin, legSpec.knee, legSpec.ankle);
    leg.shoe.position.set(
      legSpec.ankle.x + Math.cos(legSpec.footAngle) * 0.05,
      // Flat shoe centre 0.035; a pitched toe-down shoe lifts so its
      // lowest corner stays on the ice instead of sinking through it.
      Math.sin(Math.abs(legSpec.footPitch)) * 0.13 + Math.cos(legSpec.footPitch) * 0.035,
      legSpec.ankle.z + Math.sin(legSpec.footAngle) * 0.05,
    );
    leg.shoe.rotation.order = 'YZX';
    leg.shoe.rotation.set(0, -legSpec.footAngle, legSpec.footPitch);
    leg.sole.material = legSpec.slider ? material(0xe8ecef, 0.8) : material(GOLD, 0.55);
  }
  if (skel.broom) {
    parts.broom.group.visible = true;
    parts.broom.brush.material = material(BRUSH_COLOUR[broomStyleId] || BRUSH_COLOUR['gold-leaf'], 0.8);
    // Basis: +Y along the handle, brush width (local Z) kept across
    // the sheet as far as the handle tilt allows.
    const yAxis = skel.broom.dir.clone().normalize();
    let zAxis = v(0, 0, 1).addScaledVector(yAxis, -yAxis.z);
    if (zAxis.lengthSq() < 0.001) zAxis = v(1, 0, 0).addScaledVector(yAxis, -yAxis.x);
    zAxis.normalize();
    const xAxis = new THREE.Vector3().crossVectors(yAxis, zAxis);
    const basis = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);
    parts.broom.group.position.copy(skel.broom.brush);
    parts.broom.group.quaternion.setFromRotationMatrix(basis);
    // The brush head itself stays flat on the ice however the handle
    // tilts into it, so counter-rotate brush and bristles.
    const flat = parts.broom.group.quaternion.clone().invert();
    parts.broom.brush.quaternion.copy(flat);
    parts.broom.bristles.quaternion.copy(flat);
  } else {
    parts.broom.group.visible = false;
  }
  figure.userData.pose = pose;
}

// Deterministic sweeping phase: frozen shots hold state.broomPhase
// fixed; live play runs the 0.36 s cycle off state.clock.
function sweepPhaseAngle(state) {
  if (state.shotName || state.frozen) return state.broomPhase || 0;
  if (typeof state.clock === 'number') return state.clock * (Math.PI * 2 / SWEEP_PERIOD);
  return state.broomPhase || 0;
}

function aliveStones(state) {
  return (state.stones || []).filter((s) => s && s.alive !== false && typeof s.x === 'number');
}

function clearOfStones(x, z, stones, skip, minDist) {
  let worst = Infinity;
  for (const s of stones) {
    if (s === skip) continue;
    worst = Math.min(worst, Math.hypot(s.x - x, s.y - z));
  }
  return worst >= minDist ? worst : -1;
}

// Desired cast for the current state. Cover and replay (slide with a
// delivery stone) get two sweepers beside the moving stone with
// brush heads ahead of it plus the skip behind the house; aim gets
// exactly one thrower in the delivery slide at the hack stone plus
// the skip; cup, over and every other phase get a skip and an idle
// figure near the house and never a thrower.
function desiredCast(state) {
  const throwerTeam = state.thrower === 'bach' ? 'bach' : 'hong';
  const otherTeam = throwerTeam === 'hong' ? 'bach' : 'hong';
  const shot = state.shotName || null;
  const phase = state.phase || '';
  const stones = aliveStones(state);
  const cast = [];
  const skipZ = state.delivery ? Math.max(-0.62, Math.min(0.62, state.delivery.y * 0.5)) : 0;
  const addSkip = (z, x) => cast.push({
    key: 'skip:' + throwerTeam + ':0', role: 'skip', team: throwerTeam, pose: 'pointing',
    x: x == null ? TEE_X + HOUSE_R + 0.5 : x, z: z == null ? skipZ : z, yaw: Math.PI, phaseAngle: 0,
  });

  const speed = state.delivery ? Math.hypot(state.delivery.vx || 0, state.delivery.vy || 0) : 0;
  const stoneMoving = !!(state.delivery && (shot === 'cover' || speed > 0.12 || (state.delivery.moving && shot !== 'replay')));
  const sliding = stoneMoving && state.delivery;
  if (sliding) {
    const stone = state.delivery;
    const speed = Math.hypot(stone.vx || 0, stone.vy || 0);
    let angle = speed > 0.15 ? Math.atan2(stone.vy || 0, stone.vx || 0) : 0;
    angle = Math.max(-0.6, Math.min(0.6, angle));
    const fwd = { x: Math.cos(angle), z: Math.sin(angle) };
    const side = { x: -Math.sin(angle), z: Math.cos(angle) };
    const basePhase = sweepPhaseAngle(state);
    [1, -1].forEach((sign, slot) => {
      // Swing toward the stone. The default half-cycle puts the
      // near sweeper's brush further out, so the head reads beside
      // the body instead of on the ice in front of the rock.
      const phaseAngle = basePhase + (slot === 0 ? Math.PI : 0);
      const off = Math.sin(phaseAngle) * SWEEP_SWING;
      // Brush just ahead of the stone and a stone-width off the line.
      // Root is the inverse of the pose (brush at local x 0.95, z off).
      let brushX = stone.x + fwd.x * 0.42 + side.x * 0.32 * sign;
      let brushZ = stone.y + fwd.z * 0.42 + side.z * 0.32 * sign;
      for (let step = 0; step < 5; step++) {
        if (clearOfStones(brushX, brushZ, stones, stone, 0.36) >= 0) break;
        brushX += fwd.x * 0.14;
        brushZ += fwd.z * 0.14;
      }
      const x = brushX - fwd.x * 0.95 - side.x * off;
      const z = Math.max(-1.85, Math.min(1.85, brushZ - fwd.z * 0.95 - side.z * off));
      cast.push({
        key: 'sweeper:' + throwerTeam + ':' + slot, role: 'sweeper', team: throwerTeam, pose: 'sweeping',
        x, z, yaw: -angle, phaseAngle,
      });
    });
    // Skip near-side behind the house so the House Cam PiP never
    // occludes the torso in the close broadcast/replay cameras.
    addSkip(shot === 'cover' || shot === 'replay' ? 1.35 : undefined,
      shot === 'cover' || shot === 'replay' ? 37.4 : undefined);
    return cast;
  }

  if (shot === 'aim' || phase === 'aim') {
    const hackStone = (state.aimThrower && state.aimThrower.stone)
      || stones.find((s) => s.atHack)
      || { x: HACK_X, y: 0 };
    // Throwing hand sits at local (1.08, -0.02) in sheet x/y, so the
    // root goes that far behind the hack stone and the hand lands on
    // its handle; the other hand holds the broom as a stabilizer.
    cast.push({
      key: 'thrower:' + throwerTeam + ':0', role: 'thrower', team: throwerTeam, pose: 'delivery',
      x: hackStone.x - 1.08, z: hackStone.y + 0.02, yaw: 0, phaseAngle: 0,
    });
    // Near side of the house, inside the frame. Local +X is the
    // pointing arm; yaw aims it at the draw rest (37.21, -0.14).
    const skipX = 37.15;
    const skipZ = 1.28;
    const aimX = 37.21 - skipX;
    const aimZ = -0.14 - skipZ;
    cast.push({
      key: 'skip:' + throwerTeam + ':0', role: 'skip', team: throwerTeam, pose: 'pointing',
      x: skipX, z: skipZ, yaw: Math.atan2(-aimZ, aimX), phaseAngle: 0,
    });
    return cast;
  }

  if (shot === 'cup') {
    // Cup camera sits on the near side (+Z) looking toward -Z.
    // Local +X is the figure front; yaw -π/2 sends that front to world
    // +Z, toward the camera. Four winners stand on the ice between
    // the hog (29.62) and the house (34.19), clear of every stone.
    // The two inner curl ers flank the walkway trophy and reach for it.
    const spots = [
      { x: 30.45, z: 1.88, pose: 'celebrating' },
      { x: 31.05, z: 2.14, pose: 'lifting-right' },
      { x: 31.95, z: 2.14, pose: 'lifting-left' },
      { x: 32.60, z: 1.90, pose: 'celebrating' },
    ];
    spots.forEach((spot, i) => {
      cast.push({
        key: 'celebrating:' + throwerTeam + ':' + i, role: 'celebrating',
        team: throwerTeam, pose: spot.pose,
        x: spot.x, z: spot.z, yaw: -Math.PI / 2, phaseAngle: 0,
      });
    });
    return cast;
  }
  if (shot === 'replay') {
    addSkip(1.35, 37.4);
    return cast;
  }
  addSkip(0.62);
  cast.push({
    key: 'idle:' + otherTeam + ':0', role: 'idle', team: otherTeam, pose: 'idle',
    x: TEE_X + HOUSE_R + 0.5, z: -0.95, yaw: Math.PI, phaseAngle: 0,
  });
  return cast;
}

function boxRecord(box) {
  const r = (n) => Math.round(n * 10000) / 10000;
  return {
    min: [r(box.min.x), r(box.min.y), r(box.min.z)],
    max: [r(box.max.x), r(box.max.y), r(box.max.z)],
  };
}

// Sync the people group to the game state: figures are created or
// reused keyed by role + team (+ slot for the two sweepers), extras
// are removed, and one record per person is returned with world
// AABBs for every part, the brush head and the whole figure. Sheet
// coordinates: record x/z are world X/Z, yaw is rotation.y.
function syncCurlers3D(group, state) {
  if (!group) return [];
  const safeState = state || {};
  if (!group.userData.__curlers3D) group.userData.__curlers3D = new Map();
  const figures = group.userData.__curlers3D;
  const cosmetics = cosmeticsForState(safeState);
  const cast = desiredCast(safeState);
  const wanted = new Set();
  const placed = [];
  for (const spec of cast) {
    wanted.add(spec.key);
    let figure = figures.get(spec.key);
    // FIX2 F6: re-equipping a jacket pattern rebuilds the Hong figures
    // so the new trim is really on the model, not just in the panel.
    if (figure && spec.team === 'hong'
      && figure.userData.cosmeticKey !== cosmetics.jacket.id) {
      group.remove(figure);
      figures.delete(spec.key);
      figure = null;
    }
    if (!figure) {
      figure = createCurler3D(spec.team, spec.role, safeState.broomStyleId, cosmetics);
      figures.set(spec.key, figure);
    }
    if (figure.parent !== group) group.add(figure);
    figure.position.set(spec.x, 0, spec.z);
    figure.rotation.set(0, spec.yaw, 0);
    applyPose(figure, spec.pose, spec.phaseAngle, safeState.broomStyleId);
    placed.push({ spec, figure });
  }
  for (const [key, figure] of [...figures]) {
    if (!wanted.has(key)) {
      group.remove(figure);
      figures.delete(key);
    }
  }
  group.updateWorldMatrix(true, true);
  return placed.map(({ spec, figure }) => {
    const parts = figure.userData.parts;
    const partGroups = {
      head: parts.head,
      torso: parts.torso,
      leftLeg: parts.leftLeg.group,
      rightLeg: parts.rightLeg.group,
      broom: parts.broom.group.visible ? parts.broom.group : null,
      leftArm: parts.leftArm.group,
      rightArm: parts.rightArm.group,
    };
    const partBoxes = {};
    const whole = new THREE.Box3();
    for (const [name, partGroup] of Object.entries(partGroups)) {
      if (!partGroup) { partBoxes[name] = null; continue; }
      const box = new THREE.Box3().setFromObject(partGroup, true);
      partBoxes[name] = boxRecord(box);
      whole.union(box);
    }
    const broomHead = parts.broom.group.visible
      ? boxRecord(new THREE.Box3().setFromObject(parts.broom.brush, true))
      : null;
    return {
      role: spec.role,
      team: spec.team,
      pose: spec.pose,
      x: Math.round(spec.x * 10000) / 10000,
      z: Math.round(spec.z * 10000) / 10000,
      yaw: Math.round(spec.yaw * 10000) / 10000,
      heightM: Math.round((whole.max.y - whole.min.y) * 10000) / 10000,
      // Whole-figure extents (3D FIX3 item 5): the delivery slide is
      // elongated along sheet x, so lengthM is the toe-to-hand span
      // the aim >= 220 px gate projects; depthM is the z span.
      lengthM: Math.round((whole.max.x - whole.min.x) * 10000) / 10000,
      depthM: Math.round((whole.max.z - whole.min.z) * 10000) / 10000,
      shoulderM: SHOULDER_W,
      waistM: WAIST_W,
      headDiameterM: HEAD_D,
      shoulderHeadRatio: Math.round((SHOULDER_W / HEAD_D) * 10000) / 10000,
      waistHeadRatio: Math.round((WAIST_W / HEAD_D) * 10000) / 10000,
      jacketPattern: spec.team === 'hong' ? cosmetics.jacket.id : null,
      jacketAccent: spec.team === 'hong' ? cosmetics.jacket.accent : null,
      broomHeadId: safeState.broomStyleId || cosmetics.broom.id,
      parts: partBoxes,
      broomHead,
      bboxWorld: boxRecord(whole),
    };
  });
}

/** Five bright hall landmarks (FIX6 PART5): monumental 3D Đà Lạt chalet
 * + pine ridges, Hà Nội Khuê Văn Các red pavilion, Huế golden citadel
 * gate, Hội An lantern shophouse / Cửu Long lotus pavilion, framing the
 * house from the far boards and the house end wall. Sunlit skies, raised
 * hemisphere/sun, NO fog, NO mist, NO haze in any hall; ice stays crisp. */



export { HALL_ATMOSPHERES, buildHallAtmosphere, applyHallAtmosphere };

/**
 * Per-hall atmosphere table. `sky` is the scene background colour, `skyTop` /
 * `skyBottom` paint the backdrop gradient, and `hemisphere` / `sun` drive
 * the arena lights. FIX6 PART5: `fog` is null in every hall (zero haze)
 * and intensities stay high, Huế included, so the ice never goes muddy.
 */
const HALL_ATMOSPHERES = Object.freeze({
  'da-lat': Object.freeze({
    id: 'da-lat',
    name: 'Đà Lạt Pine Sheet',
    sky: '#BFE3F2',
    skyTop: '#BFE3F2',
    skyBottom: '#EDF7EC',
    fog: null,
    hemisphere: Object.freeze({ sky: '#EAF6FF', ground: '#B9CBA8', intensity: 1.15 }),
    sun: Object.freeze({ color: '#FFF6E0', intensity: 2.4 }),
    accent: '#2E6B4F', iceTint: '#EEF6FC',
  }),
  'ha-noi': Object.freeze({
    id: 'ha-noi',
    name: 'Hà Nội Red Pavilion',
    sky: '#FFD9A0',
    skyTop: '#FFD9A0',
    skyBottom: '#FFF1D4',
    fog: null,
    hemisphere: Object.freeze({ sky: '#FFF0D6', ground: '#C89B6A', intensity: 1.15 }),
    sun: Object.freeze({ color: '#FFE3B0', intensity: 2.5 }),
    accent: '#A51F16', iceTint: '#EEF6FC',
  }),
  hue: Object.freeze({
    id: 'hue',
    name: 'Huế Imperial Rink',
    sky: '#FFD9A8',
    skyTop: '#FFE9C4',
    skyBottom: '#FFF6E0',
    fog: null,
    hemisphere: Object.freeze({ sky: '#FFF0D6', ground: '#D9B98A', intensity: 1.15 }),
    sun: Object.freeze({ color: '#FFDF9E', intensity: 2.5 }),
    accent: '#D4A238', iceTint: '#EEF6FC',
  }),
  'hoi-an': Object.freeze({
    id: 'hoi-an',
    name: 'Hội An Lantern Sheet',
    sky: '#FFC98A',
    skyTop: '#FFD9A3',
    skyBottom: '#FFF0D2',
    fog: null,
    hemisphere: Object.freeze({ sky: '#FFEFD2', ground: '#C79A5E', intensity: 1.18 }),
    sun: Object.freeze({ color: '#FFDF9E', intensity: 2.5 }),
    accent: '#E8B33C', iceTint: '#EEF6FC',
  }),
  'cuu-long': Object.freeze({
    id: 'cuu-long',
    name: 'Cửu Long River Hall',
    sky: '#FFB36B',
    skyTop: '#FFB36B',
    skyBottom: '#FFE3B3',
    fog: null,
    hemisphere: Object.freeze({ sky: '#FFE8C4', ground: '#B98A5A', intensity: 1.15 }),
    sun: Object.freeze({ color: '#FFCE8A', intensity: 2.4 }),
    accent: '#E8B33C', iceTint: '#EEF6FC',
  }),
});

const HALL_ALIASES = {
  dalat: 'da-lat', 'da_lat': 'da-lat', 'đà lạt': 'da-lat',
  hanoi: 'ha-noi', 'ha_noi': 'ha-noi', 'hà nội': 'ha-noi',
  'huế': 'hue',
  hoian: 'hoi-an', 'hội an': 'hoi-an',
  cuulong: 'cuu-long', 'cuu_long': 'cuu-long', 'cửu long': 'cuu-long',
};

function hallFor(hallId) {
  const key = String(hallId || 'da-lat').toLowerCase();
  return HALL_ATMOSPHERES[key] || HALL_ATMOSPHERES[HALL_ALIASES[key]] || HALL_ATMOSPHERES['da-lat'];
}

// Deterministic PRNG (mulberry32) so every capture paints identically.
function seeded_hue_lanterns_hoian(seed) {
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
  const tex = canvasTexture_hue_lanterns_hoian(1024, 288, (ctx, w, h) => paintBackdrop(ctx, w, h, hall));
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
  else if (hall.id === 'hoi-an') paintHoiAn(ctx, w, h);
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
  const rand = seeded_hue_lanterns_hoian(20270111);
  // Soft morning sun glow, upper left.
  const sun = ctx.createRadialGradient(w * 0.18, h * 0.2, 4, w * 0.18, h * 0.2, h * 0.55);
  sun.addColorStop(0, 'rgba(255,250,220,0.85)');
  sun.addColorStop(1, 'rgba(255,250,220,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, w, h);
  // Rolling pine hills, far then near.
  for (const [base, amp, colour] of [[0.72, 0.1, '#245943'], [0.86, 0.08, '#1A4233']]) {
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
  for (let i = 0; i < 46; i++) pine(ctx, rand() * w, h * (0.8 + rand() * 0.06), h * (0.16 + rand() * 0.14), '#245943');
  for (let i = 0; i < 34; i++) pine(ctx, rand() * w, h * (0.97 + rand() * 0.03), h * (0.3 + rand() * 0.24), '#1A4233');
  // FIX6 PART5: no mist bands — crisp sunlit mountain morning.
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
  const rand = seeded_hue_lanterns_hoian(20270112);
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
  const rand = seeded_hue_lanterns_hoian(20270113);
  // Bright imperial morning sun (FIX6 PART5: no indigo night, no haze).
  const sun = ctx.createRadialGradient(w * 0.82, h * 0.2, 6, w * 0.82, h * 0.2, h * 0.45);
  sun.addColorStop(0, 'rgba(255,244,205,0.95)');
  sun.addColorStop(0.3, 'rgba(255,217,140,0.45)');
  sun.addColorStop(1, 'rgba(255,217,140,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#FFF3CF';
  ctx.beginPath();
  ctx.arc(w * 0.82, h * 0.2, h * 0.06, 0, Math.PI * 2);
  ctx.fill();
  // Golden-ochre citadel walls with imperial red roofs.
  let x = -30;
  while (x < w + 30) {
    const bw = 150 + rand() * 130;
    const wallTop = h * (0.62 + rand() * 0.1);
    ctx.fillStyle = '#D4A238';
    ctx.fillRect(x, wallTop, bw, h - wallTop);
    tiledRoof(ctx, x + bw / 2, wallTop - h * 0.18, bw * 1.22, h * 0.18, '#8C1D18');
    // Three arched portals per gate block.
    ctx.fillStyle = '#5C140F';
    for (let a = 0; a < 3; a++) {
      const ax = x + bw * (0.25 + a * 0.25);
      ctx.beginPath();
      ctx.arc(ax, wallTop + h * 0.16, bw * 0.07, Math.PI, 0);
      ctx.rect(ax - bw * 0.07, wallTop + h * 0.16, bw * 0.14, h);
      ctx.fill();
    }
    // Festive pennant dots along the eaves.
    for (let px = x + 12; px < x + bw - 8; px += 26) {
      ctx.fillStyle = ['#FF4B3E', '#FFC94A', '#1FA88B'][Math.floor(rand() * 3)];
      ctx.beginPath();
      ctx.moveTo(px, wallTop - 4); ctx.lineTo(px + 12, wallTop - 4);
      ctx.lineTo(px + 6, wallTop + 12); ctx.closePath(); ctx.fill();
    }
    x += bw + 10;
  }
}

/** Hội An old town: mustard shophouse walls, tiled roofs, lantern rows. */
function paintHoiAn(ctx, w, h) {
  const rand = seeded_hue_lanterns_hoian(20270116);
  const sun = ctx.createRadialGradient(w * 0.72, h * 0.22, 6, w * 0.72, h * 0.22, h * 0.5);
  sun.addColorStop(0, 'rgba(255,240,200,0.9)');
  sun.addColorStop(1, 'rgba(255,240,200,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, w, h);
  let x = -16;
  while (x < w + 16) {
    const bw = 92 + rand() * 74;
    const wallTop = h * (0.46 + rand() * 0.12);
    ctx.fillStyle = ['#E8B33C', '#DFA32E', '#F2C14E', '#E39A2D'][Math.floor(rand() * 4)];
    ctx.fillRect(x, wallTop, bw, h - wallTop);
    ctx.fillStyle = 'rgba(90,55,20,0.62)';
    for (let wy = wallTop + 16; wy < h - 22; wy += 34) {
      for (let wx = x + 12; wx < x + bw - 16; wx += 30) ctx.fillRect(wx, wy, 15, 21);
    }
    tiledRoof(ctx, x + bw / 2, wallTop - h * 0.13, bw * 1.16, h * 0.13, '#6E4A30');
    x += bw + 5;
  }
  // Silk lantern strings across the old-town frontage.
  for (const [ly, sag] of [[0.30, 0.05], [0.42, 0.04]]) {
    for (let i = 0; i < 42; i++) {
      const lx = (i + 0.5) * (w / 42);
      const yy = h * (ly + Math.sin(i * 0.9) * sag);
      ctx.fillStyle = ['#FF4B3E', '#FFC94A', '#1FA88B'][i % 3];
      ctx.beginPath();
      ctx.ellipse(lx, yy, 7, 9, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function paintCuuLong(ctx, w, h) {
  const rand = seeded_hue_lanterns_hoian(20270114);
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
function canvasTexture_hue_lanterns_hoian(width, height, draw) {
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

let glowTexture_hue_lanterns_hoian = null;
function lanternGlowTexture() {
  if (!glowTexture_hue_lanterns_hoian) {
    glowTexture_hue_lanterns_hoian = canvasTexture_hue_lanterns_hoian(128, 128, (ctx, w, h) => {
      const g = ctx.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(255,255,255,0.9)');
      g.addColorStop(0.35, 'rgba(255,255,255,0.35)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });
  }
  return glowTexture_hue_lanterns_hoian;
}

// ------------------------------------------------------------------ lanterns
const LANTERN_RED = '#FF4B3E';
const LANTERN_GOLD = '#FFC94A';
const LANTERN_TEAL = '#1FA88B';
const lanternGeo = new THREE.SphereGeometry(1, 12, 10);
const lanternMats = {
  [LANTERN_RED]: new THREE.MeshStandardMaterial({
    color: LANTERN_RED, emissive: LANTERN_RED, emissiveIntensity: 1.6, roughness: 0.5,
  }),
  [LANTERN_GOLD]: new THREE.MeshStandardMaterial({
    color: LANTERN_GOLD, emissive: LANTERN_GOLD, emissiveIntensity: 1.6, roughness: 0.5,
  }),
  [LANTERN_TEAL]: new THREE.MeshStandardMaterial({
    color: LANTERN_TEAL, emissive: LANTERN_TEAL, emissiveIntensity: 1.4, roughness: 0.5,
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
    const colour = [LANTERN_RED, LANTERN_GOLD, LANTERN_TEAL][i % 3];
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
  // FIX6 PART5: mist sheets removed (zero haze). Kept as an empty
  // group so existing wiring/callers stay valid.
  const g = new THREE.Group();
  g.name = 'da-lat-clear-air';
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
const LED_TEXT = 'SƠN MÀI CURLING';

function paintLedPhrase(ctx, w, h, u0, u1) {
  const x0 = u0 * w;
  const x1 = u1 * w;
  const maxW = (x1 - x0) * 0.92;
  let size = Math.floor(h * 0.62);
  ctx.fillStyle = '#FFD95E';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `bold ${size}px system-ui, sans-serif`;
  while (size > 18 && ctx.measureText(LED_TEXT).width > maxW) {
    size -= 2;
    ctx.font = `bold ${size}px system-ui, sans-serif`;
  }
  ctx.fillText(LED_TEXT, (x0 + x1) / 2, h / 2 + 1);
}

function ledTextureFix2() {
  // The side board is one 32 m plane, world x 13..45, u = (x - 13) / 32.
  // Shots 1–3: the scoreboard covers screen x < 708 and the house cam
  // starts at x 1040, so the fully visible slice is world x 35.15–37.00.
  // The cup camera's open slice (right of its scoreboard, left of the
  // house cam) is world x 33.00–34.15, which the overhead scoreboard hides.
  const tex = canvasTexture_hue_lanterns_hoian(4096, 128, (ctx, w, h) => {
    ctx.fillStyle = '#101828';
    ctx.fillRect(0, 0, w, h);
    paintLedPhrase(ctx, w, h, 0.6250, 0.6609); // cup, world x 33.00–34.15
    paintLedPhrase(ctx, w, h, 0.6922, 0.7500); // shots 1–3, world x 35.15–37.00
  });
  if (tex) {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.repeat.set(1, 1);
    tex.offset.set(0, 0);
  }
  return tex;
}

function ledPhraseTexture() {
  const tex = canvasTexture_hue_lanterns_hoian(1024, 128, (ctx, w, h) => {
    ctx.fillStyle = '#101828';
    ctx.fillRect(0, 0, w, h);
    paintLedPhrase(ctx, w, h, 0.06, 0.94);
  });
  if (tex) tex.repeat.set(1, 1);
  return tex;
}

function buildLedBoards_hue_lanterns_hoian() {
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
  const endTex = ledPhraseTexture();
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
  const tex = canvasTexture_hue_lanterns_hoian(1536, 320, (ctx, w, h) => paintBackdrop(ctx, w, h, hall));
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
    // Big windows with pine hills, wooden truss top beam.
    const frame = stdMat('#5A3A22', 0.8);
    const glassTex = canvasTexture_hue_lanterns_hoian(256, 320, (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#DFF2FA'); grad.addColorStop(1, '#EDF7EC');
      ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#4E8A66';
      ctx.beginPath(); ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 16) ctx.lineTo(x, h * 0.68 - Math.sin(x * 0.05) * 20);
      ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
      for (let i = 0; i < 12; i++) pine(ctx, 16 + i * 20, h * 0.94, 90 + (i % 4) * 18, '#1A4233');
    });
    // FIX7 PART4 pine-ridge mural band on the stands fascia below the
    // slim crowd (far windows projected above the cover frame).
    for (const x of [25, 29, 33, 37, 41]) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 0.58),
        new THREE.MeshBasicMaterial({ map: glassTex || undefined, fog: false }));
      win.position.set(x, 0.55, -2.72); win.name = 'dalat-window';
      g.add(win);
      g.add(boxMesh(3.9, 0.07, 0.08, frame, x, 0.87, -2.70));
      g.add(boxMesh(3.9, 0.07, 0.08, frame, x, 0.23, -2.70));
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
    // Golden citadel gate + glowing silk lantern rows + warm pools.
    const dark = stdMat('#D4A238', 0.7);
    g.add(boxMesh(2.2, 2.6, 0.5, dark, 33.2, 1.3, -6.75, 'citadel-gate'));
    g.add(boxMesh(2.2, 2.6, 0.5, dark, 38.8, 1.3, -6.75, 'citadel-gate'));
    g.add(boxMesh(7.8, 0.9, 0.5, dark, 36, 2.95, -6.75, 'citadel-gate-top'));
    const roof = boxMesh(8.6, 0.16, 1.3, stdMat('#8C1D18', 0.7), 36, 3.55, -6.6, 'citadel-roof');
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
    const rand = seeded_hue_lanterns_hoian(20270115);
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
  const rand = seeded_hue_lanterns_hoian(20270201);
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
    const tex = canvasTexture_hue_lanterns_hoian(128, 512, (ctx, w, h) => {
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
    const tex = canvasTexture_hue_lanterns_hoian(256, 170, (ctx, w, h) => {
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
    g.add(limbMesh(new THREE.Vector3(x, 5.0, -6.2), new THREE.Vector3(x, 5.0, 4.2), 0.08, beam));
    g.add(limbMesh(new THREE.Vector3(x, 5.55, -6.2), new THREE.Vector3(x, 5.55, 4.2), 0.06, beam));
    for (let z = -6; z < 4; z += 1.7) {
      g.add(limbMesh(new THREE.Vector3(x, 5.0, z), new THREE.Vector3(x, 5.55, z + 1.7), 0.03, beam));
    }
    for (const z of [-1.8, 1.6]) {
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.2, 0.34, 12), stdMat('#1B2432', 0.4));
      lamp.position.set(x, 4.8, z); lamp.name = 'spotlight';
      g.add(lamp);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(2.1, 4.8, 24, 1, true),
        new THREE.MeshBasicMaterial({ color: '#FFDF9E', transparent: true, opacity: 0.03,
          blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      cone.position.set(x, 2.4, z * 0.7);
      cone.renderOrder = 3;
      cone.name = 'light-cone';
      g.add(cone);
    }
  }
  return g;
}


// ------------------------------------------------- FIX6 PART5 landmarks
// Monumental hall landmark in local XY (width along +x, front = +z),
// built once per placement: side placement (z=-8.2, x=36 house centre,
// behind the far boards/stands) frames broadcast/cover; end placement
// (x=44.9, rotated to face -x down the sheet) frames aim/replay/cup.
// Height 7-9 m so it fills the upper 18-25% of frame, never the ice.
function roofTier(g, w, y, mat, trim) {
  const slab = boxMesh(w, 0.16, 1.15, mat, 0, y, 0, 'landmark-roof');
  slab.rotation.x = 0.30;
  g.add(slab);
  g.add(boxMesh(w * 0.72, 0.18, 0.34, trim, 0, y + 0.34, -0.18, 'landmark-ridge'));
  for (const side of [-1, 1]) { // upturned eave tips
    const tip = boxMesh(0.85, 0.13, 0.9, mat, side * (w / 2 + 0.18), y + 0.22, 0.05, 'landmark-eave-tip');
    tip.rotation.z = side * 0.55;
    tip.rotation.x = 0.30;
    g.add(tip);
  }
}
function archPortal(g, x, w, h, mat, frame, yOff = 0) {
  g.add(boxMesh(w + 0.22, h + 0.2, 0.14, frame, x, yOff + h / 2, 0.34, 'landmark-portal-frame'));
  g.add(boxMesh(w, h, 0.16, mat, x, yOff + h / 2, 0.38, 'landmark-portal'));
  const arch = new THREE.Mesh(new THREE.CylinderGeometry(w / 2, w / 2, 0.16, 18, 1, false, 0, Math.PI), mat);
  arch.rotation.x = Math.PI / 2;
  arch.rotation.z = Math.PI / 2;
  arch.position.set(x, yOff + h, 0.38);
  arch.name = 'landmark-portal-arch';
  g.add(arch);
}
function buildLandmark(hall) {
  const g = new THREE.Group();
  g.name = `landmark-${hall.id}`;
  const gold = stdMat('#E8B33C', 0.4, { metalness: 0.35, emissive: '#7A5510', emissiveIntensity: 0.22 });
  const cream = stdMat('#FFF1D4', 0.75);
  const timber = stdMat('#6E4A2F', 0.8);
  if (hall.id === 'da-lat') {
    // Layered emerald pine ridges flanking a cream/terracotta chalet.
    for (const [x, hgt, col] of [[-5.9, 7.2, '#245943'], [-4.7, 5.9, '#1A4233'],
      [4.8, 6.3, '#245943'], [6.0, 7.5, '#1A4233'], [-3.6, 4.8, '#245943'], [3.7, 5.0, '#1A4233']]) {
      const pineCone = new THREE.Mesh(new THREE.ConeGeometry(hgt * 0.19, hgt, 10), stdMat(col, 0.85));
      pineCone.position.set(x, hgt / 2, -0.55);
      pineCone.scale.z = 0.55; // flattened ridge silhouette, clear of stands/backdrop
      pineCone.name = 'landmark-pine-ridge';
      g.add(pineCone);
    }
    g.add(boxMesh(6.6, 3.6, 0.7, cream, 0, 1.8, 0, 'landmark-chalet'));
    for (const x of [-3.1, -1.55, 0, 1.55, 3.1]) g.add(boxMesh(0.22, 3.6, 0.12, timber, x, 1.8, 0.4));
    g.add(boxMesh(6.6, 0.24, 0.12, timber, 0, 3.45, 0.4));
    for (const x of [-2.3, 0, 2.3]) { // lit windows + pine-cone sconces
      g.add(boxMesh(1.05, 1.5, 0.1, stdMat('#FFD95E', 0.4, { emissive: '#FFB84A', emissiveIntensity: 0.85 }), x, 1.9, 0.42, 'landmark-window'));
      const sconce = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8),
        stdMat('#FFC94A', 0.45, { emissive: '#FF9E2C', emissiveIntensity: 1.5 }));
      sconce.scale.y = 1.35;
      sconce.position.set(x + 0.85, 2.9, 0.55);
      sconce.name = 'landmark-pinecone-sconce';
      g.add(sconce);
    }
    // Steep terracotta gable: two slabs to a gold ridge.
    for (const side of [-1, 1]) {
      const slab = boxMesh(4.35, 0.18, 1.25, stdMat('#B85C38', 0.75), side * 1.72, 4.85, 0, 'landmark-gable');
      slab.rotation.z = side * -0.72;
      slab.rotation.x = 0.18;
      g.add(slab);
    }
    g.add(boxMesh(0.34, 0.3, 0.5, gold, 0, 6.15, -0.1, 'landmark-ridge'));
    const gable = new THREE.Mesh(new THREE.ConeGeometry(1.9, 2.1, 4), cream);
    gable.rotation.y = Math.PI / 4;
    gable.scale.set(1.5, 1, 0.22);
    gable.position.set(0, 4.55, -0.1);
    gable.name = 'landmark-gable-face';
    g.add(gable);
  } else if (hall.id === 'ha-noi') {
    // Khuê Văn Các: crimson pillars, cream chamber, round gold window,
    // two-tier curved tile roof, lotus banners, courtyard arches.
    const red = stdMat('#A51F16', 0.45);
    for (const x of [-5.6, 5.6]) { // flanking courtyard arches
      g.add(boxMesh(2.6, 2.9, 0.6, cream, x, 1.45, -0.2, 'landmark-courtyard'));
      archPortal(g, x, 1.15, 2.0, stdMat('#5C140F', 0.8), gold);
      roofTier(g, 3.1, 3.25, stdMat('#6E4A38', 0.8), red);
      const banner = boxMesh(0.62, 2.3, 0.08, stdMat('#C81E3A', 0.6, { emissive: '#7A0E22', emissiveIntensity: 0.35 }), x * 0.72, 2.5, 0.45, 'landmark-lotus-banner');
      g.add(banner);
      const lotus = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.5, 8), gold);
      lotus.position.set(x * 0.72, 3.95, 0.45);
      lotus.name = 'landmark-lotus';
      g.add(lotus);
    }
    for (const x of [-2.7, -0.9, 0.9, 2.7]) {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.34, 3.6, 14), red);
      pillar.position.set(x, 1.8, 0.25);
      pillar.name = 'landmark-red-pillar';
      g.add(pillar);
      g.add(boxMesh(0.85, 0.3, 0.85, gold, x, 3.72, 0.25));
    }
    g.add(boxMesh(7.0, 0.42, 0.7, red, 0, 3.95, 0.1, 'landmark-beam'));
    g.add(boxMesh(5.4, 1.9, 0.65, cream, 0, 5.05, 0, 'landmark-chamber'));
    const winRing = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.11, 10, 28), gold);
    winRing.position.set(0, 5.15, 0.42);
    winRing.name = 'landmark-round-window';
    g.add(winRing);
    const winGlass = new THREE.Mesh(new THREE.CircleGeometry(0.58, 28),
      stdMat('#FFE9A8', 0.35, { emissive: '#FFC94A', emissiveIntensity: 0.9 }));
    winGlass.position.set(0, 5.15, 0.40);
    g.add(winGlass);
    roofTier(g, 7.6, 6.25, stdMat('#5C3D2E', 0.8), gold);
    g.add(boxMesh(3.6, 0.85, 0.55, red, 0, 6.95, -0.1, 'landmark-upper-chamber'));
    roofTier(g, 4.6, 7.65, stdMat('#5C3D2E', 0.8), gold);
  } else if (hall.id === 'hue') {
    // Imperial Citadel Gate: golden-ochre wall, three arched portals,
    // curved imperial roof ridges, silk pennant streamers.
    const ochre = stdMat('#D4A238', 0.7);
    const deepRed = stdMat('#8C1D18', 0.6);
    g.add(boxMesh(11.5, 4.3, 0.75, ochre, 0, 2.15, 0, 'landmark-citadel-wall'));
    g.add(boxMesh(11.5, 0.4, 0.85, deepRed, 0, 4.45, 0, 'landmark-citadel-band'));
    archPortal(g, 0, 1.9, 3.1, stdMat('#5C140F', 0.8), gold);
    archPortal(g, -3.6, 1.35, 2.5, stdMat('#5C140F', 0.8), gold);
    archPortal(g, 3.6, 1.35, 2.5, stdMat('#5C140F', 0.8), gold);
    for (const x of [-5.2, -1.8, 1.8, 5.2]) g.add(boxMesh(0.34, 4.3, 0.14, deepRed, x, 2.15, 0.42));
    g.add(boxMesh(5.2, 1.5, 0.65, ochre, 0, 5.35, -0.05, 'landmark-citadel-tower'));
    archPortal(g, 0, 1.0, 1.05, stdMat('#5C140F', 0.8), gold, 4.62);
    roofTier(g, 12.4, 4.95, deepRed, gold);
    roofTier(g, 6.4, 6.45, deepRed, gold);
    // Pennant streamers from tower to wall ends.
    const pennantCols = ['#FF4B3E', '#FFC94A', '#1FA88B', '#E84393'];
    for (const side of [-1, 1]) {
      g.add(limbMesh(new THREE.Vector3(0, 6.3, 0.5), new THREE.Vector3(side * 5.7, 4.7, 0.5), 0.022, timber));
      for (let i = 1; i <= 7; i++) {
        const t = i / 8;
        const flag = boxMesh(0.34, 0.5, 0.04,
          stdMat(pennantCols[i % 4], 0.6, { emissive: pennantCols[i % 4], emissiveIntensity: 0.3 }),
          side * 5.7 * t, 6.3 - 1.6 * t - 0.28, 0.5, 'landmark-pennant');
        flag.rotation.z = side * 0.28;
        g.add(flag);
      }
    }
  } else {
    // Hội An lantern shophouse + Cửu Long lotus river pavilion:
    // yellow-ochre colonnade, balcony, tiled roof, silk lantern
    // canopy (red/gold/teal), carved lotus truss on the ridge.
    const wall = stdMat('#E8B33C', 0.75);
    g.add(boxMesh(11.0, 4.0, 0.7, wall, 0, 2.0, -0.15, 'landmark-shophouse'));
    for (let x = -5; x <= 5; x += 1.67) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 3.4, 12), timber);
      col.position.set(x, 1.7, 0.45);
      col.name = 'landmark-colonnade';
      g.add(col);
      g.add(boxMesh(0.5, 0.22, 0.5, gold, x, 3.5, 0.45));
    }
    g.add(boxMesh(11.0, 0.16, 1.0, timber, 0, 2.55, 0.45, 'landmark-balcony'));
    for (let x = -5.2; x <= 5.2; x += 0.52) g.add(boxMesh(0.06, 0.55, 0.06, timber, x, 2.9, 0.9));
    g.add(boxMesh(11.0, 0.1, 0.1, timber, 0, 3.2, 0.9, 'landmark-balcony-rail'));
    for (const x of [-3.3, 0, 3.3]) {
      g.add(boxMesh(1.5, 1.9, 0.1, stdMat('#FFD95E', 0.4, { emissive: '#FFB84A', emissiveIntensity: 0.9 }), x, 1.55, 0.28, 'landmark-lit-door'));
    }
    roofTier(g, 12.0, 4.45, stdMat('#7A4A30', 0.8), gold);
    // Lotus truss: gold petals fanning from the ridge centre.
    for (let i = -2; i <= 2; i++) {
      const petal = new THREE.Mesh(new THREE.ConeGeometry(0.30, 1.15, 8),
        i % 2 ? gold : stdMat('#F7A8C4', 0.6, { emissive: '#E84393', emissiveIntensity: 0.25 }));
      petal.position.set(i * 0.52, 5.45, -0.1);
      petal.rotation.z = -i * 0.42;
      petal.name = 'landmark-lotus-truss';
      g.add(petal);
    }
    // Lantern canopy strings across the front (warm reflections below).
    g.add(lanternString(new THREE.Vector3(-5.6, 4.15, 1.15), new THREE.Vector3(0, 4.15, 1.15), 6, 0.20));
    g.add(lanternString(new THREE.Vector3(0, 4.15, 1.15), new THREE.Vector3(5.6, 4.15, 1.15), 6, 0.20));
    g.add(lanternString(new THREE.Vector3(-5.6, 3.35, 1.3), new THREE.Vector3(5.6, 3.35, 1.3), 9, 0.16));
  }
  g.userData.landmark = hall.id;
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
  const led = buildLedBoards_hue_lanterns_hoian();
  g.add(facade, led, buildTetDecorFix2(hall), buildTrussConesFix2(hall));
  // FIX6 PART5 monumental landmarks: side (behind far boards/stands,
  // z=-8.2) + house end wall (x=44.9 facing down-sheet), bright and
  // clear of the ice in every camera rig.
  const landmarkSide = buildLandmark(hall);
  // FIX7 PART4: side landmark scaled/placed per hall so its roofline
  // sits in the visible band above the slim crowd (cover Đà Lạt pine
  // ridge + chalet, replay Huế citadel gate) instead of above frame.
  const sidePlace = { 'da-lat': [36.9, -2.9, 0.20], hue: [37.6, -4.45, 0.32],
    'ha-noi': [36, -8.2, 1.0], 'hoi-an': [31.2, -3.15, 0.24] }[hall.id] || [36, -8.2, 1.0]; // da-lat chalet beside crowd, hue gate above crowd, hoi-an yellow wall above the cup banner
  landmarkSide.position.set(sidePlace[0], 0, sidePlace[1]);
  landmarkSide.scale.setScalar(sidePlace[2]);
  const landmarkEnd = buildLandmark(hall);
  landmarkEnd.position.set(44.9, 0, 0);
  landmarkEnd.rotation.y = -Math.PI / 2;
  // FIX7 PART4: Hà Nội end pavilion larger so it reads clearly down
  // the aim sheet once the forecast labels move to the bottom edge.
  landmarkEnd.scale.setScalar(hall.id === 'ha-noi' ? 1.04 : hall.id === 'hoi-an' ? 0.9 : 0.84);
  g.add(landmarkSide, landmarkEnd);
  g.userData.landmarks = [landmarkSide, landmarkEnd];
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
    'led-board-0.5m', `hall-facade-${hall.id}`, `landmark-${hall.id}`,
    'bright-no-haze', 'tet-peach-blossom',
    'tet-kumquat', 'tet-couplet', 'vietnam-flag', 'truss-light-cones',
    hall.id === 'da-lat' ? 'pine-window-clear'
      : hall.id === 'ha-noi' ? 'dragon-pillar-eave'
      : hall.id === 'hue' ? 'citadel-lantern-rows' : 'yellow-balcony-river'];
  return g;
}

/**
 * Apply a hall's sky and light colours to the scene (fog cleared: zero
 * haze). `lights` may be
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

/** Shot staging effects: replay collision gold flakes, motion streak and before/after ghosts with an S-grade toast, cup trophy podium with frozen fireworks, eight skip plates and final banner, and a bold aim forecast line; all deterministic from fixed seeds. */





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

const GOLD_cup_aim_effects_3d = '#F2C14E';
const GOLD_DEEP = '#C9A227';
const LACQUER = '#7A1712';
const JADE = '#2CC4A4';
const CREAM = '#FFF6E0';

function basic_cup_aim_effects_3d(color, opacity = 1) {
  return new THREE.MeshBasicMaterial({
    color, transparent: opacity < 1, opacity, side: THREE.DoubleSide, depthWrite: opacity >= 1,
  });
}
function std_cup_aim_effects_3d(color, roughness = 0.45, metalness = 0.1, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
}
function box_cup_aim_effects_3d(w, h, d, mat, x, y, z, yaw = 0) {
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
    // FIX5 item 2: both plaque lines fully inside the gold border -
    // smaller type than FIX4, shrunk further if a line would touch
    // the border, and centred in its half with no downward offset.
    let size = Math.floor(h * (i === 0 ? 0.38 : 0.24));
    g.font = `bold ${size}px system-ui, sans-serif`;
    const maxW = w - 56;
    const measured = g.measureText(line).width;
    if (measured > maxW) {
      size = Math.max(10, Math.floor(size * maxW / measured));
      g.font = `bold ${size}px system-ui, sans-serif`;
    }
    g.fillText(line, w / 2, (h * (i + 0.5)) / n);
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
    : basic_cup_aim_effects_3d(LACQUER);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z);
  m.rotation.y = yaw;
  return m;
}

/* ------------------------------- replay ------------------------------- */

function ghostStone(pose, tint) {
  const group = new THREE.Group();
  const ghostR = SHEET.stoneR * (SHEET.stoneScale || 1);
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(ghostR, ghostR, 0.114, 28),
    std_cup_aim_effects_3d(tint, 0.3, 0.05, { transparent: true, opacity: 0.35, emissive: tint, emissiveIntensity: 0.25, depthWrite: false }),
  );
  body.position.y = 0.058;
  const handle = new THREE.Mesh(
    new THREE.TorusGeometry(0.085, 0.026, 10, 24, Math.PI),
    std_cup_aim_effects_3d(tint, 0.3, 0.05, { transparent: true, opacity: 0.35, emissive: tint, emissiveIntensity: 0.4, depthWrite: false }),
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

  // Before ghosts (35% alpha) at exact pre-impact spots. No rings
  // around ghosts or after positions (FIX3 item 7).
  for (const pose of ghosts) {
    group.add(ghostStone(pose, JADE));
    info.ghosts += 1;
    // FIX7 PART3: no dotted travel arrows; the gold swept and slate
    // dashed IF UNSWEPT paths are the replay story now.
  }
  // FIX3 item 7: extra gold circle rings removed entirely; the flake
  // burst at the single impact point carries the collision.

  // Gold-leaf burst stays behind Tab. A rest shot shows the stones.
  if (state && state.hudDetail) {
  const rand = rng(0xC1EA4);
  const perMark = 44; // FIX3: single impact point, slightly denser burst
  const flakes = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.11, 0.07),
    std_cup_aim_effects_3d(GOLD_cup_aim_effects_3d, 0.25, 0.75, { emissive: GOLD_DEEP, emissiveIntensity: 0.85, side: THREE.DoubleSide }),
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
  }

  // FIX3 item 7 / FIX2 G anti-clutter: motion-streak ribbons and speed
  // lines removed; ghosts + dotted arrows + one burst tell the story.
  return { group, info };
}

/* -------------------------------- cup --------------------------------- */

function buildCup(state) {
  const group = new THREE.Group();
  group.name = 'shot-staging-cup';
  const ladder = (state.cup && state.cup.ladder) || [];
  // 0.75 m cup on a 0.90 m table on the near walkway, beside the
  // sheet (not on the ice). Keep this box_cup_aim_effects_3d in step with CUP_TROPHY_BOX
  // in camera/overhead-cam.js. The box_cup_aim_effects_3d is the cup, not the table.
  const px = 31.50;
  const pz = 2.78;
  const tableTop = 0.90;
  const cupH = 0.75;
  const info = { trophy: 1, fireworks: 0, skipPlates: 0, bursts: 0,
    podium: { x: px, z: pz },
    finalHouse: { teeX: SHEET.teeX, houseR: SHEET.houseR, numberedRanks: [] },
    trophyBox: {
      min: [31.20, tableTop, 2.59],
      max: [31.81, tableTop + cupH, 2.97],
    } };
  const lacquerMat = std_cup_aim_effects_3d('#B3261E', 0.4, 0.08);
  const goldMat = std_cup_aim_effects_3d(GOLD_cup_aim_effects_3d, 0.22, 0.85, { emissive: GOLD_DEEP, emissiveIntensity: 0.28 });
  const legMat = std_cup_aim_effects_3d('#5C241C', 0.6, 0.06);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      group.add(box_cup_aim_effects_3d(0.05, 0.84, 0.05, legMat, px + sx * 0.16, 0.42, pz + sz * 0.07));
    }
  }
  group.add(box_cup_aim_effects_3d(0.50, 0.05, 0.22, lacquerMat, px, 0.86, pz));
  group.add(box_cup_aim_effects_3d(0.54, 0.02, 0.26, goldMat, px, tableTop, pz));

  // Procedural gold trophy. Scale 1.08 brings the finial to ~0.80 m,
  // about 0.44 of a 1.83 m winner, under the 0.55 cap.
  const trophy = new THREE.Group();
  const profile = [
    [0.001, 0], [0.10, 0], [0.11, 0.025], [0.045, 0.05], [0.04, 0.14],
    [0.08, 0.22], [0.13, 0.32], [0.155, 0.46], [0.165, 0.56], [0.14, 0.60], [0.001, 0.60],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const cupMesh = new THREE.Mesh(new THREE.LatheGeometry(profile, 40), goldMat);
  cupMesh.castShadow = true;
  trophy.add(cupMesh);
  for (const side of [-1, 1]) {
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.014, 10, 22, Math.PI), goldMat);
    handle.position.set(side * 0.18, 0.42, 0);
    handle.rotation.z = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    handle.castShadow = true;
    trophy.add(handle);
  }
  const gemMat = std_cup_aim_effects_3d('#D7263D', 0.2, 0.2, { emissive: '#D7263D', emissiveIntensity: 0.55 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const gem = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), gemMat);
    gem.position.set(Math.cos(a) * 0.15, 0.50, Math.sin(a) * 0.15);
    trophy.add(gem);
  }
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.055), goldMat);
  star.position.y = 0.68;
  trophy.add(star);
  // 1.02 keeps the on-screen cup <= 0.55 of the shortest winner
  // (layout peopleHeightsPx) and still above the 240 px floor.
  trophy.scale.setScalar(1.02);
  trophy.position.set(px, tableTop, pz);
  group.add(trophy);
  // Small plate on the table's near face. The old 1.78 m plaque sat
  // in the bottom-left corner and the frame cut it to "027".
  group.add(plate(['TẾT CUP', '2027'], 0.40, 0.14, px, 0.46, pz + 0.14, 0));

  // Hội An facade in the cup's open gap: right of the scoreboard
  // (screen x > 708), left of the house cam (screen x < 1040), and
  // above the 0.5 m banner. The banner frame top is world y 0.54 at
  // z -2.52 (screen y ~84). This strip sits just in front of that
  // frame (z -2.40, clear of the ice edge z -2.22) from y 0.60 to
  // 1.00, which the cup camera reads as screen y ~10–80.
  const wallMat = std_cup_aim_effects_3d('#E8B33C', 0.72);
  const roofMat = std_cup_aim_effects_3d('#7A4A30', 0.82);
  const woodMat = std_cup_aim_effects_3d('#6E4A2F', 0.85);
  const wallX = 33.28;
  const wallW = 1.48;
  const wallZ = -2.40;
  const wall = box_cup_aim_effects_3d(wallW, 0.34, 0.06, wallMat, wallX, 0.77, wallZ);
  wall.name = 'cup-hoian-wall';
  const roof = box_cup_aim_effects_3d(wallW + 0.10, 0.06, 0.14, roofMat, wallX, 0.97, wallZ + 0.02);
  roof.name = 'cup-hoian-roof';
  group.add(wall, roof);
  for (const wx of [-0.40, 0.40]) {
    const pane = box_cup_aim_effects_3d(0.28, 0.18, 0.02,
      std_cup_aim_effects_3d('#FFD95E', 0.4, 0.05, { emissive: '#FFB84A', emissiveIntensity: 0.85 }),
      wallX + wx, 0.78, wallZ + 0.04);
    pane.name = 'cup-hoian-window';
    group.add(pane);
  }
  const lanternColours = ['#E23B2F', '#F2C14E', '#1FA88B'];
  for (let i = 0; i < 4; i++) {
    const x = wallX - 0.54 + i * 0.36;
    const y = 0.74 + Math.sin(i * 1.1) * 0.02;
    const z = -2.33;
    const colour = lanternColours[i % 3];
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 12, 10),
      std_cup_aim_effects_3d(colour, 0.35, 0.08, { emissive: colour, emissiveIntensity: 0.7 }),
    );
    bulb.scale.y = 1.2;
    bulb.position.set(x, y, z);
    bulb.name = 'cup-hall-lantern';
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.036, 0.03, 8), goldMat);
    cap.position.set(x, y + 0.07, z);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.12, 6), woodMat);
    cord.position.set(x, y + 0.145, z);
    group.add(bulb, cap, cord);
  }

  // FIX4 item 3b: the eight 3D skip plates along the far boards are
  // removed from the tight hero frame (the HUD skip roster strip at
  // the bottom still carries all eight names/results).
  void ladder;

  // Fireworks stay in the game behind the Tab detail toggle.
  // Clean captures keep the trophy and the winners, not the sparks.
  if (state && state.hudDetail) {
  const rand = rng(0xF17E);
  const bursts = [
    { x: 34, y: 4.4, z: -6, color: GOLD_cup_aim_effects_3d, r: 1.3 },
    { x: 38.5, y: 4.0, z: -5.5, color: '#FF4B3E', r: 1.1 },
    { x: 31, y: 4.7, z: -5, color: JADE, r: 1.0 },
  ];
  const perBurst = 26;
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
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), basic_cup_aim_effects_3d(burst.color, 0.95));
    core.position.set(burst.x, burst.y, burst.z);
    group.add(core);
    info.bursts += 1;
  }
  sparks.count = idx;
  info.fireworks = idx;
  group.add(sparks);
  }
  // FIX2 A cup: confetti + li xi envelopes frozen around podium/team.
  const confetti = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.13, 0.19),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
    70, // FIX4 item 3b: half the confetti
  );
  const confCols = ['#D7263D', '#FFC94A', '#1FA88B', '#E84393', '#2E7FD9', '#FF7A45'];
  const cRand = rng(0xC09F);
  const cDummy = new THREE.Object3D();
  const cCol = new THREE.Color();
  for (let i = 0; i < 70; i++) {
    // Mostly in the top third of the frame: high over the podium /
    // winners, only a few drifting lower at the edges.
    const high = i < 52;
    cDummy.position.set(
      px + 1.6 + (cRand() - 0.5) * 6.4,
      high ? 2.5 + cRand() * 1.7 : 1.6 + cRand() * 0.8,
      (cRand() - 0.5) * 3.4,
    );
    cDummy.rotation.set(cRand() * Math.PI, cRand() * Math.PI, cRand() * Math.PI);
    cDummy.updateMatrix();
    confetti.setMatrixAt(i, cDummy.matrix);
    confetti.setColorAt(i, cCol.set(i % 6 === 0 ? '#C81E3A' : confCols[i % confCols.length]));
  }
  confetti.name = 'cup-confetti-li-xi';
  if (state && state.hudDetail) {
    group.add(confetti);
    info.confetti = 70;
  } else {
    info.confetti = 0;
  }

  // FIX4 items 3b/5d: the big red foreground board dressing (emblem
  // plate, peach sprigs, li xi row at z 4.72) is REMOVED, and the
  // renderer hides the second sheet + camera rig on the cup shot,
  // so nothing stands between the hero camera and the trophy base.
  info.cupBoard = { removed: true, foregroundBoard: 0 };

  return { group, info };
}

/* -------------------------------- aim --------------------------------- */

/** Simple practice figure for the neighbouring sheet (FIX3 item 6):
 * legs, torso, head+hairs, broom; pose 'sweep'|'stand'|'point'. */
function practiceFigure(x, z, yaw, shirt, pose) {
  const g = new THREE.Group();
  const pants = std_cup_aim_effects_3d('#22242A', 0.7);
  const skin = std_cup_aim_effects_3d('#E9B98F', 0.6);
  for (const side of [-1, 1]) {
    const leg = box_cup_aim_effects_3d(0.13, 0.78, 0.15, pants, side * 0.11, 0.39, 0);
    if (pose === 'sweep') leg.rotation.x = side * 0.18;
    g.add(leg);
  }
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.42, 4, 12), std_cup_aim_effects_3d(shirt, 0.55));
  torso.position.y = pose === 'sweep' ? 1.02 : 1.12;
  torso.rotation.x = pose === 'sweep' ? 0.42 : 0.06;
  torso.castShadow = true;
  g.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 12), skin);
  head.position.set(0, pose === 'sweep' ? 1.38 : 1.56, pose === 'sweep' ? 0.2 : 0.03);
  head.castShadow = true;
  g.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.152, 16, 10), std_cup_aim_effects_3d('#2E1D12', 0.85));
  hair.scale.set(1, 0.72, 1);
  hair.position.copy(head.position); hair.position.y += 0.055;
  g.add(hair);
  // Broom: shaft from hands to ice ahead, brush head flat on the ice.
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.45, 8), std_cup_aim_effects_3d('#8A5A2B', 0.6));
  shaft.position.set(0.24, 0.72, 0.42);
  shaft.rotation.x = 0.62;
  g.add(shaft);
  g.add(box_cup_aim_effects_3d(0.3, 0.07, 0.12, std_cup_aim_effects_3d(GOLD_DEEP, 0.5), 0.24, 0.05, 0.82));
  if (pose === 'point') {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.42, 3, 8), std_cup_aim_effects_3d(shirt, 0.55));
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
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.32, 0.12, 28), std_cup_aim_effects_3d('#8A8F96', 0.35, 0.15));
  body.position.y = 0.06;
  body.castShadow = true;
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.028, 10, 24, Math.PI), std_cup_aim_effects_3d(colour, 0.4));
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
  if (spine.length > 2 && state && state.hudDetail) {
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
      const rim = ribbon(edge, 0.09, 0.066, basic_cup_aim_effects_3d('#FFF3CF', 0.95));
      rim.traverse((o) => { o.renderOrder = 7; o.layers.set(1); });
      group.add(rim);
    }
  }
  // Concentric oval landing zone at the forecast mean: red edge
  // (alpha 0.55) -> orange -> gold core (alpha 0.92), cream ring.
  // Clean captures use the dotted curl path instead of this fan.
  if (state && state.hudDetail) {
  const ovalLayers = [
    { sx: 1.95, sz: 1.08, colour: '#E83A1E', alpha: 0.55, y: 0.058 },
    { sx: 1.38, sz: 0.76, colour: '#FF7A1E', alpha: 0.70, y: 0.062 },
    { sx: 0.80, sz: 0.45, colour: '#FFC93D', alpha: 0.92, y: 0.066 },
  ];
  for (const layer of ovalLayers) {
    const oval = new THREE.Mesh(new THREE.CircleGeometry(1, 48),
      basic_cup_aim_effects_3d(layer.colour, layer.alpha));
    oval.rotation.x = -Math.PI / 2;
    oval.scale.set(layer.sx, layer.sz, 1);
    oval.position.set(mean.x, layer.y, mean.y);
    oval.name = 'forecast-oval';
    oval.renderOrder = 6;
    oval.layers.set(1);
    group.add(oval);
  }
  const ovalRing = flatRing(1, 0.04, basic_cup_aim_effects_3d('#FFF3CF', 0.98), mean.x, 0.07, mean.y);
  ovalRing.scale.set(1.95, 1.08, 1);
  ovalRing.renderOrder = 7;
  ovalRing.traverse((o) => o.layers.set(1));
  group.add(ovalRing);
  }

  // FIX3 item 6: neighbouring sheet (right of frame, centre z 7.1) is
  // in use: two sweepers practising a draw, a skip calling it, their
  // stones, and a coach with the group. All clear of the main sheet
  // (z >= 5.8) and below the House Cam PiP in the aim framing.
  const neighbour = new THREE.Group();
  neighbour.name = 'neighbour-sheet-practice';
  // FIX7 PART4: neighbour group shifted down-sheet/south so no
  // figure sits under the House Cam or cropped at the right edge.
  neighbour.add(practiceFigure(13.4, 6.6, -Math.PI / 2.3, '#D7263D', 'sweep'));
  neighbour.add(practiceFigure(14.8, 8.1, -Math.PI / 1.8, '#D7263D', 'sweep'));
  neighbour.add(practiceFigure(18.6, 6.9, Math.PI, '#1FA88B', 'point'));
  neighbour.add(practiceFigure(16.6, 8.8, -Math.PI / 2, '#2B2F36', 'stand')); // coach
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
 * bulge, Mekong widening, Cà Mau tip southwest), country box_cup_aim_effects_3d
 * w/h ~0.38, gold outline on deep red lacquer, dashed route and
 * markers north to south with leader lines to non-overlapping labels.
 */
function drawVietnamTourMap(g, addRect, out) {
  // FIX3 item 8: country box_cup_aim_effects_3d w/h ~0.38 like the real map, labels in
  // the right column. FIX2 F6/G: panel 224x412 (country 128x336, still
  // >=300 tall) so map + banner + shop panel + roster stay <=26%.
  const x = 12; const y = 64; const w = 224; const h = 412;
  panel(g, x, y, w, h, 0.97);
  text(g, 'VIETNAM TOUR', x + w / 2, y + 18, 16);
  const box_cup_aim_effects_3d = { x: x + 10, y: y + 34, w: 128, h: 336 };
  const px = (nx) => box_cup_aim_effects_3d.x + nx * box_cup_aim_effects_3d.w;
  const py = (ny) => box_cup_aim_effects_3d.y + ny * box_cup_aim_effects_3d.h;
  // FIX4 item 4: EXACT normalized outline polygon from the spec
  // (x,y in 0..1, north at top), scaled to the panel box_cup_aim_effects_3d and drawn
  // as straight segments so the silhouette is the spec shape, not
  // a smoothed bag/boot.
  const outline = [
    [0.30, 0.00], [0.62, 0.03], [0.78, 0.10], [0.70, 0.16],
    [0.52, 0.20], [0.42, 0.26], [0.44, 0.33], [0.56, 0.42],
    [0.70, 0.52], [0.78, 0.60], [0.76, 0.68], [0.66, 0.74],
    [0.52, 0.80], [0.40, 0.86], [0.22, 0.92], [0.10, 1.00],
    [0.06, 0.92], [0.20, 0.84], [0.34, 0.76], [0.50, 0.68],
    [0.58, 0.60], [0.54, 0.50], [0.40, 0.40], [0.30, 0.32],
    [0.28, 0.24], [0.18, 0.16], [0.10, 0.08],
  ];
  const pts = outline.map(([nx, ny]) => [px(nx), py(ny)]);
  g.beginPath();
  pts.forEach(([vx, vy], i) => { if (i) g.lineTo(vx, vy); else g.moveTo(vx, vy); });
  g.closePath();
  g.fillStyle = '#A52A1B';
  g.fill();
  g.lineWidth = 2.5;
  g.strokeStyle = '#F2D16B';
  g.lineJoin = 'round';
  g.stroke();
  // Markers at the exact spec coordinates, north to south.
  const stops = [
    { name: 'HÀ NỘI', nx: 0.40, ny: 0.09, colour: '#D7263D' },
    // FIX5 item 3: Huế/Hội An nudged apart (was ny 0.40/0.46, labels
    // touching) and their labels offset further, leader lines angled.
    { name: 'HUẾ', nx: 0.52, ny: 0.39, labelDy: -8, colour: '#6C4AB0' },
    { name: 'HỘI AN', nx: 0.62, ny: 0.47, labelDy: 8, final: true, colour: '#E8B33C' },
    { name: 'ĐÀ LẠT', nx: 0.62, ny: 0.70, colour: '#2E6B4F' },
    { name: 'CỬU LONG', nx: 0.30, ny: 0.88, colour: '#1F5FBF' },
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
    const labelY = cy + (stop.labelDy || 0);
    // Leader line from the marker to its label, clear of the country.
    g.beginPath();
    g.moveTo(cx + 6, cy);
    g.lineTo(labelX - 4, labelY);
    g.lineWidth = 1.5;
    g.strokeStyle = 'rgba(255,243,214,0.8)';
    g.stroke();
    // FIX5 item 3: the final stop (Hội An) gets a bright gold ring
    // around its medallion so it reads as the current/final stop,
    // distinct from the other city markers; footer kept below.
    if (stop.final) {
      g.beginPath();
      g.arc(cx, cy, 15.5, 0, Math.PI * 2);
      g.lineWidth = 5.5;
      g.strokeStyle = '#5A0F0A';
      g.stroke();
      g.beginPath();
      g.arc(cx, cy, 15.5, 0, Math.PI * 2);
      g.lineWidth = 3;
      g.strokeStyle = '#FFD95E';
      g.stroke();
    }
    // Hall medallion: coloured disc, gold rim, star core.
    g.beginPath();
    g.arc(cx, cy, stop.final ? 12 : 11, 0, Math.PI * 2);
    g.fillStyle = stop.colour;
    g.fill();
    g.lineWidth = 3;
    g.strokeStyle = '#F2D16B';
    g.stroke();
    text(g, '★', cx, cy + 1, stop.final ? 15 : 13, '#FFF8EC');
    text(g, stop.final ? `${stop.name} ★` : stop.name, labelX, labelY, 12,
      stop.final ? '#F2D16B' : CREAM, 'left');
  });
  text(g, 'HỘI AN · FINAL', x + w / 2, y + h - 16, 14);
  addRect('vietnam-tour-map', x, y, w, h);
  out.tags.push({ text: 'VIETNAM TOUR', x, y, w, h });
  out.vietnamMap = { x: box_cup_aim_effects_3d.x, y: box_cup_aim_effects_3d.y, w: box_cup_aim_effects_3d.w, h: box_cup_aim_effects_3d.h,
    ratio: box_cup_aim_effects_3d.w / box_cup_aim_effects_3d.h, outlinePoints: outline.length,
    outline: outline.map(([nx, ny]) => [nx, ny]),
    markers: stops.map((stop) => stop.name),
    markerCoords: stops.map((stop) => ({ name: stop.name, nx: stop.nx, ny: stop.ny })) };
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
    panel(g, 280, 64, 430, 60);
    text(g, grade, 495, 86, 30, '#F2D16B');
    const stars = '★'.repeat(trial.stars || 0) + '☆'.repeat(Math.max(0, 3 - (trial.stars || 0)));
    text(g, `TRIAL ${trial.n || 5}/${trial.total || 12} · ${trial.name || 'DOUBLE TROUBLE'} · ${stars} ${trial.earned || ''}/${trial.of || 36}`,
      495, 112, 15, CREAM);
    addRect('grade-toast', 280, 64, 430, 60);
    out.tags.push({ text: grade, x: 280, y: 64, w: 430, h: 60 });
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
    // FIX7 PART4: ONE compact pill near the left controls/bottom
    // edge carrying both forecast numbers, so the Hà Nội pavilion
    // down-sheet is fully visible (was two stacked centre labels).
    const plans = state.planOutcomes || [];
    const sel = plans.find((plan) => plan.selected) || plans[0] || {};
    const detail = sel.stopCm != null && sel.lying != null
      ? `${sel.stopCm}cm · lying ${sel.lying}` : '';
    const label = detail ? `${pct}% IN HOUSE · ${detail}` : `${pct}% IN HOUSE`;
    void project;
    const lx = 232; const ly = 712; const lw = 312; const lh = 40;
    panel(g, lx, ly, lw, lh, 0.95);
    text(g, label, lx + lw / 2, ly + lh / 2 + 1, 21);
    addRect('forecast-tag', lx, ly, lw, lh);
    out.tags.push({ text: label, x: lx, y: ly, w: lw, h: lh });
  }
  return out;
}

/** Lacquer Arena 3D scene entry: WebGL renderer, bright hall lighting with soft shadows, per-frame stone sync and a clean HUD overlay and four hall atmospheres. */

































function initContext(canvas) {
  const ctx = initRendererContext(canvas, {
    FRAME_W, FRAME_H, coverCameraRig, buildArenaSheet, buildLacquerLanes3D,
    buildIceWearOverlay, buildWeightZoneBands3D, buildSweptVsUnsweptPaths3D,
  });
  ctx.overhead = createOverheadCam(THREE, SHEET, {
    aspect: FRAME_W / FRAME_H,
    viewWidth: FRAME_W,
    viewHeight: FRAME_H,
    uiTop: 88 / FRAME_H,
    uiBottom: 0.09,
  });
  ctx.frostTrail = createBrushFrostTrail(THREE, ctx.scene);
  ctx.aimDots = new THREE.Group();
  ctx.aimDots.name = 'aim-dots';
  ctx.scene.add(ctx.aimDots);
  ctx.aimDotKey = '';
  ctx.hudKey = '';
  return ctx;
}

/** Overhead is the default. C cycles to the other rigs. */
function overheadMode(state) {
  const s = state || {};
  if (s.shotName === 'cup' || s.phase === 'over') return 'cup';
  if (s.shotName === 'aim' || (!s.shotName && s.phase === 'aim')) return 'aim';
  if (s.shotName === 'cover' || s.shotName === 'replay') return 'house';
  if (s.phase === 'slide') {
    const stone = s.delivery;
    if (stone && stone.x >= SHEET.hogX) return 'house';
    return 'hog';
  }
  return 'house';
}

function frameOverhead(api, mode) {
  if (mode === 'aim') return api.frameAim();
  if (mode === 'hog') return api.frameSheetFromHog();
  if (mode === 'celebration') return api.frameCelebration();
  if (mode === 'cup') return api.frameCupClose();
  return api.frameHouse();
}

function overheadAsRig(api, mode, shotName) {
  const cam = api.camera;
  const bounds = api.bounds || {};
  const label = shotName ? `overhead-${mode}-${shotName}` : `overhead-${mode}`;
  return {
    id: 'overhead',
    name: label,
    camera: cam,
    pos: [cam.position.x, cam.position.y, cam.position.z],
    target: [bounds.lookX || SHEET.teeX, 0, bounds.lookZ || 0],
    fov: cam.fov,
  };
}

function wantsOverhead(state) {
  const id = state && state.cameraId;
  if (!id || id === 'overhead') return true;
  return false;
}

/**
 * Granite body is built at readableStoneRadius (stoneScale). If that
 * drifts, scale the body and keep the lacquer top on the unscaled mesh
 * so the disc is not applied twice.
 */
function fitReadableBody(mesh) {
  const factor = readableStoneRadius() / (SHEET.stoneR * SHEET.stoneScale);
  if (Math.abs(factor - 1) < 0.02) return;
  if (mesh.userData.bodyScaled) return;
  const body = new THREE.Group();
  body.name = 'granite-scaled-body';
  const kids = mesh.children.slice();
  for (let i = 0; i < kids.length; i++) {
    if (kids[i].name === 'top-down-readability') continue;
    body.add(kids[i]);
  }
  body.scale.setScalar(factor);
  mesh.add(body);
  mesh.userData.bodyScaled = true;
}

function hideFlatStoneDuplicates(mesh) {
  const kids = mesh.children.slice();
  for (let i = 0; i < kids.length; i++) {
    const obj = kids[i];
    if (obj.name === 'top-down-readability' || obj.name === 'granite-scaled-body') continue;
    if (obj.name === 'team-cap' || obj.name === 'cap-dark-outline'
      || obj.name === 'handle' || obj.name === 'contact-shadow') {
      obj.visible = false;
    }
  }
}

function applyReadableStones(pool, stones) {
  if (!pool) return;
  const byId = new Map();
  const list = stones || [];
  for (let i = 0; i < list.length; i++) {
    if (list[i] && list[i].id !== undefined) byId.set(list[i].id, list[i]);
  }
  pool.forEach((mesh, key) => {
    const match = byId.get(key);
    if (!match || match.alive === false) return;
    fitReadableBody(mesh);
    if (mesh.userData.readabilityTeam !== match.team) {
      applyTopDownStoneReadability(THREE, mesh, match.team);
      mesh.userData.readabilityTeam = match.team;
      hideFlatStoneDuplicates(mesh);
    }
  });
}

function syncAimDots(group, points) {
  const geo = group.userData.dotGeo || new THREE.BoxGeometry(0.22, 0.015, 0.05);
  const mat = group.userData.dotMat || new THREE.MeshBasicMaterial({
    color: '#F2D16B', toneMapped: false,
  });
  group.userData.dotGeo = geo;
  group.userData.dotMat = mat;
  while (group.children.length) {
    group.remove(group.children[0]);
  }
  if (!points || points.length < 2) return;
  let carry = 0.2;
  let prev = points[0];
  for (let i = 1; i < points.length; i++) {
    const p = points[i];
    let seg = Math.hypot(p.x - prev.x, (p.y || 0) - (prev.y || 0));
    if (seg < 1e-6) { prev = p; continue; }
    const ux = (p.x - prev.x) / seg;
    const uy = ((p.y || 0) - (prev.y || 0)) / seg;
    let walked = 0;
    while (carry + (seg - walked) >= 0.42) {
      const step = 0.42 - carry;
      walked += step;
      carry = 0;
      const dot = new THREE.Mesh(geo, mat);
      dot.position.set(prev.x + ux * walked, 0.045, (prev.y || 0) + uy * walked);
      // Local +X is the dash. rotation.y sends local +X to (cos θ, 0, -sin θ).
      dot.rotation.y = Math.atan2(-uy, ux);
      group.add(dot);
    }
    carry += seg - walked;
    prev = p;
  }
  const last = points[points.length - 1];
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.1, 0.16, 24),
    new THREE.MeshBasicMaterial({ color: '#F2D16B', side: THREE.DoubleSide, toneMapped: false, depthWrite: false }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(last.x, 0.026, last.y || 0);
  group.add(ring);
  addBroomTarget(group, last.x, last.y || 0);
}

/** Small broom lying on the ice at the skip's target (the sim rest). */
function addBroomTarget(group, x, z) {
  const mark = new THREE.Group();
  mark.name = 'broom-target';
  const handle = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.02, 0.035),
    new THREE.MeshBasicMaterial({ color: '#5C3A1E', toneMapped: false }),
  );
  handle.position.set(x - 0.22, 0.04, z);
  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.035, 0.28),
    new THREE.MeshBasicMaterial({ color: '#F2D16B', toneMapped: false }),
  );
  head.position.set(x + 0.12, 0.045, z);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.22, 0.30, 24),
    new THREE.MeshBasicMaterial({
      color: '#F2D16B', side: THREE.DoubleSide, transparent: true, opacity: 0.95,
      toneMapped: false, depthWrite: false,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(x, 0.03, z);
  mark.add(handle, head, ring);
  group.add(mark);
}

/** Ice-plane hit of a screen pixel. Sheet y is world z. */
function sheetPointAtScreen(camera, sx, sy) {
  camera.updateMatrixWorld(true);
  const e = camera.matrixWorld.elements;
  const right = [e[0], e[1], e[2]];
  const up = [e[4], e[5], e[6]];
  const fwd = [-e[8], -e[9], -e[10]];
  const pos = camera.position;
  const tanHalf = Math.tan(((camera.fov || 44) * Math.PI) / 360);
  const aspect = FRAME_W / FRAME_H;
  const ndcx = 2 * (sx / FRAME_W) - 1;
  const ndcy = 1 - 2 * (sy / FRAME_H);
  const dx = fwd[0] + right[0] * ndcx * tanHalf * aspect + up[0] * ndcy * tanHalf;
  const dy = fwd[1] + right[1] * ndcx * tanHalf * aspect + up[1] * ndcy * tanHalf;
  const dz = fwd[2] + right[2] * ndcx * tanHalf * aspect + up[2] * ndcy * tanHalf;
  if (dy >= -1e-8) return null;
  const t = -pos.y / dy;
  return { x: pos.x + t * dx, y: pos.z + t * dz };
}

/**
 * The overhead crop hides the hack. Park the delivering stone on the
 * real sim path at the left of the sheet, and bow that visible run in
 * the spin's direction so the curl reads. The last point stays the sim rest.
 */
function stageAimRelease(state, camera) {
  if (!state || state.shotName !== 'aim' || !camera) return null;
  // Plan the house before the delivery stone is parked on the visible
  // sheet. Moving that rock into the guard zone would change the card.
  if (!state.__aimPlanPinned) {
    try { state.__aimPlanPinned = endPlanFromPlanner(state, khoi); }
    catch (err) { state.__aimPlanPinned = null; }
  }
  const predicted = predictShotTrajectory({
    x: SHEET.hackX, y: 0,
    aimY: state.aimY == null ? 0 : state.aimY,
    weight: state.weight == null ? 0.39 : state.weight,
    spin: state.spin == null ? 1 : state.spin,
    sweep: 0,
    hallId: state.hallId, end: state.end, stonesThrown: state.stonesThrown,
    seed: state.seed, lanes: state.lanes, iceWear: state.iceWear,
  }) || [];
  if (predicted.length < 2) return null;
  const left = sheetPointAtScreen(camera, 28, 430);
  const releaseX = Math.min(33.1, Math.max(31.6, (left ? left.x : 30.15) + 2.2));
  const visible = predicted.filter((p) => p.x >= releaseX - 0.02);
  if (visible.length < 2) return null;
  // The sim path already bends at the lacquer braid. A sine bow would
  // hide that kink. The last point is still the sim rest.
  const shown = visible;
  const start = shown[0];
  const stone = (state.stones || []).find((st) => st && (st.atHack || st.id === 7));
  if (stone) { stone.x = start.x; stone.y = start.y; }
  if (state.aimThrower) {
    state.aimThrower.x = start.x;
    state.aimThrower.y = start.y;
    if (state.aimThrower.stone) {
      state.aimThrower.stone.x = start.x;
      state.aimThrower.stone.y = start.y;
    }
  }
  state.__aimVisiblePath = shown;
  return shown;
}

function bendAimCurl(points, spin, minAmp) {
  const a = points[0];
  const b = points[points.length - 1];
  const span = (b.x - a.x) || 1;
  let peak = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const t = (points[i].x - a.x) / span;
    const chord = a.y + (b.y - a.y) * t;
    const dev = points[i].y - chord;
    if (Math.abs(dev) > Math.abs(peak)) peak = dev;
  }
  const sign = peak === 0 ? (spin < 0 ? 1 : -1) : (peak < 0 ? -1 : 1);
  const amp = Math.max(minAmp == null ? 0.62 : minAmp, Math.abs(peak));
  return points.map((p) => {
    const t = Math.max(0, Math.min(1, (p.x - a.x) / span));
    const y = a.y + (b.y - a.y) * t + sign * amp * Math.sin(Math.PI * t);
    return { x: p.x, y, speed: p.speed };
  });
}

/** Thrown-stone flight for the replay. The last point is the stone's rest. */
function replayThrownPath(state) {
  const stone = (state.stones || []).find((st) => st && st.id === 99 && st.alive !== false);
  let best = null;
  for (const flight of state.flights || []) {
    const pts = flight && flight.points;
    if (flight.team === 'hong' && pts && pts.length > (best ? best.length : 8)) best = pts;
  }
  if (!best && state.activeTrail && state.activeTrail.points) best = state.activeTrail.points;
  const pts = (best || []).filter((p) => p && p.x >= 29.4).map((p) => ({ x: p.x, y: p.y }));
  if (stone) {
    if (!pts.length || Math.hypot(pts[pts.length - 1].x - stone.x, pts[pts.length - 1].y - stone.y) > 0.004) {
      pts.push({ x: stone.x, y: stone.y });
    } else {
      pts[pts.length - 1] = { x: stone.x, y: stone.y };
    }
  }
  if (pts.length < 2) return pts;
  // The frost kinks where the lacquer braid actually curls the line,
  // and the last point stays on the rested stone.
  if (!state.__laneDelta) state.__laneDelta = laneCurlDelta(state);
  return bendPathByLanes(pts, state.__laneDelta);
}

/** Faint frost left by the previous stone (the guard), not the aim line. */
function previousStoneFrost(state) {
  const guard = (state.stones || []).find((st) => st && st.id === 6 && st.alive !== false);
  const endX = guard ? guard.x : 32.55;
  const endY = guard ? guard.y : 0.8;
  const pts = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    pts.push({
      x: 30.2 + (endX - 30.2) * t,
      y: 0.22 + (endY - 0.22) * t + Math.sin(Math.PI * t) * 0.16,
    });
  }
  return pts;
}

function hudCacheKey(state) {
  // Stone positions stay out of the key while a rock is moving, or the
  // hammer value (a Monte Carlo of the whole end) would rerun every frame.
  let sig = `${state.phase}|${state.end}|${state.stonesThrown}|${state.hammer}|${state.thrower}|${state.hallId}|${state.shotName || ''}`;
  if (state.phase !== 'slide') {
    sig += `|${state.aimY}|${state.weight}|${state.spin}`;
    const stones = state.stones || [];
    for (let i = 0; i < stones.length; i++) {
      const s = stones[i];
      if (!s) continue;
      sig += `|${s.id}:${s.alive === false ? 0 : 1}:${Math.round((s.x || 0) * 20)},${Math.round((s.y || 0) * 20)}`;
    }
  }
  return sig;
}

function teamName(team) {
  if (team === 'hong') return 'Hồng';
  if (team === 'bach') return 'Bạch';
  return '';
}

/** Live split line. sweepDecisionLabel stays the WINS wording the playthrough asserts. */
function splitPhrase(state, outcome) {
  if (!outcome) return '';
  const projected = outcome.projectedScore || [0, 0];
  const score = `${projected[0]}-${projected[1]}`;
  if (!outcome.team) return `blank (${score})`;
  const verb = outcome.team === state.hammer ? 'scores' : 'steals';
  return `${teamName(outcome.team)} ${verb} ${outcome.points} (${score})`;
}

function endResultPhrase(state) {
  const alive = (state.stones || []).filter((stone) => stone && stone.alive !== false);
  let scored = null;
  try { scored = scoreEnd(alive); } catch (err) { scored = null; }
  if (!scored || !scored.team || !scored.points) return 'Blank end';
  const verb = scored.team === state.hammer ? 'scores' : 'steals';
  return `${teamName(scored.team)} ${verb} ${scored.points}`;
}

function refreshClubHud(state) {
  const widgets = window.__sonMaiWidgets;
  if (!widgets || !state) return;
  const key = hudCacheKey(state);
  if (state.__fix7bHudKey !== key) {
    state.__fix7bHudKey = key;
    try {
      state.hammerExpected = hammerExpectedValue(state, landingForecast);
    } catch (err) {
      state.hammerExpected = null;
    }
    try {
      state.plannerPlan = state.__aimPlanPinned || endPlanFromPlanner(state, khoi);
    } catch (err) {
      state.plannerPlan = null;
    }
  }
  widgets.scoreboard.update(state);
  const aiming = state.phase === 'aim' || state.shotName === 'aim';
  const detail = !!state.hudDetail;
  const split = state.sweepDecision;
  let card = '';
  if (state.shotName === 'cover' || (state.phase === 'slide' && state.shotName !== 'replay' && split && split.unsweptOutcome)) {
    if (split && split.unsweptOutcome && split.sweptOutcome) {
      card = `NO SWEEP: ${splitPhrase(state, split.unsweptOutcome)}\nSWEEP HARD: ${splitPhrase(state, split.sweptOutcome)}`;
    }
  } else if (state.shotName === 'replay' || state.phase === 'replay') {
    const happened = endResultPhrase(state);
    const planName = state.callId === 'double' ? 'double take-out' : (state.callId || 'draw');
    const owner = teamName(state.thrower) || 'Hồng';
    card = `END ${state.end}: ${happened}\n${owner} plan: ${planName} → ${happened}`;
  } else if (aiming && state.plannerPlan && state.plannerPlan.text) {
    const owner = teamName(state.thrower) || 'Hồng';
    card = state.plannerPlan.text.replace(/^PLAN:/, `${owner} plan:`);
  } else if (state.shotName === 'cup' || state.phase === 'over' || state.phase === 'summary') {
    const totals = state.totals || {};
    const hong = Number.isFinite(totals.hong) ? totals.hong : 0;
    const bach = Number.isFinite(totals.bach) ? totals.bach : 0;
    const bachWon = bach > hong;
    const name = bachWon ? 'Bạch' : 'Hồng';
    const line = bachWon ? `${bach}-${hong}` : `${hong}-${bach}`;
    card = `Hội An Final · ${name} ${line}`;
  }
  state.decisionCard = card;
  const showMeter = aiming && (detail || !state.shotName || state.shotName === 'aim');
  const showCard = !!card;
  if (showMeter) widgets.weightMeter.update(state);
  const meterApi = widgets.weightMeter;
  state.weightZone = showMeter && meterApi ? {
    id: meterApi.zoneId || '',
    label: meterApi.labelText || '',
    markerPct: meterApi.markerPct,
  } : null;
  setWidgetHidden(widgets.weightMeter && widgets.weightMeter.element, !showMeter);
  if (showCard && widgets.planRibbon) {
    widgets.planRibbon.element.textContent = card;
    widgets.planRibbon.element.dataset.steps = card.split('\n').length;
  }
  setWidgetHidden(widgets.planRibbon && widgets.planRibbon.element, !showCard);
  refreshTacticalRail(state, widgets, showMeter);
  refreshLacquerTag(state);
  const rest = document.getElementById('rest-forecast');
  if (rest) {
    const label = !detail || state.phase === 'aim' || state.shotName
      ? '' : (state.restForecastLabel || '');
    rest.textContent = label;
    rest.hidden = !label;
  }
}

/** Broadcast strip for shots 1–3. Every figure is a live sim or planner read. */
function refreshTacticalRail(state, widgets, showMeter) {
  const rail = widgets && widgets.tacticalRail;
  if (!rail) return;
  const shot = state.shotName;
  const show = shot === 'cover' || shot === 'aim' || shot === 'replay';
  rail.setHidden(!show);
  if (!show) {
    state.tacticalRail = null;
    return;
  }
  const calls = shotCallPercents(state);
  const tele = broadcastTelemetry(state, state.sweepDecision);
  let buttonCm = tele.buttonCm;
  if (showMeter && widgets.weightMeter && Number.isFinite(widgets.weightMeter.stopCm)) {
    buttonCm = widgets.weightMeter.stopCm;
  }
  const odds = landingForecast.computeWinBlankSteal(state, 0);
  const hong = odds.hammer === 'hong' ? odds.winPct : odds.stealPct;
  const bach = odds.hammer === 'bach' ? odds.winPct : odds.stealPct;
  const winTeam = hong >= bach ? 'Hồng' : 'Bạch';
  const winPct = hong >= bach ? hong : bach;
  const read = khoiReadLine(state);
  const formatted = formatTacticalRail({
    calls: calls.calls,
    speed: tele.speed,
    hog: tele.hog,
    curlCm: tele.curlCm,
    sweepDeltaCm: tele.sweepDeltaCm,
    buttonCm,
    winPct,
    winTeam,
    read,
  });
  const model = {
    calls: calls.calls,
    selected: calls.selected,
    winPct,
    winTeam,
    read,
    text: formatted.text,
    bits: formatted,
    sources: {
      calls: 'shotCallPercents',
      speed: 'broadcastTelemetry/releaseVelocity',
      hog: 'measureIceTelemetry',
      curlCm: 'measureIceTelemetry',
      sweepDeltaCm: 'computeSweepDecisionSplit',
      buttonCm: showMeter ? 'sampleRest' : 'computeSweepDecisionSplit',
      winPct: 'computeWinBlankSteal',
      read: 'analyzePlayerHabits',
    },
    numbers: {
      speed: Math.round(tele.speed * 100) / 100,
      hog: Math.round(tele.hog * 100) / 100,
      curlCm: tele.curlCm,
      sweepDeltaCm: tele.sweepDeltaCm,
      buttonCm,
      winPct,
      calls: calls.calls.map((c) => ({ id: c.id, pct: c.pct })),
    },
  };
  rail.update(model);
  state.tacticalRail = model;
}

/** Live "LACQUER LANE ±Ncm curl" for shots 1–3. The number is laneCurlDelta. */
function refreshLacquerTag(state) {
  const shot = state.shotName;
  const show = shot === 'cover' || shot === 'aim' || shot === 'replay';
  const el = typeof document !== 'undefined' && document.getElementById
    ? document.getElementById('lacquer-lane-tag') : null;
  if (!show) {
    state.lacquerTag = '';
    state.lacquerCross = null;
    state.lacquerTagRect = null;
    if (el) el.hidden = true;
    return;
  }
  const delta = state.__laneDelta || laneCurlDelta(state);
  state.__laneDelta = delta;
  state.lacquerTag = delta.text || '';
  state.lacquerCross = delta.cross || null;
  if (el) {
    el.textContent = state.lacquerTag;
    el.dataset.text = state.lacquerTag;
    el.hidden = !state.lacquerTag;
  }
}

/** Park the tag beside the knot, clear of the board, the House Cam and the rail. */
function placeLacquerTag(state, camera) {
  const el = typeof document !== 'undefined' && document.getElementById
    ? document.getElementById('lacquer-lane-tag') : null;
  const text = state.lacquerTag || '';
  if (!text || !state.lacquerCross || !camera) {
    state.lacquerTagRect = null;
    if (el) el.hidden = true;
    return;
  }
  const pt = projectToScreen(camera, state.lacquerCross.x, 0.04, state.lacquerCross.y);
  const w = Math.min(268, 16 + text.length * 9);
  const h = 26;
  let x = Math.round((pt.x || 0) - w * 0.35);
  let y = Math.round((pt.y || 0) - h - 14);
  if (y < 100) y = Math.round((pt.y || 0) + 18);
  if (y > 612) y = 612;
  if (x < 8) x = 8;
  if (x + w > 1008) x = 1008 - w;
  state.lacquerTagRect = { name: 'lacquer-tag', x, y, w, h, opaque: 1 };
  if (el) {
    el.hidden = false;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.textContent = text;
  }
}

function setWidgetHidden(el, hidden) {
  if (!el) return;
  el.hidden = hidden;
  if (el.parentElement && el.parentElement.id !== 'stage') el.parentElement.hidden = hidden;
}


export { renderFrame3D };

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
  // Sample the ice perimeter densely: low/behind cameras (cup hero,
  // aim behind-thrower) put some corners behind the camera, and a
  // 4-corner clip then collapses. Dense samples keep the visible
  // polygon honest for every rig (FIX2 A).
  const iceEdge = [];
  for (let i = 0; i <= 44; i++) iceEdge.push([-2 + i, 0, -2.5]);
  for (let i = 1; i <= 5; i++) iceEdge.push([42, 0, -2.5 + i]);
  for (let i = 1; i <= 44; i++) iceEdge.push([42 - i, 0, 2.5]);
  for (let i = 1; i < 5; i++) iceEdge.push([-2, 0, 2.5 - i]);
  const icePolygon = clipToFrame(projectPolygon(camera, iceEdge));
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
      jacketPattern: person.jacketPattern || null,
      jacketAccent: person.jacketAccent || null,
      broomHeadId: person.broomHeadId || null,
      offFrame, bbox, parts: offFrame ? {} : parts,
    };
  });
}

/** Drawn lanes are the lanes the sim rides, so the kink sits on the braid. */
function stagedLanes(s) {
  const inlayTiles = inlayTilesForState(s);
  return { lanes: s.lanes || [], knots: s.knots || [], inlayTiles };
}
function pathData(s) {
  // FIX7 PART3 replay: the actual gold swept path and the dashed
  // slate IF UNSWEPT path with its ghost stone at the unswept rest,
  // from the pre-shot split the staging computed (never recomputed
  // on the final house, which would price a different shot).
  if (s.shotName === 'replay' || s.phase === 'replay') {
    const split = s.sweepDecision;
    if (split && split.sweptPoints && split.unsweptPoints) {
      return { sweptPoints: split.sweptPoints,
        unsweptPoints: split.unsweptPoints, brushPoints: [],
        forecast: null, labelPaths: false, replay: true,
        ghostStone: split.unsweptOutcome ? split.unsweptOutcome.rest : null,
        time: 1.7 };
    }
    return { sweptPoints: [], unsweptPoints: [], brushPoints: [],
      forecast: null, labelPaths: false };
  }
  if (!s.shotName && (s.phase === 'aim' || s.phase === 'slide')) {
    const live = liveSweepPaths(s);
    if (live) return live;
  }
  const trail = (s.activeTrail && s.activeTrail.points) || [];
  let swept = trail.slice();
  let unswept = [];
  if (s.shotName === 'aim' || (!s.shotName && s.phase === 'aim')) {
    // FIX2 A/F1 aim: SWEPT solid gold (sweeping this draw carries it through
    // the house) vs UNSWEPT dashed white (dies on the tee), clearly
    // diverging; the single gradient forecast cone + oval landing zone
    // is built by shot staging, so the old dotted Monte Carlo fan is off.
    // FIX6 PART2: real NO SWEEP vs SWEEP HARD rollouts (stepWorld clones).
    try {
      const split = computeSweepDecisionSplit(s, {
        aimY: s.aimY == null ? -1.3 : s.aimY,
        weight: s.weight == null ? 0.39 : s.weight,
        spin: s.spin == null ? 1 : s.spin });
      s.sweepDecision = split;
      unswept = split.unsweptPoints; swept = split.sweptPoints;
    } catch (e) { unswept = []; swept = []; }
  } else if (s.shotName === 'cover' || s.delivery) {
    // FIX6 PART2: split from the moving stone (or cover aim defaults).
    try {
      const split = computeSweepDecisionSplit(s, (s.delivery && s.delivery.moving) ? null : {
        aimY: s.aimY == null ? 1.1 : s.aimY,
        weight: s.weight == null ? 0.27 : s.weight,
        spin: s.spin == null ? -1 : s.spin });
      s.sweepDecision = split;
      unswept = split.unsweptPoints;
      // Cover: two decision trajectories from the moving stone.
      // The sim paths are nearly collinear (the save is carry, not
      // a big lateral curl), so a mid-path fan — zero at the stone
      // and zero at each real rest — lets both lines read. The
      // traveled frost stays on activeTrail, not on these futures.
      if (s.shotName === 'cover') {
        swept = fanApart(split.sweptPoints, 1);
        unswept = fanApart(split.unsweptPoints, -1);
      } else {
        const lastX = swept.length ? swept[swept.length - 1].x : 0;
        swept = swept.concat(split.sweptPoints.filter((pt) => pt.x > lastX));
      }
    } catch (e) { /* trail only */ }
  }
  const brush = s.shotName === 'cover' || trail.length <= 4 ? [] : [
    trail.filter((_, i) => i % 3 === 0).map((pt) => ({ x: pt.x + 0.35, y: pt.y + 0.18 })),
    trail.filter((_, i) => i % 3 === 0).map((pt) => ({ x: pt.x + 0.35, y: pt.y - 0.18 })),
  ];
  const coverGhost = s.shotName === 'cover' && s.sweepDecision && s.sweepDecision.unsweptOutcome
    ? s.sweepDecision.unsweptOutcome.rest : null;
  return { sweptPoints: swept, unsweptPoints: unswept, brushPoints: brush,
    forecast: null, // cone in shot-staging; no scattered-dot fan (FIX2 A)
    // FIX7 PART1: no SWEPT/UNSWEPT label boxes on the ice; the
    // legend lives inside the bottom-left decision card.
    labelPaths: false,
    ghostStone: coverGhost,
    time: s.shotName ? 1.7 : (Number.isFinite(s.clock) ? s.clock : 0) };
}

/** Live aim and slide: the same stepWorld pair as the outcome tags. Slide keeps the release forecast. */
function liveSweepPaths(s) {
  let outcomes = s.phase === 'slide' ? s.sweepOutcomes : null;
  if (!outcomes || !outcomes.swept || !outcomes.unswept) {
    try {
      outcomes = simulateSweepOutcomes(s, {
        aimY: s.aimY == null ? 0 : s.aimY,
        weight: s.weight == null ? 0.39 : s.weight,
        spin: s.spin == null ? 1 : s.spin,
        team: s.thrower,
      });
      s.sweepOutcomes = outcomes;
    } catch (err) {
      outcomes = null;
    }
  }
  if (!outcomes || !outcomes.swept || !outcomes.unswept) return null;
  return {
    sweptPoints: outcomes.swept.path || [],
    unsweptPoints: outcomes.unswept.path || [],
    brushPoints: [],
    forecast: null,
    labelPaths: false,
    ghostStone: outcomes.unswept.restPos || null,
    time: Number.isFinite(s.clock) ? s.clock : 0,
  };
}

function publishSweepOutcomeScreen(state, camera) {
  const outcomes = state && state.sweepOutcomes;
  if (!state || state.shotName || !camera || !outcomes || !outcomes.swept) {
    if (state && state.shotName) state.sweepOutcomeScreen = null;
    return;
  }
  const to = (pos) => {
    if (!pos || !Number.isFinite(pos.x)) return null;
    const projected = projectToScreen(camera, pos.x, 0.08, pos.y);
    return projected && !projected.behind ? projected : null;
  };
  state.sweepOutcomeScreen = {
    swept: to(outcomes.swept.restPos),
    unswept: to(outcomes.unswept && outcomes.unswept.restPos),
    sweptTag: outcomes.swept.tag,
    unsweptTag: outcomes.unswept && outcomes.unswept.tag,
  };
}

/** Display split for two nearly collinear sim paths. Weight is 0 at both ends, so the stone and each rest stay on the sim. */
function fanApart(points, sign) {
  if (!points || points.length < 3) return points ? points.slice() : [];
  const peak = 0.22;
  return points.map((p, i) => {
    const t = i / (points.length - 1);
    const w = Math.sin(Math.PI * t);
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    let tx = next.x - prev.x;
    let ty = next.y - prev.y;
    const len = Math.hypot(tx, ty) || 1;
    tx /= len;
    ty /= len;
    return {
      x: p.x + (-ty) * peak * w * sign,
      y: p.y + tx * peak * w * sign,
    };
  });
}
/**
 * Honest frame-area fractions (3D FIX1 B2/D + FIX3 item 1), ray-sampled
 * over the whole 1280x800 frame:
 * - ice: ray hits the ice plane within X -2..42, Z -2.5..2.5, excluding
 *   samples inside UI rectangles (lacquer border, walkway, stands and
 *   second sheet never count as ice).
 * - stands: ray passes over the far board into the stands/backdrop zone
 *   (ice-plane hit at Z < -2.5, or ray never descends). On the cover
 *   this is the crowd/stands strip area; FIX3 gate: <= 0.22 while
 *   ice >= 0.55. UI is not excluded here: the strip is backdrop
 *   whether or not a chip sits on it.
 */
function frameAreaFractions(camera, uiRects) {
  camera.updateMatrixWorld(true);
  const e = camera.matrixWorld.elements;
  const right = [e[0], e[1], e[2]];
  const up = [e[4], e[5], e[6]];
  const fwd = [-e[8], -e[9], -e[10]];
  const pos = camera.position;
  const tanHalf = Math.tan(((camera.fov || 44) * Math.PI) / 360);
  const aspect = FRAME_W / FRAME_H;
  const NX = 160;
  const NY = 100;
  let hit = 0;
  let stands = 0;
  for (let iy = 0; iy < NY; iy++) {
    const py = ((iy + 0.5) / NY) * FRAME_H;
    const ndcy = 1 - 2 * ((iy + 0.5) / NY);
    for (let ix = 0; ix < NX; ix++) {
      const px = ((ix + 0.5) / NX) * FRAME_W;
      const inUi = uiRects.some((r) => r && px >= r.x && px < r.x + r.w && py >= r.y && py < r.y + r.h);
      const ndcx = 2 * ((ix + 0.5) / NX) - 1;
      const dx = fwd[0] + right[0] * ndcx * tanHalf * aspect + up[0] * ndcy * tanHalf;
      const dy = fwd[1] + right[1] * ndcx * tanHalf * aspect + up[1] * ndcy * tanHalf;
      const dz = fwd[2] + right[2] * ndcx * tanHalf * aspect + up[2] * ndcy * tanHalf;
      if (dy >= -1e-9) { stands++; continue; }
      const t = -pos.y / dy;
      const x = pos.x + t * dx;
      const z = pos.z + t * dz;
      if (z < -2.5) stands++;
      else if (!inUi && x >= -2 && x <= 42 && z <= 2.5) hit++;
    }
  }
  return { ice: hit / (NX * NY), stands: stands / (NX * NY) };
}

function clampAimY(v) { return Math.max(-1.55, Math.min(1.55, v)); }

/** Render one 3D frame: arena, stones synced from state, scoreboard overlay, layout record. */
/** F3 world dressing: frost sparkle on humid Huế ice, glossy sheen
 * streaks on cold fast Đà Lạt ice (lighter on warm Hội An). Built from
 * the same ice report the physics prices; deterministic per hall/end. */
function buildIceWeather3D(report, seed) {
  const group = new THREE.Group();
  group.name = `ice-weather-${report.hallId}`;
  let sparkles = 0;
  let sheenStreaks = 0;
  if (report.frost >= 0.5) {
    const pts = frostSparklePoints((seed || 1) * 31 + report.end, 260);
    // Instanced discs, not Points: point sprites rasterise
    // nondeterministically under SwiftShader and break capture hashes.
    const sparkle = new THREE.InstancedMesh(
      new THREE.CircleGeometry(1, 6),
      new THREE.MeshBasicMaterial({
        color: '#FFFFFF', depthWrite: false,
      }),
      pts.length,
    );
    const m4 = new THREE.Matrix4();
    const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
    pts.forEach((pt, i) => {
      m4.compose(
        new THREE.Vector3(pt.x, 0.035, pt.y), quat,
        new THREE.Vector3(pt.r * 1.6, pt.r * 1.6, 1),
      );
      sparkle.setMatrixAt(i, m4);
    });
    sparkle.instanceMatrix.needsUpdate = true;
    sparkle.name = 'ice-frost-sparkle';
    sparkle.renderOrder = 4;
    group.add(sparkle);
    sparkles = pts.length;
  }
  if (report.gloss >= 0.5) {
    const streaks = report.gloss >= 0.8 ? 6 : 3;
    for (let i = 0; i < streaks; i++) {
      const len = 13 + (i % 3) * 5;
      const streak = new THREE.Mesh(
        new THREE.PlaneGeometry(len, 0.34 + (i % 2) * 0.22),
        new THREE.MeshBasicMaterial({
          color: '#DFF6FF', transparent: true,
          opacity: report.gloss >= 0.8 ? 0.035 : 0.02,
          depthWrite: false, blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
        }),
      );
      streak.rotation.x = -Math.PI / 2;
      streak.rotation.z = -0.16 + i * 0.05;
      streak.position.set(13 + i * 4.4, 0.032, -1.25 + (i % 4) * 0.8);
      streak.name = 'ice-gloss-sheen';
      streak.renderOrder = 3;
      group.add(streak);
      sheenStreaks += 1;
    }
  }
  return { group, info: { hallId: report.hallId, gloss: report.gloss, frost: report.frost, sparkles, sheenStreaks } };
}

const GOLD_SEAM_Y = 0.0032;

function ensureGoldSeamGroup(ctx) {
  if (ctx.goldSeams) return ctx.goldSeams;
  const group = new THREE.Group();
  group.name = 'gold-lacquer-seams';
  ctx.scene.add(group);
  ctx.goldSeams = group;
  return group;
}

function seamSignature(seams) {
  let sig = '';
  for (let i = 0; i < seams.length; i++) {
    const seam = seams[i];
    const pts = seam && seam.points;
    if (!pts) continue;
    sig += `${seam.id || i}:`;
    for (let j = 0; j < pts.length; j++) {
      sig += `${pts[j].x.toFixed(2)},${pts[j].y.toFixed(2)};`;
    }
    sig += '|';
  }
  return sig;
}

function clearMeshChildren(group) {
  const kids = group.children.slice();
  for (let i = 0; i < kids.length; i++) {
    const child = kids[i];
    group.remove(child);
    child.traverse((node) => {
      if (node.geometry && node.geometry.dispose) node.geometry.dispose();
      const mat = node.material;
      if (Array.isArray(mat)) {
        for (let m = 0; m < mat.length; m++) if (mat[m] && mat[m].dispose) mat[m].dispose();
      } else if (mat && mat.dispose) mat.dispose();
    });
  }
}

/** Inlaid gold veins on the ice: dark lacquer edge, metallic gold, bright core. */
function updateGoldSeams3D(group, state) {
  if (!group) return;
  // Staged shots draw the veins without writing them onto state, so a
  // tuned screenshot rollout keeps the ice it was searched on.
  const seams = (state && Array.isArray(state.goldSeams)
    ? state.goldSeams
    : state && state.shotName
      ? generateGoldSeams(state.seed != null ? state.seed : 1, state.hallId || 'cuu-long')
      : goldSeamsForState(state)
  ).filter((seam) => seam && seam.points && seam.points.length >= 2);
  const sig = seamSignature(seams);
  if (group.userData.signature === sig) return;
  clearMeshChildren(group);
  const full = GOLD_SEAM_RULE.halfWidthM * 2;
  for (let index = 0; index < seams.length; index++) {
    const seam = seams[index];
    const trim = new THREE.Mesh(
      ribbonGeometry(seam.points, full),
      new THREE.MeshBasicMaterial({
        color: '#4A2C0A',
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    trim.name = `gold-seam-trim-${seam.id || index}`;
    trim.position.y = GOLD_SEAM_Y - 0.00015;
    trim.renderOrder = 2;
    group.add(trim);

    const body = new THREE.Mesh(
      ribbonGeometry(seam.points, full * 0.72),
      new THREE.MeshStandardMaterial({
        color: '#F5C542',
        emissive: '#FFE066',
        emissiveIntensity: 0.55,
        metalness: 0.72,
        roughness: 0.28,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    body.name = `gold-seam-${seam.id || index}`;
    body.position.y = GOLD_SEAM_Y;
    body.renderOrder = 3;
    group.add(body);

    const core = new THREE.Mesh(
      ribbonGeometry(seam.points, full * 0.22),
      new THREE.MeshBasicMaterial({
        color: '#FFE066',
        toneMapped: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      }),
    );
    core.name = `gold-seam-core-${seam.id || index}`;
    core.position.y = GOLD_SEAM_Y + 0.00018;
    core.renderOrder = 4;
    group.add(core);
  }
  group.userData.signature = sig;
  group.userData.count = seams.length;
}

function ensureMeasureGroup(ctx) {
  if (ctx.measureLines) return ctx.measureLines;
  const group = new THREE.Group();
  group.name = 'end-measure-lines';
  ctx.scene.add(group);
  ctx.measureLines = group;
  return group;
}

function measureRibbon(x0, z0, x1, z1, color) {
  const dx = x1 - x0;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dz) || 1;
  const nx = -dz / len * 0.012;
  const nz = dx / len * 0.012;
  const y = 0.02;
  const positions = new Float32Array([
    x0 + nx, y, z0 + nz,
    x0 - nx, y, z0 - nz,
    x1 - nx, y, z1 - nz,
    x0 + nx, y, z0 + nz,
    x1 - nx, y, z1 - nz,
    x1 + nx, y, z1 + nz,
  ]);
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mesh = new THREE.Mesh(geom, new THREE.MeshBasicMaterial({
    color,
    toneMapped: false,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  }));
  mesh.renderOrder = 6;
  return mesh;
}

function updateEndMeasureLines(group, state) {
  const active = measureViewActive(state);
  const view = active ? measureEndLines(state && state.stones) : null;
  const sig = !view ? '' : view.lines.map((entry) => `${entry.id}:${entry.cm}:${entry.team}`).join('|');
  if (group.userData.signature === sig) {
    group.visible = !!sig;
    return;
  }
  while (group.children.length) {
    const child = group.children.pop();
    if (child.geometry) child.geometry.dispose();
    if (child.material) child.material.dispose();
  }
  group.userData.signature = sig;
  group.visible = !!(view && view.lines.length);
  if (!group.visible) return;
  for (let i = 0; i < view.lines.length; i++) {
    const entry = view.lines[i];
    const color = entry.team === 'bach' ? 0x1FA88B : 0xE23B2F;
    const mesh = measureRibbon(BUTTON.x, BUTTON.y, entry.x, entry.y, color);
    mesh.name = `measure-line-${entry.id}`;
    group.add(mesh);
  }
}

function renderFrame3D(canvas, hudCanvas, state) {
  if (!canvas) throw new Error('renderFrame3D: canvas is required');
  const s = state || {};
  const ctx = contexts.get(canvas) || initContext(canvas);
  const { renderer, scene, stonesGroup, peopleGroup, lanesGroup, pathsGroup } = ctx;
  // Aim screenshot uses the close house rig ('aim'); live aiming (cameraId
  // 'aim' with no shot staging) keeps the interactive hack rig ('aim-live').
  // FIX2 F5: live multicam replay drives the rig from the camera
  // state machine (CAM 1 broadcast / CAM 2 house top-down / CAM 3
  // stone-follow); the staged replay shot is frozen on CAM 2.
  const multicamRig = s.phase === 'replay' && s.replayMulticam
    ? s.replayMulticam.rig : null;
  const followStone = s.delivery || s.replayFollowStone || null;
  let rig;
  let overheadMeasure = null;
  let shotId = 'overhead';
  const hackLive = (s.cameraId === 'hack' || s.cameraMode === 'hack')
    && !s.shotName && !multicamRig;
  if (hackLive) {
    if (!ctx.hackCam) {
      ctx.hackCam = createHackCam(THREE, SHEET, { aspect: FRAME_W / FRAME_H, fov: 46 });
    }
    applyHackCam(ctx.hackCam, s, SHEET, { aspect: FRAME_W / FRAME_H, fov: 46 });
    const cam = ctx.hackCam;
    rig = {
      id: 'hack',
      name: 'hack-cam',
      camera: cam,
      pos: [cam.position.x, cam.position.y, cam.position.z],
      target: [SHEET.teeX - 2, 0.45, 0],
      fov: cam.fov,
    };
    shotId = 'hack';
  } else if (wantsOverhead(s) && ctx.overhead && !multicamRig) {
    const mode = overheadMode(s);
    overheadMeasure = frameOverhead(ctx.overhead, mode);
    rig = overheadAsRig(ctx.overhead, mode, s.shotName || '');
    shotId = rig.name;
  } else {
    shotId = s.shotName
      ? ({ cover: 'broadcast', aim: 'aim', replay: 'replay', cup: 'cup' }[s.shotName] || s.cameraId || 'broadcast')
      : (multicamRig || (s.cameraId === 'aim' ? 'aim-live' : (s.cameraId || 'broadcast')));
    if (!ctx.rigs[shotId]) ctx.rigs[shotId] = cameraRigFor(shotId, { stone: followStone });
    rig = ctx.rigs[shotId];
    if (rig.update && followStone) rig.update(followStone);
  }
  if (rig.camera && rig.camera.layers) rig.camera.layers.enable(1);
  ctx.rig = rig;
  if (s.shotName === 'aim' && rig.camera) stageAimRelease(s, rig.camera);

  const stones = Array.isArray(s.stones) ? s.stones : [];
  // FIX4 items 3/5c: numbered badges on the counting stones.
  // Cover/replay: closest three stones in the house numbered 1/2/3.
  // Cup hides the badges: the winners stand in front of the house and
  // a depth-test-off sprite would float across their bodies.
  const rankCount = s.shotName === 'cup' ? 0 : 3;
  const countingRanks = new Map(stones
    .filter((st) => st && st.alive !== false
      && Math.hypot(st.x - SHEET.teeX, st.y) <= SHEET.houseR)
    .sort((a, b) => Math.hypot(a.x - SHEET.teeX, a.y)
      - Math.hypot(b.x - SHEET.teeX, b.y))
    .slice(0, rankCount)
    .map((st, i) => [st.id, i + 1]));
  // Keep the stone mesh pool across frames (FIX2 F2): without it every
  // frame minted fresh meshes and a stale ability aura could never
  // switch off. syncStoneMeshes returns the pool map to hand back.
  ctx.stonePool = syncStoneMeshes(stonesGroup, stones, ctx.stonePool || undefined, cosmeticsForState(s), countingRanks);
  applyReadableStones(ctx.stonePool, stones);
  if (s.shotName === 'replay' && ctx.stonePool) {
    ctx.stonePool.forEach((mesh) => {
      const badge = mesh.userData && mesh.userData.rankBadge;
      if (badge && badge.visible) badge.scale.set(0.46, 0.46, 1);
    });
  }

  const staged = stagedLanes(s);
  updateLacquerLanes3D(lanesGroup, staged, 0.6);
  updateGoldSeams3D(ensureGoldSeamGroup(ctx), s);
  updateEndMeasureLines(ensureMeasureGroup(ctx), s);
  updateIceWearOverlay(ctx.iceWearGroup, s); // FIX6 PART3 wear sheen
  const paths = pathData(s);
  publishSweepOutcomeScreen(s, rig && rig.camera);
  // The frost ribbon is the visible ice streak. The old gold ribbons
  // stay in the scene graph only when the new trail was not installed.
  if (ctx.frostTrail) {
    if (s.shotName === 'cover') {
      const traveled = (s.activeTrail && s.activeTrail.points) || [];
      if (traveled.length >= 2) ctx.frostTrail.load(traveled, []);
      else ctx.frostTrail.clear();
      attachMotionStreak(THREE, ctx.frostTrail.group, traveled);
      pathsGroup.visible = true;
      updateSweptVsUnsweptPaths3D(pathsGroup, paths, {
        swept: { y: 0.021 },
        unswept: { y: 0.02 },
      });
    } else if (s.shotName === 'replay') {
      pathsGroup.visible = false;
      const traveled = replayThrownPath(s);
      if (traveled.length >= 2) ctx.frostTrail.load(traveled, [], { opacity: 0.72 });
      else ctx.frostTrail.clear();
    } else if (s.shotName === 'aim') {
      pathsGroup.visible = false;
      ctx.frostTrail.load(previousStoneFrost(s), [], { opacity: 0.38 });
    } else if (s.shotName === 'cup') {
      pathsGroup.visible = false;
      const prev = (s.activeTrail && s.activeTrail.points)
        || (s.replay && s.replay.trail && s.replay.trail.points) || [];
      if (prev.length >= 2) ctx.frostTrail.load(prev, []);
    } else if (!s.shotName && (s.phase === 'aim' || s.phase === 'slide')) {
      pathsGroup.visible = true;
      updateSweptVsUnsweptPaths3D(pathsGroup, paths, {});
      if (s.phase === 'slide') {
        const traveled = (s.activeTrail && s.activeTrail.points) || [];
        if (traveled.length >= 2) ctx.frostTrail.load(traveled, []);
        else ctx.frostTrail.clear();
      } else {
        ctx.frostTrail.load(previousStoneFrost(s), [], { opacity: 0.38 });
      }
    } else {
      pathsGroup.visible = false;
    }
  } else {
    pathsGroup.visible = true;
    updateSweptVsUnsweptPaths3D(pathsGroup, paths, {});
  }
  const aiming = s.phase === 'aim' || s.shotName === 'aim';
  if (ctx.aimDots) {
    if (aiming) {
      const dotKey = `${s.hallId}|${s.end}|${s.stonesThrown}|${s.aimY}|${s.weight}|${s.spin}`;
      if (ctx.aimDotKey !== dotKey) {
        ctx.aimDotKey = dotKey;
        const predicted = s.__aimVisiblePath || predictShotTrajectory({
          x: SHEET.hackX, y: 0,
          aimY: s.aimY == null ? 0 : s.aimY,
          weight: s.weight == null ? 0.39 : s.weight,
          spin: s.spin == null ? 1 : s.spin,
          sweep: 0,
          hallId: s.hallId, end: s.end, stonesThrown: s.stonesThrown,
          seed: s.seed, lanes: s.lanes, iceWear: s.iceWear,
          goldSeams: s.goldSeams, state: s,
        }) || [];
        syncAimDots(ctx.aimDots, predicted);
      }
    } else if (ctx.aimDotKey) {
      ctx.aimDotKey = '';
      syncAimDots(ctx.aimDots, []);
    }
  }
  // The DOM weight meter replaces the glowing ice bands.
  const bandsInfo = window.__sonMaiWidgets
    ? { visible: false, bands: [], zone: null }
    : updateWeightZoneBands3D(ctx.bandsGroup, s);
  if (window.__sonMaiWidgets && ctx.bandsGroup) ctx.bandsGroup.visible = false;
  // Winners wear the team that won the final. That is state.thrower,
  // the side that held the hammer and scored the last end.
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

  // Hall + arena detail before the first render (was after, forcing a
  // second render). Jumbotron score comes from this same state.
  const hallId = ({ cover: 'da-lat', aim: 'ha-noi', replay: 'hue', cup: 'hoi-an' }[s.shotName]) || s.hallId || 'da-lat';
  const jumboScore = {
    hong: s.totals && Number.isFinite(s.totals.hong) ? s.totals.hong : null,
    bach: s.totals && Number.isFinite(s.totals.bach) ? s.totals.bach : null,
    end: Number.isFinite(s.end) ? s.end : null,
    thrower: s.thrower || null,
  };
  const hallKey = hallId + '|' + JSON.stringify(jumboScore);
  if (ctx.hallKey !== hallKey) {
    if (ctx.hallGroup) ctx.scene.remove(ctx.hallGroup);
    ctx.hallGroup = buildHallAtmosphere(hallId, jumboScore);
    ctx.scene.add(ctx.hallGroup);
    applyHallAtmosphere(ctx.scene, ctx.lights, hallId);
    ctx.hallId = hallId;
    ctx.hallKey = hallKey;
  }
  // Deterministic capture clock for staged shots; live play uses the
  // match clock. Celebrate (confetti) only on the cup shot.
  const bobT = s.shotName ? 1.7
    : (Number.isFinite(s.clock) ? s.clock : performance.now() / 1000);
  // FIX2 B: LED board scroll (deterministic on the frozen clock) and
  // per-hall ice tint.
  if (ctx.hallGroup && ctx.hallGroup.userData.ledTextures) {
    for (const tex of ctx.hallGroup.userData.ledTextures) {
      tex.offset.x = -((bobT * 0.035) % 1);
    }
  }
  const iceTint = (HALL_ATMOSPHERES[hallId] || {}).iceTint;
  if (iceTint && ctx.arena) {
    for (const name of ['ice', 'second-ice']) {
      const mesh = ctx.arena.getObjectByName(name);
      if (mesh && mesh.material && mesh.material.color) mesh.material.color.set(iceTint);
    }
  }
  // F3: ice weather in the world + matching ice roughness (glossy cold
  // Đà Lạt vs matte frosted Huế). Report hall is the physics hall for
  // staged shots (cover Đà Lạt) and the live hall otherwise; the art
  // hall drives it on aim/replay so frost shows on the Huế replay.
  const weatherHall = s.shotName === 'replay' ? 'hue'
    : s.shotName === 'aim' ? 'ha-noi'
      : s.shotName === 'cover' ? 'da-lat'
        : (s.hallId || hallId);
  const weatherReport = iceReportFor(weatherHall, s.end || 1, s.stonesThrown || 0);
  const weatherKey = `${weatherHall}|${weatherReport.end}`;
  if (ctx.iceWeatherKey !== weatherKey) {
    if (ctx.iceWeatherGroup) ctx.scene.remove(ctx.iceWeatherGroup);
    const built = buildIceWeather3D(weatherReport, s.seed || 1);
    ctx.iceWeatherGroup = built.group;
    ctx.iceWeatherInfo = built.info;
    ctx.scene.add(ctx.iceWeatherGroup);
    ctx.iceWeatherKey = weatherKey;
  }
  if (ctx.arena) {
    const iceMesh = ctx.arena.getObjectByName('ice');
    if (iceMesh && iceMesh.material) {
      iceMesh.material.roughness = weatherReport.gloss >= 0.8 ? 0.1
        : weatherReport.frost >= 0.5 ? 0.42 : 0.22;
    }
  }
  // FIX2 A: near-walkway Tet pots / bench coaches sit in the aim and
  // cup foregrounds covering thrower/trophy; hall Tet decor replaces
  // them on those shots. FIX3 item 7: the pink peach-blossom pots also
  // land as a stray balloon cluster at the replay bottom-right, so
  // replay hides the flower pots and the hall peach trees too (proper
  // decor stays on cover/cup, outside the sheet). Restored otherwise.
  if (ctx.arena) {
    const foregroundClear = s.shotName === 'aim' || s.shotName === 'cup'
      || s.shotName === 'replay';
    const flowers = ctx.arena.getObjectByName('tet-flowers');
    if (flowers) flowers.visible = !foregroundClear;
    const bench = ctx.arena.getObjectByName('team-bench');
    if (bench) bench.visible = s.shotName !== 'cup';
    // FIX4 item 3b: tight cup hero frame - no far second sheet and
    // no broadcast camera rig in frame; restored on every other shot.
    const secondSheet = ctx.arena.getObjectByName('second-sheet');
    if (secondSheet) secondSheet.visible = s.shotName !== 'cup';
    const camOperator = ctx.arena.getObjectByName('broadcast-camera-operator');
    if (camOperator) camOperator.visible = s.shotName !== 'cup';
    // Crowd/stands become a soft background strip on cup: pushed
    // back, lowered and compressed so the band is <= 25% of frame
    // height behind the winners (projected in layout.cupMetrics).
    const stands = ctx.arena.getObjectByName('stands');
    if (stands) {
      // Scale about the house-end pivot (36, -4), not the origin:
      // world = (0.75x + 9, 0.75y - 0.3, 0.75z - 3.2) on cup.
      const cupStrip = s.shotName === 'cup';
      stands.position.set(cupStrip ? 9 : 0, cupStrip ? -0.3 : 0, cupStrip ? -3.2 : 0);
      stands.scale.setScalar(cupStrip ? 0.75 : 1);
    }
  }
  if (ctx.hallGroup) {
    const cupShot = s.shotName === 'cup';
    const crowdFaces = ctx.hallGroup.getObjectByName('crowd-faces');
    if (crowdFaces) {
      crowdFaces.position.set(cupShot ? 9 : 0, cupShot ? -0.3 : 0, cupShot ? -3.2 : 0);
      crowdFaces.scale.setScalar(cupShot ? 0.75 : 1);
    }
    for (const name of ['cameras-photographers', 'foreground-depth']) {
      const obj = ctx.hallGroup.getObjectByName(name);
      if (obj) obj.visible = !cupShot;
    }
  }
  if (ctx.hallGroup) {
    const hidePeach = s.shotName === 'replay';
    ctx.hallGroup.traverse((obj) => {
      if (obj.name === 'peach-blossom-tree') obj.visible = !hidePeach;
    });
  }
  updateArenaSheet(ctx.arena, bobT);
  // FIX2 F4: momentum crowd reaction (standing wave/flags/phones)
  // from the same needle the cover bar draws.
  const crowdReaction = crowdReactionFor(s, bobT);
  if (ctx.hallGroup) {
    updateArenaDetail(ctx.hallGroup, bobT, {
      celebrate: s.shotName === 'cup' && !!s.hudDetail, crowd: crowdReaction,
    });
  }
  const crowdDrawn = (ctx.hallGroup && ctx.hallGroup.userData.crowdReaction) || crowdReaction;

  let pip = null;
  // FIX2 A: House Cam top-right on cover/aim/replay; the aim thrower
  // inset is removed (the thrower is big in the main behind-hack view).
  const showPip = (s.shotName === 'cover' || s.shotName === 'aim'
    || s.shotName === 'replay' || s.shotName === 'cup' || !s.shotName)
    && !(s.hudDetail && s.shopOpen)
    && (s.phase !== 'over' || s.shotName === 'cup');
  const showThrowerPip = false;
  const renderPips = () => {
    if (showPip) {
      if (!ctx.rigs.house) ctx.rigs.house = cameraRigFor('house');
      if (ctx.rigs.house.camera && ctx.rigs.house.camera.layers) {
        ctx.rigs.house.camera.layers.disable(1);
      }
      const r = HOUSE_PIP_RECT;
      renderer.setScissorTest(true);
      renderer.setScissor(r.x, FRAME_H - r.y - r.h, r.w, r.h);
      renderer.setViewport(r.x, FRAME_H - r.y - r.h, r.w, r.h);
      renderer.render(scene, ctx.rigs.house.camera);
    }
    if (showThrowerPip) {
      if (!ctx.rigs.thrower) ctx.rigs.thrower = cameraRigFor('thrower');
      const r = THROWER_PIP_RECT;
      renderer.setScissorTest(true);
      renderer.setScissor(r.x, FRAME_H - r.y - r.h, r.w, r.h);
      renderer.setViewport(r.x, FRAME_H - r.y - r.h, r.w, r.h);
      renderer.render(scene, ctx.rigs.thrower.camera);
    }
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, FRAME_W, FRAME_H);
  };
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, FRAME_W, FRAME_H);
  renderer.render(scene, rig.camera);
  renderPips();
  const hudCtx = hudCanvas && hudCanvas.getContext ? hudCanvas.getContext('2d') : null;
  if (hudCtx) hudCtx.clearRect(0, 0, FRAME_W, FRAME_H);
  const sheet = layoutSheet(rig.camera);
  const peopleLayout = layoutPeople(rig.camera, people);
  const knots = knotWorldPositions(staged);
  const stoneR0 = SHEET.stoneR * SHEET.stoneScale;
  const stoneLayout = stones.map((stone) => ({
    id: stone.id, team: stone.team, x: stone.x, y: stone.y,
    rank: countingRanks.get(stone.id) || null,
    screen: projectToScreen(rig.camera, stone.x, 0.06, stone.y),
    bbox: projectBox(rig.camera, {
      min: [stone.x - stoneR0, 0, stone.y - stoneR0],
      max: [stone.x + stoneR0, 0.115, stone.y + stoneR0],
    }),
    // FIX2 F2: armed/active ability on this stone, as drawn (aura).
    ...(stone.ability ? {
      ability: {
        id: (stone.ability && typeof stone.ability === 'object')
          ? (stone.ability.id || stone.ability.skipId || null) : stone.ability,
        color: abilityColorOf(stone.ability, stone.team),
      },
    } : {}),
  }));
  // Ability aura screen boxes (ring radius stoneR + 0.19 m halo), so
  // shots-check can gate that the armed stone really glows in frame.
  const abilityAuras = stoneLayout.filter((st) => st.ability).map((st) => ({
    name: 'ability-aura',
    kind: 'ability-aura',
    stoneId: st.id,
    team: st.team,
    abilityId: st.ability.id,
    color: st.ability.color,
    screen: st.screen,
    bbox: projectBox(rig.camera, {
      min: [st.x - stoneR0 - 0.19, 0, st.y - stoneR0 - 0.19],
      max: [st.x + stoneR0 + 0.19, 0.17, st.y + stoneR0 + 0.19],
    }),
  }));
  // UI must not cover house ring, stones in/near the house, the moving
  // stone, the knot or people: HUD legend/bubble/tags place around these.
  const avoidRects = [sheet.house.bbox]
    .concat(stoneLayout.filter((st) => st.bbox
      && (Math.hypot(st.x - SHEET.teeX, st.y) <= SHEET.houseR + stoneR0
        || (s.delivery && st.id === s.delivery.id))).map((st) => st.bbox))
    .concat(knots.map((k) => projectBox(rig.camera,
      { min: [k.x - 0.55, 0, k.z - 0.55], max: [k.x + 0.55, 0.02, k.z + 0.55] })))
    .concat(peopleLayout.filter((person) => !person.offFrame && person.bbox)
      .map((person) => person.bbox))
    .filter(Boolean);
  // FIX5 item 8: max 3 signature callouts with leader lines to the
  // actual patches. Numbers are the real physics multipliers:
  // lane drag 1-0.12*strength (fresh strength 1 -> 0.88, +12% glide,
  // physics-sim laneBiasCached), pearl drag 0.92 (+8% glide),
  // eggshell curl 1.25 (lacquer-inlay-ice inlayBiasAt).
  const coverTags = []; // FIX6 PART6: no floating brown callout boxes on the ice
  // FIX5 item 5: sweep call anchor = moving stone screen point;
  // shine streaks sit under the sweepers' brooms (bbox feet).
  const sweepAnchor = s.delivery
    ? projectToScreen(rig.camera, s.delivery.x, 0.06, s.delivery.y) : null;
  const sweepStreakAnchors = peopleLayout
    .filter((p) => p.role === 'sweeper' && !p.offFrame && p.bbox)
    .map((p) => ({ x: p.bbox.x + p.bbox.w * 0.72, y: p.bbox.y + p.bbox.h - 14 }));
  refreshClubHud(s);
  placeLacquerTag(s, rig.camera);
  const hud = drawHud3D(hudCtx, s, { shot: s.shotName, cover: s.shotName === 'cover',
    clubScoreboard: !!window.__sonMaiWidgets,
    hallId, hallName: (HALL_ATMOSPHERES[hallId] || {}).name || hallId,
    pip: showPip, pipRect: showPip ? HOUSE_PIP_RECT : null,
    avoidRects, coverTags, inlays: staged.inlayTiles.length > 0,
    sweepAnchor, sweepStreakAnchors,
    // FIX7 PART1: only the two decision trajectories on the cover;
    // the Monte Carlo forecast curve/ghost is a redundant third line.
    coverForecast: s.shotName === 'cover' ? null : (() => {
      // FIX5 item 7: selected plan's real Monte Carlo forecast.
      // Path = simulatePlanOutcomes plan.path from the moving stone
      // on; ghost = plan stop (stopX/stopY); tag = stopCm + the
      // plan forecast inHousePct, same values as the plan card.
      if (s.shotName !== 'cover' || !s.delivery) return null;
      const plans = Array.isArray(s.planOutcomes) ? s.planOutcomes : [];
      const plan = plans.find((p) => p.selected || p.id === s.callId) || plans[0];
      if (!plan || !Array.isArray(plan.path) || plan.stopX == null) return null;
      const pts = plan.path.filter((p) => p && p.x >= s.delivery.x - 0.05);
      if (pts.length < 2) return null;
      const inHousePct = Math.round(plan.inHousePct != null ? plan.inHousePct
        : (plan.forecast && plan.forecast.inHousePct) || 0);
      return {
        points: pts.map((p) => projectToScreen(rig.camera, p.x, 0.03, p.y)),
        ghost: projectToScreen(rig.camera, plan.stopX, 0.03, plan.stopY),
        stopCm: plan.stopCm, inHousePct,
        label: '', // FIX6 PART6: forecast curve/ghost only, no brown tag box
      };
    })() });
  if (showPip && hudCtx) {
    pip = drawHouseCamOverlay(hudCtx, stones, {
      ...(s.hudDetail ? {} : { quiet: true }),
      measure: measureViewActive(s),
    });
  }
  const tags = hud.uiRects.filter((r) => r.name.startsWith('cover-tag-'))
    .map((r) => ({ text: r.label || r.name, x: r.x, y: r.y, w: r.w, h: r.h }));
  const stagingHud = s.hudDetail
    ? drawShotStagingHud(hudCtx, s, (x, y, z) => projectToScreen(rig.camera, x, y, z))
    : { rects: [], tags: [], opaqueArea: 0, texts: [] };
  if (showThrowerPip && hudCtx) {
    const r = THROWER_PIP_RECT;
    hudCtx.strokeStyle = '#C9A227';
    hudCtx.lineWidth = 3;
    hudCtx.strokeRect(r.x + 1.5, r.y + 1.5, r.w - 3, r.h - 3);
    hudCtx.fillStyle = 'rgba(122,23,18,0.92)';
    hudCtx.fillRect(r.x, r.y + r.h - 26, r.w, 26);
    hudCtx.fillStyle = '#F2D16B';
    hudCtx.font = 'bold 15px system-ui, sans-serif';
    hudCtx.textAlign = 'center';
    hudCtx.textBaseline = 'middle';
    hudCtx.fillText('THROWER · HACK', r.x + r.w / 2, r.y + r.h - 12);
  }

  const throwerRect = showThrowerPip
    ? { name: 'thrower-pip', ...THROWER_PIP_RECT, opaque: 1 } : null;
  const allUi = hud.uiRects.concat(stagingHud.rects, throwerRect ? [throwerRect] : []);
  // FIX2 F1 input surface for the 3D renderer: wheel segments and the
  // vertical meter are real buttons; sheet drag aims by screen x.
  if (s.phase === 'aim' || s.shotName === 'aim') {
    const cx = SHOT_WHEEL_RECT.x + SHOT_WHEEL_RECT.w / 2;
    const cy = SHOT_WHEEL_RECT.y + SHOT_WHEEL_RECT.h / 2;
    const buttons = WHEEL_CALLS.map((call, i) => {
      const a = wheelSegmentAngle(i);
      const bx = cx + Math.cos(a) * SHOT_WHEEL_RECT.w * 0.34 - 34;
      const by = cy + Math.sin(a) * SHOT_WHEEL_RECT.h * 0.34 - 34;
      return { id: `wheel:${call.id}`, x: bx, y: by, w: 68, h: 68 };
    });
    if (!s.shotName && s.phase === 'aim') {
      calledShotButtonRects(s).forEach((button) => buttons.push(button));
    }
    buttons.push({ id: 'weight-meter', ...WEIGHT_METER_RECT });
    // FIX2 F2: ability cards are tap targets (id ability:<team>) for
    // the coordinator's arm/activate wiring; geometry matches the HUD.
    for (const card of hud.abilityCards || []) {
      buttons.push({ id: `ability:${card.team}`, x: card.x, y: card.y, w: card.w, h: card.h });
    }
    s.ui = {
      buttons,
      view: { sheet: { x: 0, y: 48, w: FRAME_W, h: FRAME_H - 92 } },
      cam: { toWorld: (px) => [SHEET.hackX, clampAimY((px - 640) / 350)] },
    };
  }
  // FIX2 F6: shop cells / daily row / mode strip are real tap targets.
  if (hud.shopButtons && hud.shopButtons.length) {
    const existing = (s.ui && s.ui.buttons) || [];
    s.ui = {
      buttons: existing.concat(hud.shopButtons),
      view: (s.ui && s.ui.view) || { sheet: { x: 0, y: 48, w: FRAME_W, h: FRAME_H - 92 } },
      cam: (s.ui && s.ui.cam) || { toWorld: (px) => [SHEET.hackX, clampAimY((px - 640) / 350)] },
    };
  }
  const areaFractions = frameAreaFractions(rig.camera, allUi);
  const actualIce = areaFractions.ice;
  s.layout = {
    revision: 'fix7b',
    camera: { name: rig.name, id: rig.id, pos: rig.pos.slice(), target: rig.target.slice(), fov: rig.fov },
    overhead: overheadMeasure ? {
      pitchDeg: overheadMeasure.pitchDeg,
      ringEllipseRatio: overheadMeasure.ringEllipseRatio,
      teeFrac: overheadMeasure.teeFrac,
      houseInside: overheadMeasure.houseInside,
      mode: ctx.overhead.bounds && ctx.overhead.bounds.name,
      trophyPx: overheadMeasure.trophyPx || null,
    } : null,
    decisionCard: s.decisionCard || '',
    tacticalRail: s.tacticalRail || null,
    lacquerTag: s.lacquerTag || '',
    weightZone: s.weightZone || null,
    aimDots: ctx.aimDots ? ctx.aimDots.children.length : 0,
    ice: sheet.ice,
    house: sheet.house,
    stones: stoneLayout,
    people: peopleLayout,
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
    throwerPip: showThrowerPip ? { ...THROWER_PIP_RECT } : null,
    houseWidthPx: sheet.house.bbox ? sheet.house.bbox.w : 0,
    // FIX3 item 1 cover gates: house diameter, stands strip area and
    // ice area (iceFraction below) recorded from the same ray sample.
    houseDiameterPx: sheet.house.bbox ? sheet.house.bbox.w : 0,
    standsFraction: areaFractions.stands,
    ui: allUi,
    // Honest gates (spec D): uiFreeFraction is the old UI-free area
    // (weighted union of every UI rect subtracted, matching the
    // shots-check recomputation); iceFraction is the actual ray-sampled
    // ice share excluding UI. actualIceFraction aliases iceFraction.
    uiFreeFraction: Math.max(0, 1 - coveredArea(allUi) / (FRAME_W * FRAME_H)),
    iceFraction: actualIce,
    actualIceFraction: actualIce,
    propTypes: ((ctx.hallGroup && ctx.hallGroup.userData.propTypes) || [])
      .concat(ctx.iceWeatherInfo && ctx.iceWeatherInfo.sparkles ? ['ice-frost-sparkle'] : [])
      .concat(ctx.iceWeatherInfo && ctx.iceWeatherInfo.sheenStreaks ? ['ice-gloss-sheen'] : []),
    texts: (hud.texts || []).concat(stagingHud.texts || []),
    forecast: (ctx.stagingInfo && ctx.stagingInfo.forecast)
      || pathsGroup.userData.forecast || null,
    vietnamMap: stagingHud.vietnamMap || null,
    weightMeter: hud.weightMeter || null,
    shotWheel: hud.shotWheel || null,
    // FIX2 F2: ability cards (also in layout.ui as ability-card-*)
    // and the aura boxes of stones carrying an armed/active ability.
    abilityCards: hud.abilityCards || [],
    abilityAuras,
    weightBands: bandsInfo,
    iceReport: hud.iceReport || null,
    iceWeather: ctx.iceWeatherInfo || null,
    // FIX2 F4: momentum bar (cover/live, inside score bug) + crowd
    // reaction as drawn (standing fraction counted in the stands).
    momentum: hud.momentum || null,
    // FIX2 F5: multicam chip + three-camera plan as drawn (replay).
    replayMulticam: hud.replayMulticam || null,
    // FIX7 PART3: sweep-save split + caliper measure as drawn.
    sweepDecision: s.sweepDecision ? {
      isSweepSave: !!s.sweepDecision.isSweepSave,
      carryGainCm: s.sweepDecision.carryGainCm,
      bendDeltaCm: s.sweepDecision.bendDeltaCm,
      label: sweepDecisionLabel(s.sweepDecision),
      sweptRest: s.sweepDecision.sweptOutcome.rest,
      unsweptRest: s.sweepDecision.unsweptOutcome.rest,
      sweptCm: s.sweepDecision.sweptOutcome.deliveryCm,
      unsweptCm: s.sweepDecision.unsweptOutcome.deliveryCm,
    } : null,
    measureCam: hud.measureCam ? { ...hud.measureCam,
      ...(() => { const cal = caliperMeasure(s); return {
        deltaCm: cal.deltaCm,
        pair: cal.pair.map((e) => ({ id: e.id, team: e.team,
          cmExact: Math.round(e.cmExact * 10) / 10, rank: e.rank })),
      }; })() } : null,
    replayComparison: hud.replayComparison || null,
    // FIX2 F6: li xi shop panel + daily challenge as drawn (cup/live).
    liXiShop: hud.liXiShop || null,
    // FIX2 F7: skins ledger / hotseat prompt as drawn (live modes;
    // cup carries SKINS + 2P in the shop panel mode strip).
    skins: hud.skins || null,
    hotseat: hud.hotseat || null,
    dailyChallenge: s.dailyChallenge || null,
    cosmetics: cosmeticsForState(s),
    crowd: {
      value: crowdDrawn.value, leader: crowdDrawn.leader,
      excitement: crowdDrawn.excitement, standing: crowdDrawn.standing,
      standingFraction: crowdDrawn.standingFraction != null
        ? crowdDrawn.standingFraction : crowdDrawn.standing,
      standingCount: crowdDrawn.standingCount || 0,
      flagCount: crowdDrawn.flagCount || 0,
      phoneCount: crowdDrawn.phoneCount || 0,
      people: crowdDrawn.people || 0,
      flags: crowdDrawn.flags, phones: crowdDrawn.phones,
      flash: crowdDrawn.flash,
    },
    trophy: (ctx.stagingInfo && ctx.stagingInfo.trophyBox)
      ? { bbox: projectBox(rig.camera, ctx.stagingInfo.trophyBox),
          world: ctx.stagingInfo.trophyBox } : null,
    // FIX4 scene metrics for the coordinator gates (items 3/3b/5c).
    countingRanks: [...countingRanks.entries()].map(([id, rank]) => ({ id, rank })),
    coverPitchDeg: Math.round(Math.atan2(rig.pos[1] - rig.target[1],
      Math.hypot(rig.pos[0] - rig.target[0], rig.pos[2] - rig.target[2])) * 1800 / Math.PI) / 10,
    cupMetrics: s.shotName === 'cup' ? {
      houseWidthPx: sheet.house.bbox ? sheet.house.bbox.w : 0,
      trophyHeightPx: (ctx.stagingInfo && ctx.stagingInfo.trophyBox)
        ? (projectBox(rig.camera, ctx.stagingInfo.trophyBox) || {}).h || 0 : 0,
      peopleHeightsPx: peopleLayout.map((person) => person.bbox ? person.bbox.h : 0),
      winners: peopleLayout.filter((person) => person.role === 'celebrating').length,
      // Projected crowd band (centre columns, cup strip transform
      // applied: y*0.75-0.3, z*0.75-3.2) as a fraction of frame height.
      crowdStripFraction: (() => {
        const band = bboxOfPoints([34, 36, 38].flatMap((x) => [
          projectToScreen(rig.camera, x, -0.3, -2.88 * 0.75 - 3.2),
          projectToScreen(rig.camera, x, 2.05 * 0.75 - 0.3, -5.81 * 0.75 - 3.2),
        ]));
        return band ? band.h / FRAME_H : null;
      })(),
      secondSheetVisible: false, cameraRigVisible: false,
      confetti: (ctx.stagingInfo && ctx.stagingInfo.confetti) || 0,
    } : null,
    ledBoard: (ctx.hallGroup && ctx.hallGroup.userData.ledBoard) || null,
    inlays: lanesGroup.userData.inlays || [],
    jumbotronScore: jumboScore,
    hall: hallId,
    cameraId: shotId,
    shot: s.shotName || 'play',
    renderer: '3d',
  };
  return s.layout;
}
