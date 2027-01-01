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
  };
  return api;
}

import { SHEET } from '../config.js';

/** 0.6 of the rendered stone diameter (physics radius times the stone mesh scale). */
function frostWidth() {
  return SHEET.stoneR * SHEET.stoneScale * 2 * 0.6;
}

function rebuild(THREE, group, swept, dry, width) {
  while (group.children.length) {
    const child = group.children[0];
    group.remove(child);
    if (child.geometry) child.geometry.dispose();
    if (child.material) child.material.dispose();
  }
  if (swept.length >= 2) {
    // Near-black contour under a tone-mapped-off white core. ACES would otherwise
    // crush #FFFFFF below the lit ice, and the streak vanishes at thumbnail size.
    group.add(ribbonMesh(THREE, swept, width * 1.42, 0.04, '#07080C', 'frost-edge'));
    group.add(ribbonMesh(THREE, swept, width, 0.055, '#FFFFFF', 'frost-ribbon'));
  }
  const dashes = dashedRuns(dry, 0.28, 0.18);
  for (let i = 0; i < dashes.length; i++) {
    group.add(ribbonMesh(THREE, dashes[i], Math.max(0.07, width * 0.2), 0.048, '#FF5A18', 'dry-ribbon'));
  }
}

function ribbonMesh(THREE, points, width, y, color, name) {
  const positions = [];
  const indices = [];
  appendRibbon(positions, indices, points, width, y);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const material = new THREE.MeshBasicMaterial({
    color,
    toneMapped: false,
    depthWrite: true,
    depthTest: true,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 12;
  mesh.name = name;
  return mesh;
}

/** Triangle strip in the XZ plane. Winding (left, nextLeft, right) so the geometric normal is +Y. DoubleSide still covers a reversed segment. */
function appendRibbon(positions, indices, points, width, y) {
  const base = positions.length / 3;
  for (let i = 0; i < points.length; i++) {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    let dx = next.x - prev.x;
    let dz = next.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;
    const ox = -dz * width * 0.5;
    const oz = dx * width * 0.5;
    positions.push(points[i].x + ox, y, points[i].z + oz);
    positions.push(points[i].x - ox, y, points[i].z - oz);
  }
  for (let i = 0; i < points.length - 1; i++) {
    const a = base + i * 2;
    indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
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
