/** Shot Replay stores the granite, not a video: every resting pose of the last stone. */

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
  state.replay.cursor = 0;
  state.replay.playing = true;
  state.replay.savedPhase = state.phase === 'replay' ? state.replay.savedPhase : state.phase;
  state.replay.hold = {
    stones: state.stones,
    trails: state.trails,
    sweepHeat: state.sweepHeat,
    sweeping: state.sweeping,
    particles: state.particles,
    impacts: state.impacts,
  };
  state.phase = 'replay';
  applyReplayFrame(state, replay.frames[0]);
  return true;
}

export function stepShotReplay(state, dt) {
  const replay = state.replay;
  if (!replay || !replay.playing) return false;
  replay.cursor += dt * 60 * (replay.speed || 1);
  const last = replay.frames.length - 1;
  if (replay.cursor >= last) {
    applyReplayFrame(state, replay.frames[last]);
    stopShotReplay(state);
    return false;
  }
  const i = replay.cursor | 0;
  applyReplayFrame(state, replay.frames[i]);
  return true;
}

export function stopShotReplay(state) {
  const replay = state.replay;
  if (!replay) return;
  replay.playing = false;
  if (replay.hold) {
    state.stones = replay.hold.stones;
    state.trails = replay.hold.trails;
    state.sweepHeat = replay.hold.sweepHeat;
    state.sweeping = false;
    state.particles = replay.hold.particles;
    state.impacts = replay.hold.impacts;
  }
  state.phase = replay.savedPhase || 'aim';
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
