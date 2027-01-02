/** Brush frost trail: pale frosted swath behind the broom heads.
 * Extracted verbatim from swept-vs-unswept-paths-3d.js (FIX9 Part A);
 * FIX5 dimensions unchanged. No imports: THREE and the ribbon helpers
 * arrive through the createBrushFrostTrail binder. */

export const BRUSH_SWATH_WIDTH_M = 0.34;
export const BRUSH_SWATH_Y = 0.0058;
export const BRUSH_SWATH_ALPHA = 0.35;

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

  return { buildBrushFrostSwath3D, frostTexture };
}
