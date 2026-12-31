/** Swept vs unswept paths in 3D: solid gold ribbon where sweeping carried the stone, white dashes where it would have died. */

import * as THREE from '../vendor/three.module.min.js';
import { mulberry32 } from './random.js';

export {
  buildSweptPath3D,
  buildUnsweptPath3D,
  buildBrushFrostSwath3D,
  buildSweptVsUnsweptPaths3D,
  updateSweptVsUnsweptPaths3D,
  buildPathLabelSprite,
  SWEPT_WIDTH_M,
  UNSWEPT_WIDTH_M,
  UNSWEPT_DASH_M,
  UNSWEPT_GAP_M,
  BRUSH_SWATH_ALPHA,
};

// Spec M3 dimensions (metres). Sheet (x, y) maps to world (x, Y, y).
// Y stack sits above the house discs (max 0.0055) and the lane inlay
// (0.003) but below the stone body, so stones occlude the paths correctly.
const SWEPT_WIDTH_M = 0.12;
const SWEPT_Y = 0.007;
const SWEPT_GLOW_WIDTH_M = 0.3;
const SWEPT_GLOW_Y = 0.0062;
const UNSWEPT_WIDTH_M = 0.08;
const UNSWEPT_Y = 0.0068;
const UNSWEPT_DASH_M = 0.5;
const UNSWEPT_GAP_M = 0.3;
const UNSWEPT_OUTLINE_WIDTH_M = 0.15;
const UNSWEPT_OUTLINE_Y = 0.0063;
const BRUSH_SWATH_WIDTH_M = 0.34;
const BRUSH_SWATH_Y = 0.0058;
const BRUSH_SWATH_ALPHA = 0.35;

/**
 * SWEPT path: solid gold ribbon with an additive glow underlay, along the
 * actual stone path. points = [{x, y}, ...] in sheet metres (the moving
 * stone's recorded trail, e.g. state.activeTrail.points, optionally extended
 * with the swept forecast so the line runs ahead of the stone to the house).
 * opts: { widthM, y, glow (default true), label (default false) }.
 * Returns a Group; userData carries { kind, start, end, lengthM, pointCount }
 * with start/end as { sheet: {x, y}, world: {x, y, z} } for layout gates.
 */
function buildSweptPath3D(points, opts = {}) {
  const group = new THREE.Group();
  group.name = 'swept-path';
  const pts = normalizePoints(points);
  group.userData = pathFacts('swept', pts, SWEPT_Y);
  if (pts.length < 2) return group;

  if (opts.glow !== false) {
    const glow = new THREE.Mesh(
      ribbonGeometry(pts, opts.glowWidthM || SWEPT_GLOW_WIDTH_M),
      new THREE.MeshBasicMaterial({
        color: '#F2C14E',
        transparent: true,
        opacity: 0.28,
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

  const material = new THREE.MeshStandardMaterial({
    color: '#F2C14E',
    emissive: '#C9A227',
    emissiveIntensity: 0.55,
    roughness: 0.3,
    metalness: 0.3,
    transparent: true,
    opacity: 0.97,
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

  if (opts.label) {
    const label = buildPathLabelSprite('SWEPT', '#8A5E00', '#FFF3CF');
    label.position.set(pts[pts.length - 1].x, 0.32, pts[pts.length - 1].y + 0.45);
    group.add(label);
  }
  return group;
}

/**
 * UNSWEPT predicted path: white dashed ribbon (dash 0.5 m, gap 0.3 m, walked
 * by arc length so dashes stay true on curves) showing where the stone would
 * go without sweeping. points = predicted trajectory [{x, y}, ...], e.g.
 * predictShotTrajectory({ ..., sweep: 0 }) from physics.js, trimmed by the
 * integrator at the guard/stop point. A faint blue underlay (opts.outline,
 * default true) keeps the white dashes readable on white ice.
 */
function buildUnsweptPath3D(points, opts = {}) {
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
    color: '#FFFFFF',
    emissive: '#FFFFFF',
    emissiveIntensity: 0.25,
    roughness: 0.45,
    transparent: true,
    opacity: 0.96,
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

  if (opts.label) {
    const label = buildPathLabelSprite('UNSWEPT', '#1F5FBF', '#FFFFFF');
    label.position.set(pts[pts.length - 1].x, 0.32, pts[pts.length - 1].y - 0.45);
    group.add(label);
  }
  return group;
}

/**
 * Brush frost swath: pale frosted band behind the broom heads, white-blue at
 * alpha 0.35 with seeded streak texture and soft edges. Accepts one point
 * array [{x, y}, ...] (a broom-head path), an array of point arrays (one per
 * sweeper), or [{ points: [...] }, ...]. opts: { widthM (default 0.34),
 * alpha (default 0.35), y }.
 */
function buildBrushFrostSwath3D(pointsOrSegments, opts = {}) {
  const group = new THREE.Group();
  group.name = 'brush-frost-swath';
  const segments = normalizeSegments(pointsOrSegments)
    .filter((pts) => pts.length >= 2);
  group.userData = {
    kind: 'brush-frost-swath',
    segmentCount: segments.length,
    alpha: opts.alpha ?? BRUSH_SWATH_ALPHA,
    widthM: opts.widthM || BRUSH_SWATH_WIDTH_M,
  };
  if (!segments.length) return group;

  const material = new THREE.MeshStandardMaterial({
    color: '#DFF2FF',
    emissive: '#BFE3F2',
    emissiveIntensity: 0.12,
    roughness: 0.6,
    transparent: true,
    opacity: opts.alpha ?? BRUSH_SWATH_ALPHA,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const tex = frostTexture();
  if (tex) material.map = tex;

  for (const pts of segments) {
    const mesh = new THREE.Mesh(
      ribbonGeometry(pts, opts.widthM || BRUSH_SWATH_WIDTH_M),
      material,
    );
    mesh.name = 'brush-frost-swath-ribbon';
    mesh.position.y = opts.y ?? BRUSH_SWATH_Y;
    mesh.renderOrder = 6;
    mesh.receiveShadow = true;
    group.add(mesh);
    addEndCaps(group, pts, (opts.widthM || BRUSH_SWATH_WIDTH_M) / 2, material, mesh.position.y, 6);
  }
  return group;
}

/**
 * Convenience bundle for the integrator: one group holding swath + swept +
 * unswept, rebuilt by updateSweptVsUnsweptPaths3D only when inputs change.
 * data = { sweptPoints, unsweptPoints, brushPoints } (brushPoints optional,
 * same shapes as buildBrushFrostSwath3D). group.userData.swept / .unswept
 * expose end positions so the cover gate can measure path separation.
 */
function buildSweptVsUnsweptPaths3D(data = {}, opts = {}) {
  const group = new THREE.Group();
  group.name = 'swept-vs-unswept-paths';
  rebuildBundle(group, data, opts);
  return group;
}

function updateSweptVsUnsweptPaths3D(group, data = {}, opts = {}) {
  if (!group) return buildSweptVsUnsweptPaths3D(data, opts);
  if (group.userData.signature !== bundleSignature(data)) {
    rebuildBundle(group, data, opts);
  }
  return group;
}

/**
 * Small camera-facing text tag for a path end ("SWEPT" / "UNSWEPT").
 * Opt-in via opts.label on the builders; the HUD legend chip stays the
 * integrator's. Scale ~1.5 x 0.38 m. Returns null without a canvas.
 */
function buildPathLabelSprite(text, ink = '#2B1B12', paper = '#FFF8EC') {
  let tex = null;
  try {
    if (typeof document !== 'undefined' && document.createElement) {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 64;
      const g = canvas.getContext('2d');
      if (g) {
        g.fillStyle = paper;
        g.strokeStyle = ink;
        g.lineWidth = 4;
        roundRect(g, 4, 4, 248, 56, 14);
        g.fill();
        g.stroke();
        g.fillStyle = ink;
        g.font = 'bold 34px system-ui, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(String(text), 128, 34);
        tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
      }
    }
  } catch (err) {
    tex = null;
  }
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex || undefined,
    transparent: true,
    depthWrite: false,
  }));
  sprite.name = `path-label-${String(text).toLowerCase()}`;
  sprite.scale.set(1.5, 0.375, 1);
  sprite.renderOrder = 20;
  return sprite;
}

// ------------------------------------------------------------------ bundle

function rebuildBundle(group, data, opts) {
  clearChildren(group);
  const swept = buildSweptPath3D(data.sweptPoints || [], opts.swept || {});
  const unswept = buildUnsweptPath3D(data.unsweptPoints || [], opts.unswept || {});
  const swath = buildBrushFrostSwath3D(data.brushPoints || [], opts.brush || {});
  group.add(swath, unswept, swept);
  const sweptEnd = swept.userData.end;
  const unsweptEnd = unswept.userData.end;
  group.userData = {
    signature: bundleSignature(data),
    swept: swept.userData,
    unswept: unswept.userData,
    brush: swath.userData,
    endSeparationM: sweptEnd && unsweptEnd
      ? Math.hypot(
        sweptEnd.sheet.x - unsweptEnd.sheet.x,
        sweptEnd.sheet.y - unsweptEnd.sheet.y,
      )
      : null,
  };
}

function bundleSignature(data) {
  const sig = (value) => normalizeSegments(value)
    .map((pts) => pts.map((p) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`).join(';'))
    .join('|');
  return [sig(data.sweptPoints), sig(data.unsweptPoints), sig(data.brushPoints)].join('\n');
}

// ---------------------------------------------------------------- geometry

/**
 * Flat ribbon along sheet points [{x, y}], centred, widthM across, XZ plane
 * at local Y 0. UV u runs in metres along the path; v runs across.
 */
function ribbonGeometry(points, widthM) {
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

function addEndCaps(group, pts, radius, material, y, renderOrder) {
  for (const end of [pts[0], pts[pts.length - 1]]) {
    const cap = new THREE.Mesh(new THREE.CircleGeometry(radius, 20), material);
    cap.rotation.x = -Math.PI / 2;
    cap.position.set(end.x, y, end.y);
    cap.renderOrder = renderOrder;
    cap.name = 'path-end-cap';
    group.add(cap);
  }
}

/**
 * Split a polyline into dash sub-polylines by arc length: dashM on, gapM
 * off, interpolating exact boundary points so dash ends land true.
 */
function dashSegments(points, dashM, gapM) {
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
// Accept {x, y} sheet points, {x, z} world-ish points, or [x, y] pairs.

function normalizePoints(points) {
  const out = [];
  for (const p of points || []) {
    const pt = normalizePoint(p);
    if (pt) out.push(pt);
  }
  return dedupe(out, 0.01);
}

function normalizePoint(p) {
  if (Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])) {
    return { x: p[0], y: p[1] };
  }
  if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) return { x: p.x, y: p.y };
  if (p && Number.isFinite(p.x) && Number.isFinite(p.z)) return { x: p.x, y: p.z };
  return null;
}

function normalizeSegments(value) {
  if (!Array.isArray(value) || !value.length) return [];
  // One segment: array of points. Several: array of arrays / {points}.
  if (normalizePoint(value[0])) return [normalizePoints(value)];
  return value.map((seg) => normalizePoints(
    Array.isArray(seg) ? seg : (seg && seg.points) || [],
  ));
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

function pathFacts(kind, pts, y) {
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

let frostTexCache;
function frostTexture() {
  if (frostTexCache !== undefined) return frostTexCache;
  frostTexCache = null;
  try {
    if (typeof document !== 'undefined' && document.createElement) {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 64;
      const g = canvas.getContext('2d');
      if (g) {
        const rand = mulberry32(0xf2057);
        const edge = g.createLinearGradient(0, 0, 0, 64);
        edge.addColorStop(0, 'rgba(255,255,255,0)');
        edge.addColorStop(0.25, 'rgba(255,255,255,0.85)');
        edge.addColorStop(0.5, 'rgba(255,255,255,1)');
        edge.addColorStop(0.75, 'rgba(255,255,255,0.85)');
        edge.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = edge;
        g.fillRect(0, 0, 256, 64);
        // Bristle streaks along travel, seeded so every run frosts alike.
        g.globalCompositeOperation = 'source-atop';
        for (let i = 0; i < 90; i++) {
          const y = 4 + rand() * 56;
          const x = rand() * 256;
          const len = 18 + rand() * 70;
          g.strokeStyle = rand() < 0.6
            ? 'rgba(255,255,255,0.5)'
            : 'rgba(160,200,230,0.35)';
          g.lineWidth = 1 + rand() * 1.6;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + len, y + (rand() - 0.5) * 4);
          g.stroke();
        }
        g.globalCompositeOperation = 'source-over';
        frostTexCache = new THREE.CanvasTexture(canvas);
        frostTexCache.wrapS = frostTexCache.wrapT = THREE.RepeatWrapping;
        frostTexCache.colorSpace = THREE.SRGBColorSpace;
        frostTexCache.anisotropy = 4;
      }
    }
  } catch (err) {
    frostTexCache = null;
  }
  return frostTexCache;
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function clearChildren(group) {
  const materials = new Set();
  group.traverse((obj) => {
    if (obj.isMesh || obj.isSprite) {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) materials.add(obj.material);
    }
  });
  for (const material of materials) {
    // Label sprite textures are per-build; the frost texture is shared.
    if (material.isSpriteMaterial && material.map) material.map.dispose();
    material.dispose();
  }
  while (group.children.length) group.remove(group.children[0]);
}
