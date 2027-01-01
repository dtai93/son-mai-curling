/** Low-poly curlers in 3D: slim 1.75 m figures with team jackets, gold trim, two separate pant legs, brooms, and delivery, sweeping, skip-pointing and idle poses placed from game state. */
import * as THREE from '../vendor/three.module.min.js';
import { cosmeticsForState } from './li-xi-shop-cosmetics.js';
import {
  TEE_X, HOUSE_R, HACK_X, TEAM_JACKET, BRUSH_COLOUR, GOLD, PANTS, SKIN, HAIR,
  HEAD_D, SHOULDER_W, WAIST_W, SWEEP_PERIOD, SWEEP_SWING, geometry, material,
  jacketMaterial, accentMaterial, mesh, capsule, materialCache,
  buildTorso, buildHead, buildLeg,
} from './curler-3d-body.js';
export { syncCurlers3D, createCurler3D };

// World contract (spec section 4): three.js X = sheet x (hack 1.22,
// button 36.02), Z = sheet y, Y = up, ice at Y=0. A figure's local
// forward is +X, up is +Y and its left side is +Z, so a figure facing
// sheet direction angle a (direction cos a, sin a in sheet x/y) gets
// rotation.y = -a. Records report that rotation.y as `yaw`.
//
// Figure contract (FIX6 PART5 slim proportions), all metres:
//   head diameter H = 0.42 x stoneDiameter D (D = 0.50 nominal visual
//   stone) = 0.21, head sphere r 0.105 centre Y 1.63, height 1.75,
//   hair cap + bun + red/gold band, neck r 0.045, jacket shoulder
//   width 0.38 (outer pads 0.46 = 2.19H <= 2.3H) / chest depth 0.22 /
//   waist 0.31 (= 1.48H <= 1.9H) / hem 0.34 spanning
//   Y 0.92..1.47 with gold collar, gold hem stripe and two gold
//   cloud-swirl decals on the back, upper arm capsule r 0.046 length
//   0.28, forearm r 0.040 length 0.26, gold cuff, hand sphere r 0.042
//   skin #E9B98F, pants TWO separate legs, each capsule r 0.054 from hip
//   Y 0.88 to ankle Y 0.08 with a 0.05 gap, colour #1C1A2A, shoes
//   0.26 x 0.10 x 0.07 black with a gold sole (grey-white slider sole
//   on the delivery sliding foot), broom handle r 0.014 length 1.40
//   wood #3A2616, brush head 0.26 x 0.10 x 0.05 coloured by broom
//   style. Teams: hong jacket #E8112D, bach jacket #00A67E (saturated, slight emissive), gold trim, shoulder pads, thicker sleeves, palm+fingers+thumb hands.

const UP = new THREE.Vector3(0, 1, 0);
const FINGER = new THREE.Vector3(1, 0, 0);
const tmpDir = new THREE.Vector3();
const tmpMid = new THREE.Vector3();

function setSegment(m, a, b) {
  tmpDir.subVectors(b, a);
  const len = Math.max(0.001, tmpDir.length());
  tmpMid.addVectors(a, b).multiplyScalar(0.5);
  m.position.copy(tmpMid);
  m.quaternion.setFromUnitVectors(UP, tmpDir.normalize());
  m.scale.set(1, len / m.userData.nominal, 1);
}

function v(x, y, z) { return new THREE.Vector3(x, y, z); }

// Two gold cloud swirls for the jacket back, drawn on a canvas when a
// DOM is present (browser); plain gold rings stand in headlessly.
function swirlMaterial() {
  if (materialCache.has('swirl')) return materialCache.get('swirl');
  let mat;
  if (typeof document !== 'undefined' && document.createElement) {
    const canvas = document.createElement('canvas');
    canvas.width = 128; canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 128, 128);
    ctx.strokeStyle = '#F2D16B';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i <= 60; i++) {
      const t = i / 60;
      const ang = t * Math.PI * 4.2;
      const r = 6 + t * 46;
      const x = 64 + Math.cos(ang) * r;
      const y = 64 + Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.55, metalness: 0.05, depthWrite: false });
  } else {
    mat = material(GOLD, 0.55);
  }
  materialCache.set('swirl', mat);
  return mat;
}

function buildArm(team, sideName, cosmetics) {
  const group = new THREE.Group();
  group.name = sideName + 'Arm';
  const jacket = jacketMaterial(team);
  // Slim sleeves (upper r 0.032, fore r 0.028), about 30% under the old caps.
  const upper = capsule(group, 0.032, 0.28, jacket, 'upper-arm');
  const fore = capsule(group, 0.028, 0.26, jacket, 'forearm');
  const elbowPad = mesh(group, geometry('elbow', () => new THREE.SphereGeometry(0.03, 10, 8)), jacket, 'elbow');
  const cuff = mesh(group, geometry('cuff', () => new THREE.CylinderGeometry(0.034, 0.034, 0.032, 10)), accentMaterial(team, cosmetics), 'gold-cuff');
  cuff.userData.nominal = 0.032;
  // Hands ~40% smaller than the old 0.046 palm so they stop reading as blocks.
  const hand = new THREE.Group();
  hand.name = 'hand';
  const skin = material(SKIN, 0.5, 0.08);
  const palm = mesh(hand, geometry('palm', () => new THREE.SphereGeometry(0.028, 10, 8)), skin, 'palm');
  palm.scale.set(1.05, 0.72, 0.85);
  const fingers = mesh(hand, geometry('fingers', () => new THREE.BoxGeometry(0.032, 0.018, 0.04)), skin, 'fingers');
  fingers.position.set(0.028, -0.004, 0);
  const thumb = mesh(hand, geometry('thumb', () => new THREE.SphereGeometry(0.012, 8, 6)), skin, 'thumb');
  thumb.position.set(0.012, 0.006, sideName === 'left' ? 0.026 : -0.026);
  group.add(hand);
  return { group, upper, fore, elbowPad, cuff, hand };
}

function buildBroom() {
  const group = new THREE.Group();
  group.name = 'broom';
  // Local origin is the brush centre; the handle runs along +Y from
  // the brush top for its full 1.40 m.
  const brush = mesh(group, geometry('brush', () => new THREE.BoxGeometry(0.1, 0.05, 0.26)),
    material(BRUSH_COLOUR['gold-leaf'], 0.8), 'brush-head');
  const bristles = mesh(group, geometry('bristles', () => new THREE.BoxGeometry(0.09, 0.014, 0.24)),
    material(0x3a2616, 0.8), 'brush-bristles');
  bristles.position.y = -0.03;
  const handle = mesh(group, geometry('handle', () => new THREE.CylinderGeometry(0.014, 0.014, 1.4, 8)),
    material(0x3a2616, 0.8), 'broom-handle');
  handle.position.y = 0.025 + 0.7;
  const cap = mesh(group, geometry('broom-cap', () => new THREE.SphereGeometry(0.02, 8, 6)), material(GOLD, 0.55), 'broom-cap');
  cap.position.y = 1.425;
  return { group, brush, bristles };
}

// One slim curler at the origin facing +X, posed by role (sweeper
// sweeping, skip pointing, thrower delivery slide, anything else
// idle). syncCurlers3D reposes and places the figures it manages.
function createCurler3D(team, role, broomStyleId, cosmetics) {
  const safeTeam = team === 'bach' ? 'bach' : 'hong';
  const figure = new THREE.Group();
  figure.name = 'curler-' + safeTeam + '-' + (role || 'idle');
  const torso = buildTorso(safeTeam, { ...(cosmetics || {}), swirlMaterial: swirlMaterial() });
  const head = buildHead();
  const leftArm = buildArm(safeTeam, 'left', cosmetics);
  const rightArm = buildArm(safeTeam, 'right', cosmetics);
  const leftLeg = buildLeg('left');
  const rightLeg = buildLeg('right');
  const broom = buildBroom();
  figure.add(torso, head, leftArm.group, rightArm.group, leftLeg.group, rightLeg.group, broom.group);
  figure.userData.team = safeTeam;
  figure.userData.cosmeticKey = cosmetics && cosmetics.jacket ? cosmetics.jacket.id : 'lacquer-red';
  figure.userData.role = role || 'idle';
  figure.userData.parts = { torso, head, leftArm, rightArm, leftLeg, rightLeg, broom };
  const pose = role === 'sweeper' ? 'sweeping' : role === 'skip' ? 'pointing' : role === 'thrower' ? 'delivery' : role === 'celebrating' ? 'celebrating' : 'idle';
  applyPose(figure, pose, 0, broomStyleId);
  return figure;
}

// Skeleton for one pose in figure-local metres. Shoulder and head
// points are derived from the hip pivot, torso pitch (degrees forward
// from vertical) and shoulder twist, so every pose shares the same
// 0.38 m shoulder line and 1.63 m standing head centre.
function skeleton(pose, phaseAngle) {
  if (pose === 'delivery') {
    // Real delivery slide (3D FIX3 item 5), NOT a crouch/squat: hip
    // dropped to 0.34 m and torso pitched 78 degrees low over the
    // sliding foot. Sliding (left) foot is flat UNDER the body
    // (ankle x 0.10, below the hip/chest) with the knee driven
    // forward (x 0.38) so thigh and shin form the classic tucked
    // slide; trailing (right) leg is one near-straight line from hip
    // through a low knee (y 0.17) to an ankle at x -0.90 with the toe
    // dragging on the ice. Throwing (right) arm is extended almost
    // straight to the stone handle at local (1.08, 0.17, -0.02);
    // placement puts that hand on the hack stone's handle. The other
    // (left) hand grips a broom used as a stabilizer: brush head flat
    // on the ice beside the sliding foot, shaft angled low back over
    // the trailing leg, grip exactly on the shaft line. Overall
    // toe-to-hand length is about 2.16 m at only about 0.62 m tall,
    // so the silhouette reads as an elongated slide (and clears the
    // >= 220 px aim gate) instead of a squat.
    const brush = v(0.59, 0.037, 0.62);
    const dir = v(-0.80, 0.52, -0.30).normalize();
    return {
      hip: v(0, 0.34, 0), pitch: 78, twist: 6, headTwist: 0,
      legs: {
        left: { hip: v(0, 0.32, 0.09), knee: v(0.38, 0.24, 0.11), ankle: v(0.10, 0.07, 0.11), footAngle: 0, footPitch: 0, slider: true },
        right: { hip: v(0, 0.32, -0.09), knee: v(-0.45, 0.17, -0.10), ankle: v(-0.90, 0.06, -0.10), footAngle: Math.PI, footPitch: 0.65, slider: false },
      },
      arms: {
        left: { elbow: v(0.34, 0.40, 0.35), hand: brush.clone().addScaledVector(dir, 0.52) },
        right: { elbow: v(0.78, 0.30, -0.12), hand: v(1.08, 0.17, -0.02) },
      },
      broom: { brush, dir },
    };
  }
  if (pose === 'sweeping') {
    // Real brushing pose (3D FIX2 D): knees bent (hips dropped, knees
    // pushed forward), torso leaning ~34 degrees into the broom, both
    // hands gripping the handle, brush head on the ice 0.95 m ahead
    // swinging side to side; shoulders twist through the cycle and
    // the grip pushes/pulls along the handle so the arms alternate.
    // The two sweepers run half a cycle apart (see desiredCast), so
    // one brushes left while the other brushes right.
    const swing = Math.sin(phaseAngle);
    const off = swing * SWEEP_SWING;
    const brush = v(0.95, 0.037, off);
    const dir = v(-0.52, 0.85, -off * 0.5).normalize();
    const stride = Math.cos(phaseAngle) * 0.20;
    const push = swing * 0.07; // hands slide along the handle
    return {
      hip: v(0.04, 0.83, 0), pitch: 34, twist: -30 + swing * 14, headTwist: swing * 6,
      legs: {
        left: { hip: v(0.02, 0.81, 0.09), knee: v(stride * 0.5 + 0.20, 0.44, 0.11), ankle: v(stride, 0.08, 0.11), footAngle: 0, footPitch: 0, slider: false },
        right: { hip: v(0.02, 0.81, -0.09), knee: v(-stride * 0.5 + 0.20, 0.44, -0.11), ankle: v(-stride, 0.08, -0.11), footAngle: 0, footPitch: 0, slider: false },
      },
      arms: {
        left: { hand: brush.clone().addScaledVector(dir, 1.14 + push) },
        right: { hand: brush.clone().addScaledVector(dir, 0.86 - push) },
      },
      broom: { brush, dir },
    };
  }
  if (pose === 'pointing') {
    // Skip upright, weight on the left leg, right arm raised and
    // extended pointing at the target spot, broom planted vertically
    // in the left hand with the brush head on the ice (cover read).
    const brush = v(0.28, 0.037, 0.38);
    const dir = v(-0.03, 1, -0.015).normalize();
    return {
      hip: v(0, 0.92, 0), pitch: 4, twist: -6, headTwist: 0,
      legs: {
        left: { hip: v(0, 0.93, 0.087), knee: v(-0.02, 0.5, 0.087), ankle: v(-0.10, 0.07, 0.087), footAngle: 0.1, footPitch: 0, slider: false },
        right: { hip: v(0, 0.93, -0.087), knee: v(-0.04, 0.52, -0.1), ankle: v(-0.14, 0.07, -0.11), footAngle: 0.25, footPitch: 0, slider: false },
      },
      arms: {
        left: { hand: brush.clone().addScaledVector(dir, 0.92) },
        right: { elbow: v(0.34, 1.40, -0.20), hand: v(0.66, 1.30, -0.20) },
      },
      broom: { brush, dir },
    };
  }
  if (pose === 'celebrating' || pose === 'lifting-left' || pose === 'lifting-right') {
    // Cup: both feet planted. Outsiders throw both arms up. The two
    // beside the table reach the near arm forward onto the cup and
    // keep the other arm up. Local +X is the figure front.
    const reach = pose === 'lifting-left' ? 1 : pose === 'lifting-right' ? -1 : 0;
    const upArm = { elbow: v(0.08, 1.52, 0.26), hand: v(0.1, 1.78, 0.34) };
    const upArmR = { elbow: v(0.08, 1.52, -0.26), hand: v(0.1, 1.78, -0.34) };
    const hold = { elbow: v(0.22, 1.18, reach * 0.12), hand: v(0.46, 1.22, reach * 0.16) };
    return {
      hip: v(0, 0.94, 0), pitch: 2, twist: reach * -6, headTwist: 0,
      legs: {
        left: { hip: v(0, 0.93, 0.09), knee: v(0.02, 0.50, 0.10), ankle: v(0.03, 0.07, 0.11), footAngle: 0.08, footPitch: 0, slider: false },
        right: { hip: v(0, 0.93, -0.09), knee: v(-0.01, 0.50, -0.10), ankle: v(-0.02, 0.07, -0.11), footAngle: -0.08, footPitch: 0, slider: false },
      },
      arms: {
        left: reach > 0 ? hold : upArm,
        right: reach < 0 ? hold : upArmR,
      },
      broom: null,
    };
  }
  // Idle standing: arms relaxed, broom held upright beside the body.
  const brush = v(0.18, 0.037, 0.34);
  const dir = v(-0.025, 1, -0.01).normalize();
  return {
    hip: v(0, 0.92, 0), pitch: 2, twist: 0, headTwist: 0,
    legs: {
      left: { hip: v(0, 0.88, 0.087), knee: v(0, 0.48, 0.087), ankle: v(0, 0.08, 0.087), footAngle: 0, footPitch: 0, slider: false },
      right: { hip: v(0, 0.88, -0.087), knee: v(0, 0.48, -0.087), ankle: v(-0.03, 0.08, -0.1), footAngle: 0.15, footPitch: 0, slider: false },
    },
    arms: {
      left: { hand: brush.clone().addScaledVector(dir, 0.9) },
      right: { elbow: v(-0.02, 1.08, -0.26), hand: v(0.05, 0.8, -0.27) },
    },
    broom: { brush, dir },
  };
}

const qPitch = new THREE.Quaternion();
const qTwist = new THREE.Quaternion();
const axisZ = new THREE.Vector3(0, 0, 1);

function applyPose(figure, pose, phaseAngle, broomStyleId) {
  const parts = figure.userData.parts;
  const skel = skeleton(pose, phaseAngle || 0);
  const pitchRad = THREE.MathUtils.degToRad(skel.pitch);
  // Torso direction after pitching forward about Z (local +Y leans
  // toward +X); shoulder line twists about that direction.
  const torsoDir = v(Math.sin(pitchRad), Math.cos(pitchRad), 0);
  qPitch.setFromAxisAngle(axisZ, -pitchRad);
  qTwist.setFromAxisAngle(torsoDir, THREE.MathUtils.degToRad(skel.twist));
  parts.torso.position.copy(skel.hip);
  parts.torso.quaternion.copy(qTwist).multiply(qPitch);
  // Head centre 0.71 m along the torso from the hip pivot: standing
  // that is 0.92 + 0.71 = 1.63, the spec head centre. The head keeps
  // most of the pitch but only a little of the shoulder twist.
  parts.head.position.copy(skel.hip).addScaledVector(torsoDir, 0.71);
  qTwist.setFromAxisAngle(torsoDir, THREE.MathUtils.degToRad(skel.headTwist));
  parts.head.quaternion.copy(qTwist).multiply(qPitch);
  const shoulderCentre = skel.hip.clone().addScaledVector(torsoDir, 0.5);
  const shoulderAxis = v(0, 0, 1).applyAxisAngle(torsoDir, THREE.MathUtils.degToRad(skel.twist));
  const shoulders = {
    left: shoulderCentre.clone().addScaledVector(shoulderAxis, 0.19),
    right: shoulderCentre.clone().addScaledVector(shoulderAxis, -0.19),
  };
  for (const side of ['left', 'right']) {
    const arm = side === 'left' ? parts.leftArm : parts.rightArm;
    const spec = skel.arms[side];
    const shoulder = shoulders[side];
    const elbow = spec.elbow || shoulder.clone().add(spec.hand).multiplyScalar(0.5)
      .add(v(-0.04, -0.1, side === 'left' ? 0.09 : -0.09));
    setSegment(arm.upper, shoulder, elbow);
    setSegment(arm.fore, elbow, spec.hand);
    if (arm.elbowPad) arm.elbowPad.position.copy(elbow);
    // Gold cuff just behind the wrist, hand sphere on the grip point.
    const wrist = spec.hand.clone().addScaledVector(tmpDir.subVectors(spec.hand, elbow).normalize(), -0.045);
    arm.cuff.position.copy(wrist);
    arm.cuff.quaternion.setFromUnitVectors(UP, tmpDir);
    arm.hand.position.copy(spec.hand);
    arm.hand.quaternion.setFromUnitVectors(FINGER, tmpDir);
    const leg = side === 'left' ? parts.leftLeg : parts.rightLeg;
    const legSpec = skel.legs[side];
    setSegment(leg.thigh, legSpec.hip, legSpec.knee);
    setSegment(leg.shin, legSpec.knee, legSpec.ankle);
    leg.shoe.position.set(
      legSpec.ankle.x + Math.cos(legSpec.footAngle) * 0.05,
      // Flat shoe centre 0.035; a pitched toe-down shoe lifts so its
      // lowest corner stays on the ice instead of sinking through it.
      Math.sin(Math.abs(legSpec.footPitch)) * 0.13 + Math.cos(legSpec.footPitch) * 0.035,
      legSpec.ankle.z + Math.sin(legSpec.footAngle) * 0.05,
    );
    leg.shoe.rotation.order = 'YZX';
    leg.shoe.rotation.set(0, -legSpec.footAngle, legSpec.footPitch);
    leg.sole.material = legSpec.slider ? material(0xe8ecef, 0.8) : material(GOLD, 0.55);
  }
  if (skel.broom) {
    parts.broom.group.visible = true;
    parts.broom.brush.material = material(BRUSH_COLOUR[broomStyleId] || BRUSH_COLOUR['gold-leaf'], 0.8);
    // Basis: +Y along the handle, brush width (local Z) kept across
    // the sheet as far as the handle tilt allows.
    const yAxis = skel.broom.dir.clone().normalize();
    let zAxis = v(0, 0, 1).addScaledVector(yAxis, -yAxis.z);
    if (zAxis.lengthSq() < 0.001) zAxis = v(1, 0, 0).addScaledVector(yAxis, -yAxis.x);
    zAxis.normalize();
    const xAxis = new THREE.Vector3().crossVectors(yAxis, zAxis);
    const basis = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);
    parts.broom.group.position.copy(skel.broom.brush);
    parts.broom.group.quaternion.setFromRotationMatrix(basis);
    // The brush head itself stays flat on the ice however the handle
    // tilts into it, so counter-rotate brush and bristles.
    const flat = parts.broom.group.quaternion.clone().invert();
    parts.broom.brush.quaternion.copy(flat);
    parts.broom.bristles.quaternion.copy(flat);
  } else {
    parts.broom.group.visible = false;
  }
  figure.userData.pose = pose;
}

// Deterministic sweeping phase: frozen shots hold state.broomPhase
// fixed; live play runs the 0.36 s cycle off state.clock.
function sweepPhaseAngle(state) {
  if (state.shotName || state.frozen) return state.broomPhase || 0;
  if (typeof state.clock === 'number') return state.clock * (Math.PI * 2 / SWEEP_PERIOD);
  return state.broomPhase || 0;
}

function aliveStones(state) {
  return (state.stones || []).filter((s) => s && s.alive !== false && typeof s.x === 'number');
}

function clearOfStones(x, z, stones, skip, minDist) {
  let worst = Infinity;
  for (const s of stones) {
    if (s === skip) continue;
    worst = Math.min(worst, Math.hypot(s.x - x, s.y - z));
  }
  return worst >= minDist ? worst : -1;
}

// Desired cast for the current state. Cover and replay (slide with a
// delivery stone) get two sweepers beside the moving stone with
// brush heads ahead of it plus the skip behind the house; aim gets
// exactly one thrower in the delivery slide at the hack stone plus
// the skip; cup, over and every other phase get a skip and an idle
// figure near the house and never a thrower.
function desiredCast(state) {
  const throwerTeam = state.thrower === 'bach' ? 'bach' : 'hong';
  const otherTeam = throwerTeam === 'hong' ? 'bach' : 'hong';
  const shot = state.shotName || null;
  const phase = state.phase || '';
  const stones = aliveStones(state);
  const cast = [];
  const skipZ = state.delivery ? Math.max(-0.62, Math.min(0.62, state.delivery.y * 0.5)) : 0;
  const addSkip = (z, x) => cast.push({
    key: 'skip:' + throwerTeam + ':0', role: 'skip', team: throwerTeam, pose: 'pointing',
    x: x == null ? TEE_X + HOUSE_R + 0.5 : x, z: z == null ? skipZ : z, yaw: Math.PI, phaseAngle: 0,
  });

  const speed = state.delivery ? Math.hypot(state.delivery.vx || 0, state.delivery.vy || 0) : 0;
  const stoneMoving = !!(state.delivery && (shot === 'cover' || speed > 0.12 || (state.delivery.moving && shot !== 'replay')));
  const sliding = stoneMoving && state.delivery;
  if (sliding) {
    const stone = state.delivery;
    const speed = Math.hypot(stone.vx || 0, stone.vy || 0);
    let angle = speed > 0.15 ? Math.atan2(stone.vy || 0, stone.vx || 0) : 0;
    angle = Math.max(-0.6, Math.min(0.6, angle));
    const fwd = { x: Math.cos(angle), z: Math.sin(angle) };
    const side = { x: -Math.sin(angle), z: Math.cos(angle) };
    const basePhase = sweepPhaseAngle(state);
    [1, -1].forEach((sign, slot) => {
      // Swing toward the stone. The default half-cycle puts the
      // near sweeper's brush further out, so the head reads beside
      // the body instead of on the ice in front of the rock.
      const phaseAngle = basePhase + (slot === 0 ? Math.PI : 0);
      const off = Math.sin(phaseAngle) * SWEEP_SWING;
      // Brush just ahead of the stone and a stone-width off the line.
      // Root is the inverse of the pose (brush at local x 0.95, z off).
      let brushX = stone.x + fwd.x * 0.42 + side.x * 0.32 * sign;
      let brushZ = stone.y + fwd.z * 0.42 + side.z * 0.32 * sign;
      for (let step = 0; step < 5; step++) {
        if (clearOfStones(brushX, brushZ, stones, stone, 0.36) >= 0) break;
        brushX += fwd.x * 0.14;
        brushZ += fwd.z * 0.14;
      }
      const x = brushX - fwd.x * 0.95 - side.x * off;
      const z = Math.max(-1.85, Math.min(1.85, brushZ - fwd.z * 0.95 - side.z * off));
      cast.push({
        key: 'sweeper:' + throwerTeam + ':' + slot, role: 'sweeper', team: throwerTeam, pose: 'sweeping',
        x, z, yaw: -angle, phaseAngle,
      });
    });
    // Skip near-side behind the house so the House Cam PiP never
    // occludes the torso in the close broadcast/replay cameras.
    addSkip(shot === 'cover' || shot === 'replay' ? 1.35 : undefined,
      shot === 'cover' || shot === 'replay' ? 37.4 : undefined);
    return cast;
  }

  if (shot === 'aim' || phase === 'aim') {
    const hackStone = (state.aimThrower && state.aimThrower.stone)
      || stones.find((s) => s.atHack)
      || { x: HACK_X, y: 0 };
    // Throwing hand sits at local (1.08, -0.02) in sheet x/y, so the
    // root goes that far behind the hack stone and the hand lands on
    // its handle; the other hand holds the broom as a stabilizer.
    cast.push({
      key: 'thrower:' + throwerTeam + ':0', role: 'thrower', team: throwerTeam, pose: 'delivery',
      x: hackStone.x - 1.08, z: hackStone.y + 0.02, yaw: 0, phaseAngle: 0,
    });
    // Near side of the house, inside the frame. Local +X is the
    // pointing arm; yaw aims it at the draw rest (37.21, -0.14).
    const skipX = 37.15;
    const skipZ = 1.28;
    const aimX = 37.21 - skipX;
    const aimZ = -0.14 - skipZ;
    cast.push({
      key: 'skip:' + throwerTeam + ':0', role: 'skip', team: throwerTeam, pose: 'pointing',
      x: skipX, z: skipZ, yaw: Math.atan2(-aimZ, aimX), phaseAngle: 0,
    });
    return cast;
  }

  if (shot === 'cup') {
    // Cup camera sits on the near side (+Z) looking toward -Z.
    // Local +X is the figure front; yaw -π/2 sends that front to world
    // +Z, toward the camera. Four winners stand on the ice between
    // the hog (29.62) and the house (34.19), clear of every stone.
    // The two inner curl ers flank the walkway trophy and reach for it.
    const spots = [
      { x: 30.45, z: 1.88, pose: 'celebrating' },
      { x: 31.05, z: 2.14, pose: 'lifting-right' },
      { x: 31.95, z: 2.14, pose: 'lifting-left' },
      { x: 32.60, z: 1.90, pose: 'celebrating' },
    ];
    spots.forEach((spot, i) => {
      cast.push({
        key: 'celebrating:' + throwerTeam + ':' + i, role: 'celebrating',
        team: throwerTeam, pose: spot.pose,
        x: spot.x, z: spot.z, yaw: -Math.PI / 2, phaseAngle: 0,
      });
    });
    return cast;
  }
  if (shot === 'replay') {
    addSkip(1.35, 37.4);
    return cast;
  }
  addSkip(0.62);
  cast.push({
    key: 'idle:' + otherTeam + ':0', role: 'idle', team: otherTeam, pose: 'idle',
    x: TEE_X + HOUSE_R + 0.5, z: -0.95, yaw: Math.PI, phaseAngle: 0,
  });
  return cast;
}

function boxRecord(box) {
  const r = (n) => Math.round(n * 10000) / 10000;
  return {
    min: [r(box.min.x), r(box.min.y), r(box.min.z)],
    max: [r(box.max.x), r(box.max.y), r(box.max.z)],
  };
}

// Sync the people group to the game state: figures are created or
// reused keyed by role + team (+ slot for the two sweepers), extras
// are removed, and one record per person is returned with world
// AABBs for every part, the brush head and the whole figure. Sheet
// coordinates: record x/z are world X/Z, yaw is rotation.y.
function syncCurlers3D(group, state) {
  if (!group) return [];
  const safeState = state || {};
  if (!group.userData.__curlers3D) group.userData.__curlers3D = new Map();
  const figures = group.userData.__curlers3D;
  const cosmetics = cosmeticsForState(safeState);
  const cast = desiredCast(safeState);
  const wanted = new Set();
  const placed = [];
  for (const spec of cast) {
    wanted.add(spec.key);
    let figure = figures.get(spec.key);
    // FIX2 F6: re-equipping a jacket pattern rebuilds the Hong figures
    // so the new trim is really on the model, not just in the panel.
    if (figure && spec.team === 'hong'
      && figure.userData.cosmeticKey !== cosmetics.jacket.id) {
      group.remove(figure);
      figures.delete(spec.key);
      figure = null;
    }
    if (!figure) {
      figure = createCurler3D(spec.team, spec.role, safeState.broomStyleId, cosmetics);
      figures.set(spec.key, figure);
    }
    if (figure.parent !== group) group.add(figure);
    figure.position.set(spec.x, 0, spec.z);
    figure.rotation.set(0, spec.yaw, 0);
    applyPose(figure, spec.pose, spec.phaseAngle, safeState.broomStyleId);
    placed.push({ spec, figure });
  }
  for (const [key, figure] of [...figures]) {
    if (!wanted.has(key)) {
      group.remove(figure);
      figures.delete(key);
    }
  }
  group.updateWorldMatrix(true, true);
  return placed.map(({ spec, figure }) => {
    const parts = figure.userData.parts;
    const partGroups = {
      head: parts.head,
      torso: parts.torso,
      leftLeg: parts.leftLeg.group,
      rightLeg: parts.rightLeg.group,
      broom: parts.broom.group.visible ? parts.broom.group : null,
      leftArm: parts.leftArm.group,
      rightArm: parts.rightArm.group,
    };
    const partBoxes = {};
    const whole = new THREE.Box3();
    for (const [name, partGroup] of Object.entries(partGroups)) {
      if (!partGroup) { partBoxes[name] = null; continue; }
      const box = new THREE.Box3().setFromObject(partGroup, true);
      partBoxes[name] = boxRecord(box);
      whole.union(box);
    }
    const broomHead = parts.broom.group.visible
      ? boxRecord(new THREE.Box3().setFromObject(parts.broom.brush, true))
      : null;
    return {
      role: spec.role,
      team: spec.team,
      pose: spec.pose,
      x: Math.round(spec.x * 10000) / 10000,
      z: Math.round(spec.z * 10000) / 10000,
      yaw: Math.round(spec.yaw * 10000) / 10000,
      heightM: Math.round((whole.max.y - whole.min.y) * 10000) / 10000,
      // Whole-figure extents (3D FIX3 item 5): the delivery slide is
      // elongated along sheet x, so lengthM is the toe-to-hand span
      // the aim >= 220 px gate projects; depthM is the z span.
      lengthM: Math.round((whole.max.x - whole.min.x) * 10000) / 10000,
      depthM: Math.round((whole.max.z - whole.min.z) * 10000) / 10000,
      shoulderM: SHOULDER_W,
      waistM: WAIST_W,
      headDiameterM: HEAD_D,
      shoulderHeadRatio: Math.round((SHOULDER_W / HEAD_D) * 10000) / 10000,
      waistHeadRatio: Math.round((WAIST_W / HEAD_D) * 10000) / 10000,
      jacketPattern: spec.team === 'hong' ? cosmetics.jacket.id : null,
      jacketAccent: spec.team === 'hong' ? cosmetics.jacket.accent : null,
      broomHeadId: safeState.broomStyleId || cosmetics.broom.id,
      parts: partBoxes,
      broomHead,
      bboxWorld: boxRecord(whole),
    };
  });
}
