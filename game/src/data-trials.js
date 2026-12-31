/** 12 Tactical Trials, 36 stars: seeded houses in sheet metres (tee x=36.02, hog x=29.62). */

export function evaluateTrial(trial, beforeStones, afterStones) {
  const before = (beforeStones || trial.stones || []).filter((s) => s && s.alive !== false);
  const after = (afterStones || []).filter((s) => s && s.alive !== false);
  const team = trial.team || 'hong';
  const rival = team === 'hong' ? 'bach' : 'hong';
  const removed = before.filter((s) => s.team === rival && !after.some((a) => a.id === s.id)).length;
  const guardsRemoved = before.filter((s) => s.team === rival && isGuard(s) && !after.some((a) => a.id === s.id)).length;
  const own = after.filter((s) => s.team === team);
  const bestCm = own.length ? Math.min.apply(null, own.map((s) => distToTee(s) * 100)) : 999;
  const ownInHouse = own.filter((s) => distToTee(s) <= HOUSE_R + STONE_R * 0.92).length;
  const guardOffsetCm = guardCoverCm(own);
  const freezeGapCm = freezeGap(own, after.filter((s) => s.team === rival));
  const points = countPoints(after, team);
  let value;
  let unit;
  switch (trial.metric) {
    case 'guard': value = guardOffsetCm; unit = 'cm off the centre line'; break;
    case 'freeze': value = freezeGapCm; unit = 'cm freeze gap'; break;
    case 'peel': value = guardsRemoved * 100 + (ownInHouse ? 0 : 20); unit = 'peel score'; break;
    case 'double':
    case 'takeout': value = removed * 100 + (ownInHouse ? 40 : 0) - Math.min(40, bestCm / 10); unit = 'takeout score'; break;
    case 'hit-roll': value = removed * 100 + (ownInHouse && guardOffsetCm < 70 ? 60 : ownInHouse ? 30 : 0); unit = 'hit-and-roll score'; break;
    case 'steal': value = points * 100 - Math.min(40, bestCm / 5); unit = 'steal score'; break;
    case 'come-around': value = bestCm + (guardsRemoved ? 200 : 0); unit = 'cm from the button'; break;
    default: value = bestCm; unit = 'cm from the button'; break;
  }
  const lower = trial.metric === 'guard' || trial.metric === 'freeze' || trial.metric === 'come-around' || trial.metric === 'button' || trial.metric === 'raise';
  let stars = 0;
  for (let i = 0; i < trial.stars.length; i++) {
    if (lower ? value <= trial.stars[i] : value >= trial.stars[i]) stars = i + 1;
  }
  const shown = Math.round(value);
  return {
    passed: stars >= 1,
    stars,
    value: shown,
    removed,
    summary: stars >= 1
      ? `${trial.name}: ${shown} ${unit} — ${stars}/3 stars.`
      : `${trial.name}: ${shown} ${unit} — not yet, goal is ${trial.goal}.`,
  };
}

export const TRIALS = [
  { id: 'first-draw', n: 1, name: 'First Draw', hall: 'cuu-long', team: 'hong', throws: 1, goal: 'Draw inside the house, closest to the button', metric: 'button', stars: [150, 80, 30], hint: 'Draw weight, gentle curl.', stones: [{ id: 1, team: 'bach', x: 37.20, y: 0.90 }] },
  { id: 'guard-the-door', n: 2, name: 'Guard the Door', hall: 'cuu-long', team: 'hong', throws: 1, goal: 'Park a centre guard in front of the shot rock', metric: 'guard', stars: [70, 40, 20], hint: 'Guard weight, dead centre.', stones: [{ id: 1, team: 'bach', x: 36.02, y: 0.00 }] },
  { id: 'open-takeout', n: 3, name: 'Open Takeout', hall: 'ha-noi', team: 'hong', throws: 1, goal: 'Remove the Bạch stone and stay in the house', metric: 'takeout', stars: [80, 120, 135], hint: 'Hack weight, hit it square.', stones: [{ id: 1, team: 'bach', x: 35.85, y: 0.35 }] },
  { id: 'freeze-frame', n: 4, name: 'Freeze Frame', hall: 'da-lat', team: 'hong', throws: 1, goal: 'Freeze tight against the Bạch shot rock', metric: 'freeze', stars: [40, 20, 8], hint: 'Draw weight plus a whisper.', stones: [{ id: 1, team: 'bach', x: 35.70, y: 0.25 }] },
  { id: 'double-trouble', n: 5, name: 'Double Trouble', hall: 'hue', team: 'hong', throws: 1, goal: 'Remove 2 rival stones with one stone', metric: 'double', stars: [100, 200, 235], hint: 'Drive the front stone into the back one.', stones: [{ id: 1, team: 'bach', x: 35.55, y: 0.20 }, { id: 2, team: 'bach', x: 36.35, y: 0.55 }, { id: 3, team: 'hong', x: 34.60, y: -0.90 }] },
  { id: 'come-around-button', n: 6, name: 'Come-Around Button', hall: 'hue', team: 'hong', throws: 1, goal: 'Curl around the guard onto the button', metric: 'come-around', stars: [120, 60, 25], hint: 'Sweep late to hold the curl around.', stones: [{ id: 1, team: 'bach', x: 33.60, y: 0.10 }, { id: 2, team: 'bach', x: 36.30, y: -0.50 }] },
  { id: 'raise-the-guard', n: 7, name: 'Raise the Guard', hall: 'cuu-long', team: 'hong', throws: 1, goal: 'Raise your guard into the house, closest to the button', metric: 'raise', stars: [100, 50, 20], hint: 'Tap your own guard straight back.', stones: [{ id: 1, team: 'hong', x: 33.40, y: 0.55 }, { id: 2, team: 'bach', x: 36.10, y: -0.20 }] },
  { id: 'gold-jade-knot-ride', n: 8, name: 'Gold-Jade Knot Ride', hall: 'hue', team: 'hong', throws: 1, goal: 'Ride the Gold-Jade Knot into the 4-foot', metric: 'button', stars: [120, 60, 25], hint: 'The knot is the fastest ice on the sheet.', stones: [{ id: 1, team: 'bach', x: 36.45, y: 0.75 }], lanes: [{ team: 'hong', points: [{ x: 30.60, y: -0.85 }, { x: 32.80, y: -0.30 }, { x: 35.10, y: 0.12 }] }, { team: 'bach', points: [{ x: 30.60, y: 0.85 }, { x: 32.80, y: 0.30 }, { x: 35.10, y: -0.18 }] }] },
  { id: 'hit-roll-cover', n: 9, name: 'Hit & Roll Cover', hall: 'ha-noi', team: 'hong', throws: 1, goal: 'Take out the Bạch stone and roll behind your guard', metric: 'hit-roll', stars: [100, 140, 160], hint: 'Thin hit, roll to the covered side.', stones: [{ id: 1, team: 'bach', x: 35.80, y: 0.60 }, { id: 2, team: 'hong', x: 33.80, y: -0.40 }] },
  { id: 'peel-the-wall', n: 10, name: 'Peel the Wall', hall: 'ha-noi', team: 'hong', throws: 2, goal: 'Peel both Bạch guards out of the Free Guard Zone', metric: 'peel', stars: [100, 200, 220], hint: 'Peel weight, shooter rolls out too.', stones: [{ id: 1, team: 'bach', x: 33.20, y: 0.45 }, { id: 2, team: 'bach', x: 33.90, y: -0.55 }, { id: 3, team: 'bach', x: 36.02, y: 0.00 }] },
  { id: 'steal-without-hammer', n: 11, name: 'Steal Without Hammer', hall: 'da-lat', team: 'hong', throws: 2, hammer: 'bach', goal: 'Score without the hammer', metric: 'steal', stars: [80, 95, 180], hint: 'Bury one behind cover and defend it.', stones: [{ id: 1, team: 'bach', x: 36.40, y: -0.60 }, { id: 2, team: 'bach', x: 33.70, y: 0.30 }] },
  { id: 'imperial-last-stone', n: 12, name: 'Imperial Last Stone', hall: 'hue', team: 'hong', throws: 1, hammer: 'hong', goal: 'Last stone: finish closest to the button in a crowded house', metric: 'button', stars: [100, 45, 15], hint: 'Everything you have learned, one stone.', stones: [{ id: 1, team: 'bach', x: 35.80, y: 0.30 }, { id: 2, team: 'bach', x: 36.35, y: -0.45 }, { id: 3, team: 'hong', x: 36.55, y: 0.65 }, { id: 4, team: 'bach', x: 33.80, y: -0.15 }, { id: 5, team: 'hong', x: 34.90, y: 1.05 }] },
];

const TEE_X = 36.02;
const HOG_X = 29.62;
const HOUSE_R = 1.829;
const STONE_R = 0.292;

function distToTee(s) { return Math.hypot(s.x - TEE_X, s.y); }
function isGuard(s) { return s.x >= HOG_X && distToTee(s) > HOUSE_R + STONE_R * 0.2 && s.x < TEE_X; }
function guardCoverCm(own) {
  const guards = own.filter(isGuard);
  if (!guards.length) return 999;
  return Math.min.apply(null, guards.map((s) => Math.abs(s.y) * 100));
}
function freezeGap(own, rivalStones) {
  if (!own.length || !rivalStones.length) return 999;
  let best = 999;
  for (let i = 0; i < own.length; i++) {
    for (let j = 0; j < rivalStones.length; j++) {
      const gap = (Math.hypot(own[i].x - rivalStones[j].x, own[i].y - rivalStones[j].y) - 2 * STONE_R) * 100;
      if (gap < best) best = gap;
    }
  }
  return Math.max(0, best);
}
function countPoints(stones, team) {
  const measured = stones
    .map((s) => ({ team: s.team, d: distToTee(s) }))
    .filter((m) => m.d <= HOUSE_R + STONE_R * 0.92)
    .sort((a, b) => a.d - b.d);
  if (!measured.length || measured[0].team !== team) return 0;
  let n = 0;
  while (n < measured.length && measured[n].team === team) n += 1;
  return n;
}
