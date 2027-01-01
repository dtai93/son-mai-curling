/** Swept vs unswept paths core: luminous gold ribbon where sweeping */
import * as THREE from '../vendor/three.module.min.js';

export const SWEPT_WIDTH_M = 0.11;
const SWEPT_Y = 0.007;
const SWEPT_GLOW_WIDTH_M = 0.24;
const SWEPT_GLOW_Y = 0.0062;
export const UNSWEPT_WIDTH_M = 0.055;
const UNSWEPT_Y = 0.0068;
export const UNSWEPT_DASH_M = 0.34;
export const UNSWEPT_GAP_M = 0.22;
const UNSWEPT_OUTLINE_WIDTH_M = 0.10;
const UNSWEPT_OUTLINE_Y = 0.0063;
export const BRUSH_SWATH_WIDTH_M = 0.42;
export const BRUSH_SWATH_Y = 0.0058;
export const BRUSH_SWATH_ALPHA = 0.5;

/** SWEPT path: solid gold ribbon with an additive glow underlay, along the */
export function buildSweptPath3D(points, opts = {}) {
  const group = new THREE.Group();
  group.name = 'swept-path';
  const pts = normalizePoints(points);
  group.userData = pathFacts('swept', pts, SWEPT_Y);
  if (pts.length < 2) return group;

  if (opts.glow !== false) {
    const glow = new THREE.Mesh(
      ribbonGeometry(pts, opts.glowWidthM || SWEPT_GLOW_WIDTH_M),
      new THREE.MeshBasicMaterial({
        color: '#E39A00',
        transparent: true,
        opacity: 0.35,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    glow.name = 'swept-path-glow';
    glow.position.y = SWEPT_GLOW_Y;
    glow.renderOrder = 7;
    group.add(glow);
  }

  // Unlit luminous gold: lit standard washed pale over bright ice.
  const material = new THREE.MeshBasicMaterial({
    color: '#E39A00',
    transparent: true,
    opacity: 0.98,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const ribbon = new THREE.Mesh(
    ribbonGeometry(pts, opts.widthM || SWEPT_WIDTH_M),
    material,
  );
  ribbon.name = 'swept-path-ribbon';
  ribbon.position.y = opts.y ?? SWEPT_Y;
  ribbon.renderOrder = 8;
  group.add(ribbon);
  addEndCaps(group, pts, (opts.widthM || SWEPT_WIDTH_M) / 2, material, ribbon.position.y, 8);
  addPathEndRing(group, pts, '#E39A00', 'swept-end-ring', 0.98);

  if (opts.label && opts.labelTag) opts.labelTag(group, pts, opts.labelText || 'SWEPT', '#8A5E00', '#FFF3CF', opts.labelSide || 1);
  return group;
}

/** UNSWEPT predicted path: cool-slate dashed ribbon (dash 0.34 m, gap */
export function buildUnsweptPath3D(points, opts = {}) {
  const group = new THREE.Group();
  group.name = 'unswept-path';
  const pts = normalizePoints(points);
  group.userData = pathFacts('unswept', pts, UNSWEPT_Y);
  if (pts.length < 2) return group;

  const dashM = opts.dashM || UNSWEPT_DASH_M;
  const gapM = opts.gapM ?? UNSWEPT_GAP_M;
  const dashes = dashSegments(pts, dashM, gapM);
  group.userData.dashCount = dashes.length;

  if (opts.outline !== false) {
    const outlineMaterial = new THREE.MeshBasicMaterial({
      color: '#1F5FBF',
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    for (const dash of dashes) {
      const mesh = new THREE.Mesh(
        ribbonGeometry(dash, opts.outlineWidthM || UNSWEPT_OUTLINE_WIDTH_M),
        outlineMaterial,
      );
      mesh.name = 'unswept-path-outline';
      mesh.position.y = UNSWEPT_OUTLINE_Y;
      mesh.renderOrder = 7;
      group.add(mesh);
    }
  }

  const material = new THREE.MeshStandardMaterial({
    color: '#5A6E82',
    emissive: '#5A6E82',
    emissiveIntensity: 0.18,
    roughness: 0.45,
    transparent: true,
    opacity: 0.97,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  for (const dash of dashes) {
    const mesh = new THREE.Mesh(
      ribbonGeometry(dash, opts.widthM || UNSWEPT_WIDTH_M),
      material,
    );
    mesh.name = 'unswept-path-dash';
    mesh.position.y = opts.y ?? UNSWEPT_Y;
    mesh.renderOrder = 8;
    group.add(mesh);
    addEndCaps(group, dash, (opts.widthM || UNSWEPT_WIDTH_M) / 2, material, mesh.position.y, 8);
  }

  addPathEndRing(group, pts, '#5A6E82', 'unswept-end-ring', 0.55);
  if (opts.label && opts.labelTag) opts.labelTag(group, pts, opts.labelText || 'UNSWEPT', '#41566B', '#FFFFFF', opts.labelSide || -1);
  return group;
}

/** Brush frost trail: 0.42 m frosted band behind the broom heads with a */
export function buildGhostStone3D(point, opts = {}) {
  const group = new THREE.Group();
  group.name = 'if-unswept-ghost-stone';
  const pt = normalizePoint(point);
  group.userData = { kind: 'ghost-stone', sheet: pt };
  if (!pt) return group;
  const r = opts.radiusM || 0.292;
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(r, 36),
    new THREE.MeshBasicMaterial({
      color: '#5A6E82', transparent: true, opacity: 0.38,
      depthWrite: false, side: THREE.DoubleSide,
    }),
  );
  disc.name = 'ghost-stone-disc';
  disc.rotation.x = -Math.PI / 2;
  disc.position.set(pt.x, 0.009, pt.y);
  disc.renderOrder = 9;
  const rim = new THREE.Mesh(
    new THREE.RingGeometry(r * 0.88, r, 36),
    new THREE.MeshBasicMaterial({
      color: '#41566B', transparent: true, opacity: 0.85,
      depthWrite: false, side: THREE.DoubleSide,
    }),
  );
  rim.name = 'ghost-stone-rim';
  rim.rotation.x = -Math.PI / 2;
  rim.position.set(pt.x, 0.010, pt.y);
  rim.renderOrder = 10;
  const handle = new THREE.Mesh(
    new THREE.PlaneGeometry(r * 1.15, r * 0.24),
    new THREE.MeshBasicMaterial({
      color: '#41566B', transparent: true, opacity: 0.55,
      depthWrite: false, side: THREE.DoubleSide,
    }),
  );
  handle.name = 'ghost-stone-handle';
  handle.rotation.x = -Math.PI / 2;
  handle.position.set(pt.x, 0.011, pt.y);
  handle.renderOrder = 10;
  group.add(disc, rim, handle);
  return group;
}

/** Convenience bundle for the integrator: one group holding swath + swept + */
export function ribbonGeometry(points, widthM) {
  const pts = dedupe(points, 0.015);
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
    const nx = -tz;
    const nz = tx;
    positions.push(
      pts[i].x + nx * half, 0, pts[i].y + nz * half,
      pts[i].x - nx * half, 0, pts[i].y - nz * half,
    );
    uvs.push(arc / 0.9, 0, arc / 0.9, 1);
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

export function addEndCaps(group, pts, radius, material, y, renderOrder) {
  for (const end of [pts[0], pts[pts.length - 1]]) {
    const cap = new THREE.Mesh(new THREE.CircleGeometry(radius, 20), material);
    cap.rotation.x = -Math.PI / 2;
    cap.position.set(end.x, y, end.y);
    cap.renderOrder = renderOrder;
    cap.name = 'path-end-cap';
    group.add(cap);
  }
}

/** End ring marking where a forecast path dies (FIX4 item 5c). The */
export function addPathEndRing(group, pts, colour, name, opacity = 0.95) {
  const end = pts[pts.length - 1];
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.25, 0.42, 40),
    new THREE.MeshBasicMaterial({
      color: colour, transparent: true, opacity,
      depthWrite: false, side: THREE.DoubleSide,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(end.x, 0.13, end.y);
  ring.renderOrder = 9;
  ring.name = name;
  group.add(ring);
}

/** Split a polyline into dash sub-polylines by arc length: dashM on, gapM */
export function dashSegments(points, dashM, gapM) {
  const pts = dedupe(points, 0.01);
  const dashes = [];
  let current = null;
  let travelled = 0;
  const period = dashM + gapM;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const segLen = Math.hypot(b.x - a.x, b.y - a.y);
    if (segLen < 1e-9) continue;
    let t0 = 0;
    while (t0 < 1) {
      let phase = (travelled + segLen * t0) % period;
      // Snap float dust at dash boundaries so remain can never stall at ~0.
      if (Math.abs(phase - dashM) < 1e-9) phase = dashM;
      if (period - phase < 1e-9) phase = 0;
      const inDash = phase < dashM;
      const remain = inDash ? dashM - phase : period - phase;
      let t1 = Math.min(1, t0 + remain / segLen);
      if (t1 <= t0) t1 = Math.min(1, t0 + 1e-9);
      const p0 = lerpPoint(a, b, t0);
      const p1 = lerpPoint(a, b, t1);
      if (inDash) {
        if (!current) current = [p0];
        else if (Math.hypot(p0.x - current[current.length - 1].x,
          p0.y - current[current.length - 1].y) > 1e-6) current.push(p0);
        current.push(p1);
        if (t1 < 1) {
          dashes.push(current);
          current = null;
        }
      } else if (current) {
        dashes.push(current);
        current = null;
      }
      t0 = t1;
    }
    travelled += segLen;
  }
  if (current && current.length >= 2) dashes.push(current);
  // Drop degenerate boundary dashes (path ending exactly on a dash start).
  return dashes.filter((dash) => {
    let len = 0;
    for (let i = 1; i < dash.length; i++) {
      len += Math.hypot(dash[i].x - dash[i - 1].x, dash[i].y - dash[i - 1].y);
    }
    return len > 0.02;
  });
}

function lerpPoint(a, b, t) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

// ------------------------------------------------------------------ inputs

export function normalizePoints(points) {
  const out = [];
  for (const p of points || []) {
    const pt = normalizePoint(p);
    if (pt) out.push(pt);
  }
  return dedupe(out, 0.01);
}

export function normalizePoint(p) {
  if (Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])) {
    return { x: p[0], y: p[1] };
  }
  if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) return { x: p.x, y: p.y };
  if (p && Number.isFinite(p.x) && Number.isFinite(p.z)) return { x: p.x, y: p.z };
  return null;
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
  return out;
}

export function pathFacts(kind, pts, y) {
  let lengthM = 0;
  for (let i = 1; i < pts.length; i++) {
    lengthM += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  }
  const fact = (p) => (p
    ? { sheet: { x: p.x, y: p.y }, world: { x: p.x, y, z: p.y } }
    : null);
  return {
    kind,
    pointCount: pts.length,
    lengthM,
    start: fact(pts[0]),
    end: fact(pts[pts.length - 1]),
  };
}

// ---------------------------------------------------------------- textures

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

