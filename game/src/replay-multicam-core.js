/** Replay multicam core: CAM 1 run-in, CAM 2 house at 0.25x through */
export const MULTICAM_CHIP_RECT = Object.freeze({ x: 12, y: 204, w: 264, h: 40 });

export const MULTICAM_CAMS = Object.freeze([
  Object.freeze({ n: 1, id: 'broadcast', name: 'BROADCAST', rig: 'broadcast', speed: 2 }),
  Object.freeze({ n: 2, id: 'house', name: 'HOUSE', rig: 'replay', speed: 0.25 }),
  Object.freeze({ n: 3, id: 'stone', name: 'STONE', rig: 'live-follow', speed: 0.5 }),
]);

// Recorded frames either side of first contact shown at 0.25x
export const SLOWMO_HALF_WINDOW = 24;
// Broadcast edit trims: at most this many recorded frames of run-in
export const MULTICAM_RUN_IN_FRAMES = 330;
export const MULTICAM_RUN_OUT_FRAMES = 120;

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function num(v, fallback) { return Number.isFinite(v) ? v : fallback; }
export function round(v, places) {
  const f = 10 ** places;
  return Math.round(v * f) / f;
}

export function camById(id) {
  return MULTICAM_CAMS.find((c) => c.id === id) || MULTICAM_CAMS[0];
}

/** "CAM 2 · HOUSE · 0.25×" — the exact broadcast switch label. */
export function multicamLabel(cam) {
  const c = typeof cam === 'string' ? camById(cam) : (cam || MULTICAM_CAMS[1]);
  return `CAM ${c.n} · ${c.name} · ${c.speed.toFixed(2)}×`;
}

/** Fresh recording ledger for one delivery. */
export function createMulticamRecording(meta = {}) {
  return {
    deliveryId: meta.deliveryId != null ? meta.deliveryId : null,
    team: meta.team || null,
    callId: meta.callId || null,
    impacts: [],
    impactFrame: null,
    impactPower: 0,
    totalFrames: 0,
    plan: null,
    cursor: 0,
    cam: null,
    speed: 1,
    label: '',
    playing: false,
    finished: false,
    switches: 0,
  };
}

export function ensureMulticam(state) {
  if (!state) return createMulticamRecording();
  if (!state.replay) state.replay = { frames: [], cursor: 0, playing: false };
  if (!state.replay.multicam || !Array.isArray(state.replay.multicam.impacts)) {
    state.replay.multicam = createMulticamRecording();
  }
  return state.replay.multicam;
}

/** Start recording a new throw (called from beginDelivery). */
export function beginMulticamRecording(state, meta = {}) {
  const rec = createMulticamRecording(meta);
  if (state) {
    if (!state.replay) state.replay = { frames: [], cursor: 0, playing: false };
    state.replay.multicam = rec;
    state.replayMulticam = rec;
  }
  return rec;
}

/** Note one real collision from the physics step. `frame` is the index */
export function noteMulticamImpact(state, impact, frame) {
  const rec = ensureMulticam(state);
  if (!impact) return rec;
  const entry = {
    frame: Math.max(0, Math.round(num(frame, 0))),
    x: round(num(impact.x, 0), 3),
    y: round(num(impact.y, 0), 3),
    power: round(num(impact.power, 0), 3),
  };
  rec.impacts.push(entry);
  if (rec.impactFrame == null) {
    rec.impactFrame = entry.frame;
    rec.impactPower = entry.power;
  }
  return rec;
}

/** Arrival frame for a no-contact throw: the first recorded frame the */
export function arrivalFrame(frames, deliveryId, teeX = 36.02, houseR = 1.829) {
  if (!Array.isArray(frames) || !frames.length) return 0;
  let best = -1;
  let bestDist = Infinity;
  for (let i = 0; i < frames.length; i++) {
    const stones = frames[i].stones || [];
    const stone = deliveryId != null
      ? stones.find((s) => s.id === deliveryId)
      : stones[stones.length - 1];
    if (!stone || !stone.alive) continue;
    const d = Math.hypot(stone.x - teeX, stone.y);
    if (d < bestDist) { bestDist = d; best = i; }
    if (d <= houseR) return i;
  }
  if (best >= 0 && bestDist <= houseR * 2.2) return best;
  return Math.round((frames.length - 1) * 0.75);
}

/** The three-camera playback plan over `totalFrames` recorded frames. */
export function multicamPlan(totalFrames, impactFrame) {
  const last = Math.max(0, Math.round(num(totalFrames, 0)) - 1);
  const centre = clamp(Math.round(num(impactFrame, last * 0.75)), 0, last);
  const half = Math.min(SLOWMO_HALF_WINDOW, Math.max(4, Math.floor(last / 4)));
  let slowFrom = clamp(centre - half, 0, last);
  let slowTo = clamp(centre + half, 0, last);
  // Keep a visible broadcast run-in and stone-follow run-out when the
  if (last >= 90) {
    slowFrom = clamp(slowFrom, 24, last - 48);
    slowTo = clamp(Math.max(slowTo, slowFrom + 24), slowFrom + 12, last - 18);
  }
  const editFrom = Math.max(0, slowFrom - MULTICAM_RUN_IN_FRAMES);
  const editTo = Math.min(last, slowTo + MULTICAM_RUN_OUT_FRAMES);
  const bounds = [
    { cam: MULTICAM_CAMS[0], from: editFrom, to: slowFrom },
    { cam: MULTICAM_CAMS[1], from: slowFrom, to: slowTo },
    { cam: MULTICAM_CAMS[2], from: slowTo, to: editTo },
  ];
  return bounds.map((seg) => ({
    camId: seg.cam.id,
    cam: seg.cam.n,
    name: seg.cam.name,
    rig: seg.cam.rig,
    speed: seg.cam.speed,
    label: multicamLabel(seg.cam),
    from: seg.from,
    to: seg.to,
    // Screen seconds this segment takes at its playback speed
    seconds: round(Math.max(0, seg.to - seg.from) / 60 / seg.cam.speed, 3),
  }));
}

/** Segment (and therefore camera + speed + label) at a cursor. */
export function multicamSegmentAt(plan, cursor) {
  if (!Array.isArray(plan) || !plan.length) return null;
  const c = num(cursor, 0);
  for (const seg of plan) {
    if (c < seg.to || seg === plan[plan.length - 1]) return seg;
  }
  return plan[plan.length - 1];
}

/** Finalise a recording once the throw rests: total frames, impact / */
export function finalizeMulticam(state, meta = {}) {
  const rec = ensureMulticam(state);
  const frames = meta.frames || (state && state.replay && state.replay.frames) || [];
  rec.totalFrames = Math.max(0, Math.round(num(meta.totalFrames, frames.length)));
  if (meta.deliveryId != null) rec.deliveryId = meta.deliveryId;
  if (meta.team) rec.team = meta.team;
  if (meta.callId) rec.callId = meta.callId;
  if (meta.grade) rec.grade = meta.grade;
  if (Array.isArray(meta.impacts) && meta.impacts.length && !rec.impacts.length) {
    for (const impact of meta.impacts) noteMulticamImpact(state, impact, impact.frame);
  }
  rec.hasImpact = rec.impactFrame != null;
  rec.centreFrame = rec.hasImpact
    ? rec.impactFrame
    : arrivalFrame(frames, rec.deliveryId, meta.teeX, meta.houseR);
  if (!frames.length && meta.centreFrame != null) {
    rec.centreFrame = clamp(Math.round(meta.centreFrame), 0,
      Math.max(0, rec.totalFrames - 1));
    rec.hasImpact = meta.hasImpact != null ? !!meta.hasImpact : rec.hasImpact;
  }
  rec.plan = multicamPlan(rec.totalFrames, rec.centreFrame);
  rec.editFrom = rec.plan[0].from;
  rec.editTo = rec.plan[rec.plan.length - 1].to;
  rec.cursor = rec.editFrom;
  rec.cam = null;
  setMulticamCursor(rec, rec.editFrom);
  if (state) state.replayMulticam = rec;
  return rec;
}

/** Move the playback cursor; updates cam/speed/label, counts switches. */
export function setMulticamCursor(rec, cursor) {
  if (!rec || !Array.isArray(rec.plan) || !rec.plan.length) return null;
  const lo = rec.plan[0].from;
  const hi = rec.plan[rec.plan.length - 1].to;
  rec.cursor = clamp(num(cursor, lo), lo, hi);
  const seg = multicamSegmentAt(rec.plan, rec.cursor);
  if (seg && rec.cam !== seg.camId) {
    if (rec.cam != null) rec.switches = (rec.switches || 0) + 1;
    rec.cam = seg.camId;
    rec.camN = seg.cam;
    rec.rig = seg.rig;
    rec.speed = seg.speed;
    rec.label = seg.label;
  }
  return seg;
}

/** Advance playback by dt screen-seconds at the current segment speed */
export function advanceMulticam(rec, dt) {
  if (!rec || !rec.plan) return null;
  const seg = multicamSegmentAt(rec.plan, rec.cursor);
  if (!seg) return null;
  const next = rec.cursor + Math.max(0, num(dt, 0)) * 60 * seg.speed;
  const editTo = rec.plan[rec.plan.length - 1].to;
  if (next >= editTo) {
    setMulticamCursor(rec, editTo);
    rec.playing = false;
    rec.finished = true;
    return null;
  }
  return setMulticamCursor(rec, next);
}

/** Chip info for the HUD: only while a replay is on screen (staged */
