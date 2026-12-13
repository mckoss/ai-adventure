import { expect, it } from 'vitest';
import { createGame, OBJECT as O, step } from '../src/engine';
import { gameData } from '../src/data';
import { itemAsset, roomItems } from '../src/room-items';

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
