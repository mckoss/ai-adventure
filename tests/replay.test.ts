import { expect, it } from 'vitest';
import { createGame, isGameState, step } from '../src/engine';

it('keeps exploratory command streams valid and replayable across saves', () => {
  const commands = ['north', 'south', 'east', 'west', 'up', 'down', 'in', 'out', 'back',
    'xyzzy', 'plugh', 'plover', 'look', 'inventory', 'take lamp', 'take keys',
    'on', 'off', 'take bird', 'drop bird', 'open grate', 'get cage', 'get rod',
    'wave rod', 'drop lamp', 'get lamp', 'score', 'quit', 'no', 'yes', 'say xyzzy',
    'take', 'lamp', 'drop', 'bird', 'find gold', 'eat food', 'fill bottle',
    'pour water', 'drink', 'jump', 'help', 'unknown', '', 'read', 'kill dragon'];
  for (let seed = 1; seed <= 20; seed++) {
    let state = step(createGame(seed), 'no').state;
    let chooser = seed;
    for (let turn = 0; turn < 300 && !state.ended; turn++) {
      chooser = (Math.imul(chooser, 1664525) + 1013904223) >>> 0;
      const command = state.pending ? (chooser % 2 ? 'yes' : 'no') : commands[chooser % commands.length];
      const result = step(state, command);
      expect(isGameState(result.state), `seed ${seed}, turn ${turn}, command ${command}`).toBe(true);
      expect(result.output.every(text => typeof text === 'string' && !text.includes('>$<'))).toBe(true);
      if (turn % 11 === 0) expect(step(JSON.parse(JSON.stringify(state)), command)).toEqual(result);
      state = result.state;
    }
  }
});
