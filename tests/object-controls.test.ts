import { expect, it } from 'vitest';
import { createGame, OBJECT as O, step } from '../src/engine';
import { inventoryItems, takeCommand, inventoryAction, inventoryChoices } from '../src/object-controls';

it('uses parser commands so pickup rules and turn accounting remain intact', () => {
  const game = createGame(); delete game.pending; game.location = 3;
  expect(step(game, takeCommand(O.LAMP)!)).toEqual(step(game, 'TAKE LAMP'));
  game.location = 13; game.place[O.LAMP] = -1; game.prop[O.LAMP] = 1;
  const result = step(game, takeCommand(O.BIRD)!);
  expect(result.state.place[O.BIRD]).toBe(13);
  expect(inventoryItems(result.state).map(item => item.id)).not.toContain(O.BIRD);
});
it('tracks carried variants and excludes liquid pseudo-objects', () => {
  const game = createGame();
  game.place[O.LAMP] = game.place[O.BOTTLE] = game.place[O.WATER] = -1;
  game.prop[O.LAMP] = 1; game.prop[O.BOTTLE] = 2;
  expect(inventoryItems(game).map(item => item.asset)).toEqual(['lit', 'oil']);
  game.prop[O.BOTTLE] = 1;
  expect(inventoryItems(game).find(item => item.id === O.BOTTLE)?.asset).toBe('empty');
  game.place[O.LAMP] = game.location;
  expect(inventoryItems(game).map(item => item.id)).toEqual([O.BOTTLE]);
});

it('executes inventory defaults through the original engine', () => {
  let game = createGame(); delete game.pending; game.location = 3;
  for (const id of [O.LAMP, O.FOOD, O.BOTTLE]) game = step(game, takeCommand(id)!).state;
  game = step(game, inventoryAction(game, O.LAMP)!).state;
  expect(game.prop[O.LAMP]).toBe(1);
  game = step(game, inventoryAction(game, O.LAMP)!).state;
  expect(game.prop[O.LAMP]).toBe(0);
  game = step(game, inventoryAction(game, O.FOOD)!).state;
  expect(game.place[O.FOOD]).toBe(0);
  game = step(game, inventoryAction(game, O.BOTTLE)!).state;
  expect(game.prop[O.BOTTLE]).toBe(1);
  expect(inventoryAction(game, O.BOTTLE)).toBeUndefined();
  expect(inventoryChoices(game, O.BOTTLE).map(c => c.command)).toEqual(['FILL BOTTLE','DROP BOTTL']);
});
