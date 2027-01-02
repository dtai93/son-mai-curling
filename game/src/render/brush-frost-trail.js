/** Brush frost trail: pale frosted swath behind the broom heads, plus
 * the vivid glowing gold-cyan trail the swept lane rides (FIX9 Part D).
 * Extracted verbatim from swept-vs-unswept-paths-3d.js (FIX9 Part A);
 * FIX5 dimensions unchanged. No imports: THREE and the ribbon helpers
 * arrive through the createBrushFrostTrail binder. */

export const BRUSH_SWATH_WIDTH_M = 0.34;
export const BRUSH_SWATH_Y = 0.0058;
export const BRUSH_SWATH_ALPHA = 0.35;

// FIX9 Part D vivid glowing trail layers (cover scale ~117 px/m):
// ~44 px warm-gold aura, ~24 px ice-cyan sheen, ~10 px gold-cream
// core. Hues/alphas pushed past the mock values after measuring the
// real cover render: spec alphas washed out on the bright sheet.
export const GLOW_TRAIL_LAYERS = Object.freeze([
  Object.freeze({ name: 'glow-trail-aura', widthM: 0.44, color: '#ffd23e', opacity: 0.55, y: 0.0061, renderOrder: 7 }),
  Object.freeze({ name: 'glow-trail-frost', widthM: 0.26, color: '#4fe3ff', opacity: 0.45, y: 0.0065, renderOrder: 8 }),
  Object.freeze({ name: 'glow-trail-core', widthM: 0.11, color: '#fff3b0', opacity: 0.85, y: 0.0071, renderOrder: 9 }),
]);
export const GLOW_SPARKLE_COUNT = 42;

export function createBrushFrostTrail(deps) {
  const { THREE, mulberry32, ribbonGeometry, addEndCaps, normalizeSegments } = deps;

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

  /**
   * Vivid glowing gold-cyan frost brush trail (FIX9 Part D): three
   * alpha-blended ribbons along the swept path — soft wide warm-gold aura,
   * bright ice-cyan frost sheen, crisp gold-cream core — plus seeded
   * frost/gold sparkle dots scattered along the active swept zone
   * (the last stretch of the path, near the brooms into the house).
   * points = [{x, y}, ...] sheet metres. opts: { sparkles, seed }.
   */
  function buildGlowingBrushTrail3D(points, opts = {}) {
    const group = new THREE.Group();
    group.name = 'glowing-brush-trail';
    const pts = (Array.isArray(points) ? points : [])
      .filter((pt) => pt && Number.isFinite(pt.x) && Number.isFinite(pt.y));
    const sparkleCount = opts.sparkles == null ? GLOW_SPARKLE_COUNT : opts.sparkles;
    group.userData = {
      kind: 'glowing-brush-trail',
      layers: GLOW_TRAIL_LAYERS.map((layer) => layer.name),
      sparkleCount: pts.length >= 2 ? sparkleCount : 0,
    };
    if (pts.length < 2) return group;
    for (const layer of GLOW_TRAIL_LAYERS) {
      // Normal alpha blending, not additive: additive gold/cyan
      // washes out to white on the bright sheet and the trail vanished.
      const material = new THREE.MeshBasicMaterial({
        color: layer.color,
        transparent: true,
        opacity: layer.opacity,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(ribbonGeometry(pts, layer.widthM), material);
      mesh.name = layer.name;
      mesh.position.y = layer.y;
      mesh.renderOrder = layer.renderOrder;
      group.add(mesh);
      addEndCaps(group, pts, layer.widthM / 2, material, layer.y, layer.renderOrder);
    }
    // Seeded sparkles: deterministic scatter along the swept zone so
    // every capture frosts alike. Dots ride the last 70% of the path
    // (broom zone into the house), alternating gold and ice-cyan.
    const rand = mulberry32(opts.seed || 0x9d17);
    const start = Math.floor(pts.length * 0.3);
    const zone = pts.slice(start);
    for (let i = 0; i < sparkleCount; i++) {
      const t = zone.length > 1 ? (i + rand() * 0.8) / sparkleCount : 0;
      const at = Math.min(zone.length - 2, Math.floor(t * (zone.length - 1)));
      const frac = t * (zone.length - 1) - at;
      const a = zone[at];
      const b = zone[at + 1] || a;
      const x = a.x + (b.x - a.x) * frac + (rand() - 0.5) * 0.22;
      const y = a.y + (b.y - a.y) * frac + (rand() - 0.5) * 0.3;
      const r = 0.026 + rand() * 0.04;
      const dot = new THREE.Mesh(
        new THREE.CircleGeometry(r, 10),
        new THREE.MeshBasicMaterial({
          color: i % 2 ? '#b4f8ff' : '#fff8b4',
          transparent: true,
          opacity: 0.95,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );
      dot.name = 'glow-trail-sparkle';
      dot.rotation.x = -Math.PI / 2;
      dot.position.set(x, 0.0076, y);
      dot.renderOrder = 10;
      group.add(dot);
    }
    return group;
  }

  return { buildBrushFrostSwath3D, buildGlowingBrushTrail3D, frostTexture };
}
