/** Granite curling stones in 3D: polished lathe body, darker striking band, fully team-coloured cap with a dark outline (FIX4 item 5c), team-coloured gooseneck handle and numbered rank badges on the counting stones. */
import * as THREE from '../vendor/three.module.min.js';
import { SHEET, PALETTE } from './config.js';

export { createStoneMesh, syncStoneMeshes, abilityColorOf };

const RADIUS = SHEET.stoneR * SHEET.stoneScale; // readable radius, 0.29 m * 1.15 / 2
const HEIGHT = 0.114;
const TEAM_COLOURS = { hong: '#D7263D', bach: '#1FA88B' };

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
  return ABILITY_COLOURS[key] || TEAM_COLOURS[team] || TEAM_COLOURS.hong;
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
  const colour = (team === 'hong' && handleColour) || TEAM_COLOURS[team] || TEAM_COLOURS.hong;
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
  const colour = TEAM_COLOURS[team] || TEAM_COLOURS.hong;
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
    g.lineWidth = 7; g.strokeStyle = TEAM_COLOURS[team] || TEAM_COLOURS.hong; g.stroke();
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
  stone.userData.handleColour = (team === 'hong' && handleColour) || TEAM_COLOURS[team];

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
  badge.scale.set(0.38, 0.38, 1);
  badge.position.set(0, 0.46, 0); // centred: handle rotation must not orbit it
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
