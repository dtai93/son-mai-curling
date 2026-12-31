/** Granite curling stones in 3D: polished lathe body, darker striking band and a team-coloured gooseneck handle. */
import * as THREE from '../vendor/three.module.min.js';
import { SHEET, PALETTE } from './config.js';

export { createStoneMesh, syncStoneMeshes };

const RADIUS = SHEET.stoneR * SHEET.stoneScale; // 0.345 m visual radius
const HEIGHT = 0.115;
const TEAM_COLOURS = { hong: '#D7263D', bach: '#1FA88B' };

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
  const profile = [
    [0.001, 0], [0.24, 0], [0.315, 0.014], [RADIUS, 0.042],
    [RADIUS, 0.073], [0.315, 0.101], [0.24, HEIGHT], [0.001, HEIGHT],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  shared = {
    bodyGeo: new THREE.LatheGeometry(profile, 48),
    bandGeo: new THREE.CylinderGeometry(RADIUS + 0.002, RADIUS + 0.002, 0.03, 48, 1, true),
    topGeo: new THREE.CircleGeometry(0.24, 48),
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
      color: '#4A5058', roughness: 0.18, metalness: 0.12,
      clearcoat: 0.9, clearcoatRoughness: 0.12,
    }),
    polished: new THREE.MeshPhysicalMaterial({
      color: '#C3C9D1', roughness: 0.14, metalness: 0.10,
      clearcoat: 1, clearcoatRoughness: 0.08,
    }),
    chrome: new THREE.MeshStandardMaterial({
      color: '#E9EEF4', roughness: 0.08, metalness: 0.95,
    }),
    rimGeo: new THREE.TorusGeometry(RADIUS + 0.001, 0.0075, 10, 64),
    shadowGeo: new THREE.CircleGeometry(RADIUS * 1.28, 40),
    shadowMat: new THREE.MeshBasicMaterial({
      map: contactShadowTexture() || undefined, transparent: true,
      depthWrite: false, color: '#FFFFFF',
    }),
    teamMats: {},
  };
  return shared;
}

function teamMaterial(team) {
  const p = parts();
  if (!p.teamMats[team]) {
    p.teamMats[team] = new THREE.MeshPhysicalMaterial({
      color: TEAM_COLOURS[team] || TEAM_COLOURS.hong,
      roughness: 0.22,
      metalness: 0.05,
      clearcoat: 1, // glossy team handle with a bright highlight
      clearcoatRoughness: 0.10,
      emissive: TEAM_COLOURS[team] || TEAM_COLOURS.hong,
      emissiveIntensity: 0.10,
    });
  }
  return p.teamMats[team];
}

/** One stone group, origin at the ice under its centre, handle along +X. */
function createStoneMesh(team) {
  const p = parts();
  const mat = teamMaterial(team);
  const stone = new THREE.Group();
  stone.name = `stone-${team}`;
  stone.userData.team = team;

  const body = new THREE.Mesh(p.bodyGeo, p.granite);
  const band = new THREE.Mesh(p.bandGeo, p.band);
  band.position.y = HEIGHT / 2;
  const top = new THREE.Mesh(p.topGeo, p.polished);
  top.rotation.x = -Math.PI / 2;
  top.position.y = HEIGHT + 0.001;
  stone.add(body, band, top);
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

  stone.traverse((obj) => {
    if (obj.isMesh && obj.name !== 'contact-shadow') {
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
function syncStoneMeshes(group, stones, poolMap) {
  const pool = poolMap || new Map();
  const seen = new Set();
  const list = stones || [];
  list.forEach((stone, index) => {
    const key = stone && stone.id !== undefined ? stone.id : index;
    seen.add(key);
    let mesh = pool.get(key);
    if (!mesh || mesh.userData.team !== stone.team) {
      if (mesh) group.remove(mesh);
      mesh = createStoneMesh(stone.team);
      pool.set(key, mesh);
      group.add(mesh);
    }
    mesh.position.set(stone.x || 0, 0, stone.y || 0);
    const angle = stone.rot ?? stone.angle ?? stone.rotation ?? 0;
    // +Y rotation takes +X toward -Z, so negate to match sheet-plane rotation.
    mesh.rotation.y = -angle;
    mesh.visible = stone.alive !== false;
  });
  for (const [key, mesh] of pool) {
    if (!seen.has(key)) mesh.visible = false;
  }
  return pool;
}
