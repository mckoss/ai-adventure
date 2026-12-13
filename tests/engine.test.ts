import { describe, expect, it } from "vitest";
import {
  createGame,
  describe as roomDescription,
  isGameState,
  OBJECT as O,
  score,
  step,
  type GameState,
} from "../src/engine";

function game(location = 3): GameState {
  const state = createGame(1977);
  delete state.pending;
  state.location = state.oldLocation = state.oldLocation2 = location;
  state.dwarfLocations.fill(0);
  state.dwarfStage = 1;
  state.place[O.LAMP] = -1;
  state.prop[O.LAMP] = 1;
  return state;
}
function command(state: GameState, input: string) {
  return step(state, input).state;
}
function carry(state: GameState, ...objects: number[]) {
  for (const object of objects) state.place[object] = -1;
  return state;
}

describe("parser, inventory, and serializable turns", () => {
  it("starts with instructions, whose cost and extended lamp life follow the original", () => {
    const state = createGame();
    expect(roomDescription(state).join(" ")).toContain("WELCOME TO ADVENTURE");
    const no = command(state, "no");
    expect(no.hinted[3]).toBe(false);
    expect(no.lampLife).toBe(330);
    const yes = command(state, "yes");
    expect(yes.hinted[3]).toBe(true);
    expect(yes.lampLife).toBe(1000);
    expect(score(no) - score(yes)).toBe(5);
  });

  it("matches vocabulary on five letters, synonyms, and object-verb order", () => {
    const lamp = game();
    lamp.place[O.LAMP] = 3;
    expect(command(lamp, "take lantern").place[O.LAMP]).toBe(-1);
    expect(command(game(), "keys take").place[O.KEYS]).toBe(-1);
    expect(command(game(), "get keys").place[O.KEYS]).toBe(-1);
    const state = command(game(1), "east");
    expect(state.location).toBe(3);
    expect(command(state, "out").location).toBe(1);
  });

  it("asks for a missing object and executes the answer as one command", () => {
    const state = command(game(), "take");
    expect(state.pendingVerb).toBe(1);
    expect(command(state, "keys").place[O.KEYS]).toBe(-1);
  });

  it("does not mutate earlier states and round-trips an ongoing game through JSON", () => {
    const before = game();
    const original = JSON.stringify(before);
    const after = command(before, "take keys");
    expect(JSON.stringify(before)).toBe(original);
    expect(after.place[O.KEYS]).toBe(-1);
    const restored: unknown = JSON.parse(JSON.stringify(after));
    expect(isGameState(restored)).toBe(true);
    expect(step(restored as GameState, "west")).toEqual(step(after, "west"));
    expect(isGameState({ ...after, location: 999 })).toBe(false);
    expect(isGameState({ ...after, place: [1] })).toBe(false);
    expect(isGameState({ ...after, rng: NaN })).toBe(false);
    expect(
      isGameState({ ...after, pending: { kind: "hint-cost", hint: 999 } }),
    ).toBe(false);
  });

  it("enforces the seven-object carrying limit", () => {
    const state = carry(game(), O.KEYS, O.CAGE, O.ROD, O.FOOD, O.BOTTLE, O.AXE);
    state.place[O.GOLD] = state.location;
    state.prop[O.GOLD] = 0;
    const result = step(state, "take gold");
    expect(result.state.place[O.GOLD]).toBe(state.location);
    expect(result.output.join(" ")).toMatch(/CARRY ANYTHING MORE/i);
  });
});

describe("original travel predicates and puzzles", () => {
  it("keeps original numeric identities and hides nonprinting object states", () => {
    expect(O.MIRROR).toBe(23);
    expect(O.PLANT).toBe(24);
    expect(O.PLANT2).toBe(25);
    const text = roomDescription(game(101)).join(" ");
    expect(text).not.toContain(">$<");
  });

  it("requires a lit lamp to see dark cave rooms", () => {
    const state = game(15);
    state.prop[O.LAMP] = 0;
    expect(roomDescription(state).join(" ")).toContain("PITCH DARK");
    state.prop[O.LAMP] = 1;
    expect(roomDescription(state).join(" ")).toContain("HALL");
  });

  it("keeps the grate locked until keys are present, on both sides", () => {
    let state = game(8);
    expect(command(state, "down").location).toBe(8);
    expect(command(state, "unlock grate").prop[O.GRATE]).toBe(0);
    state = carry(state, O.KEYS);
    state = command(state, "unlock grate");
    expect(state.prop[O.GRATE]).toBe(1);
    state = command(state, "down");
    expect(state.location).toBe(9);
    state = command(state, "lock grate");
    expect(state.prop[O.GRATE]).toBe(0);
    expect(command(state, "up").location).toBe(9);
  });

  it("requires a cage for the bird, and the rod frightens it away", () => {
    let state = game(13);
    expect(command(state, "take bird").place[O.BIRD]).toBe(13);
    carry(state, O.CAGE, O.ROD);
    expect(command(state, "take bird").place[O.BIRD]).toBe(13);
    state = command(state, "drop rod");
    state = command(state, "take bird");
    expect(state.prop[O.BIRD]).toBe(1);
    expect(state.place[O.BIRD]).toBe(-1);
    state = command(state, "drop cage");
    expect(state.place[O.BIRD]).toBe(13);
    expect(state.prop[O.BIRD]).toBe(1);
    state = command(state, "take bird");
    expect(state.place[O.CAGE]).toBe(-1);
  });

  it("releases the bird against the snake and opens the blocked passages", () => {
    let state = carry(game(19), O.CAGE, O.BIRD);
    state.prop[O.BIRD] = 1;
    expect(command(state, "north").location).toBe(19);
    state = command(state, "drop bird");
    expect(state.prop[O.SNAKE]).toBe(1);
    expect(state.place[O.SNAKE]).toBe(0);
    expect(state.place[O.BIRD]).toBe(19);
    expect(command(state, "north").location).toBe(28);
  });

  it("only waves the carried real rod to build the fissure bridge", () => {
    let state = game(17);
    expect(command(state, "west").location).toBe(17);
    state = carry(state, O.ROD);
    state = command(state, "wave rod");
    expect(state.prop[O.FISSURE]).toBe(1);
    expect(command(state, "west").location).toBe(27);
    state = command(state, "wave rod");
    expect(state.prop[O.FISSURE]).toBe(0);
  });

  it("handles water, oil, and the plant growth cycle without losing bottle state", () => {
    let state = carry(game(25), O.BOTTLE);
    state.place[O.WATER] = -1;
    state = command(state, "pour water");
    expect(state.prop[O.PLANT]).toBe(2);
    expect(state.prop[O.PLANT2]).toBe(1);
    expect(state.prop[O.BOTTLE]).toBe(1);
    expect(state.place[O.WATER]).toBe(0);
    state.location = 24; // East pit contains oil.
    state = command(state, "fill bottle");
    expect(state.prop[O.BOTTLE]).toBe(2);
    expect(state.place[O.OIL]).toBe(-1);
    state.location = 94;
    state = command(state, "pour oil");
    expect(state.prop[O.DOOR]).toBe(1);
    expect(state.prop[O.BOTTLE]).toBe(1);
    expect(state.place[O.OIL]).toBe(0);
    state.location = 3;
    state = command(state, "fill bottle");
    expect(state.place[O.WATER]).toBe(-1);
    state.location = 25;
    state = command(state, "pour bottle");
    expect(state.prop[O.PLANT]).toBe(4);
    state.location = 3;
    state = command(state, "fill bottle");
    state.location = 25;
    state = command(state, "pour water");
    expect(state.prop[O.PLANT]).toBe(0);
  });

  it("requires a trident and a grounded clam to release the pearl downstream", () => {
    let state = game(103);
    expect(command(state, "open clam").place[O.PEARL]).toBe(0);
    state = carry(state, O.TRIDENT, O.CLAM);
    expect(command(state, "open clam").place[O.PEARL]).toBe(0);
    state = command(state, "drop clam");
    state = command(state, "open clam");
    expect(state.place[O.CLAM]).toBe(0);
    expect(state.place[O.OYSTER]).toBe(103);
    expect(state.place[O.PEARL]).toBe(105);
  });

  it("feeds the bear before releasing its chain, then takes the bear along", () => {
    let state = carry(game(130), O.KEYS, O.FOOD);
    state.prop[O.CHAIN] = 1;
    expect(command(state, "unlock chain").fixed[O.CHAIN]).toBe(-1);
    state = command(state, "feed bear");
    expect(state.prop[O.BEAR]).toBe(1);
    expect(state.place[O.FOOD]).toBe(0);
    expect(command(state, "take bear").place[O.BEAR]).toBe(130);
    state = command(state, "unlock chain");
    expect(state.prop[O.BEAR]).toBe(2);
    expect(state.fixed[O.BEAR]).toBe(0);
    expect(state.fixed[O.CHAIN]).toBe(0);
    state = command(state, "take bear");
    expect(state.place[O.BEAR]).toBe(-1);
    state.location = 117;
    state = command(state, "drop bear");
    expect(state.prop[O.TROLL]).toBe(2);
    expect(state.place[O.TROLL]).toBe(0);
  });

  it("kills the dragon only on confirmation and merges both sides of the room", () => {
    let state = game(119);
    state = command(state, "kill dragon");
    expect(state.pending?.kind).toBe("dragon");
    state = command(state, "yes");
    expect(state.prop[O.DRAGON]).toBe(2);
    expect(state.location).toBe(120);
    expect(state.place[O.RUG]).toBe(120);
    expect(state.fixed[O.RUG]).toBe(0);
    expect(command(state, "take rug").place[O.RUG]).toBe(-1);
  });

  it("breaks a dropped vase unless a pillow cushions it", () => {
    const state = carry(game(3), O.VASE);
    state.prop[O.VASE] = 0;
    const broken = command(state, "drop vase");
    expect(broken.prop[O.VASE]).toBe(2);
    expect(broken.fixed[O.VASE]).toBe(-1);
    state.place[O.PILLOW] = 3;
    expect(command(state, "drop vase").prop[O.VASE]).toBe(0);
  });

  it("returns golden eggs only after the uninterrupted fee-fie-foe-foo sequence", () => {
    let state = game(92);
    state.place[O.EGGS] = 0;
    for (const input of ["fee", "fie", "foe", "foo"])
      state = command(state, input);
    expect(state.place[O.EGGS]).toBe(92);
    state.place[O.EGGS] = 0;
    for (const input of ["fee", "look", "fie", "foe", "foo"])
      state = command(state, input);
    expect(state.place[O.EGGS]).toBe(0);
  });
});

describe("death, resource limits, scoring, and the endgame", () => {
  it("offers reincarnation, leaves the lamp at the road, and drops other items before death", () => {
    let state = carry(game(17), O.KEYS);
    state = command(state, "jump"); // Into the unbridged fissure.
    expect(state.pending?.kind).toBe("death");
    state = command(state, "yes");
    expect(state.deaths).toBe(1);
    expect(state.location).toBe(3);
    expect(state.place[O.LAMP]).toBe(1);
    expect(state.prop[O.LAMP]).toBe(0);
    expect(state.place[O.KEYS]).toBe(17);
  });

  it("makes the first dwarf knife miss and reproduces actor randomness after a save", () => {
    const state = game(19);
    state.dwarfStage = 2;
    state.dwarfLocations[0] = 19;
    state.dwarfPrevious[0] = 19;
    state.dwarfSeen[0] = true;
    const result = step(state, "null");
    expect(result.state.dwarfStage).toBe(3);
    expect(result.state.pending?.kind).not.toBe("death");
    expect(result.output.join(" ")).toMatch(/MISSES/i);
    const restored = JSON.parse(JSON.stringify(state)) as GameState;
    expect(JSON.stringify(step(restored, "null"))).toBe(JSON.stringify(result));
  });

  it("lets the pirate steal carried treasures and reveals his chest and message", () => {
    const state = carry(game(19), O.GOLD);
    state.prop[O.GOLD] = 0;
    state.dwarfStage = 3;
    state.dwarfLocations[5] = 19;
    state.dwarfPrevious[5] = 19;
    state.dwarfSeen[5] = true;
    const result = step(state, "null");
    expect(result.state.place[O.GOLD]).toBe(114);
    expect(result.state.place[O.CHEST]).toBe(114);
    expect(result.state.place[O.MESSAGE]).toBe(140);
    expect(result.state.dwarfSeen[5]).toBe(false);
    expect(result.output.join(" ")).toMatch(/PIRATE/i);
  });

  it("replaces fading lamp batteries once and eventually exhausts the lamp", () => {
    let state = game(3);
    carry(state, O.BATTERIES);
    state.lampLife = 31;
    state = command(state, "look");
    expect(state.prop[O.BATTERIES]).toBe(1);
    expect(state.place[O.BATTERIES]).toBe(3);
    expect(state.lampLife).toBe(2530);
    state.location = 15;
    state.lampLife = 1;
    state = command(state, "look");
    expect(state.lampLife).toBe(-1);
    expect(state.prop[O.LAMP]).toBe(0);
  });

  it("scores treasure discovery, intact deposits, deaths, hints, and the 350-point finish", () => {
    const state = createGame();
    expect(score(state)).toBe(32);
    state.prop[O.GOLD] = 0;
    expect(score(state)).toBe(34);
    state.place[O.GOLD] = 3;
    expect(score(state)).toBe(44);
    state.deaths = 1;
    expect(score(state)).toBe(34);
    state.hinted[4] = true;
    expect(score(state)).toBe(32);
    const perfect = createGame();
    for (let id = 50; id <= 64; id++) {
      perfect.prop[id] = 0;
      perfect.place[id] = 3;
    }
    perfect.place[O.MAGAZINE] = 108;
    perfect.dwarfStage = 1;
    perfect.closing = perfect.closed = true;
    perfect.bonus = 133;
    expect(score(perfect, true)).toBe(350);
    perfect.prop[O.VASE] = 2;
    expect(score(perfect, true)).toBe(336);
  });

  it("starts closing after all treasures are found and transports into the repository", () => {
    let state = game(15);
    state.tally = 0;
    state.clock1 = 1;
    state.prop[O.GRATE] = state.prop[O.FISSURE] = 1;
    state = command(state, "look");
    expect(state.closing).toBe(true);
    expect(state.prop[O.GRATE]).toBe(0);
    expect(state.prop[O.FISSURE]).toBe(0);
    state.clock2 = 1;
    state = command(state, "look");
    expect(state.closed).toBe(true);
    expect(state.location).toBe(115);
    expect(state.place[O.ROD2]).toBe(116);
    expect(state.place[O.KEYS]).not.toBe(-1);
  });

  it("supports the repository dynamite solution and terminates further play", () => {
    let state = game(115);
    state.closing = state.closed = true;
    state.clock1 = -1;
    state.clock2 = 100;
    state.place[O.ROD2] = 116;
    state.prop[O.ROD2] = -1;
    state = command(state, "sw");
    expect(state.location).toBe(116);
    state = command(state, "take rod");
    expect(state.place[O.ROD2]).toBe(-1);
    state = command(state, "ne");
    state = command(state, "drop rod");
    state = command(state, "sw");
    state = command(state, "blast");
    expect(state.ended).toBe(true);
    expect(state.bonus).toBe(133);
    expect(command(state, "north")).toEqual(state);
  });
});

describe('special travel and seeded hazards', () => {
  it('restricts the plover squeeze to no inventory or the emerald alone', () => {
    const state = game(99);
    expect(command(state, 'east').location).toBe(99);
    state.place[O.LAMP] = 3;
    expect(command(state, 'east').location).toBe(100);
    carry(state, O.EMERALD);
    expect(command(state, 'east').location).toBe(100);
    carry(state, O.KEYS);
    expect(command(state, 'east').location).toBe(99);
  });
  it('leaves the emerald behind when using plover magic', () => {
    const state = carry(game(33), O.EMERALD);
    state.prop[O.EMERALD] = 0;
    const result = command(state, 'plover');
    expect(result.location).toBe(100);
    expect(result.place[O.EMERALD]).toBe(33);
    expect(result.place[O.LAMP]).toBe(-1);
  });
  it('requires troll payment for each crossing and collapses under a carried bear', () => {
    let state = carry(game(117), O.GOLD);
    expect(command(state, 'across').location).toBe(117);
    state = command(state, 'throw gold');
    expect(state.place[O.GOLD]).toBe(0);
    state = command(state, 'across');
    expect(state.location).toBe(122);
    expect(state.prop[O.TROLL]).toBe(1);
    state = command(state, 'across');
    expect(state.location).toBe(122);
    expect(state.place[O.TROLL]).toBe(117);
    state.place[O.TROLL] = state.fixed[O.TROLL] = 0;
    state.prop[O.TROLL] = 2;
    carry(state, O.BEAR);
    state.prop[O.BEAR] = 2;
    state = command(state, 'across');
    expect(state.pending?.kind).toBe('death');
    expect(state.prop[O.CHASM]).toBe(1);
    expect(state.prop[O.BEAR]).toBe(3);
    expect(state.place[O.BEAR]).toBe(117);
  });
  it('activates dwarves only deep in the cave and drops the first axe on encounter', () => {
    const surface = game(1);
    surface.dwarfStage = 0;
    expect(command(surface, 'null').dwarfStage).toBe(0);
    let deep = game(15);
    deep.dwarfStage = 0;
    deep = command(deep, 'null');
    expect(deep.dwarfStage).toBe(1);
    expect(deep.place[O.AXE]).toBe(0);
    deep.rng = 15360;
    deep = command(deep, 'null');
    expect(deep.dwarfStage).toBe(2);
    expect(deep.place[O.AXE]).toBe(15);
  });
  it('blocks retreat through a pursuing dwarf and keeps it following the player', () => {
    const state = game(19);
    state.dwarfStage = 2;
    state.dwarfLocations[0] = 19;
    state.dwarfPrevious[0] = 15;
    state.dwarfSeen[0] = true;
    const blocked = step(state, 'east');
    expect(blocked.state.location).toBe(19);
    expect(blocked.output.join(' ')).toMatch(/DWARF.*BLOCKS/i);
    state.prop[O.SNAKE] = 1;
    const followed = command(state, 'north');
    expect(followed.location).toBe(28);
    expect(followed.dwarfLocations[0]).toBe(28);
    expect(followed.dwarfSeen[0]).toBe(true);
  });
  it('can hit or miss a dwarf with an axe, dropping the axe in either case', () => {
    const state = carry(game(19), O.AXE);
    state.dwarfStage = 2;
    state.dwarfLocations[0] = 19;
    state.dwarfSeen[0] = true;
    state.rng = 5376;
    const hit = command(state, 'throw axe');
    expect(hit.dwarfKills).toBe(1);
    expect(hit.dwarfLocations[0]).toBe(0);
    expect(hit.place[O.AXE]).toBe(19);
    state.rng = 1;
    const miss = command(state, 'throw axe');
    expect(miss.dwarfKills).toBe(0);
    expect(miss.dwarfLocations[0]).toBe(19);
    expect(miss.place[O.AXE]).toBe(19);
  });
  it('falls into a pit in darkness and permits declining reincarnation', () => {
    const state = game(15);
    state.prop[O.LAMP] = 0;
    state.dwarfStage = 0;
    state.rng = 1;
    const fallen = command(state, 'null');
    expect(fallen.pending?.kind).toBe('death');
    const declined = command(fallen, 'no');
    expect(declined.ended).toBe(true);
    expect(declined.deaths).toBe(1);
  });
  it('steals ground treasure too while protecting the pyramid near the plover room', () => {
    const state = carry(game(100), O.GOLD, O.PYRAMID);
    state.prop[O.GOLD] = state.prop[O.PYRAMID] = 0;
    state.place[O.DIAMONDS] = 100;
    state.prop[O.DIAMONDS] = 0;
    state.dwarfStage = 3;
    state.dwarfLocations[5] = 100;
    state.dwarfPrevious[5] = 100;
    state.dwarfSeen[5] = true;
    const stolen = command(state, 'null');
    expect(stolen.place[O.GOLD]).toBe(114);
    expect(stolen.place[O.DIAMONDS]).toBe(114);
    expect(stolen.place[O.PYRAMID]).toBe(-1);
    state.location = 46;
    expect(command(state, 'null').place[O.GOLD]).toBe(-1);
    state.location = 114;
    expect(command(state, 'null').place[O.GOLD]).toBe(-1);
  });
  it('reveals the hidden chest when it is the last undiscovered treasure', () => {
    const state = game(19);
    state.tally = 1;
    state.dwarfStage = 3;
    state.dwarfLocations[5] = 19;
    state.dwarfPrevious[5] = 19;
    state.dwarfSeen[5] = true;
    const found = command(state, 'null');
    expect(found.place[O.CHEST]).toBe(114);
    expect(found.place[O.MESSAGE]).toBe(140);
    expect(found.dwarfLocations[5]).toBe(114);
  });
});

describe('forced movement and repository cleanup', () => {
  it.each([[14, 'down'], [17, 'forward']] as const)('drops possessions in safe room %i after forced death', (location, input) => {
    let state = carry(game(location), O.KEYS, O.GOLD);
    state.prop[O.GOLD] = 0;
    state.oldLocation = state.oldLocation2 = 33;
    state = command(state, input);
    expect(state.pending?.kind).toBe('death');
    state = command(state, 'yes');
    expect(state.location).toBe(3);
    expect(state.place[O.KEYS]).toBe(location);
    expect(state.place[O.GOLD]).toBe(location);
    expect(state.place[O.LAMP]).toBe(1);
  });

  it('removes carried liquids and other possessions when moving into the closed repository', () => {
    const state = carry(game(15), O.KEYS, O.BOTTLE, O.WATER, O.OIL);
    state.closing = true;
    state.clock1 = -1;
    state.clock2 = 1;
    const closed = command(state, 'null');
    expect(closed.closed).toBe(true);
    expect(closed.location).toBe(115);
    expect(closed.place[O.WATER]).toBe(0);
    expect(closed.place[O.OIL]).toBe(0);
    expect(closed.place[O.KEYS]).toBe(0);
    expect(closed.place[O.BOTTLE]).toBe(115);
    expect(closed.prop[O.BOTTLE]).toBe(-2);
  });

  it('evaluates forced plant travel conditions before choosing its fallback', () => {
    const short = game(31);
    short.prop[O.PLANT] = 0;
    expect(command(short, 'null').location).toBe(25);
    short.prop[O.PLANT] = 2;
    expect(command(short, 'null').location).toBe(23);
  });
});
