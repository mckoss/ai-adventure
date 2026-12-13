import { describe, expect, it } from "vitest";
import raw from "../original/1977-crowther-woods/advent.dat?raw";
import { gameData as data, parseAdventure } from "../src/data";

describe("1977 original database", () => {
  it("exactly reproduces the generated JSON from the untouched historical source", () => {
    expect(parseAdventure(raw)).toEqual(data);
  });

  it("loads every room, travel row, vocabulary entry, and message", () => {
    expect(Object.keys(data.long)).toHaveLength(140);
    expect(Object.keys(data.short)).toHaveLength(65);
    expect(Object.values(data.travel).flat()).toHaveLength(493);
    expect(Object.values(data.vocabulary).flat()).toHaveLength(295);
    expect(Object.keys(data.objects)).toHaveLength(53);
    expect(Object.keys(data.messages)).toHaveLength(198);
    expect(Object.keys(data.magicMessages)).toHaveLength(32);
    expect(Object.keys(data.hints)).toHaveLength(8);
    expect(data.classes).toHaveLength(9);
  });

  it("preserves multiline prose and all object descriptions", () => {
    expect(data.long[1]).toBe(
      "YOU ARE STANDING AT THE END OF A ROAD BEFORE A SMALL BRICK BUILDING.\nAROUND YOU IS A FOREST.  A SMALL STREAM FLOWS OUT OF THE BUILDING AND\nDOWN A GULLY.",
    );
    expect(data.objects[24].states[4]).toContain("GIGANTIC BEANSTALK");
    expect(data.objects[24].states[5]).toContain("OVER-WATERED");
    expect(data.objects[23].states[0]).toBe(">$<");
    expect(data.objects[64].inventory).toBe("GOLDEN CHAIN");
    expect(data.messages[1]).toContain(
      "DIRECT ME WITH COMMANDS OF 1 OR 2 WORDS",
    );
  });

  it("retains ambiguous words and ignores historical vocabulary annotations", () => {
    expect(data.vocabulary.ROD).toEqual([1005, 1006]);
    expect(data.vocabulary.NORTH).toEqual([45]);
    expect(data.vocabulary.KEYS).toEqual([1001]);
    expect(data.vocabulary.XYZZY).toEqual([62]);
    expect(Object.keys(data.vocabulary).every((word) => word.length <= 5)).toBe(
      true,
    );
  });

  it("preserves ordered conditional travel and different-motion fallbacks", () => {
    const gate = data.travel[11].findIndex((rule) => rule.encoded === 303008);
    expect(gate).toBeGreaterThanOrEqual(0);
    expect(data.travel[11][gate]).toEqual({
      encoded: 303008,
      destination: 8,
      condition: 303,
      motions: [63],
    });
    expect(data.travel[11][gate + 1].destination).toBe(9);
    expect(data.travel[15][0]).toEqual({
      encoded: 18,
      destination: 18,
      condition: 0,
      motions: [36, 46],
    });
    expect(data.travel[31][0].condition).toBe(524);
    expect(data.travel[31][0].destination).toBe(89);
  });

  it("sets light/liquid bits and overrides forced-motion room conditions", () => {
    expect(data.conditions[1] & 1).toBe(1);
    expect(data.conditions[3] & 4).toBe(4);
    expect(data.conditions[24] & 6).toBe(6);
    expect(data.conditions[16]).toBe(2);
    expect(data.conditions[31]).toBe(2);
    expect(data.conditions[20]).toBe(2);
    expect(data.placements[3]).toEqual({ place: 8, fixed: 9 });
    expect(data.placements[64]).toEqual({ place: 130, fixed: -1 });
  });

  it("resolves all travel targets, placement rooms, defaults, and hints", () => {
    for (const [room, rules] of Object.entries(data.travel)) {
      expect(data.long[Number(room)], `travel origin ${room}`).toBeDefined();
      for (const rule of rules) {
        if (rule.destination === 0) continue; // Death.
        if (rule.destination <= 300)
          expect(
            data.long[rule.destination],
            `destination ${rule.destination}`,
          ).toBeDefined();
        else if (rule.destination <= 500)
          expect([301, 302, 303]).toContain(rule.destination);
        else
          expect(
            data.messages[rule.destination - 500],
            `travel message ${rule.destination - 500}`,
          ).toBeDefined();
        if (rule.condition > 100)
          expect(
            data.objects[rule.condition % 100],
            `condition object ${rule.condition}`,
          ).toBeDefined();
        expect(rule.motions.length).toBeGreaterThan(0);
      }
    }
    for (const [id, placement] of Object.entries(data.placements)) {
      if (![17, 18].includes(Number(id)))
        expect(
          data.objects[Number(id)],
          `placement object ${id}`,
        ).toBeDefined();
      for (const room of [placement.place, placement.fixed])
        if (room > 0)
          expect(data.long[room], `placement room ${room}`).toBeDefined();
    }
    for (const message of Object.values(data.actionDefaults))
      if (message) expect(data.messages[message]).toBeDefined();
    for (const hint of Object.values(data.hints))
      for (const message of [hint.question, hint.message])
        if (message) expect(data.messages[message]).toBeDefined();
  });

  it("accepts historical CRLF and rejects truncated or malformed imports", () => {
    expect(parseAdventure(raw.replace(/\n/g, "\r\n"))).toEqual(data);
    expect(() => parseAdventure(raw.slice(0, -10))).toThrow(/incomplete/);
    expect(() => parseAdventure(raw.replace("1\n", "13\n"))).toThrow(
      /invalid section/,
    );
    expect(() => parseAdventure(`${raw}\n1\n`)).toThrow(/after end marker/);
  });
});
