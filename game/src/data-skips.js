/** Championship content: 5 tour-stop halls (F3 ice report prices each), 8 rival skips with real signature-shot AI parameters, 3 broom rigs. */

// iceSpeed/curlFactor mirror the F3 ice report at End 1 (friction x0.92
// Đà Lạt fast, x1.10/+20% curl Huế frost, Hội An straight 0.82); the
// live per-end drift + Hội An late-end slowdown live in
// ice-report-hall-weather.js and physics reads them from there.
export const HALLS = [
  { id: 'cuu-long', name: 'Cửu Long Ice Hall', iceSpeed: 1.00, curlFactor: 1.00, accent: '#C9A227', character: 'Classic balanced lacquer ice' },
  { id: 'ha-noi', name: 'Hà Nội Red Pavilion', iceSpeed: 1.00, curlFactor: 1.00, accent: '#D7263D', character: 'Normal ice, true curl' },
  { id: 'da-lat', name: 'Đà Lạt Pine Sheet', iceSpeed: 1.087, curlFactor: 1.00, accent: '#2E7D5B', character: 'Cold fast glossy ice, -8% friction' },
  { id: 'hue', name: 'Huế Imperial Rink', iceSpeed: 0.909, curlFactor: 1.20, accent: '#7A3E9D', character: 'Humid heavy frost, +10% friction, +20% curl' },
  { id: 'hoi-an', name: 'Hội An Lantern Sheet', iceSpeed: 0.971, curlFactor: 0.82, accent: '#E8B33C', character: 'Warm straight ice, slows late in the end' },
];

// Signature shots are real AI parameter sets, consumed by
// khoi-ai-reads-your-habits.js (evaluateSignatureShot): `kind` picks the
// candidate family, aim/weight/spin biases shape the delivery, `commit`
// is how many score points of competitiveness the signature is worth
// against the generic best shot, `sweepFrom` (metres past the hog line,
// null = dry) arms the sweepers. Jacket/hair/skin drive the portrait
// busts on the tour roster cards.
export const RIVAL_SKIPS = [
  { id: 'mai', name: 'Mai', role: 'Lotus Draw', hall: 'cuu-long', stop: 'Cửu Long', accuracy: 0.93, aggression: 0.30, guardBias: 0.64, sweepPower: 0.80, laneRide: 0.90, style: 'draw', jacket: '#B3261E', hair: 'bun', skin: '#F4D2B0',
    signature: { name: 'Lotus Draw', kind: 'draw', aimBias: 0, weightBias: -0.01, spin: 0, commit: 14, sweepFrom: 2.2 } },
  { id: 'khoi', name: 'Khói', role: 'Smoke Freeze', hall: 'ha-noi', stop: 'Hà Nội', accuracy: 0.90, aggression: 0.55, guardBias: 0.42, sweepPower: 0.86, laneRide: 0.58, style: 'freeze', jacket: '#37474F', hair: 'cap', skin: '#E8B98F',
    signature: { name: 'Smoke Freeze', kind: 'freeze', aimBias: 0, weightBias: 0.015, spin: 0, commit: 14, sweepFrom: 0.6 } },
  { id: 'lan', name: 'Lan', role: 'Jade Raise', hall: 'hue', stop: 'Huế', accuracy: 0.86, aggression: 0.62, guardBias: 0.36, sweepPower: 0.78, laneRide: 0.66, style: 'raise', jacket: '#0E7A66', hair: 'long', skin: '#F4D2B0',
    signature: { name: 'Jade Raise', kind: 'raise', aimBias: 0, weightBias: 0.10, spin: 0, commit: 14, sweepFrom: null } },
  { id: 'binh', name: 'Bình', role: 'River Takeout', hall: 'cuu-long', stop: 'Cửu Long', accuracy: 0.87, aggression: 0.84, guardBias: 0.28, sweepPower: 0.90, laneRide: 0.48, style: 'takeout', jacket: '#1565C0', hair: 'short', skin: '#DFA878',
    signature: { name: 'River Takeout', kind: 'takeout', aimBias: 0, weightBias: 0.16, spin: 0, commit: 12, sweepFrom: null } },
  { id: 'tung', name: 'Tùng', role: 'Pine Guard', hall: 'da-lat', stop: 'Đà Lạt', accuracy: 0.85, aggression: 0.34, guardBias: 0.88, sweepPower: 0.96, laneRide: 0.62, style: 'guard', jacket: '#2E7D5B', hair: 'short', skin: '#E8B98F',
    signature: { name: 'Pine Guard', kind: 'guard', aimBias: 0.45, weightBias: -0.06, spin: 1, commit: 14, sweepFrom: 1.4 } },
  { id: 'ngoc', name: 'Ngọc', role: 'Pearl Tick', hall: 'ha-noi', stop: 'Hà Nội', accuracy: 0.92, aggression: 0.44, guardBias: 0.56, sweepPower: 0.76, laneRide: 0.74, style: 'tick', jacket: '#7A3E9D', hair: 'bun', skin: '#F7DCC0',
    signature: { name: 'Pearl Tick', kind: 'tick', aimBias: 0.34, weightBias: 0.05, spin: 0, commit: 14, sweepFrom: null } },
  { id: 'hung', name: 'Hùng', role: 'Drum Double', hall: 'hue', stop: 'Huế', accuracy: 0.86, aggression: 0.88, guardBias: 0.24, sweepPower: 0.92, laneRide: 0.44, style: 'double', jacket: '#E65100', hair: 'cap', skin: '#DFA878',
    signature: { name: 'Drum Double', kind: 'double', aimBias: 0, weightBias: 0.20, spin: 0, commit: 12, sweepFrom: null } },
  { id: 'son', name: 'Sơn', role: 'Lacquer Corner', hall: 'hoi-an', stop: 'Hội An', accuracy: 0.95, aggression: 0.58, guardBias: 0.52, sweepPower: 0.88, laneRide: 0.97, style: 'corner', jacket: '#8A6A12', hair: 'long', skin: '#E8B98F',
    signature: { name: 'Lacquer Corner', kind: 'corner', aimBias: 0.95, weightBias: 0.05, spin: -1, commit: 16, sweepFrom: 0.8 } },
];

export const BROOM_STYLES = [
  { id: 'gold-leaf', name: 'Gold-Leaf Hair', laneBoost: 1.20, carryBoost: 1.00, curlHold: 1.00, character: 'Polishes stronger, longer-lived Lacquer Memory lanes' },
  { id: 'bamboo', name: 'Bamboo Power', laneBoost: 1.00, carryBoost: 1.18, curlHold: 0.95, character: 'Maximum straight carry' },
  { id: 'jade', name: 'Jade Feather', laneBoost: 1.05, carryBoost: 1.02, curlHold: 1.20, character: 'Precision curl-hold finesse' },
];

export function hallById(id) {
  for (let i = 0; i < HALLS.length; i++) if (HALLS[i].id === id) return HALLS[i];
  return HALLS[0];
}

export function skipById(id) {
  for (let i = 0; i < RIVAL_SKIPS.length; i++) if (RIVAL_SKIPS[i].id === id) return RIVAL_SKIPS[i];
  return null;
}

export function broomById(id) {
  const wanted = id && typeof id === 'object' ? id.id : id;
  for (let i = 0; i < BROOM_STYLES.length; i++) if (BROOM_STYLES[i].id === wanted) return BROOM_STYLES[i];
  return BROOM_STYLES[0];
}
