import { describe, expect, it } from "vitest";
import { DIMENSIONS, personaOf, personasOf, tagsOf, type Dimension } from "./persona";

const SEEDS = [1, 7, 99];

describe("personaOf", () => {
  it("is deterministic for the same seed and index", () => {
    expect(personaOf({ seed: 5, index: 3 })).toEqual(personaOf({ seed: 5, index: 3 }));
  });

  it("numbers ids from persona-001", () => {
    expect(personaOf({ seed: 1, index: 0 }).id).toBe("persona-001");
    expect(personaOf({ seed: 1, index: 11 }).id).toBe("persona-012");
  });

  it("changes with the seed", () => {
    const a = personasOf({ count: 12, seed: 1 });
    const b = personasOf({ count: 12, seed: 2 });
    expect(a).not.toEqual(b);
  });
});

describe("personasOf", () => {
  it("is deterministic and a prefix of a longer run", () => {
    expect(personasOf({ count: 4, seed: 3 })).toEqual(personasOf({ count: 4, seed: 3 }));
    expect(personasOf({ count: 6, seed: 3 }).slice(0, 4)).toEqual(
      personasOf({ count: 4, seed: 3 }),
    );
  });

  it.each(SEEDS)(
    "covers every value of every dimension within the largest dimension (seed %i)",
    (seed) => {
      const size = Math.max(...Object.values(DIMENSIONS).map((values) => values.length));
      const personas = personasOf({ count: size, seed });
      for (const [dimension, values] of Object.entries(DIMENSIONS)) {
        const seen = new Set(personas.map((persona) => persona[dimension as Dimension]));
        expect(seen).toEqual(new Set(values));
      }
    },
  );
});

describe("tagsOf", () => {
  it("lists one dimension:value tag per dimension", () => {
    const persona = personaOf({ seed: 1, index: 0 });
    expect(tagsOf(persona)).toEqual([
      `level:${persona.level}`,
      `misconception:${persona.misconception}`,
      `verbosity:${persona.verbosity}`,
      `lang:${persona.language}`,
      `hurry:${persona.hurry}`,
      `mode:${persona.mode}`,
    ]);
  });
});
