import { describe, it, expect } from "vitest";
import {
  createGame,
  step,
  score,
  isGameState,
  OBJECT as O,
  type GameState,
} from "../src/engine";

// Independent route based on Sean L. Palmer's public-domain 350-point
// walkthrough. Stochastic actors are isolated in engine.test.ts; this fixture
// parks dwarves and places the pirate chest at its canonical hiding place so
// the entire map/puzzle/endgame progression can be checked reproducibly.
// Source: https://github.com/wh0am1-dev/adventure/blob/master/walkthroughs/walkthrough2.txt
function expedition() {
  let state = step(createGame(12345), "no").state;
  state.dwarfStage = 2;
  state.dwarfLocations.fill(0);
  state.place[O.CHEST] = 114;
  const log: string[] = [];
  return {
    get state() {
      return state;
    },
    run(commands: string) {
      for (const command of commands
        .split("\n")
        .map((c) => c.trim())
        .filter(Boolean)) {
        const result = step(state, command);
        state = result.state;
        log.push(
          `${command} => room ${state.location}: ${result.output.join(" | ")}`,
        );
        expect(isGameState(state), log.slice(-8).join("\n")).toBe(true);
        expect(state.pending?.kind, log.slice(-8).join("\n")).not.toBe("death");
        expect(state.ended, log.slice(-8).join("\n")).toBe(false);
      }
    },
    checkpoint(room: number) {
      expect(state.location, log.slice(-12).join("\n")).toBe(room);
    },
  };
}

describe("classic adventure expedition", () => {
  it("solves every treasure puzzle and reaches the 350-point ending", () => {
    const game = expedition();
    game.run(`e
get lamp
xyzzy
on lamp
e
get cage
pit
e
get bird
w
d
s
get gold
n
n
free bird
drop cage
s
get jewel
n
w
get coins
e
n
get silver
n
plover
ne
get pyramid
s
plover
plugh`);
    game.checkpoint(3);
    game.run(`drop pyramid
drop coins
drop jewel
drop silver
drop gold
get bottle
get food
get keys
plugh
s
d
bedquilt
slab
s
d
pour water
u
w
u
reservoir
get water
s
s
d
s
d
pour water
u
e
d
get oil
u
w
d
climb
w
get eggs
n
oil door
n
get trident
w
d
drop bottle
sw
u
toss eggs
cross
ne
barren
e
feed bear
open chain
get chain
get bear
w
fork
ne
e
get spice
fork
w
w
cross
free bear
cross
sw
d
drop keys
bedquilt
e
n
open clam
d
d
get pearl
u
u
s
u
e
u
n
plugh`);
    game.checkpoint(3);
    game.run(`drop chain
drop spice
drop trident
drop pearl
plugh
s
d
bedquilt
w
oriental
n
w
drop lamp
e
get emerald
w
get lamp
nw
s
get vase
se
e
get pillow
w
w
w
d
climb
w
fee
fie
foe
foo
get eggs
s
d
u
w
u
s
kill dragon
yes
get rug
e
e
n
n
plugh`);
    game.checkpoint(3);
    game.run(`drop rug
drop pillow
drop vase
drop emerald
drop eggs
xyzzy
get rod
pit
d
w
wave rod
w
get diamond
w
s
e
s
s
s
n
e
n
e
nw
get chest
se
n
d
debris
xyzzy
drop rod
drop chest
drop diamond
plugh
s
d
bedquilt
e
e
get magazine
e
drop magazine`);
    expect(game.state.tally).toBe(0);
    expect(score(game.state)).toBe(276);
    for (let n = 0; n < 100 && !game.state.closed; n++)
      game.run(game.state.pending ? "no" : "wait");
    expect(game.state.closed).toBe(true);
    game.checkpoint(115);
    game.run(`sw
get rod
ne
drop rod
sw`);
    const ending = step(game.state, "blast");
    expect(ending.state.ended).toBe(true);
    expect(score(ending.state, true)).toBe(350);
    expect(ending.output.join(" ")).toMatch(/350/);
  });
});
