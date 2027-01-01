/** Swept vs unswept paths in 3D (FIX6 sweep decision split): luminous
 * gold ribbon where sweeping carries the stone, dashed cool-slate line
 * where it dies unswept, a crisp white frost-brush chevron trail behind
 * the brooms, an IF UNSWEPT ghost stone for replay, on-ice path tags,
 * and the Monte-Carlo landing forecast fan for the aim shot. */

import * as THREE from '../vendor/three.module.min.js';
import { mulberry32 } from './random.js';

export {
  buildSweptPath3D,
  buildUnsweptPath3D,
  buildBrushFrostSwath3D,
  buildSweptVsUnsweptPaths3D,
  updateSweptVsUnsweptPaths3D,
  buildForecastFan3D,
  buildGhostStone3D,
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
const SWEPT_WIDTH_M = 0.085;
const SWEPT_Y = 0.007;
const SWEPT_GLOW_WIDTH_M = 0.24;
const SWEPT_GLOW_Y = 0.0062;
const UNSWEPT_WIDTH_M = 0.055;
const UNSWEPT_Y = 0.0068;
const UNSWEPT_DASH_M = 0.34;
const UNSWEPT_GAP_M = 0.22;
const UNSWEPT_OUTLINE_WIDTH_M = 0.10;
const UNSWEPT_OUTLINE_Y = 0.0063;
const BRUSH_SWATH_WIDTH_M = 0.42;
const BRUSH_SWATH_Y = 0.0058;
const BRUSH_SWATH_ALPHA = 0.5;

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
        color: '#F5C542',
        transparent: true,
        opacity: 0.30,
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
    color: '#F5C542',
    emissive: '#D99A16',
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
  addPathEndRing(group, pts, '#F5C542', 'swept-end-ring', 0.98);

  if (opts.label) addIceTag(group, pts, opts.labelText || 'SWEPT', '#8A5E00', '#FFF3CF', opts.labelSide || 1);
  return group;
}

/**
 * UNSWEPT predicted path: cool-slate dashed ribbon (dash 0.34 m, gap
 * 0.22 m, walked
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
  if (opts.label) addIceTag(group, pts, opts.labelText || 'UNSWEPT', '#41566B', '#FFFFFF', opts.labelSide || -1);
  return group;
}

/**
 * Brush frost trail: 0.42 m frosted band behind the broom heads with a
 * dense zig-zag of white / ice-cyan scrub chevrons and seeded sparkling
 * ice shavings on top, readable from the high overhead camera. Accepts
 * one point array [{x, y}, ...] (a broom-head path), an array of point
 * arrays (one per sweeper), or [{ points: [...] }, ...].
 * opts: { widthM (default 0.42), alpha (default 0.5), y, chevrons }.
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
    chevronCount: 0,
    sparkleCount: 0,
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
  if (opts.chevrons !== false) addFrostChevrons(group, segments, opts);
  return group;
}

/** Zig-zag scrub marks: a V every 0.22 m of broom travel, apex pointing
 * down-sheet, alternating white and ice-cyan, plus seeded sparkle
 * points scattered across the 0.42 m trail. Capped to the freshest
 * stretch so a full-sheet trail stays a bounded mesh count. */
function addFrostChevrons(group, segments, opts) {
  const width = opts.widthM || BRUSH_SWATH_WIDTH_M;
  const mats = ['#FFFFFF', '#D8F4FF'].map((color) => new THREE.MeshBasicMaterial({
    color, transparent: true, opacity: 0.95, depthWrite: false,
    side: THREE.DoubleSide,
  }));
  const sparkles = [];
  segments.forEach((pts, segIdx) => {
    const frames = [];
    let arc = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1]; const b = pts[i];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len < 1e-9) continue;
      for (let d = Math.ceil(arc / 0.22) * 0.22; d < arc + len; d += 0.22) {
        const t = (d - arc) / len;
        frames.push({
          x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t,
          tx: (b.x - a.x) / len, ty: (b.y - a.y) / len,
        });
      }
      arc += len;
    }
    const fresh = frames.slice(-90);
    fresh.forEach((f, i) => {
      const nx = -f.ty; const ny = f.tx; const half = width / 2;
      const v = [
        { x: f.x - f.tx * 0.13 + nx * half, y: f.y - f.ty * 0.13 + ny * half },
        { x: f.x + f.tx * 0.07, y: f.y + f.ty * 0.07 },
        { x: f.x - f.tx * 0.13 - nx * half, y: f.y - f.ty * 0.13 - ny * half },
      ];
      const mesh = new THREE.Mesh(ribbonGeometry(v, 0.055), mats[i % 2]);
      mesh.name = 'frost-chevron';
      mesh.position.y = 0.0085;
      mesh.renderOrder = 9;
      group.add(mesh);
      group.userData.chevronCount += 1;
    });
    const rand = mulberry32(0xf2057 + segIdx * 7919);
    const n = Math.min(160, Math.round(arc * 16));
    for (let i = 0; i < n; i++) {
      const f = frames[Math.min(frames.length - 1, (rand() * frames.length) | 0)];
      if (!f) break;
      const side = (rand() - 0.5) * width;
      sparkles.push(f.x - f.ty * side, 0.012, f.y + f.tx * side);
    }
  });
  if (sparkles.length) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position',
      new THREE.Float32BufferAttribute(sparkles, 3));
    const points = new THREE.Points(geo, new THREE.PointsMaterial({
      color: '#FFFFFF', size: 0.05, transparent: true, opacity: 0.95,
      depthWrite: false, sizeAttenuation: true,
    }));
    points.name = 'frost-sparkles';
    points.renderOrder = 10;
    group.add(points);
    group.userData.sparkleCount = sparkles.length / 3;
  }
}

/** IF UNSWEPT ghost stone for replay: translucent slate disc, rim and
 * handle at the unswept rest spot, beside the real swept stone. */
function buildGhostStone3D(point, opts = {}) {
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
  applySweptRingPulse(group, data.time ?? opts.time);
  return group;
}

function updateSweptVsUnsweptPaths3D(group, data = {}, opts = {}) {
  if (!group) return buildSweptVsUnsweptPaths3D(data, opts);
  if (group.userData.signature !== bundleSignature(data)) {
    rebuildBundle(group, data, opts);
  }
  // Pulse is a scale on the existing ring, never a rebuild; frozen
  // shots pass a fixed data.time so captures stay byte-identical.
  applySweptRingPulse(group, data.time ?? opts.time);
  return group;
}

function applySweptRingPulse(group, time) {
  const s = 1 + 0.14 * Math.sin((Number.isFinite(time) ? time : 0) * 4.2);
  group.traverse((obj) => {
    if (obj.name === 'swept-end-ring') obj.scale.set(s, s, 1);
  });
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
        let fontPx = 34;
        g.font = `bold ${fontPx}px system-ui, sans-serif`;
        while (fontPx > 13 && g.measureText(String(text)).width > 232) {
          fontPx -= 1;
          g.font = `bold ${fontPx}px system-ui, sans-serif`;
        }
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
    ...(tex ? { map: tex } : {}),
    transparent: true,
    depthWrite: false,
    depthTest: true,
  }));
  sprite.name = `path-label-${String(text).toLowerCase()}`;
  sprite.scale.set(1.5, 0.375, 1);
  sprite.renderOrder = 20;
  return sprite;
}

/**
 * Landing forecast fan in 3D from Monte Carlo data (the exact object
 * simulateLandingForecast returns, also stamped as state.landingForecast
 * and plan.forecast): translucent 80%/50% contour ellipses on the ice,
 * one dot per stop sample, a mean ring, and faint fan rays converging
 * back toward the hack so the spread reads as a fan entering the house.
 * opts: { origin:{x,y} (default hack 1.22,0), rayLengthM (default 8),
 * label } — label adds an on-ice tag with the forecast label text.
 * Empty group (userData.sampleCount 0) when no MC data is supplied;
 * nothing is invented here.
 */
function buildForecastFan3D(forecast, opts = {}) {
  const group = new THREE.Group();
  group.name = 'landing-forecast-fan';
  const samples = normalizePoints(forecast && forecast.samples);
  const contours = ((forecast && forecast.contours) || [])
    .map((c) => ({ level: c.level, points: normalizePoints(c.points) }))
    .filter((c) => c.points.length >= 3);
  const mean = forecast && forecast.mean && Number.isFinite(forecast.mean.x)
    ? { x: forecast.mean.x, y: forecast.mean.y }
    : samples.length
      ? {
        x: samples.reduce((a, p) => a + p.x, 0) / samples.length,
        y: samples.reduce((a, p) => a + p.y, 0) / samples.length,
      }
      : null;
  group.userData = {
    kind: 'landing-forecast-fan',
    sampleCount: samples.length,
    contourLevels: contours.map((c) => c.level),
    mean,
    inHousePct: forecast && forecast.inHousePct != null ? forecast.inHousePct : null,
    shotRockPct: forecast && forecast.shotRockPct != null ? forecast.shotRockPct : null,
    label: (forecast && forecast.label) || '',
  };
  if (!samples.length && !contours.length) return group;

  const origin = opts.origin && Number.isFinite(opts.origin.x)
    ? { x: opts.origin.x, y: opts.origin.y || 0 }
    : { x: 1.22, y: 0 };
  const rayLen = opts.rayLengthM || 8;

  // Fan rays: last rayLengthM of each origin->sample line, every 3rd sample.
  const rayMat = new THREE.MeshBasicMaterial({
    color: '#F2C14E', transparent: true, opacity: 0.30,
    depthWrite: false, side: THREE.DoubleSide,
  });
  samples.forEach((sample, i) => {
    if (i % 3 !== 0) return;
    const dx = origin.x - sample.x;
    const dy = origin.y - sample.y;
    const len = Math.hypot(dx, dy) || 1;
    const back = Math.min(rayLen, len);
    const start = { x: sample.x + (dx / len) * back, y: sample.y + (dy / len) * back };
    const ray = new THREE.Mesh(ribbonGeometry([start, sample], 0.035), rayMat);
    ray.name = 'forecast-fan-ray';
    ray.position.y = 0.0064;
    ray.renderOrder = 7;
    group.add(ray);
  });

  // Contour fills (80% pale, 50% stronger) plus crisp outlines.
  for (const contour of contours) {
    const strong = contour.level <= 50;
    const shape = new THREE.Shape(contour.points.map((pt) => new THREE.Vector2(pt.x, pt.y)));
    const fill = new THREE.Mesh(
      new THREE.ShapeGeometry(shape),
      new THREE.MeshBasicMaterial({
        color: strong ? '#F2C14E' : '#FFE9A8',
        transparent: true, opacity: strong ? 0.34 : 0.20,
        depthWrite: false, side: THREE.DoubleSide,
      }),
    );
    fill.name = `forecast-contour-${contour.level}`;
    fill.rotation.x = Math.PI / 2;
    fill.position.y = strong ? 0.0066 : 0.0065;
    fill.renderOrder = 7;
    group.add(fill);
    const outline = new THREE.Mesh(
      ribbonGeometry([...contour.points, contour.points[0]], strong ? 0.05 : 0.035),
      new THREE.MeshBasicMaterial({
        color: strong ? '#B3261E' : '#C9A227',
        transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide,
      }),
    );
    outline.name = `forecast-contour-${contour.level}-outline`;
    outline.position.y = 0.0072;
    outline.renderOrder = 8;
    group.add(outline);
  }

  // Sample dots and the mean ring.
  const dotMat = new THREE.MeshBasicMaterial({
    color: '#B3261E', transparent: true, opacity: 0.85,
    depthWrite: false, side: THREE.DoubleSide,
  });
  for (const sample of samples) {
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.055, 14), dotMat);
    dot.name = 'forecast-sample';
    dot.rotation.x = -Math.PI / 2;
    dot.position.set(sample.x, 0.0074, sample.y);
    dot.renderOrder = 8;
    group.add(dot);
  }
  if (mean) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.30, 0.38, 36),
      new THREE.MeshBasicMaterial({
        color: '#B3261E', transparent: true, opacity: 0.95,
        depthWrite: false, side: THREE.DoubleSide,
      }),
    );
    ring.name = 'forecast-mean-ring';
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(mean.x, 0.0076, mean.y);
    ring.renderOrder = 8;
    group.add(ring);
  }

  if (opts.label && group.userData.label && mean) {
    const tag = buildPathLabelSprite(group.userData.label, '#8A5E00', '#FFF3CF');
    tag.scale.set(2.4, 0.6, 1);
    tag.position.set(mean.x, 0.16, mean.y + (mean.y >= 0 ? 1.15 : -1.15));
    group.add(tag);
  }
  return group;
}

/**
 * On-ice path tag: label sprite low over the ice beside the path at
 * ~72% of its length, offset perpendicular to the outer side, with a
 * flat leader ribbon from the tag to the path point it names. Depth
 * testing stays on, so people/stones occlude the tag instead of the
 * tag painting over them.
 */
function addIceTag(group, pts, text, ink, paper, sideSign) {
  let total = 0;
  const arcs = pts.map((pt, i) => {
    if (i > 0) total += Math.hypot(pt.x - pts[i - 1].x, pt.y - pts[i - 1].y);
    return total;
  });
  const target = total * 0.72;
  let idx = arcs.findIndex((a) => a >= target);
  if (idx < 1) idx = pts.length - 1;
  const anchor = pts[idx];
  const prev = pts[Math.max(0, idx - 1)];
  const next = pts[Math.min(pts.length - 1, idx + 1)];
  let tx = next.x - prev.x;
  let tz = next.y - prev.y;
  const len = Math.hypot(tx, tz) || 1;
  tx /= len;
  tz /= len;
  const side = sideSign < 0 ? -1 : 1;
  const tagPos = {
    x: anchor.x + (-tz) * 0.85 * side,
    y: Math.max(-2.15, Math.min(2.15, anchor.y + tx * 0.85 * side)),
  };
  const leader = new THREE.Mesh(
    ribbonGeometry([tagPos, anchor], 0.035),
    new THREE.MeshBasicMaterial({
      color: ink, transparent: true, opacity: 0.9,
      depthWrite: false, side: THREE.DoubleSide,
    }),
  );
  leader.name = `path-tag-leader-${text.toLowerCase()}`;
  leader.position.y = 0.008;
  leader.renderOrder = 9;
  group.add(leader);
  const label = buildPathLabelSprite(text, ink, paper);
  label.scale.set(1.15, 0.29, 1);
  label.position.set(tagPos.x, 0.14, tagPos.y);
  label.userData = { kind: 'path-tag', text, anchor: { ...anchor }, sheet: { ...tagPos } };
  group.add(label);
}

// ------------------------------------------------------------------ bundle

function rebuildBundle(group, data, opts) {
  clearChildren(group);
  const swept = buildSweptPath3D(data.sweptPoints || [],
    { label: !!data.labelPaths, ...(opts.swept || {}) });
  const unswept = buildUnsweptPath3D(data.unsweptPoints || [], {
    label: !!data.labelPaths,
    labelText: data.replay ? 'IF UNSWEPT' : undefined,
    ...(opts.unswept || {}),
  });
  const swath = buildBrushFrostSwath3D(data.brushPoints || [], opts.brush || {});
  // Aim forecast fan from the same Monte Carlo data the cards price:
  // data.forecast / data.landingForecast = simulateLandingForecast()
  // result {samples, contours, mean, inHousePct, label}.
  const forecast = buildForecastFan3D(
    data.forecast || data.landingForecast || null, opts.forecast || {},
  );
  // Replay: actual swept path + IF UNSWEPT ghost path and ghost stone
  // at the unswept rest spot, side by side (the SWEEP SAVE story).
  const ghostPt = data.ghostStone
    || (data.replay && unswept.userData.end
      ? unswept.userData.end.sheet : null);
  const ghost = buildGhostStone3D(ghostPt, opts.ghost || {});
  group.add(swath, unswept, swept, forecast, ghost);
  const sweptEnd = swept.userData.end;
  const unsweptEnd = unswept.userData.end;
  group.userData = {
    signature: bundleSignature(data),
    swept: swept.userData,
    unswept: unswept.userData,
    brush: swath.userData,
    forecast: forecast.userData,
    ghost: ghost.userData,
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
  const fc = data.forecast || data.landingForecast;
  const fcSig = fc ? [
    sig(fc.samples || []),
    (fc.contours || []).map((c) => `${c.level}:${sig(c.points || [])}`).join('|'),
    fc.mean ? `${fc.mean.x},${fc.mean.y}` : '',
    fc.label || '',
  ].join(';') : '';
  const ghost = data.ghostStone
    ? `${data.ghostStone.x},${data.ghostStone.y}` : '';
  return [sig(data.sweptPoints), sig(data.unsweptPoints), sig(data.brushPoints),
    data.labelPaths ? 'labels' : '', data.replay ? 'replay' : '', ghost,
    fcSig].join('\n');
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
 * End ring marking where a forecast path dies (FIX4 item 5c). The
 * unswept forecast can end on a guard stone, whose team-coloured
 * cap now hides the last dashes; a ring just above cap height
 * keeps the end point readable from the raised cover camera.
 */
function addPathEndRing(group, pts, colour, name, opacity = 0.95) {
  const end = pts[pts.length - 1];
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.30, 0.40, 40),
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
    if (obj.isMesh || obj.isSprite || obj.isPoints) {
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
