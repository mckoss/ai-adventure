/** A travel row is kept in source order: failing conditions fall through to
 * the next different encoded destination, even when its motion words differ. */
export interface TravelRule {
  encoded: number;
  destination: number;
  condition: number;
  motions: number[];
}
export interface AdventureObject {
  inventory: string;
  states: Record<number, string>;
}
export interface AdventureData {
  long: Record<number, string>;
  short: Record<number, string>;
  messages: Record<number, string>;
  magicMessages: Record<number, string>;
  objects: Record<number, AdventureObject>;
  travel: Record<number, TravelRule[]>;
  vocabulary: Record<string, number[]>;
  placements: Record<number, { place: number; fixed: number }>;
  actionDefaults: Record<number, number>;
  conditions: Record<number, number>;
  classes: { score: number; text: string }[];
  hints: Record<
    number,
    { turns: number; cost: number; question: number; message: number }
  >;
}

function append(table: Record<number, string>, id: number, text: string) {
  table[id] = table[id] === undefined ? text : `${table[id]}\n${text}`;
}

/** Parse the original numbered PDP-10 database without changing its content.
 * Tabs within prose are expanded to spaces; records remain separate lines. */
export function parseAdventure(raw: string): AdventureData {
  const data: AdventureData = {
    long: {},
    short: {},
    messages: {},
    magicMessages: {},
    objects: {},
    travel: {},
    vocabulary: {},
    placements: {},
    actionDefaults: {},
    conditions: {},
    classes: [],
    hints: {},
  };
  const seen = new Set<number>();
  let section: number | undefined;
  let objectId = 0;
  let ended = false;
  for (const [lineNumber, line] of raw
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .entries()) {
    if (!line.trim()) continue;
    const fail = (reason: string): never => {
      throw new Error(`Adventure data line ${lineNumber + 1}: ${reason}`);
    };
    if (ended) fail("content after end marker");
    if (section === undefined) {
      const id = Number(line.trim());
      if (!Number.isInteger(id) || id < 0 || id > 12) fail("invalid section");
      if (id === 0) {
        ended = true;
        continue;
      }
      if (seen.has(id)) fail("duplicate section");
      seen.add(id);
      section = id;
      continue;
    }
    const match = /^(-?\d+)(?:\t(.*))?$/.exec(line);
    if (!match) fail("expected numbered record");
    const id = Number(match![1]);
    if (id === -1) {
      section = undefined;
      continue;
    }
    if (id < 0) fail("negative record id");
    const text = (match![2] ?? "").replace(/\t/g, " ");
    const numbers = line.trim().split(/\s+/).map(Number);
    const requireNumbers = (minimum: number) => {
      if (numbers.length < minimum || numbers.some((n) => !Number.isInteger(n)))
        fail("invalid numeric record");
    };
    switch (section) {
      case 1:
        append(data.long, id, text);
        break;
      case 2:
        append(data.short, id, text);
        break;
      case 3: {
        requireNumbers(3);
        const encoded = numbers[1];
        (data.travel[id] ??= []).push({
          encoded,
          destination: encoded % 1000,
          condition: Math.floor(encoded / 1000),
          motions: numbers.slice(2),
        });
        break;
      }
      case 4: {
        // Trailing columns are historical annotations, not part of the word.
        const word = (match![2] ?? "").split(/\s+/)[0].toUpperCase();
        if (!word || word.length > 5) fail("invalid vocabulary word");
        (data.vocabulary[word] ??= []).push(id);
        break;
      }
      case 5: {
        if (id > 0 && id < 100) {
          objectId = id;
          if (data.objects[id]) fail("duplicate object");
          data.objects[id] = { inventory: text, states: {} };
        } else {
          if (!objectId || id % 100 !== 0) fail("invalid object state");
          append(data.objects[objectId].states, id / 100, text);
        }
        break;
      }
      case 6:
        append(data.messages, id, text);
        break;
      case 7:
        requireNumbers(2);
        data.placements[id] = { place: numbers[1], fixed: numbers[2] ?? 0 };
        break;
      case 8:
        requireNumbers(2);
        data.actionDefaults[id] = numbers[1];
        break;
      case 9:
        requireNumbers(2);
        for (const room of numbers.slice(1))
          data.conditions[room] = (data.conditions[room] ?? 0) | (1 << id);
        break;
      case 10: {
        const previous = data.classes.at(-1);
        if (previous?.score === id) previous.text += `\n${text}`;
        else data.classes.push({ score: id, text });
        break;
      }
      case 11:
        requireNumbers(5);
        data.hints[id] = {
          turns: numbers[1],
          cost: numbers[2],
          question: numbers[3],
          message: numbers[4],
        };
        break;
      case 12:
        append(data.magicMessages, id, text);
        break;
    }
  }
  if (!ended || section !== undefined || seen.size !== 12)
    throw new Error("Adventure database is incomplete");
  // FORTRAN initialization overrides room bits for forced-motion locations.
  for (const [room, rules] of Object.entries(data.travel)) {
    if (rules[0]?.motions[0] === 1) data.conditions[Number(room)] = 2;
  }
  return data;
}
