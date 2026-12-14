/** A deterministic, serializable port of the 1977 Adventure rules.
 * Numeric objects, motions, messages and travel predicates retain their original
 * identities so each rule can be checked against advent.for and advent.dat.
 */
import { gameData as data } from "./data";

export const OBJECT = {
  KEYS: 1,
  LAMP: 2,
  GRATE: 3,
  CAGE: 4,
  ROD: 5,
  ROD2: 6,
  STEPS: 7,
  BIRD: 8,
  DOOR: 9,
  PILLOW: 10,
  SNAKE: 11,
  FISSURE: 12,
  TABLET: 13,
  CLAM: 14,
  OYSTER: 15,
  MAGAZINE: 16,
  DWARF: 17,
  KNIFE: 18,
  FOOD: 19,
  BOTTLE: 20,
  WATER: 21,
  OIL: 22,
  PLANT: 24,
  PLANT2: 25,
  AXE: 28,
  MIRROR: 23,
  DRAGON: 31,
  CHASM: 32,
  TROLL: 33,
  TROLL2: 34,
  BEAR: 35,
  MESSAGE: 36,
  VENDING: 38,
  BATTERIES: 39,
  GOLD: 50,
  DIAMONDS: 51,
  SILVER: 52,
  JEWELS: 53,
  COINS: 54,
  CHEST: 55,
  EGGS: 56,
  TRIDENT: 57,
  VASE: 58,
  EMERALD: 59,
  PYRAMID: 60,
  PEARL: 61,
  RUG: 62,
  SPICES: 63,
  CHAIN: 64,
} as const;
const O = OBJECT;
export type Pending =
  | { kind: "instructions" | "quit" | "death" | "dragon" | "oyster" }
  | { kind: "hint-offer" | "hint-cost"; hint: number };
export interface GameState {
  schemaVersion: 1;
  location: number;
  oldLocation: number;
  oldLocation2: number;
  turns: number;
  place: number[];
  fixed: number[];
  prop: number[];
  visits: number[];
  dwarfLocations: number[];
  dwarfPrevious: number[];
  dwarfSeen: boolean[];
  dwarfStage: number;
  dwarfKills: number;
  knifeLocation: number;
  lampLife: number;
  lampWarned: boolean;
  deaths: number;
  gaveUp: boolean;
  closing: boolean;
  closed: boolean;
  panic: boolean;
  clock1: number;
  clock2: number;
  tally: number;
  lostTreasures: number;
  bonus: number;
  ended: boolean;
  hinted: boolean[];
  hintTurns: number[];
  brief: boolean;
  detail: number;
  foobar: number;
  westCount: number;
  rng: number;
  wasDark: boolean;
  pending?: Pending;
  pendingVerb?: number;
  pendingObject?: number;
}
export type Illustration = { room: number } | { item: number; prop: number };
export type Movement = { from: number; to: number; motion: number };
export interface TurnResult {
  movements: Movement[];
  illustrations: Record<number, Illustration[]>;
  state: GameState;
  output: string[];
}
const size = 101;
const ints = (n: number) => Array<number>(n).fill(0);
const treasures = Object.keys(data.objects)
  .map(Number)
  .filter((n) => n >= 50 && n <= 79);

export function createGame(seed = 1977): GameState {
  const s: GameState = {
    schemaVersion: 1,
    location: 1,
    oldLocation: 1,
    oldLocation2: 1,
    turns: 0,
    place: ints(size),
    fixed: ints(size),
    prop: ints(size),
    visits: ints(151),
    dwarfLocations: [19, 27, 33, 44, 64, 114],
    dwarfPrevious: ints(6),
    dwarfSeen: Array<boolean>(6).fill(false),
    dwarfStage: 0,
    dwarfKills: 0,
    knifeLocation: 0,
    lampLife: 330,
    lampWarned: false,
    deaths: 0,
    gaveUp: false,
    closing: false,
    closed: false,
    panic: false,
    clock1: 30,
    clock2: 50,
    tally: treasures.length,
    lostTreasures: 0,
    bonus: 0,
    ended: false,
    hinted: Array<boolean>(20).fill(false),
    hintTurns: ints(20),
    brief: false,
    detail: 0,
    foobar: 0,
    westCount: 0,
    rng: seed >>> 0 || 1,
    wasDark: false,
    pending: { kind: "instructions" },
  };
  for (const [id, p] of Object.entries(data.placements)) {
    s.place[+id] = p.place;
    s.fixed[+id] = p.fixed;
  }
  for (const id of treasures) s.prop[id] = -1;
  return s;
}

/** Reject malformed saves before they can enter engine logic. */
export function isGameState(value: unknown): value is GameState {
  if (!value || typeof value !== "object") return false;
  const s = value as Record<string, unknown>;
  const scalar = [
    "location",
    "oldLocation",
    "oldLocation2",
    "turns",
    "dwarfStage",
    "dwarfKills",
    "knifeLocation",
    "lampLife",
    "deaths",
    "clock1",
    "clock2",
    "tally",
    "lostTreasures",
    "bonus",
    "detail",
    "foobar",
    "westCount",
    "rng",
  ];
  const flags = [
    "lampWarned",
    "gaveUp",
    "closing",
    "closed",
    "panic",
    "ended",
    "brief",
    "wasDark",
  ];
  if (
    s.schemaVersion !== 1 ||
    scalar.some((k) => !Number.isSafeInteger(s[k])) ||
    flags.some((k) => typeof s[k] !== "boolean")
  )
    return false;
  const arrays: Record<string, number> = {
    place: 101,
    fixed: 101,
    prop: 101,
    visits: 151,
    dwarfLocations: 6,
    dwarfPrevious: 6,
    hintTurns: 20,
  };
  for (const [key, len] of Object.entries(arrays))
    if (
      !Array.isArray(s[key]) ||
      s[key].length !== len ||
      Array.from(s[key]).some((v: unknown) => !Number.isSafeInteger(v))
    )
      return false;
  for (const [key, len] of Object.entries({ dwarfSeen: 6, hinted: 20 }))
    if (
      !Array.isArray(s[key]) ||
      s[key].length !== len ||
      Array.from(s[key]).some((v: unknown) => typeof v !== "boolean")
    )
      return false;
  const loc = (v: number) => v === 0 || Object.hasOwn(data.long, v);
  const state = s as unknown as GameState;
  if (
    !loc(state.location) ||
    !loc(state.oldLocation) ||
    !loc(state.oldLocation2) ||
    state.turns < 0 ||
    state.deaths < 0 ||
    state.deaths > 3 ||
    state.rng < 0 ||
    state.rng > 0xffffffff
  )
    return false;
  if (
    state.place.some((v) => v < -1 || !loc(Math.max(v, 0))) ||
    state.fixed.some((v) => v < -1 || !loc(Math.max(v, 0)))
  )
    return false;
  if (
    state.dwarfLocations.some((v) => !loc(v)) ||
    state.dwarfPrevious.some((v) => !loc(v))
  )
    return false;
  if (
    state.prop.some((v) => v < -10 || v > 10) ||
    state.visits.some((v) => v < 0) ||
    state.hintTurns.some((v) => v < 0)
  )
    return false;
  if (state.pending !== undefined) {
    if (!state.pending || typeof state.pending !== "object") return false;
    const p = state.pending;
    if (
      ![
        "instructions",
        "quit",
        "death",
        "dragon",
        "oyster",
        "hint-offer",
        "hint-cost",
      ].includes(p.kind)
    )
      return false;
    if (
      (p.kind === "hint-offer" || p.kind === "hint-cost") &&
      (!Number.isInteger(p.hint) || !data.hints[p.hint])
    )
      return false;
  }
  if (
    state.pendingVerb !== undefined &&
    (!Number.isInteger(state.pendingVerb) ||
      state.pendingVerb < 1 ||
      state.pendingVerb > 31)
  )
    return false;
  if (
    state.pendingObject !== undefined &&
    (!Number.isInteger(state.pendingObject) ||
      !Object.values(data.vocabulary).some((ids) =>
        ids.includes(1000 + state.pendingObject!),
      ))
  )
    return false;
  return true;
}

/** Score as if quitting now (the original SCORE command excludes survival bonus). */
export function score(s: GameState, final = false): number {
  let n = (3 - s.deaths) * 10 + 2;
  for (const id of treasures) {
    const max = id < 55 ? 12 : id === 55 ? 14 : 16;
    if (s.prop[id] >= 0) n += 2;
    if (s.place[id] === 3 && s.prop[id] === 0) n += max - 2;
  }
  if (final && !s.gaveUp) n += 4;
  if (s.dwarfStage) n += 25;
  if (s.closing) n += 25;
  if (s.closed)
    n +=
      s.bonus === 133 ? 45 : s.bonus === 134 ? 30 : s.bonus === 135 ? 25 : 10;
  if (s.place[O.MAGAZINE] === 108) n++;
  for (const [id, h] of Object.entries(data.hints))
    if (s.hinted[+id]) n -= h.cost;
  return n;
}

/** Current room text. Discovery effects happen on entry, not while rendering. */
export function describe(s: GameState, long = true): string[] {
  if (s.pending?.kind === "instructions") return [message(65)];
  if (dark(s)) return [message(16)];
  const out: string[] = [
    (long
      ? data.long[s.location]
      : data.short[s.location] || data.long[s.location]) || "",
  ];
  if (carrying(s, O.BEAR)) out.unshift(message(141));
  for (const id of roomObjects(s)) {
    if (id === O.STEPS && carrying(s, O.GOLD)) continue;
    let p = s.prop[id];
    if (p < 0) {
      if (s.closed) continue;
      p = id === O.RUG || id === O.CHAIN ? 1 : 0;
    }
    if (id === O.STEPS && s.fixed[id] === s.location) p = 1;
    const txt = objectText(id, p);
    if (txt) out.push(txt);
  }
  return out.filter(Boolean);
}
const message = (id: number) => data.messages[id] || "";
const objectText = (id: number, p: number) => {
  const text =
    p === -1
      ? data.objects[id]?.inventory || ""
      : data.objects[id]?.states[p] || "";
  return text.startsWith(">$<") ? "" : text.replace(/^\*/, "");
};
const carrying = (s: GameState, id: number) => s.place[id] === -1;
const at = (s: GameState, id: number) =>
  s.place[id] === s.location || s.fixed[id] === s.location;
const here = (s: GameState, id: number) =>
  carrying(s, id) || s.place[id] === s.location;
const roomObjects = (s: GameState) =>
  Object.keys(data.objects)
    .map(Number)
    .filter((id) => at(s, id));
const held = (s: GameState) =>
  Object.keys(data.objects)
    .map(Number)
    .filter((id) => carrying(s, id) && id !== O.WATER && id !== O.OIL);
const liquid = (s: GameState) => {
  const p = Math.max(s.prop[O.BOTTLE], -1 - s.prop[O.BOTTLE]);
  return p === 0 ? O.WATER : p === 2 ? O.OIL : 0;
};
const liquidAt = (s: GameState) => {
  const c = data.conditions[s.location] || 0;
  return c & 4 ? (c & 2 ? O.OIL : O.WATER) : 0;
};
const forced = (loc: number) => data.travel[loc]?.[0]?.motions[0] === 1;
export const dark = (s: GameState) =>
  !(data.conditions[s.location] & 1) &&
  !(s.prop[O.LAMP] === 1 && here(s, O.LAMP));
const bit = (loc: number, n: number) =>
  !!((data.conditions[loc] || 0) & (1 << n));
const vocab = (word: string, type?: number) => {
  const v = data.vocabulary[word.toUpperCase().slice(0, 5)] || [];
  return type === undefined
    ? v[0]
    : v.find((n) => Math.floor(n / 1000) === type);
};

class Turn {
  movements: Movement[] = [];
  output: string[] = [];
  illustrations: Record<number, Illustration[]> = {};
  illustrate(art: Illustration) {
    (this.illustrations[this.output.length] ??= []).push(art);
  }
  constructor(public s: GameState) {}
  say(id: number) {
    const m = message(id);
    if (m) this.output.push(m);
  }
  obj(id: number, p: number) {
    const m = objectText(id, p);
    if (m) this.output.push(m);
  }
  chance(n: number) {
    return this.random(100) < n;
  }
  random(n: number) {
    let x = this.s.rng;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.s.rng = x >>> 0;
    return Math.floor((this.s.rng / 4294967296) * n);
  }
  moveObject(id: number, loc: number) {
    this.s.place[id] = loc;
  }
  remove(id: number) {
    this.s.place[id] = 0;
  }
  request(kind: Pending["kind"], messageId: number) {
    this.s.pending = { kind } as Pending;
    this.say(messageId);
  }
  finish() {
    const s = this.s;
    s.ended = true;
    delete s.pending;
    this.output.push(
      `You scored ${score(s, true)} out of a possible 350, using ${s.turns} turns.`,
    );
    const rank = data.classes.find((c) => c.score >= score(s, true));
    if (rank) this.output.push(rank.text);
  }
  death() {
    const s = this.s;
    if (s.closing) {
      this.say(131);
      s.deaths++;
      this.finish();
      return;
    }
    this.request("death", 81 + s.deaths * 2);
  }
  discover() {
    const s = this.s;
    if (dark(s)) return;
    for (const id of roomObjects(s)) {
      if (s.prop[id] < 0 && !s.closed) {
        s.prop[id] = id === O.RUG || id === O.CHAIN ? 1 : 0;
        s.tally--;
        if (s.tally === s.lostTreasures && s.tally !== 0)
          s.lampLife = Math.min(35, s.lampLife);
      }
    }
  }
  show(long = false) {
    this.discover();
    const s = this.s;
    this.output.push(
      ...describe(
        s,
        long ||
          !data.short[s.location] ||
          s.visits[s.location] % (s.brief ? 10000 : 5) === 0,
      ),
    );
    if (!dark(s)) s.visits[s.location]++;
  }
  answer(input: string): boolean {
    const s = this.s,
      p = s.pending;
    if (!p) return false;
    const yes = /^(y|yes)$/i.test(input),
      no = /^(n|no)$/i.test(input);
    if (!yes && !no) {
      if (p.kind === "instructions") {
        delete s.pending;
        return false;
      }
      if (p.kind === "dragon") {
        delete s.pending;
        return false;
      }
      this.output.push("Please answer yes or no.");
      return true;
    }
    delete s.pending;
    switch (p.kind) {
      case "instructions":
        if (yes) {
          s.hinted[3] = true;
          s.lampLife = 1000;
          this.say(1);
        }
        this.show(true);
        break;
      case "quit":
        this.say(54);
        if (yes) {
          s.gaveUp = true;
          this.finish();
        }
        break;
      case "death": {
        const old = s.deaths++;
        if (yes) this.say(82 + old * 2);
        else this.say(54);
        if (!yes || s.deaths >= 3) {
          this.finish();
          break;
        }
        s.place[O.WATER] = 0;
        s.place[O.OIL] = 0;
        if (carrying(s, O.LAMP)) s.prop[O.LAMP] = 0;
        for (let id = 100; id >= 1; id--)
          if (carrying(s, id)) s.place[id] = id === O.LAMP ? 1 : s.oldLocation2;
        s.location = 3;
        s.oldLocation = 3;
        s.wasDark = false;
        this.show(true);
        break;
      }
      case "dragon":
        if (yes) {
          this.obj(O.DRAGON, 1);
          s.prop[O.DRAGON] = 2;
          s.prop[O.RUG] = 0;
          const p = data.placements[O.DRAGON],
            loc = Math.floor((p.place + p.fixed) / 2);
          s.fixed[O.DRAGON] = -1;
          s.fixed[O.RUG] = 0;
          for (let id = 1; id <= 100; id++)
            if (s.place[id] === p.place || s.place[id] === p.fixed)
              s.place[id] = loc;
          s.place[O.DRAGON] = loc;
          s.place[O.RUG] = loc;
          s.location = loc;
          this.enter(loc, false);
        }
        break;
      case "oyster":
        if (yes) {
          s.hinted[2] = true;
          this.say(193);
        } else this.say(54);
        break;
      case "hint-offer":
        if (yes) {
          this.output.push(
            `I am prepared to give you a hint, but it will cost you ${data.hints[p.hint].cost} points.`,
          );
          s.pending = { kind: "hint-cost", hint: p.hint };
          this.say(175);
        } else this.say(54);
        break;
      case "hint-cost":
        if (yes) {
          s.hinted[p.hint] = true;
          this.say(data.hints[p.hint].message);
          if (s.lampLife > 30) s.lampLife += 30 * data.hints[p.hint].cost;
        } else this.say(54);
        break;
    }
    return true;
  }
  tick(): boolean {
    const s = this.s;
    s.turns++;
    s.foobar = s.foobar > 0 ? -s.foobar : 0;
    if (s.closed) {
      for (let id = 1; id <= 100; id++)
        if (carrying(s, id) && s.prop[id] < 0) s.prop[id] = -1 - s.prop[id];
    }
    if (s.tally === 0 && s.location >= 15 && s.location !== 33 && !s.closed)
      s.clock1--;
    if (s.clock1 === 0 && !s.closing) this.startClosing();
    else if (s.clock1 < 0 && !s.closed) {
      s.clock2--;
      if (s.clock2 === 0) {
        this.close();
        return false;
      }
    }
    if (s.prop[O.LAMP] === 1) s.lampLife--;
    if (
      s.lampLife <= 30 &&
      here(s, O.BATTERIES) &&
      s.prop[O.BATTERIES] === 0 &&
      here(s, O.LAMP)
    ) {
      this.say(188);
      s.prop[O.BATTERIES] = 1;
      if (carrying(s, O.BATTERIES)) s.place[O.BATTERIES] = s.location;
      s.lampLife += 2500;
      s.lampWarned = false;
    } else if (s.lampLife === 0) {
      s.lampLife = -1;
      s.prop[O.LAMP] = 0;
      if (here(s, O.LAMP)) this.say(184);
    } else if (s.lampLife < 0 && s.location <= 8) {
      this.say(185);
      s.gaveUp = true;
      this.finish();
      return false;
    } else if (s.lampLife <= 30 && !s.lampWarned && here(s, O.LAMP)) {
      s.lampWarned = true;
      this.say(
        s.place[O.BATTERIES] === 0
          ? 183
          : s.prop[O.BATTERIES] === 1
            ? 189
            : 187,
      );
    }
    s.wasDark = dark(s);
    if (s.knifeLocation > 0 && s.knifeLocation !== s.location)
      s.knifeLocation = 0;
    return true;
  }
  startClosing() {
    const s = this.s;
    s.prop[O.GRATE] = 0;
    s.prop[O.FISSURE] = 0;
    s.dwarfLocations.fill(0);
    s.dwarfSeen.fill(false);
    s.place[O.TROLL] = 0;
    s.fixed[O.TROLL] = 0;
    s.place[O.TROLL2] = data.placements[O.TROLL].place;
    s.fixed[O.TROLL2] = data.placements[O.TROLL].fixed;
    if (s.prop[O.BEAR] !== 3) this.remove(O.BEAR);
    s.prop[O.CHAIN] = 0;
    s.fixed[O.CHAIN] = 0;
    s.prop[O.AXE] = 0;
    s.fixed[O.AXE] = 0;
    s.clock1 = -1;
    s.closing = true;
    this.say(129);
  }
  close() {
    const s = this.s;
    for (let id = 1; id <= 100; id++) if (carrying(s,id)) this.remove(id);
    const put = (id: number, loc: number, p: number) => {
      s.place[id] = loc;
      s.prop[id] = -1 - p;
    };
    put(O.BOTTLE, 115, 1);
    for (const id of [O.PLANT, O.OYSTER, O.LAMP, O.ROD, O.DWARF])
      put(id, 115, 0);
    s.place[O.GRATE] = 116;
    put(O.SNAKE, 116, 1);
    put(O.BIRD, 116, 1);
    for (const id of [O.CAGE, O.ROD2, O.PILLOW]) put(id, 116, 0);
    put(O.MIRROR, 115, 0);
    s.fixed[O.MIRROR] = 116;
    s.location = 115;
    s.oldLocation = 115;
    s.closed = true;
    this.say(132);
    this.show(true);
  }
  hint() {
    const s = this.s;
    if (s.pending || s.ended) return;
    for (const [key, h] of Object.entries(data.hints)) {
      const id = +key;
      if (id < 4 || s.hinted[id]) continue;
      if (!bit(s.location, id)) s.hintTurns[id] = 0;
      else s.hintTurns[id]++;
      if (s.hintTurns[id] < h.turns) continue;
      let offer = false;
      switch (id) {
        case 4:
          offer = s.prop[O.GRATE] === 0 && !here(s, O.KEYS);
          break;
        case 5:
          offer =
            here(s, O.BIRD) && carrying(s, O.ROD) && s.pendingObject === O.BIRD;
          break;
        case 6:
          offer = here(s, O.SNAKE) && !here(s, O.BIRD);
          break;
        case 7:
          offer = roomObjects(s).length === 0 && held(s).length > 1;
          break;
        case 8:
          offer = s.prop[O.EMERALD] !== -1 && s.prop[O.PYRAMID] === -1;
          break;
        case 9:
          offer = true;
          break;
      }
      s.hintTurns[id] = 0;
      if (offer) {
        s.pending = { kind: "hint-offer", hint: id };
        this.say(h.question);
        break;
      }
    }
  }
  travel(motion: number) {
    const s = this.s;
    if (motion === 21) {
      this.enter(s.location, true);
      return;
    } // NULL
    if (motion === 67) {
      this.say(s.location < 8 ? 57 : 58);
      this.enter(s.location, true);
      return;
    } // CAVE
    if (motion === 57) {
      s.wasDark = false;
      s.visits[s.location] = 0;
      s.detail++;
      if (s.detail <= 3) this.say(15);
      this.enter(s.location, true);
      return;
    } // LOOK
    if (motion === 8) {
      const target = forced(s.oldLocation) ? s.oldLocation2 : s.oldLocation;
      if (target === s.location) {
        s.oldLocation2 = s.oldLocation;
        s.oldLocation = s.location;
        this.say(91);
        this.enter(s.location, true);
        return;
      }
      const t = data.travel[s.location]?.find(
        (t) =>
          t.destination === target ||
          (t.destination < 300 &&
            forced(t.destination) &&
            data.travel[t.destination]?.[0]?.destination === target),
      );
      if (!t) {
        s.oldLocation2 = s.oldLocation;
        s.oldLocation = s.location;
        this.say(140);
        this.enter(s.location, true);
        return;
      }
      motion = t.motions[0];
    }
    s.oldLocation2 = s.oldLocation;
    s.oldLocation = s.location;
    const list = data.travel[s.location] || [];
    let i = list.findIndex(
      (t) => t.motions.includes(motion) || t.motions.includes(1),
    );
    if (i < 0) {
      this.say(
        (motion >= 43 && motion <= 50) || motion === 29 || motion === 30
          ? 9
          : motion === 7 || motion === 36 || motion === 37
            ? 10
            : motion === 11 || motion === 19
              ? 11
              : motion === 62 || motion === 65
                ? 42
                : motion === 17
                  ? 80
                  : 12,
      );
      this.enter(s.location, true);
      return;
    }
    for (; i < list.length; i++) {
      const t = list[i],
        c = t.condition,
        id = c % 100;
      const pass =
        c === 0 ||
        c === 100 ||
        (c < 100 && this.chance(c)) ||
        (c > 100 && c <= 200 && carrying(s, id)) ||
        (c > 200 && c <= 300 && (carrying(s, id) || at(s, id))) ||
        (c > 300 && s.prop[id] !== Math.floor(c / 100) - 3);
      if (!pass) {
        while (i + 1 < list.length && list[i + 1].encoded === t.encoded) i++;
        continue;
      }
      let target = t.destination;
      if (target > 500) {
        this.say(target - 500);
        this.enter(s.location, true);
        return;
      }
      if (target === 301) {
        if (
          held(s).length > 0 &&
          !(held(s).length === 1 && carrying(s, O.EMERALD))
        ) {
          this.say(117);
          this.enter(s.location, true);
          return;
        }
        target = 199 - s.location;
      } else if (target === 302) {
        s.place[O.EMERALD] = s.location;
        while (i + 1 < list.length && list[i + 1].encoded === t.encoded) i++;
        continue;
      } else if (target === 303) {
        if (s.prop[O.TROLL] === 1) {
          this.obj(O.TROLL, 1);
          s.prop[O.TROLL] = 0;
          s.place[O.TROLL2] = 0;
          s.fixed[O.TROLL2] = 0;
          s.place[O.TROLL] = data.placements[O.TROLL].place;
          s.fixed[O.TROLL] = data.placements[O.TROLL].fixed;
          this.enter(s.location, true);
          return;
        }
        target =
          data.placements[O.TROLL].place +
          data.placements[O.TROLL].fixed -
          s.location;
        if (s.prop[O.TROLL] === 0) s.prop[O.TROLL] = 1;
        if (carrying(s, O.BEAR)) {
          this.say(162);
          s.prop[O.CHASM] = 1;
          s.prop[O.TROLL] = 2;
          s.place[O.BEAR] = target;
          s.fixed[O.BEAR] = -1;
          s.prop[O.BEAR] = 3;
          if (s.prop[O.SPICES] < 0) s.lostTreasures++;
          s.oldLocation2 = target;
          this.death();
          return;
        }
      }
      this.enter(target, true, 0, motion);
      return;
    }
    this.say(12);
  }
  enter(target: number, actors: boolean, depth = 0, motion?: number) {
    const requested = target;
    const s = this.s;
    if (depth > 20) throw new Error("Forced travel loop");
    if (s.closing && target < 9 && target !== 0) {
      this.say(130);
      target = s.location;
      if (!s.panic) s.clock2 = 15;
      s.panic = true;
    }
    if (target !== s.location && !forced(s.location) && !bit(s.location, 3))
      for (let i = 0; i < 5; i++)
        if (s.dwarfSeen[i] && s.dwarfPrevious[i] === target) {
          this.say(2);
          target = s.location;
          break;
        }
    const visible = !dark(s);
    if (motion !== undefined && target === requested && target > 0)
      this.movements.push({ from: s.location, to: target, motion });
    s.location = target;
    if (!target) {
      this.death();
      return;
    }
    if (forced(target)) {
      if (visible) this.illustrate({ room: target });
      // Room 31 has a silent transition. Attach its picture to the next line.
      if (data.long[target] && data.long[target] !== ">$<") this.output.push(data.long[target]);
      // Forced moves enter the same travel loop as player motions in the
      // original. Preserve both previous locations, especially for death drops.
      s.oldLocation2 = s.oldLocation;
      s.oldLocation = target;
      const rules = data.travel[target] || [];
      for (let i=0;i<rules.length;i++) {
        const t=rules[i];
        const c = t.condition,
          id = c % 100;
        if (
          c === 0 ||
          c === 100 ||
          (c < 100 && this.chance(c)) ||
          (c > 100 && c <= 200 && carrying(s, id)) ||
          (c > 200 && c <= 300 && (carrying(s, id) || at(s, id))) ||
          (c > 300 && s.prop[id] !== Math.floor(c / 100) - 3)
        ) {
          this.enter(t.destination, true, depth + 1, 1);
          return;
        }
        while(i+1<rules.length && rules[i+1].encoded===t.encoded)i++;
      }
      return;
    }
    if (actors) this.dwarves();
    if (s.pending?.kind === "death" || s.ended) return;
    if (dark(s) && s.wasDark && this.chance(35)) {
      this.say(23);
      s.oldLocation2 = s.location;
      this.death();
      return;
    }
    this.show();
    if (s.location === 33 && this.chance(25) && !s.closing) this.say(8);
  }
  dwarves() {
    const s = this.s;
    if (
      s.location === 0 ||
      forced(s.location) ||
      bit(s.location, 3) ||
      s.closed
    )
      return;
    if (s.dwarfStage === 0) {
      if (s.location >= 15) s.dwarfStage = 1;
      return;
    }
    if (s.dwarfStage === 1) {
      if (s.location < 15 || this.chance(95)) return;
      s.dwarfStage = 2;
      for (let i = 0; i < 2; i++) {
        const j = this.random(5);
        if (this.chance(50)) s.dwarfLocations[j] = 0;
      }
      for (let i = 0; i < 5; i++) {
        if (s.dwarfLocations[i] === s.location) s.dwarfLocations[i] = 18;
        s.dwarfPrevious[i] = s.dwarfLocations[i];
      }
      this.say(3);
      s.place[O.AXE] = s.location;
      return;
    }
    let total = 0,
      attacks = 0,
      hits = 0;
    for (let i = 0; i < 6; i++) {
      if (!s.dwarfLocations[i]) continue;
      const dest = [
        ...new Set(
          (data.travel[s.dwarfLocations[i]] || [])
            .filter(
              (t) =>
                t.destination >= 15 &&
                t.destination <= 300 &&
                t.destination !== s.dwarfPrevious[i] &&
                t.destination !== s.dwarfLocations[i] &&
                !forced(t.destination) &&
                t.condition !== 100 &&
                !(i === 5 && bit(t.destination, 3)),
            )
            .map((t) => t.destination),
        ),
      ];
      const prev = s.dwarfLocations[i];
      s.dwarfLocations[i] = dest.length
        ? dest[this.random(dest.length)]
        : s.dwarfPrevious[i];
      s.dwarfPrevious[i] = prev;
      s.dwarfSeen[i] =
        (s.dwarfSeen[i] && s.location >= 15) ||
        s.dwarfLocations[i] === s.location ||
        prev === s.location;
      if (!s.dwarfSeen[i]) continue;
      s.dwarfLocations[i] = s.location;
      if (i === 5) {
        this.pirate();
        continue;
      }
      total++;
      if (prev === s.location) {
        attacks++;
        if (s.knifeLocation >= 0) s.knifeLocation = s.location;
        if (this.random(1000) < 95 * (s.dwarfStage - 2)) hits++;
      }
    }
    if (!total) return;
    if (total === 1) this.say(4);
    else
      this.output.push(
        `There are ${total} threatening little dwarves in the room with you.`,
      );
    if (!attacks) return;
    if (s.dwarfStage === 2) s.dwarfStage = 3;
    if (attacks === 1) this.say(5);
    else this.output.push(`${attacks} of them throw knives at you!`);
    if (hits === 0) this.say(attacks === 1 ? 52 : 6);
    else {
      if (hits === 1) this.say(attacks === 1 ? 53 : 7);
      else this.output.push(`${hits} of them get you!`);
      s.oldLocation2 = s.location;
      this.death();
    }
  }
  pirate() {
    const s = this.s;
    if (s.location === 114 || s.prop[O.CHEST] >= 0) return;
    const eligible = treasures.filter(
      (id) =>
        !(
          id === O.PYRAMID &&
          (s.location === data.placements[O.PYRAMID].place ||
            s.location === data.placements[O.EMERALD].place)
        ),
    );
    if (eligible.some((id) => carrying(s, id))) {
      this.say(128);
      if (s.place[O.MESSAGE] === 0) s.place[O.CHEST] = 114;
      s.place[O.MESSAGE] = 140;
      for (const id of eligible)
        if (carrying(s, id) || (at(s, id) && s.fixed[id] === 0))
          s.place[id] = 114;
      s.dwarfLocations[5] = 114;
      s.dwarfPrevious[5] = 114;
      s.dwarfSeen[5] = false;
    } else if (
      s.tally === s.lostTreasures + 1 &&
      !eligible.some((id) => here(s, id)) &&
      s.place[O.CHEST] === 0 &&
      here(s, O.LAMP) &&
      s.prop[O.LAMP] === 1
    ) {
      this.say(186);
      s.place[O.CHEST] = 114;
      s.place[O.MESSAGE] = 140;
      s.dwarfLocations[5] = 114;
      s.dwarfPrevious[5] = 114;
      s.dwarfSeen[5] = false;
    } else if (s.dwarfPrevious[5] !== s.dwarfLocations[5] && this.chance(20))
      this.say(127);
  }
  available(id: number) {
    const s = this.s;
    return (
      at(s, id) ||
      here(s, id) ||
      ((id === O.WATER || id === O.OIL) &&
        ((liquid(s) === id && here(s, O.BOTTLE)) || liquidAt(s) === id)) ||
      (id === O.DWARF &&
        s.dwarfStage >= 2 &&
        s.dwarfLocations.slice(0, 5).includes(s.location))
    );
  }
  action(verb: number, id: number, word: string, said = "") {
    const s = this.s,
      def = () => this.say(data.actionDefaults[verb] || 54),
      what = () => {
        this.output.push(`${word || "Do"} what?`);
        s.pendingVerb = verb;
      };
    if (!id) {
      switch (verb) {
        case 1: {
          const objs = roomObjects(s);
          if (objs.length === 1 && !(s.dwarfStage>=2&&s.dwarfLocations.slice(0,5).includes(s.location)))
            id = objs[0];
          break;
        }
        case 4:
        case 6: {
          const objs = [O.CLAM, O.OYSTER, O.DOOR, O.GRATE, O.CHAIN].filter(
            (o) => this.available(o),
          );
          if (objs.length === 1) id = objs[0];
          else if (objs.length === 0) {
            this.say(28);
            return;
          }
          break;
        }
        case 7:
        case 8:
          id = O.LAMP;
          break;
        case 12: {
          let objs: number[] = [O.SNAKE, O.DRAGON, O.TROLL, O.BEAR].filter(
            (o) =>
              this.available(o) &&
              !(o === O.DRAGON && s.prop[o] !== 0) &&
              !(o === O.BEAR && s.prop[o] !== 0),
          );
          if (this.available(O.DWARF)) objs.unshift(O.DWARF);
          if (!objs.length)
            objs = [O.BIRD, O.CLAM, O.OYSTER].filter((o) => this.available(o));
          if (objs.length === 1) id = objs[0];
          if (!objs.length) {
            this.say(44);
            return;
          }
          break;
        }
        case 13:
          id = liquid(s);
          break;
        case 14:
          if (here(s, O.FOOD)) id = O.FOOD;
          break;
        case 15:
          if (
            liquidAt(s) === O.WATER ||
            (liquid(s) === O.WATER && here(s, O.BOTTLE))
          )
            id = O.WATER;
          break;
        case 18:
          this.request("quit", 22);
          return;
        case 20: {
          const ids = held(s).filter((id) => id !== O.BEAR);
          if (ids.length) {
            this.say(99);
            for (const item of ids) {
              this.illustrate({ item, prop: s.prop[item] });
              this.obj(item, -1);
            }
          } else if (!carrying(s, O.BEAR)) this.say(98);
          if (carrying(s, O.BEAR)) {
            this.illustrate({ item: O.BEAR, prop: s.prop[O.BEAR] });
            this.say(141);
          }
          return;
        }
        case 22:
          if (here(s, O.BOTTLE)) id = O.BOTTLE;
          break;
        case 23:
          this.blast();
          return;
        case 24:
          this.output.push(
            `If you were to quit now, you would score ${score(s)} out of a possible 350.`,
          );
          this.request("quit", 143);
          return;
        case 25:
          this.magic(word);
          return;
        case 26:
          s.brief = true;
          s.detail = 3;
          this.say(156);
          return;
        case 27: {
          const objs = [O.MAGAZINE, O.TABLET, O.MESSAGE].filter((o) =>
            here(s, o),
          );
          if (s.closed && carrying(s, O.OYSTER)) id = O.OYSTER;
          else if (objs.length === 1 && !dark(s)) id = objs[0];
          break;
        }
        case 30:
          this.output.push(
            "Your adventure is saved automatically. Use Save checkpoint / Restore to manage a saved game.",
          );
          return;
        case 31:
          this.output.push("The cave is open at all hours.");
          return;
        case 5:
          this.say(54);
          return;
      }
      if (!id) {
        what();
        return;
      }
    }
    // Original parser accepts FIND/INVENTORY even when an object is absent.
    if (
      !this.available(id) &&
      verb !== 19 &&
      verb !== 20 &&
      !(verb === 7 || verb === 8) &&
      !(verb === 13 && id === liquid(s))
    ) {
      if (id === O.GRATE) {
        if ([1, 4, 7].includes(s.location)) {
          this.travel(63);
          return;
        }
        if (s.location > 9 && s.location < 15) {
          this.travel(64);
          return;
        }
      }
      if (id === O.PLANT && at(s, O.PLANT2) && s.prop[O.PLANT2] !== 0)
        id = O.PLANT2;
      else if (id === O.ROD && here(s, O.ROD2)) id = O.ROD2;
      else if (id === O.KNIFE && s.knifeLocation === s.location) {
        s.knifeLocation = -1;
        this.say(116);
        return;
      } else {
        this.output.push(`I see no ${word.toLowerCase()} here.`);
        return;
      }
    }
    switch (verb) {
      case 1:
        this.take(id);
        break;
      case 2:
        this.drop(id);
        break;
      case 3: {
        const magic = vocab(said);
        if (magic === 62 || magic === 65 || magic === 71) {
          this.travel(magic);
          break;
        }
        if (magic === 2025) {
          this.magic(said);
          break;
        }
        this.output.push(`Okay, "${said || word}".`);
        break;
      }
      case 4:
      case 6:
        this.lock(id, verb === 6);
        break;
      case 5:
        this.say(54);
        break;
      case 7:
        if (!here(s, O.LAMP)) {
          def();
          break;
        }
        if (s.lampLife < 0) {
          this.say(184);
          break;
        }
        s.prop[O.LAMP] = 1;
        this.say(39);
        if (s.wasDark) this.show(true);
        break;
      case 8:
        if (!here(s, O.LAMP)) {
          def();
          break;
        }
        s.prop[O.LAMP] = 0;
        this.say(40);
        if (dark(s)) this.say(16);
        break;
      case 9:
        if (!carrying(s, id) && !(id === O.ROD && carrying(s, O.ROD2))) {
          this.say(29);
          break;
        }
        if (id === O.ROD && at(s, O.FISSURE) && carrying(s, id) && !s.closing) {
          s.prop[O.FISSURE] = 1 - s.prop[O.FISSURE];
          this.obj(O.FISSURE, 2 - s.prop[O.FISSURE]);
        } else def();
        break;
      case 10:
      case 11:
        def();
        break;
      case 12:
        this.attack(id);
        break;
      case 13:
        this.pour(id);
        break;
      case 14:
        if (id === O.FOOD) {
          this.remove(id);
          this.say(72);
        } else if (
          [
            O.BIRD,
            O.SNAKE,
            O.CLAM,
            O.OYSTER,
            O.DWARF,
            O.DRAGON,
            O.TROLL,
            O.BEAR,
          ].includes(id as typeof O.BIRD)
        )
          this.say(71);
        else def();
        break;
      case 15:
        if (id !== O.WATER) {
          this.say(110);
          break;
        }
        if (liquid(s) === O.WATER && here(s, O.BOTTLE)) {
          s.prop[O.BOTTLE] = 1;
          s.place[O.WATER] = 0;
          this.say(74);
        } else def();
        break;
      case 16:
        if (id !== O.LAMP) this.say(76);
        else def();
        break;
      case 17:
        this.throw(id);
        break;
      case 19:
      case 20:
        if (carrying(s, id)) this.say(24);
        else if (s.closed) this.say(138);
        else if (this.available(id)) this.say(94);
        else def();
        break;
      case 21:
        this.feed(id);
        break;
      case 22:
        this.fill(id);
        break;
      case 23:
        this.blast();
        break;
      case 27:
        if (dark(s)) {
          this.output.push(`I see no ${word.toLowerCase()} here.`);
          break;
        }
        if (id === O.MAGAZINE) this.say(190);
        else if (id === O.TABLET) this.say(196);
        else if (id === O.MESSAGE) this.say(191);
        else if (id === O.OYSTER && s.closed && carrying(s, O.OYSTER)) {
          if (s.hinted[2]) this.say(194);
          else this.request("oyster", 192);
        } else def();
        break;
      case 28:
        if (id === O.MIRROR && s.closed) {
          this.say(197);
          this.say(136);
          this.finish();
        } else if (id === O.MIRROR) this.say(148);
        else if (id === O.VASE && s.prop[id] === 0) {
          if (carrying(s, id)) s.place[id] = s.location;
          s.prop[id] = 2;
          s.fixed[id] = -1;
          this.say(198);
        } else def();
        break;
      case 29:
        if (id === O.DWARF && s.closed) {
          this.say(199);
          this.say(136);
          this.finish();
        } else def();
        break;
      default:
        def();
    }
  }
  take(id: number) {
    const s = this.s;
    if (carrying(s, id)) {
      this.say(24);
      return;
    }
    if (s.fixed[id] !== 0) {
      this.say(
        id === O.PLANT && s.prop[id] <= 0
          ? 115
          : id === O.BEAR && s.prop[id] === 1
            ? 169
            : id === O.CHAIN && s.prop[O.BEAR] !== 0
              ? 170
              : 25,
      );
      return;
    }
    if (id === O.WATER || id === O.OIL) {
      if (here(s, O.BOTTLE) && liquid(s) === id) id = O.BOTTLE;
      else {
        if (carrying(s, O.BOTTLE) && s.prop[O.BOTTLE] === 1) {
          this.fill(O.BOTTLE);
          return;
        }
        this.say(
          !carrying(s, O.BOTTLE) ? 104 : s.prop[O.BOTTLE] !== 1 ? 105 : 104,
        );
        return;
      }
    }
    if (held(s).length >= 7) {
      this.say(92);
      return;
    }
    if (id === O.BIRD && s.prop[id] === 0) {
      if (carrying(s, O.ROD)) {
        this.say(26);
        return;
      }
      if (!carrying(s, O.CAGE)) {
        this.say(27);
        return;
      }
      s.prop[id] = 1;
    }
    if ((id === O.BIRD || id === O.CAGE) && s.prop[O.BIRD] !== 0)
      s.place[O.BIRD + O.CAGE - id] = -1;
    s.place[id] = -1;
    if (id === O.BOTTLE && liquid(s)) s.place[liquid(s)] = -1;
    this.say(54);
  }
  drop(id: number) {
    const s = this.s;
    if (id === O.ROD && carrying(s, O.ROD2) && !carrying(s, O.ROD)) id = O.ROD2;
    if (!carrying(s, id)) {
      this.say(data.actionDefaults[2]);
      return;
    }
    if (id === O.BIRD && here(s, O.SNAKE)) {
      this.say(30);
      if (s.closed) {
        this.say(136);
        this.finish();
        return;
      }
      this.remove(O.SNAKE);
      s.prop[O.SNAKE] = 1;
    } else if (id === O.COINS && here(s, O.VENDING)) {
      this.remove(id);
      s.place[O.BATTERIES] = s.location;
      this.obj(O.BATTERIES, 0);
      return;
    } else if (id === O.BIRD && at(s, O.DRAGON) && s.prop[O.DRAGON] === 0) {
      this.say(154);
      this.remove(id);
      s.prop[id] = 0;
      if (s.place[O.SNAKE] === data.placements[O.SNAKE].place)
        s.lostTreasures++;
      return;
    } else if (id === O.BEAR && at(s, O.TROLL)) {
      this.say(163);
      s.place[O.TROLL] = 0;
      s.fixed[O.TROLL] = 0;
      s.place[O.TROLL2] = data.placements[O.TROLL].place;
      s.fixed[O.TROLL2] = data.placements[O.TROLL].fixed;
      s.prop[O.TROLL] = 2;
    } else if (
      id === O.VASE &&
      s.location !== data.placements[O.PILLOW].place
    ) {
      s.prop[id] = at(s, O.PILLOW) ? 0 : 2;
      this.obj(id, s.prop[id] + 1);
      if (s.prop[id] !== 0) s.fixed[id] = -1;
    } else this.say(54);
    if (id === liquid(s)) id = O.BOTTLE;
    if (id === O.BOTTLE && liquid(s)) s.place[liquid(s)] = 0;
    if (id === O.CAGE && s.prop[O.BIRD] !== 0) s.place[O.BIRD] = s.location;
    if (id === O.BIRD) s.prop[O.BIRD] = 0;
    s.place[id] = s.location;
  }
  lock(id: number, locking: boolean) {
    const s = this.s;
    if (id === O.CLAM || id === O.OYSTER) {
      let msg = id === O.CLAM ? 124 : 125;
      if (carrying(s, id)) msg = id === O.CLAM ? 120 : 121;
      if (!carrying(s, O.TRIDENT)) msg = id === O.CLAM ? 122 : 123;
      if (locking) msg = 61;
      if (msg === 124) {
        this.remove(O.CLAM);
        s.place[O.OYSTER] = s.location;
        s.place[O.PEARL] = 105;
      }
      this.say(msg);
      return;
    }
    if (id === O.DOOR) {
      this.say(s.prop[id] === 1 ? 54 : 111);
      return;
    }
    if (id === O.CAGE) {
      this.say(32);
      return;
    }
    if (id === O.KEYS) {
      this.say(55);
      return;
    }
    if (id !== O.GRATE && id !== O.CHAIN) {
      this.say(data.actionDefaults[locking ? 6 : 4]);
      return;
    }
    if (!here(s, O.KEYS)) {
      this.say(31);
      return;
    }
    if (id === O.GRATE) {
      if (s.closing) {
        this.say(130);
        if (!s.panic) s.clock2 = 15;
        s.panic = true;
        return;
      }
      const msg = 34 + s.prop[id] + 2 * (locking ? 0 : 1);
      s.prop[id] = locking ? 0 : 1;
      this.say(msg);
      return;
    }
    if (!locking) {
      let msg = s.prop[O.BEAR] === 0 ? 41 : s.prop[O.CHAIN] === 0 ? 37 : 171;
      if (msg === 171) {
        s.prop[id] = 0;
        s.fixed[id] = 0;
        if (s.prop[O.BEAR] !== 3) s.prop[O.BEAR] = 2;
        s.fixed[O.BEAR] = 2 - s.prop[O.BEAR];
      }
      this.say(msg);
    } else {
      let msg =
        s.location !== data.placements[O.CHAIN].place
          ? 173
          : s.prop[id] !== 0 ? 34 : 172;
      if (msg === 172) {
        s.prop[id] = 2;
        s.place[id] = s.location;
        s.fixed[id] = -1;
      }
      this.say(msg);
    }
  }
  attack(id: number) {
    const s = this.s;
    switch (id) {
      case O.BIRD:
        if (s.closed) {
          this.say(137);
          return;
        }
        this.remove(id);
        s.prop[id] = 0;
        if (s.place[O.SNAKE] === data.placements[O.SNAKE].place)
          s.lostTreasures++;
        this.say(45);
        return;
      case O.CLAM:
      case O.OYSTER:
        this.say(150);
        return;
      case O.SNAKE:
        this.say(46);
        return;
      case O.DWARF:
        if (s.closed) {
          this.say(136);
          this.finish();
        } else this.say(49);
        return;
      case O.DRAGON:
        if (s.prop[id] !== 0) {
          this.say(167);
          return;
        }
        this.request("dragon", 49);
        return;
      case O.TROLL:
        this.say(157);
        return;
      case O.BEAR:
        this.say(165 + Math.floor((s.prop[id] + 1) / 2));
        return;
      default:
        this.say(data.actionDefaults[12]);
    }
  }
  pour(id: number) {
    const s = this.s;
    if (id === O.BOTTLE || !id) id = liquid(s);
    if (!id) {
      this.output.push("Pour what?");
      s.pendingVerb = 13;
      return;
    }
    if (!carrying(s, id)) {
      this.say(data.actionDefaults[13]);
      return;
    }
    if (id !== O.WATER && id !== O.OIL) {
      this.say(78);
      return;
    }
    s.prop[O.BOTTLE] = 1;
    s.place[id] = 0;
    if (at(s, O.DOOR)) {
      s.prop[O.DOOR] = id === O.OIL ? 1 : 0;
      this.say(113 + s.prop[O.DOOR]);
    } else if (at(s, O.PLANT)) {
      if (id !== O.WATER) {
        this.say(112);
        return;
      }
      this.obj(O.PLANT, s.prop[O.PLANT] + 1);
      s.prop[O.PLANT] = (s.prop[O.PLANT] + 2) % 6;
      s.prop[O.PLANT2] = Math.floor(s.prop[O.PLANT] / 2);
      this.enter(s.location, true);
    } else this.say(77);
  }
  throw(id: number) {
    const s = this.s;
    if (id === O.ROD && carrying(s, O.ROD2) && !carrying(s, O.ROD)) id = O.ROD2;
    if (!carrying(s, id)) {
      this.say(data.actionDefaults[17]);
      return;
    }
    if (id >= 50 && id <= 79 && at(s, O.TROLL)) {
      this.remove(id);
      s.place[O.TROLL] = 0;
      s.fixed[O.TROLL] = 0;
      s.place[O.TROLL2] = data.placements[O.TROLL].place;
      s.fixed[O.TROLL2] = data.placements[O.TROLL].fixed;
      this.say(159);
      return;
    }
    if (id === O.FOOD && here(s, O.BEAR)) {
      this.feed(O.BEAR);
      return;
    }
    if (id !== O.AXE) {
      this.drop(id);
      return;
    }
    const dwarf = s.dwarfLocations.slice(0, 5).indexOf(s.location);
    if (dwarf >= 0) {
      if (this.random(3) !== 0) {
        s.dwarfSeen[dwarf] = false;
        s.dwarfLocations[dwarf] = 0;
        s.dwarfKills++;
        this.say(s.dwarfKills === 1 ? 149 : 47);
      } else this.say(48);
    } else if (at(s, O.DRAGON) && s.prop[O.DRAGON] === 0) this.say(152);
    else if (at(s, O.TROLL)) this.say(158);
    else if (here(s, O.BEAR) && s.prop[O.BEAR] === 0) {
      s.place[id] = s.location;
      s.fixed[id] = -1;
      s.prop[id] = 1;
      this.say(164);
      return;
    } else {
      const targets = [
        O.SNAKE,
        O.DRAGON,
        O.TROLL,
        O.BEAR,
        O.CLAM,
        O.OYSTER,
      ].filter((o) => this.available(o));
      if (targets.length === 1) this.attack(targets[0]);
      else this.say(44);
    }
    s.place[id] = s.location;
    this.enter(s.location, true);
  }
  feed(id: number) {
    const s = this.s;
    if (id === O.BIRD) {
      this.say(100);
      return;
    }
    if (id === O.SNAKE || id === O.DRAGON || id === O.TROLL) {
      if (id === O.DRAGON && s.prop[id] !== 0) {
        this.say(110);
        return;
      }
      if (id === O.TROLL) {
        this.say(182);
        return;
      }
      if (id === O.SNAKE && !s.closed && here(s, O.BIRD)) {
        this.remove(O.BIRD);
        s.prop[O.BIRD] = 0;
        s.lostTreasures++;
        this.say(101);
      } else this.say(102);
      return;
    }
    if (id === O.DWARF) {
      if (here(s, O.FOOD)) {
        s.dwarfStage++;
        this.say(103);
      } else this.say(data.actionDefaults[21]);
      return;
    }
    if (id === O.BEAR) {
      if (!here(s, O.FOOD)) {
        this.say(
          s.prop[id] === 0
            ? 102
            : s.prop[id] === 3
              ? 110
              : data.actionDefaults[21],
        );
        return;
      }
      this.remove(O.FOOD);
      s.prop[id] = 1;
      s.fixed[O.AXE] = 0;
      s.prop[O.AXE] = 0;
      this.say(168);
      return;
    }
    this.say(14);
  }
  fill(id: number) {
    const s = this.s;
    if (id === O.VASE) {
      if (!liquidAt(s)) {
        this.say(144);
        return;
      }
      if (!carrying(s, id)) {
        this.say(29);
        return;
      }
      this.say(145);
      s.prop[id] = 2;
      s.fixed[id] = -1;
      this.drop(id);
      return;
    }
    if (id !== O.BOTTLE) {
      this.say(data.actionDefaults[22]);
      return;
    }
    if (liquid(s)) {
      this.say(105);
      return;
    }
    const liq = liquidAt(s);
    if (!liq) {
      this.say(106);
      return;
    }
    s.prop[id] = liq === O.OIL ? 2 : 0;
    if (carrying(s, id)) s.place[liq] = -1;
    this.say(liq === O.OIL ? 108 : 107);
  }
  blast() {
    const s = this.s;
    if (s.prop[O.ROD2] < 0 || !s.closed) {
      this.say(data.actionDefaults[23]);
      return;
    }
    s.bonus = here(s, O.ROD2) ? 135 : s.location === 115 ? 134 : 133;
    this.say(s.bonus);
    this.finish();
  }
  magic(word: string) {
    const s = this.s,
      k = (vocab(word, 3) || 0) % 1000;
    if (s.foobar !== 1 - k) {
      this.say(s.foobar !== 0 ? 151 : 42);
      return;
    }
    s.foobar = k;
    if (k !== 4) {
      this.say(54);
      return;
    }
    s.foobar = 0;
    const original = data.placements[O.EGGS].place;
    if (
      s.place[O.EGGS] === original ||
      (carrying(s, O.EGGS) && s.location === original)
    ) {
      this.say(42);
      return;
    }
    if (
      s.place[O.EGGS] === 0 &&
      s.place[O.TROLL] === 0 &&
      s.prop[O.TROLL] === 0
    )
      s.prop[O.TROLL] = 1;
    const p = s.location === original ? 0 : here(s, O.EGGS) ? 1 : 2;
    s.place[O.EGGS] = original;
    this.obj(O.EGGS, p);
  }
  command(input: string) {
    const s = this.s;
    if (s.ended) {
      this.output.push(
        "Your adventure has ended. Start a new game to explore again.",
      );
      return;
    }
    if (this.answer(input)) return;
    const raw = input.trim().toUpperCase().split(/\s+/).filter(Boolean);
    if (!raw.length) return;
    // Only two words have semantic meaning in the original parser.
    const words = raw.slice(0, 2).map((w) => w.slice(0, 5));
    if (words[0] === "HELP" && words.length === 1) {
      this.output.push(
        "Use one or two words: NORTH, ENTER BUILDING, TAKE LAMP, LIGHT LAMP, INVENTORY, LOOK, SCORE. Commands match the first five letters. Save checkpoint and Restore are available in the toolbar.",
      );
      return;
    }
    if (!this.tick()) return;
    let first = words[0];
    let second: string | undefined = words[1];
    if (first === "ENTER" && second) {
      if (second === "STREA" || second === "WATER") {
        this.say(liquidAt(s) === O.WATER ? 70 : 43);
        this.hint();
        return;
      }
      first = second;
      second = undefined;
    }
    if (
      (first === "WATER" || first === "OIL") &&
      (second === "PLANT" || second === "DOOR") &&
      at(s, (vocab(second, 1) || 1000) % 1000)
    )
      second = "POUR";
    if (first === "WEST") {
      s.westCount++;
      if (s.westCount === 10) this.say(17);
    }
    if (s.pendingVerb === 3) {
      delete s.pendingVerb;
      const magic = vocab(first);
      if (magic === 62 || magic === 65 || magic === 71) this.travel(magic);
      else if (magic === 2025) this.magic(first);
      else this.output.push(`Okay, \"${raw[0]}\".`);
      this.hint();
      return;
    }
    const firstValue = vocab(first);
    if (firstValue === undefined) {
      this.say(this.chance(20) ? 61 : this.chance(20) ? 13 : 60);
      this.hint();
      return;
    }
    let verb = s.pendingVerb || 0,
      id = s.pendingObject || 0;
    delete s.pendingVerb;
    delete s.pendingObject;
    const parse = (
      word: string,
      value: number,
    ): "motion" | "action" | "object" | "message" => {
      const type = Math.floor(value / 1000),
        n = value % 1000;
      if (type === 0) {
        this.travel(n);
        return "motion";
      }
      if (type === 1) {
        id = n;
        return "object";
      }
      if (type === 2) {
        verb = n;
        return "action";
      }
      this.say(n);
      return "message";
    };
    const type = parse(first, firstValue);
    if (type === "motion" || type === "message") {
      this.hint();
      return;
    }
    if (verb === 3) {
      if (second) {
        const magic = vocab(second);
        if (magic === 62 || magic === 65 || magic === 71) this.travel(magic);
        else if (magic === 2025) this.magic(second);
        else this.output.push(`Okay, "${raw[1] || second}".`);
      } else {
        s.pendingVerb = 3;
        this.output.push("Say what?");
      }
      this.hint();
      return;
    }
    if (second) {
      const value = vocab(second);
      if (value === undefined) {
        this.say(60);
        this.hint();
        return;
      }
      const type2 = parse(second, value);
      if (type2 === "motion" || type2 === "message") {
        this.hint();
        return;
      }
    }
    if (!verb) {
      if (!this.available(id)) {
        if (id === O.GRATE && [1, 4, 7].includes(s.location)) this.travel(63);
        else if (id === O.GRATE && s.location > 9 && s.location < 15)
          this.travel(64);
        else this.output.push(`I see no ${raw[0].toLowerCase()} here.`);
      } else {
        s.pendingObject = id;
        this.output.push(
          `What do you want to do with the ${raw[0].toLowerCase()}?`,
        );
      }
    } else
      this.action(
        verb,
        id,
        verb === 25
          ? first
          : id
            ? raw[firstValue >= 2000 ? 1 : 0] ||
              data.objects[id]?.inventory ||
              raw[0]
            : raw[0],
        raw[1],
      );
    this.hint();
  }
}

/** Pure transition: input state is never changed, including on rejected input. */
export function step(state: GameState, input: string): TurnResult {
  const s = structuredClone(state),
    turn = new Turn(s);
  turn.command(input.trim());
  return { state: s, output: turn.output.filter(Boolean), illustrations: turn.illustrations, movements: turn.movements };
}
