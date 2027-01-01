/** Sheet geometry, lacquer palette, teams and the Tết Cup tour. */

export const HALL = {
  title: 'SƠN MÀI CURLING',
  hall: 'CỬU LONG ICE HALL',
};

export const PALETTE = {
  ivory: '#F4E9D8',
  panel: '#FFF8EC',
  lacquer: '#B3261E',
  deep: '#7A1712',
  gold: '#C9A227',
  goldBright: '#F2D16B',
  ink: '#2B1B12',
  white: '#FFFFFF',
  ice: '#F3F8FC',
  stone: '#8A8F96',
  cinnabar: '#D7263D',
  jade: '#1FA88B',
  jadeBright: '#1FA88B',
  houseBlue: '#1F5FBF',
  houseWhite: '#FFFFFF',
  houseRed: '#D62828',
  houseLine: '#0F2F66',
  lacquerDeep: '#7A1712',
  lacquerLift: '#B3261E',
  goldDeep: '#C9A227',
  iceHi: '#F3F8FC',
  iceLo: '#F3F8FC',
  iceShadow: '#d5e3ee',
  vermilion: '#B3261E',
  jadeIvory: '#FFF8EC',
  houseBlueBright: '#1F5FBF',
  houseRedBright: '#D62828',
  frost: '#FFFFFF',
  line: '#0F2F66',
};

/** Metres. The playing end is the far house; x grows from the hack toward that button. */
export const SHEET = {
  hackX: 1.22,
  nearHogX: 7.55,
  hogX: 29.62,
  teeX: 36.02,
  backX: 37.85,
  backBoard: 38.62,
  halfWidth: 2.22,
  sideLine: 2.05,
  houseR: 1.829,
  ring8: 1.219,
  ring4: 0.61,
  buttonR: 0.152,
  stoneR: 0.292,
  // Lathe radius = true stone radius 0.145 m (diameter 0.29 m, ~1/6 of a
  // 1.75 m player). Physics collisions still use stoneR. 0.145 / 0.292.
  stoneScale: 0.49658,
  ends: 8,
  rocksPerTeam: 8,
  rocksPerEnd: 16,
  fgzRocks: 5,
};

export const PHYSICS = {
  friction: 0.1,
  sweepFriction: 0.076,
  curl: 0.0095,
  fall: -0.0007,
  outTurn: 1.16,
  stopSpeed: 0.048,
  restitution: 0.86,
  maxDt: 1 / 20,
  substep: 1 / 120,
};

export const WEIGHTS = [
  { id: 'guard', label: 'Guard', t: 0.26 },
  { id: 'draw', label: 'Draw', t: 0.39 },
  { id: 'hack', label: 'Hack', t: 0.66 },
  { id: 'peel', label: 'Peel', t: 0.9 },
];

export const TEAMS = {
  hong: {
    id: 'hong',
    name: 'HỒNG HẠC',
    short: 'HỒNG',
    lacquer: PALETTE.cinnabar,
    ink: '#3a0c09',
  },
  bach: {
    id: 'bach',
    name: 'BẠCH NGỌC',
    short: 'BẠCH',
    lacquer: PALETTE.jadeBright,
    ivory: PALETTE.jadeIvory,
    ink: '#07332d',
  },
};

export const SKIPS = [
  {
    id: 'mai',
    name: 'Skip Mai',
    title: 'The Lacquer Draw',
    epithet: 'DRAW MASTER',
    style: 'draw',
    noise: 0.05,
    take: 0.18,
  },
  {
    id: 'khoi',
    name: 'Skip Khói',
    title: 'The Peel',
    epithet: 'TACTICIAN',
    style: 'peel',
    noise: 0.09,
    take: 0.78,
  },
  {
    id: 'vang',
    name: 'Skip Lan',
    title: 'The Gambler',
    epithet: 'GAMBLER',
    style: 'hammer',
    noise: 0.045,
    take: 0.48,
  },
];

/** Map the 0..1 gauge onto release speed. The band is narrow, the way real weight is. */
export function weightToSpeed(t) {
  const u = Math.max(0, Math.min(1, t));
  return 2.12 + u * 1.42;
}

export function weightLabel(t) {
  if (t < 0.34) return 'Guard';
  if (t < 0.54) return 'Draw';
  if (t < 0.78) return 'Hack';
  return 'Peel';
}

export function otherTeam(team) {
  return team === 'hong' ? 'bach' : 'hong';
}

/** Skip-ability contact constants and the doubled lane read, shared by
 * physics and collisions without pulling the ability cards in. */
/** Smoke Freeze surface gap, metres: stops dead 10 cm short of contact. */
export const FREEZE_GAP_M = 0.10;
/** Smoke Freeze only bites at draw/freeze weight, never on a peel. */
export const FREEZE_MAX_SPEED = 1.6;
/** Pine Guard tap threshold: closing speed (m/s) at or below which a
 * resting pine guard is immovable. Above it (hack/peel weight) it moves. */
export const PINE_TAP_MAX_REL = 0.6;

export function doubleLaneBias(bias) {
  if (!bias || bias.laneDoubled) return bias || null;
  const drag = Number.isFinite(bias.drag) ? bias.drag : 1;
  const curl = Number.isFinite(bias.curl) ? bias.curl : 1;
  return {
    ...bias,
    drag: Math.max(0.45, Math.min(1.6, 1 + 2 * (drag - 1))),
    curl: Math.max(0.4, Math.min(1.9, 1 + 2 * (curl - 1))),
    laneDoubled: true,
  };
}
