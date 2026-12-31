/** F5 MULTI-ANGLE SLOW-MO REPLAY: the last throw, three cameras.
 *
 * Every delivery is recorded frame by frame (replay.js) together with
 * its real impact marks (frame, position, power from the collision
 * solver). Playback is a camera-switch state machine over that
 * recording, not a fake label:
 *   CAM 1 BROADCAST 2.00x  the run down the sheet, broadcast rig
 *   CAM 2 HOUSE     0.25x  slow motion through the impact window
 *                          (24 recorded frames either side of the
 *                          first granite contact), house top-down rig
 *   CAM 3 STONE     0.50x  stone-follow run-out to rest
 * A throw with no contact (a draw) still gets all three angles: the
 * slow window centres on the arrival frame (delivery stone entering
 * the house / closest approach to the tee), so the settle is the
 * slow-motion moment instead. Stone poses are interpolated between
 * recorded frames, so 0.25x glides instead of stepping at 15 fps.
 *
 * Display follows FIX2 G/H: on the replay shot the ONLY F5 UI is one
 * 40 px chip (slow-mo badge + "CAM 2 · HOUSE · 0.25×"); the depth
 * story is the camera switch itself and the standing crowd behind it.
 * Pure logic + canvas chip, no THREE/DOM at import time, so the Node
 * playthrough can assert the plan, speeds and label directly.
 */

// One chip, top-left under the replay legend (bubble y64..152,
// legend y160..196): clear of house, stones and people in the
// top-down replay frame, inside the <=26% opaque budget.
export const MULTICAM_CHIP_RECT = Object.freeze({ x: 12, y: 204, w: 264, h: 40 });

export const MULTICAM_CAMS = Object.freeze([
  Object.freeze({ n: 1, id: 'broadcast', name: 'BROADCAST', rig: 'broadcast', speed: 2 }),
  Object.freeze({ n: 2, id: 'house', name: 'HOUSE', rig: 'replay', speed: 0.25 }),
  Object.freeze({ n: 3, id: 'stone', name: 'STONE', rig: 'live-follow', speed: 0.5 }),
]);

// Recorded frames either side of first contact shown at 0.25x
// (48 frames at 60 fps recording = 0.8 s of granite, 3.2 s on screen).
export const SLOWMO_HALF_WINDOW = 24;
// Broadcast edit trims: at most this many recorded frames of run-in
// before the slow window and run-out after it, so a long takeout
// replay stays near ten seconds instead of replaying the whole slide.
export const MULTICAM_RUN_IN_FRAMES = 330;
export const MULTICAM_RUN_OUT_FRAMES = 120;

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function num(v, fallback) { return Number.isFinite(v) ? v : fallback; }
function round(v, places) {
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

/**
 * Note one real collision from the physics step. `frame` is the index
 * of the recorded frame that first shows the contact, so the slow-mo
 * window can centre on it exactly.
 */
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

/**
 * Arrival frame for a no-contact throw: the first recorded frame the
 * delivery stone is inside the house, else its closest approach to
 * the tee, else 75% of the recording. Reads the recorded poses, so
 * the slow window follows the real settle.
 */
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

/**
 * The three-camera playback plan over `totalFrames` recorded frames.
 * Segments are contiguous and cover the broadcast edit
 * [editFrom, editTo] of the recording; CAM 2 is the 0.25x
 * window centred on the impact (or arrival) frame. Short recordings
 * shrink the window but never drop a camera while frames allow.
 */
export function multicamPlan(totalFrames, impactFrame) {
  const last = Math.max(0, Math.round(num(totalFrames, 0)) - 1);
  const centre = clamp(Math.round(num(impactFrame, last * 0.75)), 0, last);
  const half = Math.min(SLOWMO_HALF_WINDOW, Math.max(4, Math.floor(last / 4)));
  let slowFrom = clamp(centre - half, 0, last);
  let slowTo = clamp(centre + half, 0, last);
  // Keep a visible broadcast run-in and stone-follow run-out when the
  // recording is long enough to afford them.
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
    // (frames were recorded one per 1/60 s step).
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

/**
 * Finalise a recording once the throw rests: total frames, impact /
 * arrival centre and the playback plan. `frames` may be omitted for a
 * staged scene that only knows its simulated step counts.
 */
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

/**
 * Advance playback by dt screen-seconds at the current segment speed
 * (0.25x inside the impact window). Returns the live segment, or null
 * when the recording is exhausted.
 */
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

/**
 * Chip info for the HUD: only while a replay is on screen (staged
 * replay shot or live phase 'replay') and only from a real recording
 * ledger — never a faked label. The staged shot freezes at the
 * impact centre, which is CAM 2 by construction of the plan.
 */
export function multicamInfoForState(state) {
  if (!state) return null;
  const rec = state.replayMulticam
    || (state.replay && state.replay.multicam) || null;
  if (!rec || !Array.isArray(rec.plan) || !rec.plan.length) return null;
  const onReplay = state.shotName === 'replay' || state.phase === 'replay';
  if (!onReplay) return null;
  const seg = multicamSegmentAt(rec.plan, rec.cursor);
  if (!seg) return null;
  return {
    cam: seg.cam,
    camId: seg.camId,
    name: seg.name,
    rig: seg.rig,
    speed: seg.speed,
    label: seg.label,
    slowmo: seg.speed < 1,
    hasImpact: !!rec.hasImpact,
    impactFrame: rec.impactFrame,
    centreFrame: rec.centreFrame,
    totalFrames: rec.totalFrames,
    cursor: round(rec.cursor, 2),
    impacts: rec.impacts.length,
    impactPower: rec.impactPower || 0,
    plan: rec.plan.map((s) => ({
      cam: s.cam, camId: s.camId, label: s.label, speed: s.speed,
      from: s.from, to: s.to, seconds: s.seconds,
    })),
    rect: { ...MULTICAM_CHIP_RECT },
  };
}

/**
 * Draw the one 40 px chip: slow-mo badge (rewind triangles + red
 * record dot while slow) and the camera-switch label. `record` gets
 * the label text entry for the HUD no-truncation gate, same contract
 * as the ice-report chip. Returns the info rect.
 */
export function drawMulticamChip(g, info, rect, record) {
  const r = rect || MULTICAM_CHIP_RECT;
  if (!g || !info) return r;
  g.save();
  const rad = 9;
  g.beginPath();
  g.moveTo(r.x + rad, r.y);
  g.lineTo(r.x + r.w - rad, r.y);
  g.quadraticCurveTo(r.x + r.w, r.y, r.x + r.w, r.y + rad);
  g.lineTo(r.x + r.w, r.y + r.h - rad);
  g.quadraticCurveTo(r.x + r.w, r.y + r.h, r.x + r.w - rad, r.y + r.h);
  g.lineTo(r.x + rad, r.y + r.h);
  g.quadraticCurveTo(r.x, r.y + r.h, r.x, r.y + r.h - rad);
  g.lineTo(r.x, r.y + rad);
  g.quadraticCurveTo(r.x, r.y, r.x + rad, r.y);
  g.closePath();
  g.fillStyle = 'rgba(58,16,12,0.94)';
  g.fill();
  g.lineWidth = 1.5;
  g.strokeStyle = info.slowmo ? '#F2D16B' : '#C9A227';
  g.stroke();
  // Slow-mo badge: two rewind triangles in a gold ring; the ring
  // fills red while playback is actually slowed.
  const bx = r.x + 21;
  const by = r.y + r.h / 2;
  g.beginPath();
  g.arc(bx, by, 13, 0, Math.PI * 2);
  g.fillStyle = info.slowmo ? '#C81E3A' : 'rgba(201,162,39,0.25)';
  g.fill();
  g.lineWidth = 1.5;
  g.strokeStyle = '#F2D16B';
  g.stroke();
  g.fillStyle = '#FFF8EC';
  for (const dx of [-6, 1]) {
    g.beginPath();
    g.moveTo(bx + dx + 6, by - 6);
    g.lineTo(bx + dx + 6, by + 6);
    g.lineTo(bx + dx - 2, by);
    g.closePath();
    g.fill();
  }
  const label = info.label || multicamLabel(info.camId);
  g.font = '800 18px system-ui, Arial, Helvetica, sans-serif';
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.fillStyle = '#FFF8EC';
  const maxW = r.w - 48;
  g.fillText(label, r.x + 42, by + 1, maxW);
  if (record) {
    const w = Math.min(g.measureText(label).width, maxW);
    record(label, r.x + 42, by + 1, 18, maxW, w);
  }
  g.restore();
  return r;
}
