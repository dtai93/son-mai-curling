/** Tết Cup 2027: 5-stage bracket, lì xì envelope unlocks (3 brooms x 3 jackets), firecracker/fireworks celebration, trống drum on hammer change. */

import { RIVAL_SKIPS } from './data-skips.js';
import { mulberry32 } from './random.js';
import { SANS, roundRect, text } from './theme.js';
import { noteBox } from './layout-log.js';

// Five stages along the tour route; each stage is one match against
// the named skip at that stop (Hội An final vs Sơn, on warm Hội An ice).
export const TET_STAGES = [
  { id: 'cuu-long', name: 'Cửu Long', label: 'OPENING', skip: 'mai', hallId: 'cuu-long' },
  { id: 'ha-noi', name: 'Hà Nội', label: 'QUARTER', skip: 'khoi', hallId: 'ha-noi' },
  { id: 'da-lat', name: 'Đà Lạt', label: 'SEMI', skip: 'tung', hallId: 'da-lat' },
  { id: 'hue', name: 'Huế', label: 'IMPERIAL', skip: 'hung', hallId: 'hue' },
  { id: 'hoi-an', name: 'Hội An', label: 'FINAL', skip: 'son', hallId: 'hoi-an', final: true },
];

// Lì xì unlocks: 3 broom styles x 3 jacket patterns. Winning stage n
// opens that row's envelopes up to the stage; the final opens all 9.
export const LI_XI_BROOMS = ['Gold-Leaf', 'Bamboo', 'Jade'];
export const LI_XI_JACKETS = ['Lacquer Red', 'Jade Green', 'Imperial Gold'];
export const LI_XI_UNLOCKS = LI_XI_BROOMS.flatMap((broom, r) =>
  LI_XI_JACKETS.map((jacket, c) => ({
    id: `lixi-${r}-${c}`,
    broom,
    jacket,
    name: `${broom} broom · ${jacket} jacket`,
    stage: Math.min(TET_STAGES.length - 1, r + c),
  })));

export function createTetCup(seed) {
  return {
    name: 'TẾT CUP 2027',
    seed: (seed || 0) >>> 0,
    stage: 0,
    stages: TET_STAGES.map((stage) => ({ ...stage })),
    results: [],
    unlocks: [],
    champion: null,
    complete: false,
  };
}

/** Envelopes a win at `stage` opens (deterministic, cumulative). */
export function liXiForStage(stage) {
  return LI_XI_UNLOCKS.filter((unlock) => unlock.stage <= stage).map((unlock) => unlock.id);
}

/** Record one stage result; a win awards its lì xì unlocks and
 * advances the bracket. Returns the newly opened envelope ids. */
export function recordTetResult(cup, result) {
  const stage = TET_STAGES[Math.min(cup.stage, TET_STAGES.length - 1)];
  const won = result && result.winner === 'hong';
  cup.results.push({
    stage: cup.stage,
    stop: stage.name,
    skip: stage.skip,
    winner: result && result.winner,
    hong: result && result.hong,
    bach: result && result.bach,
  });
  if (Array.isArray(cup.ladder)) {
    const row = cup.ladder.find((entry) => entry.skip === stage.skip);
    if (row) row.result = won
      ? `${stage.final ? 'FINAL ' : ''}W ${result.hong}–${result.bach}`
      : `L ${result.hong}–${result.bach}`;
  }
  const fresh = [];
  if (won) {
    for (const id of liXiForStage(cup.stage)) {
      if (cup.unlocks.indexOf(id) < 0) {
        cup.unlocks.push(id);
        fresh.push(id);
      }
    }
    if (cup.stage >= TET_STAGES.length - 1) {
      cup.complete = true;
      cup.champion = 'hong';
    } else {
      cup.stage += 1;
    }
  } else if (cup.stage >= TET_STAGES.length - 1) {
    cup.complete = true;
    cup.champion = result && result.winner;
  }
  cup.match = cup.stage;
  return fresh;
}

/** The playable cup: Tết bracket plus the 8-skip roster ladder the
 * tour cards read. One object, so progress can never disagree. */
export function createLacquerCup(seed) {
  const cup = createTetCup(seed);
  cup.match = 0;
  cup.skips = TET_STAGES.map((stage) => stage.skip);
  cup.halls = TET_STAGES.map((stage) => stage.hallId);
  cup.roundNames = TET_STAGES.map((stage) => `${stage.name} ${stage.label}`);
  cup.ladder = RIVAL_SKIPS.map((skip) => ({
    skip: skip.id, name: skip.name.toUpperCase(), hall: skip.stop, result: '',
  }));
  return cup;
}

export function recordMatchResult(cup, result) {
  return recordTetResult(cup, result);
}

/** recordTetResult already advanced the bracket; pending = more stages. */
export function advanceTournamentBracket(cup) {
  return !cup.complete;
}

export function cupSkipId(cup) {
  return tetStageSkipId(cup);
}

export function cupHallId(cup) {
  return tetStageHallId(cup);
}

export function tetStageSkipId(cup) {
  const stage = TET_STAGES[Math.max(0, Math.min(TET_STAGES.length - 1, cup ? cup.stage : 0))];
  return stage.skip;
}

export function tetStageHallId(cup) {
  const stage = TET_STAGES[Math.max(0, Math.min(TET_STAGES.length - 1, cup ? cup.stage : 0))];
  return stage.hallId;
}

// --- Celebration particles: firecrackers, fireworks, red-gold confetti.
export function createCelebration(seed, count, width, height) {
  const rand = mulberry32(((seed || 1) >>> 0) + 2027);
  const kinds = ['firework', 'firecracker', 'confetti'];
  const colors = ['#F2D16B', '#D7263D', '#FFF3D6', '#1FA88B', '#E65100'];
  const particles = [];
  const n = count || 140;
  for (let i = 0; i < n; i++) {
    const kind = kinds[i % kinds.length];
    const burstX = (0.15 + 0.7 * rand()) * (width || 1280);
    const burstY = (0.12 + 0.4 * rand()) * (height || 800);
    const angle = rand() * Math.PI * 2;
    const speed = kind === 'confetti' ? 30 + rand() * 60 : 90 + rand() * 220;
    particles.push({
      kind,
      x: kind === 'confetti' ? rand() * (width || 1280) : burstX,
      y: kind === 'confetti' ? rand() * (height || 800) * 0.5 : burstY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - (kind === 'confetti' ? 0 : 60),
      life: 0.6 + rand() * 0.9,
      size: kind === 'confetti' ? 4 + rand() * 5 : 2 + rand() * 3,
      color: colors[(rand() * colors.length) | 0],
      spin: rand() * Math.PI * 2,
    });
  }
  return particles;
}

export function stepCelebration(particles, dt) {
  for (const p of particles) {
    p.life -= dt;
    p.vy += (p.kind === 'confetti' ? 55 : 190) * dt;
    p.vx *= p.kind === 'confetti' ? 0.995 : 0.985;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.spin += dt * 6;
  }
  return particles.filter((p) => p.life > 0);
}

export function paintCelebration(ctx, particles) {
  ctx.save();
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
    ctx.fillStyle = p.color;
    if (p.kind === 'confetti') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.spin);
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.05, p.y - p.vy * 0.05);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Deterministic still-frame celebration for screenshots: particles
 * created from the seed and stepped a fixed number of ticks. */
export function celebrationFrame(seed, ticks, width, height) {
  let particles = createCelebration(seed, 150, width, height);
  const steps = ticks == null ? 26 : ticks;
  for (let i = 0; i < steps; i++) particles = stepCelebration(particles, 1 / 60);
  return particles;
}

// --- Trống drum: synthesized WebAudio hit for hammer changes.
let drumCtx = null;
export function playDrumHit(strength) {
  if (typeof window === 'undefined') return false;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  if (!drumCtx) drumCtx = new AC();
  if (drumCtx.state === 'suspended') drumCtx.resume();
  const ctx = drumCtx;
  const t = ctx.currentTime;
  const gain = ctx.createGain();
  const peak = Math.min(0.5, 0.28 + (strength || 1) * 0.1);
  gain.gain.setValueAtTime(peak, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
  gain.connect(ctx.destination);
  // Drum body: pitch drops as the skin settles.
  const body = ctx.createOscillator();
  body.type = 'sine';
  body.frequency.setValueAtTime(168, t);
  body.frequency.exponentialRampToValueAtTime(54, t + 0.32);
  body.connect(gain);
  body.start(t);
  body.stop(t + 0.6);
  // Skin slap: short filtered noise.
  const len = Math.floor(ctx.sampleRate * 0.08);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 0x9e3779b9;
  for (let i = 0; i < len; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    data[i] = (((seed >>> 8) & 255) / 128 - 1) * (1 - i / len);
  }
  const slap = ctx.createBufferSource();
  slap.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 900;
  const slapGain = ctx.createGain();
  slapGain.gain.setValueAtTime(0.22, t);
  slapGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
  slap.connect(filter);
  filter.connect(slapGain);
  slapGain.connect(ctx.destination);
  slap.start(t);
  return true;
}

function paintTrophy(ctx, cx, cy, s) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.strokeStyle = '#8A6A12';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(-38, -6, 19, Math.PI * 0.55, Math.PI * 1.45);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(38, -6, 19, -Math.PI * 0.45, Math.PI * 0.45);
  ctx.stroke();
  const bowl = ctx.createLinearGradient(-42, -48, 42, 34);
  bowl.addColorStop(0, '#FFF3C4');
  bowl.addColorStop(0.4, '#F2D16B');
  bowl.addColorStop(0.78, '#C9A227');
  bowl.addColorStop(1, '#7A5A10');
  ctx.fillStyle = bowl;
  ctx.beginPath();
  ctx.moveTo(-36, -38);
  ctx.quadraticCurveTo(-50, 14, -19, 26);
  ctx.lineTo(19, 26);
  ctx.quadraticCurveTo(50, 14, 36, -38);
  ctx.quadraticCurveTo(0, -50, -36, -38);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#FFF6D0';
  ctx.beginPath();
  ctx.ellipse(0, -36, 36, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Red lacquer band with gold star on the bowl.
  ctx.fillStyle = '#B3261E';
  ctx.fillRect(-30, -18, 60, 16);
  ctx.fillStyle = '#F2D16B';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 ? 4 : 9;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const px = Math.cos(a) * rad;
    const py = -10 + Math.sin(a) * rad;
    if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#E0B84A';
  ctx.fillRect(-7, 26, 14, 16);
  const base = ctx.createLinearGradient(-42, 42, 42, 66);
  base.addColorStop(0, '#7A5A10');
  base.addColorStop(0.5, '#F2D16B');
  base.addColorStop(1, '#7A5A10');
  ctx.fillStyle = base;
  ctx.beginPath();
  ctx.moveTo(-15, 42);
  ctx.lineTo(15, 42);
  ctx.lineTo(42, 66);
  ctx.lineTo(-42, 66);
  ctx.closePath();
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#5A1410';
  ctx.stroke();
  ctx.restore();
}

function paintFireworks(ctx, cx, cy, seed) {
  const rand = mulberry32(((seed || 1) >>> 0) + 555);
  const bursts = [
    [cx - 52, cy - 46, '#F2D16B'], [cx + 54, cy - 52, '#D7263D'],
    [cx, cy - 78, '#1FA88B'], [cx - 66, cy + 6, '#E65100'],
    [cx + 68, cy + 2, '#F2D16B'],
  ];
  ctx.save();
  ctx.lineCap = 'round';
  for (const [bx, by, color] of bursts) {
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + rand() * 0.2;
      const r0 = 6 + rand() * 6;
      const r1 = r0 + 14 + rand() * 14;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(bx + Math.cos(a) * r0, by + Math.sin(a) * r0);
      ctx.lineTo(bx + Math.cos(a) * r1, by + Math.sin(a) * r1);
      ctx.stroke();
      ctx.fillStyle = '#FFF3D6';
      ctx.beginPath();
      ctx.arc(bx + Math.cos(a) * r1, by + Math.sin(a) * r1, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Tết Cup panel: trophy + fireworks, 5-stage bracket chips, lì xì
 * 3x3 unlock grid, progress line. */
export function paintTetCup(ctx, state, rect) {
  const { x, y, w, h } = rect;
  noteBox('main', { l: x, t: y, r: x + w, b: y + h, kind: 'tet-cup' });
  const ground = ctx.createLinearGradient(x, y, x + w, y + h);
  ground.addColorStop(0, '#7A1A10');
  ground.addColorStop(1, '#420C08');
  roundRect(ctx, x, y, w, h, 14);
  ctx.fillStyle = ground;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#C9A227';
  ctx.stroke();
  const tet = (state && state.tetCup) || createTetCup(state && state.seed);
  const seed = (state && state.seed) || 1;
  // Deterministic firecracker/confetti still behind the panel text.
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.translate(x, y);
  paintCelebration(ctx, celebrationFrame(seed, 26, w, h));
  ctx.restore();
  paintFireworks(ctx, x + 96, y + h / 2 + 18, seed);
  paintTrophy(ctx, x + 96, y + h / 2 + 6, 0.92);
  noteBox('main', { l: x + 40, t: y + 18, r: x + 152, b: y + h - 12, kind: 'tet-trophy' });
  text(ctx, 'TẾT CUP 2027', x + 196, y + 14, 30, '#F2D16B', 'left');
  const won = tet.results.filter((row) => row.winner === 'hong').length;
  text(ctx, tet.champion === 'hong'
    ? 'CHAMPIONS · HỘI AN FINAL WON'
    : `5-STAGE BRACKET · ${won}/5 WON`,
  x + 198, y + 50, 15, '#FFF3D6', 'left');
  // Bracket chips, one per stage, joined by a gold line.
  const bx = x + 196;
  const bw = w - 196 - 196;
  const chipW = (bw - 32) / 5;
  const chipY = y + 78;
  noteBox('main', { l: bx, t: chipY, r: bx + bw, b: chipY + 64, kind: 'tet-bracket' });
  ctx.strokeStyle = 'rgba(242,209,107,0.7)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(bx + chipW / 2, chipY + 22);
  ctx.lineTo(bx + bw - chipW / 2, chipY + 22);
  ctx.stroke();
  TET_STAGES.forEach((stage, i) => {
    const cx = bx + i * (chipW + 8);
    const result = tet.results[i];
    const stageWon = result && result.winner === 'hong';
    const current = !tet.complete && tet.stage === i;
    roundRect(ctx, cx, chipY, chipW, 64, 10);
    ctx.fillStyle = stageWon ? '#F2D16B' : current ? '#FFF8EC' : 'rgba(255,248,236,0.16)';
    ctx.fill();
    ctx.lineWidth = current || stage.final ? 3 : 1.5;
    ctx.strokeStyle = '#C9A227';
    ctx.stroke();
    const ink = stageWon || current ? '#2B1B12' : '#FFF3D6';
    text(ctx, stage.name, cx + chipW / 2, chipY + 6, 14, ink, 'center');
    text(ctx, stage.label, cx + chipW / 2, chipY + 26, 11, stageWon || current ? '#8C1D12' : '#F2D16B', 'center');
    text(ctx, stageWon ? `W ${result.hong}–${result.bach}` : current ? 'NOW' : '·',
      cx + chipW / 2, chipY + 42, 13, ink, 'center');
  });
  text(ctx, `LÌ XÌ UNLOCKS ${tet.unlocks.length}/9 · broom heads + jacket patterns`,
    bx, y + h - 30, 14, '#FFF3D6', 'left');
  // Lì xì 3x3 grid: red envelopes, gold seal, opened ones glow.
  const gx = x + w - 178;
  const gy = y + 16;
  const cell = 52;
  noteBox('main', { l: gx, t: gy, r: gx + cell * 3 + 12, b: gy + cell * 3 + 12, kind: 'li-xi-grid' });
  LI_XI_UNLOCKS.forEach((unlock, i) => {
    const ex = gx + (i % 3) * (cell + 6);
    const ey = gy + Math.floor(i / 3) * (cell + 6);
    const open = tet.unlocks.indexOf(unlock.id) >= 0;
    roundRect(ctx, ex, ey, cell, cell, 7);
    ctx.fillStyle = open ? '#D7263D' : 'rgba(215,38,61,0.28)';
    ctx.fill();
    ctx.lineWidth = open ? 2.5 : 1.5;
    ctx.strokeStyle = open ? '#F2D16B' : 'rgba(242,209,107,0.5)';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(ex, ey + 4);
    ctx.lineTo(ex + cell / 2, ey + 20);
    ctx.lineTo(ex + cell, ey + 4);
    ctx.strokeStyle = open ? '#F2D16B' : 'rgba(242,209,107,0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(ex + cell / 2, ey + 34, 10, 0, Math.PI * 2);
    ctx.fillStyle = open ? '#F2D16B' : 'rgba(242,209,107,0.35)';
    ctx.fill();
    ctx.font = `700 12px ${SANS}`;
    ctx.fillStyle = open ? '#8C1D12' : 'rgba(255,243,214,0.6)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(open ? '福' : '·', ex + cell / 2, ey + 35);
  });
  return tet;
}

/** Slim red-gold Tết banner for the replay scrubber row. */
export function paintTetReplayBanner(ctx, state, rect) {
  const { x, y, w, h } = rect;
  noteBox('main', { l: x, t: y, r: x + w, b: y + h, kind: 'tet-replay-banner' });
  roundRect(ctx, x, y, w, h, 9);
  ctx.fillStyle = '#B3261E';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#F2D16B';
  ctx.stroke();
  const rand = mulberry32(((state && state.seed) || 1) + 909);
  const colors = ['#F2D16B', '#FFF3D6', '#1FA88B'];
  for (let i = 0; i < 42; i++) {
    ctx.fillStyle = colors[i % colors.length];
    ctx.save();
    ctx.translate(x + 8 + rand() * (w - 16), y + 4 + rand() * (h - 8));
    ctx.rotate(rand() * Math.PI);
    ctx.fillRect(-3, -1.5, 6, 3);
    ctx.restore();
  }
  const label = (state && state.tetBanner) || 'TẾT CUP 2027 · HỘI AN FINAL · LÌ XÌ UNLOCKED';
  roundRect(ctx, x + w / 2 - 262, y + 3, 524, h - 6, 7);
  ctx.fillStyle = 'rgba(66,12,8,0.88)';
  ctx.fill();
  text(ctx, label, x + w / 2, y + h / 2 - 9, 16, '#F2D16B', 'center');
}
