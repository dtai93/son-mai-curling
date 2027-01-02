/** Gold-Jade Knot + lacquer inlay. Crisp poured bands on the ice (opacity about 0.92, bright core stripe), stones drawn above them. Knot = emerald-gold braid where lanes cross; tiles = xà cừ pearl / vỏ trứng eggshell from real state. */

import * as THREE from '../vendor/three.module.min.js';
import { findLacquerKnots } from './lacquer-lanes-remember-every-path.js';
import { inlayTilesForState, INLAY_LEGEND } from './lacquer-inlay-ice.js';
import { mulberry32 } from './random.js';

export {
  INLAY_LEGEND,
  buildLacquerLanes3D,
  updateLacquerLanes3D,
  knotWorldPositions,
  laneOpacityFor,
  disposeLacquerLanes3D,
  LANE_WIDTH_M,
  LANE_Y,
  KNOT_DISC_R_M,
  KNOT_GLOW_R_M,
};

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
    const glowTex = glowTexture();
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

function canvasTexture(key, w, h, draw) {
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
  return canvasTexture(`flecks-${team || 'hong'}`, 256, 64, (g, w, h) => {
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
  return canvasTexture('knot-braid', 256, 256, (g, w, h) => {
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
  return canvasTexture(`inlay-${kind}`, 256, 256, (g, w, h) => {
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
function glowTexture() {
  return canvasTexture('knot-glow', 128, 128, (g, w, h) => {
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
