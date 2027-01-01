let activeTrail = null;

/** The trail the match loop records. The renderer installs it. */
export function activeBrushFrostTrail() {
  return activeTrail;
}

export function createBrushFrostTrail(THREE, scene) {
  const group = new THREE.Group();
  group.name = 'brush-frost-trail';
  if (scene && scene.add) scene.add(group);
  const swept = [];
  const dry = [];
  const width = frostWidth();
  const api = {
    group,
    width,
    record(stone, sweeping) {
      if (!stone || !Number.isFinite(stone.x) || !Number.isFinite(stone.y)) return api;
      const point = { x: stone.x, z: stone.y };
      const list = sweeping ? swept : dry;
      const last = list[list.length - 1];
      if (last && Math.hypot(point.x - last.x, point.z - last.z) < 0.06) return api;
      list.push(point);
      rebuild(THREE, group, swept, dry, width);
      return api;
    },
    clear() {
      swept.length = 0;
      dry.length = 0;
      rebuild(THREE, group, swept, dry, width);
      return api;
    },
    sweptPoints() {
      return swept.map((p) => ({ x: p.x, y: p.z }));
    },
    unsweptPoints() {
      return dry.map((p) => ({ x: p.x, y: p.z }));
    },
    load(sweptPts, dryPts, opts) {
      swept.length = 0;
      dry.length = 0;
      pushAll(swept, sweptPts);
      pushAll(dry, dryPts);
      rebuild(THREE, group, swept, dry, width, opts || null);
      return api;
    },
  };
  activeTrail = api;
  return api;
}

function pushAll(list, pts) {
  const src = pts || [];
  for (let i = 0; i < src.length; i++) {
    const p = src[i];
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    list.push({ x: p.x, z: p.y });
  }
}

/** 0.6 of the readable stone diameter (0.29 m at 1.15×). */
export function frostRibbonWidth() {
  return 0.29 * 1.15 * 0.6;
}

function frostWidth() {
  return frostRibbonWidth();
}

function rebuild(THREE, group, swept, dry, width, opts) {
  while (group.children.length) {
    const child = group.children[0];
    group.remove(child);
    if (child.geometry) child.geometry.dispose();
    if (child.material) child.material.dispose();
  }
  if (swept.length >= 2) {
    group.add(ribbonMesh(THREE, swept, width, 0.03, '#F4FFFE', 'frost-ribbon', true, opts));
  }
  const dashes = dashedRuns(dry, 0.28, 0.18);
  for (let i = 0; i < dashes.length; i++) {
    group.add(ribbonMesh(THREE, dashes[i], 0.045, 0.028, '#FF8A1E', 'dry-ribbon', false));
  }
}

function ribbonMesh(THREE, points, width, y, color, name, frosted, opts) {
  const positions = [];
  const uvs = [];
  const indices = [];
  appendRibbon(positions, uvs, indices, points, width, y);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const material = new THREE.MeshBasicMaterial({
    color,
    map: frosted ? frostTexture(THREE) : null,
    transparent: true,
    opacity: opts && Number.isFinite(opts.opacity) ? opts.opacity : (frosted ? 0.96 : 0.95),
    toneMapped: false,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = frosted ? 12 : 11;
  mesh.name = name;
  return mesh;
}

/** Pale cyan frost with pebble scratches and sparkles. Whole-canvas paint, no glyph splitting. */
function frostTexture(THREE) {
  if (frostTexture.cached) return frostTexture.cached;
  if (typeof document === 'undefined' || !document.createElement) return null;
  const canvas = document.createElement('canvas');
  if (!canvas.getContext) return null;
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 128, 256);
  ctx.fillStyle = 'rgba(236, 255, 254, 0.94)';
  ctx.fillRect(0, 0, 128, 256);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 28; i++) {
    const x = 8 + (i * 37) % 112;
    ctx.beginPath();
    ctx.moveTo(x, (i * 19) % 256);
    ctx.lineTo(x + 14, (i * 19 + 46) % 256);
    ctx.stroke();
  }
  for (let i = 0; i < 70; i++) {
    const x = (i * 53) % 128;
    const y = (i * 29) % 256;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.95)' : 'rgba(186, 244, 255, 0.8)';
    ctx.fillRect(x, y, i % 5 === 0 ? 2 : 1, i % 5 === 0 ? 2 : 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  frostTexture.cached = tex;
  return tex;
}

/** Triangle strip in the XZ plane. Winding (left, nextLeft, right) so the geometric normal is +Y. DoubleSide still covers a reversed segment. */
function appendRibbon(positions, uvs, indices, points, width, y) {
  const base = positions.length / 3;
  let dist = 0;
  for (let i = 0; i < points.length; i++) {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    if (i > 0) dist += Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z);
    let dx = next.x - prev.x;
    let dz = next.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;
    const ox = -dz * width * 0.5;
    const oz = dx * width * 0.5;
    positions.push(points[i].x + ox, y, points[i].z + oz);
    positions.push(points[i].x - ox, y, points[i].z - oz);
    const v = dist / 0.45;
    uvs.push(0, v, 1, v);
  }
  for (let i = 0; i < points.length - 1; i++) {
    const a = base + i * 2;
    indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
}

/** Short gold taper on the last 1.2 m of a traveled trail, so the moving stone reads as in motion. Named apart from frost-ribbon. */
export function attachMotionStreak(THREE, group, points) {
  const prev = group.getObjectByName('motion-streak');
  if (prev) {
    group.remove(prev);
    prev.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material && obj.material.dispose) obj.material.dispose();
    });
  }
  if (!points || points.length < 2) return null;
  const tail = [];
  let acc = 0;
  tail.push(points[points.length - 1]);
  for (let i = points.length - 1; i > 0 && acc < 1.2; i--) {
    const a = points[i];
    const b = points[i - 1];
    acc += Math.hypot(a.x - b.x, a.y - b.y);
    tail.push(b);
  }
  tail.reverse();
  if (tail.length < 2) return null;
  const streak = new THREE.Group();
  streak.name = 'motion-streak';
  const specs = [
    { lat: 0, color: '#FFB020', opacity: 0.98, half: 0.07 },
    { lat: 0.13, color: '#FFF1C2', opacity: 0.92, half: 0.028 },
    { lat: -0.13, color: '#FFF1C2', opacity: 0.92, half: 0.028 },
  ];
  for (let s = 0; s < specs.length; s++) streak.add(taperMesh(THREE, tail, specs[s]));
  group.add(streak);
  return streak;
}

function taperMesh(THREE, points, spec) {
  const positions = [];
  const indices = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(n - 1, i + 1)];
    let tx = next.x - prev.x;
    let ty = next.y - prev.y;
    const len = Math.hypot(tx, ty) || 1;
    tx /= len;
    ty /= len;
    const nx = -ty;
    const ny = tx;
    const t = n === 1 ? 1 : i / (n - 1);
    const half = spec.half * (0.25 + 0.75 * t);
    const x = points[i].x + nx * spec.lat;
    const z = points[i].y + ny * spec.lat;
    positions.push(x + nx * half, 0.048, z + ny * half);
    positions.push(x - nx * half, 0.048, z - ny * half);
  }
  for (let i = 0; i < n - 1; i++) {
    const a = i * 2;
    indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    color: spec.color,
    transparent: true,
    opacity: spec.opacity,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  }));
  mesh.name = 'motion-streak-ribbon';
  mesh.renderOrder = 14;
  return mesh;
}

function dashedRuns(points, dash, gap) {
  const runs = [];
  if (!points || points.length < 2) return runs;
  let run = [];
  let drawing = true;
  let remain = dash;
  for (let i = 1; i < points.length; i++) {
    let ax = points[i - 1].x;
    let az = points[i - 1].z;
    const bx = points[i].x;
    const bz = points[i].z;
    let dist = Math.hypot(bx - ax, bz - az);
    if (dist < 1e-6) continue;
    const ux = (bx - ax) / dist;
    const uz = (bz - az) / dist;
    while (dist > 1e-6) {
      const step = Math.min(remain, dist);
      const nx = ax + ux * step;
      const nz = az + uz * step;
      if (drawing) {
        if (!run.length) run.push({ x: ax, z: az });
        run.push({ x: nx, z: nz });
      }
      ax = nx;
      az = nz;
      dist -= step;
      remain -= step;
      if (remain <= 1e-6) {
        if (drawing && run.length >= 2) runs.push(run);
        run = [];
        drawing = !drawing;
        remain = drawing ? dash : gap;
      }
    }
  }
  if (drawing && run.length >= 2) runs.push(run);
  return runs;
}
