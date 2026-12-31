/** Vertical weight meter: GUARD / DRAW / TAKEOUT / PEEL zones with a
 * moving needle while the throw is held, plus the same three zones as
 * glowing bands on the ice (guard blue, draw gold, takeout red) so the
 * needle, the band under it and the predicted stop all agree.
 *
 * Zone cuts come from the real physics (weightZoneBounds on the active
 * ice: draw starts at the 12-ft front, takeout passes the back line);
 * peel is the top slice of takeout weight. The meter face gives every
 * zone an equal band so DRAW — a narrow weight window — stays readable
 * and its label fits; the needle therefore crosses the draw band fast,
 * which is exactly the timing skill the hold mechanic asks for.
 */

import { SHEET } from './config.js';
import { predictShotTrajectory, weightZoneBounds } from './physics-sim.js';

export const WEIGHT_METER_RECT = Object.freeze({ x: 12, y: 150, w: 56, h: 360 });
export const WEIGHT_MIN = 0.06;
export const WEIGHT_MAX = 0.98;
export const NEEDLE_SPEED = 0.32; // weight units per second while held

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const num = (v, fallback) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

/** The four zones in power order (bottom of the meter to the top). */
export function weightZones(state) {
  // F3: zones price the state's hall ice (drift + late-end included);
  // no state = the active hall the match loop last set.
  const bounds = state && (state.hallId || state.hall || state.end)
    ? weightZoneBounds(state.hallId || state.hall, state.end, state.stonesThrown)
    : weightZoneBounds();
  const draw = clamp(bounds.draw, WEIGHT_MIN + 0.05, 0.6);
  const take = clamp(bounds.take, draw + 0.03, 0.8);
  const peel = clamp(Math.max(take + 0.2, 0.85), take + 0.08, WEIGHT_MAX - 0.04);
  return [
    { id: 'guard', label: 'GUARD', lo: WEIGHT_MIN, hi: draw, color: '#2E7FE8', glow: '#7FC0FF' },
    { id: 'draw', label: 'DRAW', lo: draw, hi: take, color: '#E8A812', glow: '#FFD95E' },
    { id: 'takeout', label: 'TAKEOUT', lo: take, hi: peel, color: '#D7263D', glow: '#FF7A6B' },
    { id: 'peel', label: 'PEEL', lo: peel, hi: WEIGHT_MAX, color: '#8E1B6E', glow: '#FF6BD5' },
  ];
}

export function zoneForWeight(weight, zones = weightZones()) {
  const w = clamp(num(weight, 0.39), WEIGHT_MIN, WEIGHT_MAX);
  for (const zone of zones) if (w < zone.hi) return zone;
  return zones[zones.length - 1];
}

/** Meter-face fraction 0 (bottom) .. 1 (top), piecewise per equal band. */
export function needleFraction(weight, zones = weightZones()) {
  const w = clamp(num(weight, 0.39), WEIGHT_MIN, WEIGHT_MAX);
  const zone = zoneForWeight(w, zones);
  const index = zones.indexOf(zone);
  const within = clamp((w - zone.lo) / Math.max(1e-6, zone.hi - zone.lo), 0, 1);
  return (index + within) / zones.length;
}

/** Inverse of needleFraction, for clicking/dragging on the meter. */
export function weightAtFraction(fraction, zones = weightZones()) {
  const f = clamp(num(fraction, 0), 0, 1);
  const scaled = f * zones.length;
  const index = Math.min(zones.length - 1, Math.floor(scaled));
  const zone = zones[index];
  return clamp(zone.lo + (scaled - index) * (zone.hi - zone.lo), WEIGHT_MIN, WEIGHT_MAX);
}

/** Start the hold: needle begins on the called weight and sweeps away. */
export function beginWeightHold(state) {
  if (!state || state.phase !== 'aim') return null;
  const needle = clamp(num(state.weight, 0.39), WEIGHT_MIN, WEIGHT_MAX);
  state.weightNeedle = needle;
  state.weightNeedleDir = needle < 0.52 ? 1 : -1;
  state.weightZone = zoneForWeight(needle, weightZones(state)).id;
  return needle;
}

/**
 * Advance the needle while the throw is held (state.armThrow). The live
 * weight follows the needle, so releasing the hold delivers exactly the
 * weight the needle shows — through the real release physics.
 */
export function tickWeightMeter(state, dt) {
  if (!state || state.phase !== 'aim' || !state.armThrow) return null;
  if (!Number.isFinite(state.weightNeedle)) beginWeightHold(state);
  let needle = state.weightNeedle;
  let dir = state.weightNeedleDir < 0 ? -1 : 1;
  needle += dir * NEEDLE_SPEED * clamp(num(dt, 0), 0, 0.05);
  if (needle >= WEIGHT_MAX) { needle = WEIGHT_MAX; dir = -1; }
  if (needle <= WEIGHT_MIN) { needle = WEIGHT_MIN; dir = 1; }
  state.weightNeedle = needle;
  state.weightNeedleDir = dir;
  state.weight = needle;
  state.weightZone = zoneForWeight(needle, weightZones(state)).id;
  return needle;
}

/** Sync the needle display to a weight set by wheel, keys or click. */
export function syncWeightNeedle(state) {
  if (!state) return null;
  const needle = clamp(num(state.weight, 0.39), WEIGHT_MIN, WEIGHT_MAX);
  state.weightNeedle = needle;
  state.weightZone = zoneForWeight(needle, weightZones(state)).id;
  return needle;
}

/** Predicted no-sweep stop x for the current aim/weight (band marker). */
export function predictedStopX(state) {
  try {
    const pts = predictShotTrajectory({
      x: SHEET.hackX, y: 0,
      aimY: num(state && state.aimY, 0),
      weight: clamp(num(state && state.weight, 0.39), WEIGHT_MIN, WEIGHT_MAX),
      spin: state && state.spin < 0 ? -1 : 1,
      sweep: 0,
      lanes: state && state.lanes,
      seed: state && state.seed,
      hall: state && (state.hallId || state.hall),
      hallId: state && state.hallId,
      end: state && state.end,
      stonesThrown: state && state.stonesThrown,
    }) || [];
    const last = pts[pts.length - 1];
    if (last && Number.isFinite(last.x)) return clamp(last.x, SHEET.hogX, SHEET.backBoard);
  } catch (err) { void err; }
  return SHEET.teeX;
}

/** Ice bands matching the meter zones (peel shares the takeout band). */
export function weightBandSpans(state) {
  const zone = zoneForWeight(state && state.weight, weightZones(state));
  const front = SHEET.teeX - SHEET.houseR;
  return [
    { id: 'guard', label: 'GUARD', color: '#2E7FE8', x0: SHEET.hogX, x1: front },
    { id: 'draw', label: 'DRAW', color: '#E8A812', x0: front, x1: SHEET.backX },
    { id: 'takeout', label: 'TAKEOUT', color: '#D7263D', x0: SHEET.backX, x1: SHEET.backBoard },
  ].map((band) => ({
    ...band,
    active: band.id === zone.id || (zone.id === 'peel' && band.id === 'takeout'),
  }));
}

/**
 * Build/update the glowing ice bands + stop line + call-target ring.
 * THREE is passed in by the renderer so this module stays importable
 * from plain Node playthrough asserts.
 */
export function buildWeightZoneBands3D(THREE) {
  const group = new THREE.Group();
  group.name = 'weight-zone-bands';
  const bands = [];
  for (const span of weightBandSpans(null)) {
    const width = span.x1 - span.x0;
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(width, SHEET.sideLine * 2),
      new THREE.MeshBasicMaterial({
        color: span.color, transparent: true, opacity: 0.16,
        depthWrite: false, side: THREE.DoubleSide,
      }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(span.x0 + width / 2, 0.018, 0);
    mesh.name = `weight-band-${span.id}`;
    mesh.renderOrder = 1;
    group.add(mesh);
    // Bright edge lines so the band reads at thumbnail size.
    for (const edgeX of [span.x0, span.x1]) {
      const edge = new THREE.Mesh(
        new THREE.PlaneGeometry(0.09, SHEET.sideLine * 2),
        new THREE.MeshBasicMaterial({
          color: span.color, transparent: true, opacity: 0.85,
          depthWrite: false, side: THREE.DoubleSide,
        }),
      );
      edge.rotation.x = -Math.PI / 2;
      edge.position.set(edgeX, 0.022, 0);
      edge.name = `weight-band-edge-${span.id}`;
      edge.renderOrder = 2;
      group.add(edge);
      bands.push({ id: span.id, mesh: edge, edge: true });
    }
    bands.push({ id: span.id, mesh, edge: false });
  }
  const stopLine = new THREE.Mesh(
    new THREE.PlaneGeometry(0.16, SHEET.sideLine * 2),
    new THREE.MeshBasicMaterial({
      color: '#FFFFFF', transparent: true, opacity: 0.95,
      depthWrite: false, side: THREE.DoubleSide,
    }),
  );
  stopLine.rotation.x = -Math.PI / 2;
  stopLine.position.set(SHEET.teeX, 0.026, 0);
  stopLine.name = 'weight-stop-line';
  stopLine.renderOrder = 3;
  group.add(stopLine);
  const targetRing = new THREE.Mesh(
    new THREE.RingGeometry(0.34, 0.46, 40),
    new THREE.MeshBasicMaterial({
      color: '#FFD95E', transparent: true, opacity: 0.95,
      depthWrite: false, side: THREE.DoubleSide,
    }),
  );
  targetRing.rotation.x = -Math.PI / 2;
  targetRing.position.set(SHEET.teeX, 0.028, 0);
  targetRing.name = 'call-target-ring';
  targetRing.renderOrder = 3;
  group.add(targetRing);
  group.userData = { bands, stopLine, targetRing };
  // Layer 1: main camera only, so the bands never paint over the
  // House Cam PiP rings (the renderer enables layer 1 on the main rig).
  group.traverse((obj) => obj.layers.set(1));
  return group;
}

/** Show/hide + recolour the bands for the current needle and target. */
export function updateWeightZoneBands3D(group, state) {
  if (!group) return null;
  const show = !!state && (state.shotName === 'aim' || state.phase === 'aim');
  group.visible = show;
  if (!show) return { visible: false, bands: [] };
  const spans = weightBandSpans(state);
  const activeById = new Map(spans.map((span) => [span.id, span.active]));
  for (const band of group.userData.bands || []) {
    const active = !!activeById.get(band.id);
    band.mesh.material.opacity = band.edge ? (active ? 1 : 0.55) : (active ? 0.55 : 0.2);
  }
  const zone = zoneForWeight(state.weight, weightZones(state));
  const stopX = predictedStopX(state);
  const stopLine = group.userData.stopLine;
  if (stopLine) {
    stopLine.position.x = stopX;
    stopLine.material.color.set(zone.glow);
  }
  const target = state.callTarget;
  const ring = group.userData.targetRing;
  if (ring) {
    const hasTarget = target && Number.isFinite(target.x) && Number.isFinite(target.y);
    ring.visible = !!hasTarget;
    if (hasTarget) ring.position.set(target.x, 0.028, target.y);
  }
  return {
    visible: true,
    zone: zone.id,
    stopX,
    bands: spans.map((span) => ({ ...span })),
    target: target && Number.isFinite(target.x)
      ? { x: target.x, y: target.y, id: target.id || null } : null,
  };
}

/**
 * Draw the vertical meter on the HUD canvas. Returns the layout record
 * (rect, needle, zone, zones) and pushes label texts via `record`.
 */
export function drawWeightMeter(g, state, record) {
  const rect = { ...WEIGHT_METER_RECT };
  const zones = weightZones(state);
  const needle = clamp(
    num(state && state.weightNeedle, num(state && state.weight, 0.39)),
    WEIGHT_MIN, WEIGHT_MAX,
  );
  const active = zoneForWeight(needle, zones);
  const bandH = rect.h / zones.length;
  const info = {
    rect, needle, zone: active.id, holding: !!(state && state.armThrow),
    zones: zones.map((zone) => ({ id: zone.id, label: zone.label, lo: zone.lo, hi: zone.hi, color: zone.color })),
  };
  if (!g) return info;
  g.save();
  try {
    g.beginPath();
    g.roundRect(rect.x - 4, rect.y - 4, rect.w + 8, rect.h + 8, 12);
    g.fillStyle = 'rgba(58,16,12,0.94)';
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = '#C9A227';
    g.stroke();
    // Zones top (peel) to bottom (guard).
    for (let i = 0; i < zones.length; i++) {
      const zone = zones[zones.length - 1 - i];
      const y = rect.y + i * bandH;
      const isActive = zone.id === active.id;
      g.globalAlpha = isActive ? 1 : 0.55;
      g.fillStyle = zone.color;
      g.fillRect(rect.x, y + 1, rect.w, bandH - 2);
      g.globalAlpha = 1;
      if (isActive) {
        g.lineWidth = 3;
        g.strokeStyle = '#FFF8EC';
        g.strokeRect(rect.x + 1.5, y + 1.5, rect.w - 3, bandH - 3);
      }
      g.font = '800 15px "Arial Narrow", system-ui, Arial, sans-serif';
      const labelW = g.measureText(zone.label).width;
      const size = labelW > rect.w - 4 ? Math.max(12, 15 * (rect.w - 4) / labelW) : 15;
      g.font = `800 ${size}px "Arial Narrow", system-ui, Arial, sans-serif`;
      g.fillStyle = '#FFFFFF';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.shadowColor = 'rgba(0,0,0,0.55)';
      g.shadowBlur = 3;
      g.fillText(zone.label, rect.x + rect.w / 2, y + bandH * 0.34);
      g.shadowBlur = 0;
      if (record) {
        record({
          text: zone.label, x: rect.x + rect.w / 2, y: y + bandH * 0.34 + size / 2,
          size, w: g.measureText(zone.label).width, align: 'center', maxW: rect.w,
        });
      }
    }
    // Needle: bright line + side triangles at the exact weight.
    const ny = rect.y + rect.h - needleFraction(needle, zones) * rect.h;
    // Edge triangles + short ticks: a full-width line would strike
    // through the active zone label at needle height.
    g.strokeStyle = '#FFFFFF';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(rect.x - 2, ny);
    g.lineTo(rect.x + 6, ny);
    g.moveTo(rect.x + rect.w - 6, ny);
    g.lineTo(rect.x + rect.w + 2, ny);
    g.stroke();
    g.fillStyle = '#FFF8EC';
    for (const [tx, dir] of [[rect.x - 2, 1], [rect.x + rect.w + 2, -1]]) {
      g.beginPath();
      g.moveTo(tx + dir * 8, ny);
      g.lineTo(tx - dir * 6, ny - 10);
      g.lineTo(tx - dir * 6, ny + 10);
      g.closePath();
      g.fill();
      g.lineWidth = 1.5;
      g.strokeStyle = '#2B1B12';
      g.stroke();
    }
  } finally {
    g.restore();
  }
  return info;
}
