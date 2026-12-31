/** Championship content: 4 lacquer halls with real ice profiles, 8 rival skips, 3 broom rigs. */

export const HALLS = [
  { id: 'cuu-long', name: 'Cửu Long Ice Hall', iceSpeed: 1.00, curlFactor: 1.00, accent: '#C9A227', character: 'Classic balanced lacquer ice' },
  { id: 'ha-noi', name: 'Hà Nội Red Pavilion', iceSpeed: 1.08, curlFactor: 0.94, accent: '#D7263D', character: 'Fast keen ice, late-breaking curl' },
  { id: 'da-lat', name: 'Đà Lạt Pine Sheet', iceSpeed: 0.92, curlFactor: 1.04, accent: '#2E7D5B', character: 'Heavy frost drag, rewards strong sweeping' },
  { id: 'hue', name: 'Huế Imperial Rink', iceSpeed: 1.02, curlFactor: 1.16, accent: '#7A3E9D', character: 'Swingy double-curl ice, dramatic come-arounds' },
];

export const RIVAL_SKIPS = [
  { id: 'mai', name: 'Mai', role: 'The Lacquer Draw', hall: 'cuu-long', accuracy: 0.93, aggression: 0.30, guardBias: 0.64, sweepPower: 0.80, laneRide: 0.90, style: 'draw' },
  { id: 'lan', name: 'Lan', role: 'The Gambler', hall: 'hue', accuracy: 0.84, aggression: 0.66, guardBias: 0.34, sweepPower: 0.72, laneRide: 0.58, style: 'hammer' },
  { id: 'khoi', name: 'Khôi', role: 'The Peel', hall: 'ha-noi', accuracy: 0.88, aggression: 0.90, guardBias: 0.18, sweepPower: 0.86, laneRide: 0.44, style: 'peel' },
  { id: 'binh', name: 'Bình', role: 'The Patient Wall', hall: 'da-lat', accuracy: 0.82, aggression: 0.24, guardBias: 0.86, sweepPower: 0.68, laneRide: 0.52, style: 'guard' },
  { id: 'tung', name: 'Tùng', role: 'The Pine Sweeper', hall: 'da-lat', accuracy: 0.85, aggression: 0.46, guardBias: 0.50, sweepPower: 0.96, laneRide: 0.62, style: 'sweep' },
  { id: 'ngoc', name: 'Ngọc', role: 'The Jade Freeze', hall: 'cuu-long', accuracy: 0.90, aggression: 0.38, guardBias: 0.58, sweepPower: 0.76, laneRide: 0.74, style: 'freeze' },
  { id: 'hung', name: 'Hùng', role: 'The Granite Hammer', hall: 'ha-noi', accuracy: 0.86, aggression: 0.82, guardBias: 0.26, sweepPower: 0.92, laneRide: 0.40, style: 'takeout' },
  { id: 'son', name: 'Sơn', role: 'The Imperial Knot-Rider', hall: 'hue', accuracy: 0.95, aggression: 0.58, guardBias: 0.52, sweepPower: 0.88, laneRide: 0.97, style: 'knot' },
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
