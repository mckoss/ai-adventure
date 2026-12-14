import { expect, it } from 'vitest';
import { createGame, OBJECT as O, step } from '../src/engine';
import { gameData } from '../src/data';
import { roomTitle, roomTitles } from '../src/room-titles';
import { itemAsset, roomAsset, roomItems, roomActors } from '../src/room-items';

it('places every inventory object on the cave floor when dropped', () => {
  const game = createGame();
  game.location = 12;
  for (const [key, obj] of Object.entries(gameData.objects)) {
    const id = Number(key);
    if (obj.inventory.startsWith('*') || id === O.WATER || id === O.OIL) continue;
    game.place[id] = 12;
    expect(roomItems(game).find(item => item.id === id)?.width, obj.inventory).toBeGreaterThan(0);
    game.place[id] = 0;
  }
});

it('shows the dragon and rug from both approaches and hides removed objects', () => {
  const game = createGame();
  for (const room of [119, 121]) {
    game.location = room;
    expect(roomItems(game).map(item => item.asset)).toEqual(['spread', '31']);
  }
  game.fixed[O.DRAGON] = -1;
  expect(roomItems(game).map(item => item.asset)).toEqual(['spread']);
});

it('distinguishes inventory states and preserves both steps of a silent climb', () => {
  const game = createGame();
  delete game.pending;
  game.location = 25;
  game.place[O.LAMP] = game.place[O.BOTTLE] = -1;
  game.prop[O.LAMP] = 1;
  game.prop[O.BOTTLE] = 2;
  const inventory = step(game, 'inventory');
  expect(Object.values(inventory.illustrations).flat().map(a =>
    'item' in a && itemAsset(a.item, a.prop))).toEqual(['lit', 'oil']);
  game.prop[O.PLANT] = 2;
  const climb = step(game, 'climb');
  expect(climb.output).not.toContain('>$<');
  expect(climb.illustrations[0]).toEqual([{ room: 31 }, { room: 90 }]);
});

it.each([
  [O.GRATE, 8, 'open'], [O.GRATE, 9, 'open'],
  [O.FISSURE, 17, 'span'], [O.FISSURE, 27, 'span'],
  [O.DOOR, 94, 'open'],
  [O.CHASM, 117, 'broken'], [O.CHASM, 122, 'broken'],
] as const)('reflects object %i at location %i', (id, room, variant) => {
  const state = createGame();
  state.location = room;
  expect(roomAsset(state)).toBe(String(room));
  state.prop[id] = 1;
  expect(roomAsset(state)).toBe(room + '-' + variant);
});

it.each([[57, O.BIRD], [129, O.BEAR], [129, O.CHAIN]])('tracks distant objects in room %i', (room, id) => {
  const state = createGame();
  state.location = room;
  const before = structuredClone(state);
  expect(roomItems(state).some(item => item.id === id)).toBe(true);
  expect(state).toEqual(before);
  state.place[id] = -1;
  expect(roomItems(state).some(item => item.id === id)).toBe(false);
  state.place[id] = room;
  expect(roomItems(state).filter(item => item.id === id)).toHaveLength(1);
});

it('keeps the growing plant aligned with the west pit from both rims', () => {
  const state = createGame();
  for (const location of [23, 67]) {
    state.location = location;
    const plant = () => roomItems(state).find(item => item.id === O.PLANT2);
    state.prop[O.PLANT2] = 0;
    expect(plant()).toBeUndefined();
    state.prop[O.PLANT2] = 1;
    const small = plant()!;
    state.prop[O.PLANT2] = 2;
    expect(plant()?.x).toBe(small.x);
    expect(plant()?.width).toBeGreaterThan(small.width);
  }
});

it('names every location uniquely including automatic moves and maze rooms', () => {
  expect(Object.keys(roomTitles)).toEqual(Object.keys(gameData.long));
  const titles = Object.values(roomTitles).map(name => name.trim().toLowerCase());
  expect(titles).not.toContain('');
  expect(new Set(titles).size).toBe(titles.length);
  expect(roomTitles[15]).toBe('Hall of Mists');
});

it('hides identifying names throughout both mazes outside debug mode', () => {
  const passages = [42, 43, 44, 45, 49, 50, 51, 52, 53, 55, 57, 80, 83, 84, 87,
    107, 112, 131, 132, 133, 134, 135, 136, 137, 138, 139];
  const ends = [46, 47, 48, 54, 56, 58, 81, 82, 85, 86, 114, 140];
  for (const id of passages) expect(roomTitle(id)).toBe('Twisty Passages');
  for (const id of ends) expect(roomTitle(id)).toBe('Dead End');
  for (const id of [...passages, ...ends]) expect(roomTitle(id, true)).toBe(roomTitles[id]);
  expect(roomTitle(15)).toBe('Hall of Mists');
});


it('shows every present hostile dwarf with a knife without treating the pirate as a dwarf',()=>{
  const game=createGame();game.location=66;game.dwarfLocations=[66,66,0,19,0,66];
  expect(roomActors(game)).toEqual([]);
  game.dwarfStage=2;const before=structuredClone(game);
  const actors=roomActors(game);expect(actors).toHaveLength(2);
  expect(new Set(actors.map(actor=>actor.key)).size).toBe(2);
  expect(actors.every(actor=>actor.asset==='dwarf-knife' && actor.id===O.DWARF && actor.actor)).toBe(true);
  expect(game).toEqual(before);
  game.dwarfLocations[0]=0;expect(roomActors(game).map(actor=>actor.key)).toEqual(['dwarf-1']);
  game.location=67;expect(roomActors(game)).toEqual([]);
  game.location=66;game.closed=true;expect(roomActors(game)).toEqual([]);
});
