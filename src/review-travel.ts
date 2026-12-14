import { gameData } from './data';

const directions: Record<number, string> = {
  29: 'Up', 30: 'Down', 43: 'East', 44: 'West', 45: 'North', 46: 'South',
  47: 'NE', 48: 'SE', 49: 'SW', 50: 'NW',
};
const expanded: Record<string, string> = {
  UPSTR: 'Upstream', DOWNS: 'Downstream', FORES: 'Forest', FORWA: 'Forward',
  VALLE: 'Valley', STAIR: 'Stairs', BUILD: 'Building', STREA: 'Stream',
  COBBL: 'Cobbles', INWAR: 'In', SURFA: 'Surface', PASSA: 'Passage',
  CANYO: 'Canyon', AWKWA: 'Awkward', OUTDO: 'Outdoors', BARRE: 'Barren',
  ACROS: 'Across', DEBRI: 'Debris', BROKE: 'Broken', DEPRE: 'Depression',
  ENTRA: 'Entrance', SECRE: 'Secret', BEDQU: 'Bedquilt', PLOVE: 'Plover',
  ORIEN: 'Oriental', CAVER: 'Cavern', RESER: 'Reservoir',
};
const words = new Map<number, string>([[1, 'Automatic']]);
for (const [word, meanings] of Object.entries(gameData.vocabulary)) {
  for (const motion of meanings) {
    if (motion < 1000 && !words.has(motion)) {
      words.set(motion, expanded[word] ?? (word === 'Y2' || word === 'XYZZY' || word === 'PLUGH'
        ? word : word[0] + word.slice(1).toLowerCase()));
    }
  }
}

/** Review all possible destinations, regardless of puzzle conditions. */
export function reviewTravel(room: number) {
  const destinations = new Map<number, number[]>();
  for (const rule of gameData.travel[room] ?? []) {
    const id = rule.destination === 303 ? (room === 117 ? 122 : 117) : rule.destination;
    if (id === room || !gameData.long[id]) continue;
    destinations.set(id, [...(destinations.get(id) ?? []), ...rule.motions]);
  }
  return [...destinations].map(([id, motions]) => {
    // Prefer the first direction in source order over landmark synonyms.
    const motion = motions.find(value => directions[value]) ?? motions[0];
    return { id, directive: directions[motion] ?? words.get(motion) ?? 'Travel' };
  });
}
