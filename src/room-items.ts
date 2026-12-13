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
  13: [[43,86],[72,92],[19,94]],
  19: [[48,88],[18,95],[81,95]],
  25: [[47,92],[25,95],[77,89]],
  117: [[54,85],[23,95],[74,96]],
  122: [[35,86],[15,94],[74,95]],
  119: [[52,86,46],[50,88],[17,94],[82,93]],
  120: [[31,89,40],[68,93],[51,97]],
  121: [[46,87,46],[46,90],[14,94],[84,96]],
  130: [[56,87],[45,92],[21,94],[81,96]],
  11: [[32,96],[67,94],[16,91],[52,85],[82,91],[27,80],[60,98]],
};
// Reserve authored positions even while another object is being carried.
const home: Record<number, number[]> = {
  3: [O.LAMP, O.KEYS, O.FOOD, O.BOTTLE], 10: [O.CAGE], 11: [O.ROD],
  13: [O.BIRD], 19: [O.SNAKE], 25: [O.PLANT],
  117: [O.TROLL], 122: [O.TROLL], 130: [O.BEAR, O.CHAIN],
  119: [O.DRAGON, O.RUG], 120: [O.DRAGON, O.RUG], 121: [O.DRAGON, O.RUG],
};
const widths: Record<number, number> = {
  11: 20, 24: 7, 25: 9, 31: 42, 33: 16,
  1: 8, 2: 7, 4: 14, 5: 31, 6: 31, 8: 6, 10: 14, 14: 15, 15: 12,
  16: 10, 19: 12, 20: 5, 28: 17, 35: 26, 39: 5, 50: 8, 51: 6,
  52: 9, 53: 9, 54: 8, 55: 15, 56: 10, 57: 19, 58: 9, 59: 5,
  60: 8, 61: 3, 62: 19, 63: 9, 64: 11,
};

const caveFloor: Spot[] = [[45,91],[71,95],[22,94],[58,83],[32,81],[86,88],[11,84]];

export function itemAsset(id: number, prop: number) {
  if (id === O.LAMP && prop === 1) return 'lit';
  if (id === O.VASE && prop === 2) return 'shards';
  if (id === O.BOTTLE && prop === 1) return 'empty';
  if (id === O.BOTTLE && prop === 2) return 'oil';
  if (id === O.DRAGON && prop === 2) return 'fallen';
  if (id === O.PLANT2 || (id === O.PLANT && prop > 0)) return 'vine';
  return String(id);
}

export function roomItems(game: GameState) {
  const { location, place, prop } = game;
  if (!location) return [];
  const spots = ground[location] ?? caveFloor;
  const reserved = home[location] ?? [];
  const caged = prop[O.BIRD] === 1 && place[O.CAGE] === location;
  const ids = Object.keys(widths).map(Number).filter(id =>
    (place[id] === location || game.fixed[id] === location) &&
    !(game.closed && prop[id] < 0) &&
    !gameData.objects[id].states[prop[id]]?.startsWith('>$<') &&
    !(id === O.BIRD && caged));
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
    const size = id === O.RUG && reserved.includes(O.DRAGON) ? 32
      : id === O.PLANT && prop[id] > 0 ? (prop[id] === 4 ? 13 : 9) : widths[id];
    const width = Math.min(size * scale, limit ?? (spot ? maxWidth : 6), 2 * x, 2 * (100 - x));
    const asset = id === O.RUG ? 'spread' : itemAsset(id, prop[id]);
    return { id, x, y, width, asset, caged: id === O.CAGE && caged,
      label: gameData.objects[id].states[prop[id]] || gameData.objects[id].inventory };
  }).sort((a,b) => (a.id === O.RUG ? 0 : a.y) - (b.id === O.RUG ? 0 : b.y));
}
