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
  13: [[48,85],[72,92],[19,94]],
  19: [[48,88],[18,95],[81,95]],
  23: [[56,84],[18,91],[81,96]],
  25: [[50,94],[25,95],[77,89]],
  57: [[19,91],[44,97],[75,96]],
  67: [[64,58],[21,96],[78,89],[47,97],[26,62]],
  95: [[15,91,10],[82,94],[27,96]],
  117: [[54,85,12],[23,95],[74,96]],
  122: [[44,86,12],[15,94],[74,95]],
  119: [[52,86,46],[50,88],[17,94],[82,93]],
  120: [[31,89,40],[68,93],[51,97]],
  121: [[46,87,46],[46,90],[14,94],[84,96]],
  130: [[53,70,17],[46,72,7],[21,94],[81,96]],
  11: [[32,96],[67,94],[16,91],[52,85],[82,91],[27,80],[60,98]],
};
// Reserve authored positions even while another object is being carried.
const home: Record<number, number[]> = {
  3: [O.LAMP, O.KEYS, O.FOOD, O.BOTTLE], 10: [O.CAGE], 11: [O.ROD],
  13: [O.BIRD], 19: [O.SNAKE], 23: [O.PLANT2], 25: [O.PLANT],
  67: [O.PLANT2], 95: [O.TRIDENT],
  117: [O.TROLL], 122: [O.TROLL], 130: [O.BEAR, O.CHAIN],
  119: [O.DRAGON, O.RUG], 120: [O.DRAGON, O.RUG], 121: [O.DRAGON, O.RUG],
};
const widths: Record<number, number> = {
  11: 20, 24: 7, 25: 9, 31: 42, 33: 16,
  1: 8, 2: 7, 4: 14, 5: 31, 6: 31, 8: 6, 10: 14, 14: 15, 15: 12,
  16: 10, 19: 12, 20: 5, 28: 17, 35: 26, 39: 5, 50: 3.5, 51: 6,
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

// Select the same physical structure from either approach.
export function roomAsset({ location, prop }: GameState) {
  if ((location === 8 || location === 9) && prop[O.GRATE] === 1) return location + '-open';
  if ((location === 17 || location === 27) && prop[O.FISSURE] === 1) return location + '-span';
  if (location === 94 && prop[O.DOOR] === 1) return '94-open';
  if ((location === 117 || location === 122) && prop[O.CHASM] === 1) return location + '-broken';
  return String(location);
}

// A distant object has no effect on discovery, scoring or reachability.
const sightlines: Record<number, { room: number; id: number; x: number; y: number; width: number; label: string }[]> = {
  57: [{ room: 13, id: O.BIRD, x: 53, y: 82, width: 2.6, label: 'A small bird far below' }],
  129: [
    { room: 130, id: O.BEAR, x: 53, y: 68, width: 9, label: 'A bear beyond the doorway' },
    { room: 130, id: O.CHAIN, x: 49, y: 69, width: 3.3, label: 'A chain beyond the doorway' },
  ],
};

function plantWidth(id: number, growth: number, location: number) {
  if (id === O.PLANT && location === 25) return [4, 4, 8, 8, 15][growth];
  if (id === O.PLANT2 && (location === 23 || location === 67)) {
    return growth === 1 ? 3 : location === 23 ? 16 : 9;
  }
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
  const nearby = (sightlines[location] ?? [])
    .filter(view => place[view.id] === view.room && !(view.id === O.BIRD && prop[O.BIRD] === 1))
    .map(view => ({ ...view, asset: itemAsset(view.id, prop[view.id]), caged: false }));
  const local = ids.map(id => {
    const index = reserved.indexOf(id);
    const spot = index >= 0 ? spots[index] : free[next];
    const [x,y,limit] = spot ?? extra[next - free.length];
    if (index < 0) next++;
    const scale = (location >= 9 ? 1.1 : 1) * Math.min(1.1, y / 87);
    const maxWidth = index >= 0 ? 32 : ids.length > 4 ? 9 : 22;
    const size = id === O.RUG && reserved.includes(O.DRAGON) ? 32 : widths[id];
    const width = plantWidth(id, prop[id], location) ?? Math.min(size * scale, limit ?? (spot ? maxWidth : 6), 2 * x, 2 * (100 - x));
    const asset = id === O.RUG ? 'spread' : itemAsset(id, prop[id]);
    return { id, x, y, width, asset, caged: id === O.CAGE && caged,
      label: gameData.objects[id].states[prop[id]] || gameData.objects[id].inventory };
  });
  return [...nearby, ...local].sort((a,b) => (a.id === O.RUG ? 0 : a.y) - (b.id === O.RUG ? 0 : b.y));
}


/** Moving dwarves live in actor state, not the ordinary object placement table. */
export function roomActors(game:GameState){
  if(!game.location || game.closed || game.dwarfStage<2)return [];
  const spots:Spot[]=[[66,90],[35,86],[84,94],[16,94],[49,78]];
  // The sixth actor is the pirate, never a dwarf overlay.
  return game.dwarfLocations.slice(0,5).flatMap((location,index)=>{
    if(location!==game.location)return [];
    const [x,y]=spots[index];
    return [{key:`dwarf-${index}`,id:O.DWARF,actor:true,x,y,width:16*y/90,
      asset:'dwarf-knife',caged:false,label:'A threatening dwarf holding a knife'}];
  });
}
