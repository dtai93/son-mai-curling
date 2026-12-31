/** Granite curling stones in 3D: polished lathe body, darker striking band and a team-coloured gooseneck handle. */
import * as THREE from '../vendor/three.module.min.js';
import { SHEET, PALETTE } from './config.js';

export { createStoneMesh, syncStoneMeshes };

const RADIUS = SHEET.stoneR * SHEET.stoneScale; // 0.345 m visual radius
const HEIGHT = 0.115;
const TEAM_COLOURS = { hong: '#D7263D', bach: '#1FA88B' };

let shared = null;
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
    granite: new THREE.MeshStandardMaterial({ color: PALETTE.stone, roughness: 0.42, metalness: 0.05 }),
    band: new THREE.MeshStandardMaterial({ color: '#5E646C', roughness: 0.55, metalness: 0.05 }),
    polished: new THREE.MeshStandardMaterial({ color: '#A7ADB5', roughness: 0.22, metalness: 0.08 }),
    teamMats: {},
  };
  return shared;
}

function teamMaterial(team) {
  const p = parts();
  if (!p.teamMats[team]) {
    p.teamMats[team] = new THREE.MeshStandardMaterial({
      color: TEAM_COLOURS[team] || TEAM_COLOURS.hong,
      roughness: 0.35,
      metalness: 0.1,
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
    if (obj.isMesh) {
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
