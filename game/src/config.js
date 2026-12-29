/** Sheet geometry, lacquer palette, teams and the three Lacquer Cup skips. */

export const HALL = {
  title: 'SƠN MÀI CURLING',
  hall: 'CỬU LONG ICE HALL',
};

export const PALETTE = {
  lacquer: '#0d0706',
  lacquerDeep: '#1f0d0b',
  lacquerLift: '#3a1814',
  gold: '#d8a84e',
  goldBright: '#f4d482',
  goldDeep: '#8a6424',
  iceHi: '#f5f9fd',
  iceLo: '#e8f1f8',
  iceShadow: '#d5e3ee',
  vermilion: '#b93125',
  cinnabar: '#d43628',
  ivory: '#f4f8fc',
  jade: '#0f766e',
  jadeBright: '#10b981',
  jadeIvory: '#f8f3d4',
  houseBlue: '#1d5fa7',
  houseBlueBright: '#2563eb',
  houseWhite: '#f4f8fc',
  houseRed: '#c82828',
  houseRedBright: '#dc2626',
  ink: '#1c1917',
  frost: '#f7fcff',
  line: '#1c3a44',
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
  stoneScale: 1.18,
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
    name: 'Skip Vàng',
    title: 'The Hammer',
    epithet: 'HAMMER',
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
