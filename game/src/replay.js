/** Shot Replay stores the granite, not a video: every resting pose of the last stone.
 *
 * FIX2 F5: playback is the multicam slow-mo state machine from
 * replay-multicam-slowmo.js -- CAM 1 broadcast run-in, CAM 2 house
 * top-down at 0.25x through the recorded impact window, CAM 3
 * stone-follow run-out. Rig, speed and switch label follow the
 * segment the cursor is in; poses interpolate between recorded
 * frames so slow motion glides instead of stepping. */

import {
  advanceMulticam, ensureMulticam, finalizeMulticam, setMulticamCursor,
} from './replay-multicam-slowmo.js';

export function recordReplayFrame(replay, state) {
  const stones = [];
  for (let i = 0; i < state.stones.length; i++) {
    const s = state.stones[i];
    stones.push({
      id: s.id,
      team: s.team,
      x: s.x,
      y: s.y,
      vx: s.vx,
      vy: s.vy,
      spin: s.spin,
      handle: s.handle,
      r: s.r,
      alive: s.alive,
      moving: s.moving,
    });
  }
  const trail = state.activeTrail;
  replay.frames.push({
    stones,
    sweeping: !!state.sweeping,
    heat: state.sweepHeat || 0,
    trailLength: trail ? trail.points.length : 0,
  });
}

export function startShotReplay(state) {
  const replay = state.replay;
  if (!replay || !replay.frames.length) return false;
  // F5: (re)build the three-camera plan from the recorded throw --
  // impact marks noted live, or the arrival frame for a draw.
  const rec = ensureMulticam(state);
  if (!rec.plan || rec.totalFrames !== replay.frames.length) {
    finalizeMulticam(state, { totalFrames: replay.frames.length });
  }
  rec.playing = true;
  rec.finished = false;
  rec.switches = 0;
  rec.cam = null;
  setMulticamCursor(rec, rec.editFrom || 0);
  state.replayMulticam = rec;
  state.replay.cursor = rec.cursor;
  state.replay.playing = true;
  state.replay.speed = rec.speed;
  state.replay.savedPhase = state.phase === 'replay' ? state.replay.savedPhase : state.phase;
  state.replay.savedCameraId = state.phase === 'replay'
    ? state.replay.savedCameraId : (state.cameraId || 'broadcast');
  state.replay.hold = {
    stones: state.stones,
    trails: state.trails,
    sweepHeat: state.sweepHeat,
    sweeping: state.sweeping,
    particles: state.particles,
    impacts: state.impacts,
  };
  state.phase = 'replay';
  state.cameraId = rec.rig;
  applyReplayCursor(state, rec.cursor);
  return true;
}

export function stepShotReplay(state, dt) {
  const replay = state.replay;
  if (!replay || !replay.playing) return false;
  const rec = ensureMulticam(state);
  if (!rec.plan) finalizeMulticam(state, { totalFrames: replay.frames.length });
  // Advance at the current camera's speed: 1.5x broadcast, 0.25x
  // through the impact window, 0.5x stone-follow run-out.
  const seg = advanceMulticam(rec, dt);
  replay.cursor = rec.cursor;
  replay.speed = rec.speed;
  state.cameraId = rec.rig;
  applyReplayCursor(state, rec.cursor);
  if (!seg) {
    stopShotReplay(state);
    return false;
  }
  return true;
}

export function stopShotReplay(state) {
  const replay = state.replay;
  if (!replay) return;
  replay.playing = false;
  if (replay.multicam) replay.multicam.playing = false;
  if (replay.hold) {
    state.stones = replay.hold.stones;
    state.trails = replay.hold.trails;
    state.sweepHeat = replay.hold.sweepHeat;
    state.sweeping = false;
    state.particles = replay.hold.particles;
    state.impacts = replay.hold.impacts;
  }
  state.cameraId = replay.savedCameraId || 'broadcast';
  state.phase = replay.savedPhase || 'aim';
}

/** Pose at a fractional cursor, interpolated between recorded frames. */
function applyReplayCursor(state, cursor) {
  const frames = state.replay.frames;
  if (!frames.length) return;
  const last = frames.length - 1;
  const c = Math.max(0, Math.min(last, cursor));
  const i = Math.floor(c);
  const j = Math.min(last, i + 1);
  const t = c - i;
  const a = frames[i];
  const b = frames[j];
  if (t <= 0 || i === j) {
    applyReplayFrame(state, a);
  } else {
    const byId = new Map(b.stones.map((stone) => [stone.id, stone]));
    const stones = a.stones.map((stone) => {
      const o = byId.get(stone.id);
      if (!o) return { ...stone };
      return {
        ...stone,
        x: stone.x + (o.x - stone.x) * t,
        y: stone.y + (o.y - stone.y) * t,
        vx: stone.vx + (o.vx - stone.vx) * t,
        vy: stone.vy + (o.vy - stone.vy) * t,
        alive: t < 0.5 ? stone.alive : o.alive,
        moving: stone.moving || o.moving,
      };
    });
    applyReplayFrame(state, {
      stones,
      sweeping: a.sweeping,
      heat: a.heat + (b.heat - a.heat) * t,
      trailLength: Math.round(a.trailLength + (b.trailLength - a.trailLength) * t),
    });
  }
  // CAM 3 stone-follow target: the delivery stone's replayed pose.
  const rec = state.replay.multicam;
  if (rec && rec.deliveryId != null) {
    state.replayFollowStone = state.stones.find((stone) => stone.id === rec.deliveryId) || null;
  }
}

function applyReplayFrame(state, frame) {
  state.stones = frame.stones;
  state.sweeping = frame.sweeping;
  state.sweepHeat = frame.heat;
  const trail = state.replay && state.replay.trail;
  if (trail) {
    const n = Math.max(2, Math.min(trail.points.length, frame.trailLength));
    state.trails = [{ ...trail, points: trail.points.slice(0, n), alpha: 1, fresh: true }];
  }
}
