/** Lacquer hall 3D sheet: the ice sheet scene — lacquer deck, pebbled ice,
 * markings and houses. Extracted verbatim from
 * sheet-3d-ice-house-boards-and-stands.js (FIX9 Part A); FIX5 numbers
 * unchanged. SHEET/PALETTE/mulberry32 arrive through the
 * createSheet3DRenderer binder. */
import * as THREE from '../../vendor/three.module.min.js';

export const ICE_X0 = -2;
export const ICE_X1 = 42;
export const ICE_CX = (ICE_X0 + ICE_X1) / 2; // 20
export const ICE_LEN = ICE_X1 - ICE_X0; // 44
export const ICE_HALF = 2.5;

export function createSheet3DRenderer(deps) {
  const { SHEET, PALETTE, mulberry32 } = deps;
  const NEAR_TEE_X = SHEET.hackX + 1.22; // 2.44, mirror of the far house

  // ---------------------------------------------------------------- materials

  function std(color, roughness = 0.7, extra = {}) {
    return new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, ...extra });
  }

  function canvasTexture(width, height, draw) {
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
    const tex = canvasTexture(512, 512, (ctx, w, h) => {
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
      std('#9E2015', 0.5, tex ? { map: tex } : {}),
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
    const tex = canvasTexture(512, 128, (ctx, w, h) => {
      const rand = mulberry32(987654321);
      ctx.fillStyle = '#CFE9FA';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 9000; i++) {
        ctx.fillStyle = rand() < 0.5 ? 'rgba(140,195,235,0.50)' : 'rgba(255,255,255,0.75)';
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
      std('#FFFFFF', 0.22, tex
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
      std(color, 0.5, opacity < 1 ? { transparent: true, opacity } : {}),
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

    // Centre line, gold at 40% alpha, hack to back board and beyond.
    g.add(flatStrip(ICE_LEN, 0.05, ICE_CX, 0, 0.001, PALETTE.gold, 0.4));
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
    const hackMat = std(PALETTE.ink, 0.6);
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
    const rings = [
      [SHEET.houseR, PALETTE.houseBlue, 0.002],
      [SHEET.ring8, PALETTE.houseWhite, 0.003],
      [SHEET.ring4, PALETTE.houseRed, 0.004],
      [SHEET.buttonR, PALETTE.houseWhite, 0.005],
    ];
    for (const [r, color, y] of rings) {
      const disc = new THREE.Mesh(new THREE.CircleGeometry(r, 96),
        std(color, 0.3, { emissive: color, emissiveIntensity: 0.16, flatShading: false }));
      disc.rotation.x = -Math.PI / 2;
      disc.position.set(teeX, y, 0);
      disc.receiveShadow = true;
      g.add(disc);
    }
    // Gold ring around the button.
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(SHEET.buttonR, SHEET.buttonR + 0.035, 48),
      std(PALETTE.gold, 0.35, { metalness: 0.35 }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(teeX, 0.0055, 0);
    ring.receiveShadow = true;
    g.add(ring);
    return g;
  }

  return {
    NEAR_TEE_X,
    std,
    canvasTexture,
    buildDeck,
    buildIce,
    flatStrip,
    buildMarkings,
    buildHouse,
  };
}
