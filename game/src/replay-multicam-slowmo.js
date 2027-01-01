/** Replay multicam chip, on the multicam core state machine. */
import {
  MULTICAM_CHIP_RECT, MULTICAM_CAMS, SLOWMO_HALF_WINDOW,
  MULTICAM_RUN_IN_FRAMES, MULTICAM_RUN_OUT_FRAMES, camById, multicamLabel,
  createMulticamRecording, ensureMulticam, beginMulticamRecording,
  noteMulticamImpact, arrivalFrame, multicamPlan, multicamSegmentAt,
  finalizeMulticam, setMulticamCursor, advanceMulticam, round,
} from './replay-multicam-core.js';

export {
  MULTICAM_CHIP_RECT, MULTICAM_CAMS, SLOWMO_HALF_WINDOW,
  MULTICAM_RUN_IN_FRAMES, MULTICAM_RUN_OUT_FRAMES, camById, multicamLabel,
  createMulticamRecording, ensureMulticam, beginMulticamRecording,
  noteMulticamImpact, arrivalFrame, multicamPlan, multicamSegmentAt,
  finalizeMulticam, setMulticamCursor, advanceMulticam,
};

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
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  const maxW = r.w - 56;
  // FIX7 PART3 sweep-save badge: CAM line over SWEEP SAVE deltas,
  // both at readable size inside the 380x52 chip.
  const cut = label.indexOf(' \u00b7 SWEEP SAVE');
  if (cut > 0 && r.h >= 48) {
    const line1 = label.slice(0, cut);
    const line2 = label.slice(cut + 3);
    g.font = '800 18px system-ui, Arial, Helvetica, sans-serif';
    g.fillStyle = '#FFF8EC';
    g.fillText(line1, r.x + 44, r.y + 17, maxW);
    if (record) record(line1, r.x + 44, r.y + 17, 18, maxW,
      Math.min(g.measureText(line1).width, maxW));
    g.font = '800 15px system-ui, Arial, Helvetica, sans-serif';
    g.fillStyle = '#F2D16B';
    g.fillText(line2, r.x + 44, r.y + 38, maxW);
    if (record) record(line2, r.x + 44, r.y + 38, 15, maxW,
      Math.min(g.measureText(line2).width, maxW));
  } else {
    g.font = '800 18px system-ui, Arial, Helvetica, sans-serif';
    g.fillStyle = '#FFF8EC';
    g.fillText(label, r.x + 42, by + 1, maxW);
    if (record) {
      const w = Math.min(g.measureText(label).width, maxW);
      record(label, r.x + 42, by + 1, 18, maxW, w);
    }
  }
  g.restore();
  return r;
}
