import { OBJECT as O, type GameState } from './engine';
import { gameData } from './data';

// Ground contact at (x,y), measured in percent from the top left of the art.
// The third coordinate limits width on narrow ledges.
type Spot = [x: number, y: number, limit?: number];
const ground: Record<number, Spot[]> = {
  1: [[28,91],[16,96],[37,96],[25,77],[33,82],[19,85],[45,96]],
  2: [[57,92],[38,95],[64,82],[49,78],[29,89],[70,96],[44,87]],
  3: [[9,85],[23,96],[85,91],[35,67],[20,72],[89,76],[5,98],[78,98],[44,64],[94,97]],
  4: [[18,94],[85,89],[10,83],[74,95],[93,98],[29,97],[88,77]],
  5: [[37,91],[21,96],[50,94],[13,84],[44,77],[29,81],[59,86]],
  6: [[44,94],[29,88],[54,96],[18,96],[38,79],[64,88],[8,85]],
  7: [[52,89],[72,95],[37,96],[80,82],[62,76],[30,78],[91,94]],
  8: [[23,89],[73,91],[34,96],[84,83],[14,80],[28,75],[62,98]],
  9: [[43,94],[29,88],[57,96],[72,92],[36,80],[21,97],[52,82]],
  10: [[34,92],[56,94],[70,86],[18,96],[46,80],[82,95],[25,82]],
  11: [[32,96],[67,94],[16,91],[52,85],[82,91],[27,80],[60,98]],
};
// Reserve authored positions even while another object is being carried.
const home: Record<number, number[]> = {
  3: [O.LAMP, O.KEYS, O.FOOD, O.BOTTLE], 10: [O.CAGE], 11: [O.ROD],
};
const widths: Record<number, number> = {
  1: 8, 2: 7, 4: 14, 5: 31, 6: 31, 8: 6, 10: 14, 14: 15, 15: 12,
  16: 10, 19: 12, 20: 5, 28: 17, 35: 26, 39: 5, 50: 8, 51: 6,
  52: 9, 53: 9, 54: 8, 55: 15, 56: 10, 57: 19, 58: 9, 59: 5,
  60: 8, 61: 3, 62: 19, 63: 9, 64: 11,
};

export function roomItems(game: GameState) {
  const { location, place, prop } = game;
  const spots = ground[location];
  if (!spots) return [];
  const reserved = home[location] ?? [];
  const caged = prop[O.BIRD] === 1 && place[O.CAGE] === location;
  const ids = Object.keys(widths).map(Number).filter(id =>
    place[id] === location && !(id === O.BIRD && caged));
  const free = spots.filter((_, i) => !ids.includes(reserved[i]));
  // Extra deposits in the well house line the far ledge and both banks.
  const extra: Spot[] = location === 3
    ? [[13,75],[27,70],[40,66],[87,70],[6,78],[15,90],[82,84],[91,85],[30,98],[11,94],[84,98],[93,79]]
    : Array.from({ length: 12 }, (_, i) => [9 + i * 7.4, 98, 7]);
  // Place overflow behind other items when the player stockpiles treasure.
  const overflow = ids.length - spots.length - extra.length;
  for (let i = 0; i < overflow; i++) {
    extra.push(location === 3 ? [10 + 4 * i, 76 - i, 4] : [10 + 6 * i, 73, 5]);
  }
  let next = 0;
  return ids.map(id => {
    const index = reserved.indexOf(id);
    const spot = index >= 0 ? spots[index] : free[next];
    const [x,y,limit] = spot ?? extra[next - free.length];
    if (index < 0) next++;
    const scale = (location >= 9 ? 1.1 : 1) * Math.min(1.1, y / 87);
    const maxWidth = index >= 0 ? 32 : ids.length > 4 ? 9 : 22;
    const width = Math.min(widths[id] * scale, limit ?? (spot ? maxWidth : 6), 2 * x, 2 * (100 - x));
    const asset = id === O.VASE && prop[id] === 2 ? 'shards'
      : id === O.BOTTLE && prop[id] === 1 ? 'empty'
      : id === O.ROD2 ? O.ROD : id;
    return { id, x, y, width, asset, caged: id === O.CAGE && caged,
      label: gameData.objects[id].states[prop[id]] || gameData.objects[id].inventory };
  }).sort((a,b) => a.y - b.y);
}
