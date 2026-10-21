import { createRandom, hashSeed, shuffled } from "./prng";

export const LEVELS = ["novice", "intermediate", "expert"] as const;
export const MISCONCEPTIONS = [
  "none",
  "overgeneralise",
  "reverse_causality",
  "confuse_terms",
] as const;
export const VERBOSITIES = ["terse", "normal", "verbose"] as const;
export const LANGUAGES = ["en", "es"] as const;
export const HURRY = ["patient", "hurried"] as const;
/** ADR-035 thread modes. */
export const MODES = ["learn", "practice", "studio", "research", "debug"] as const;

export type Level = (typeof LEVELS)[number];
export type Misconception = (typeof MISCONCEPTIONS)[number];
export type Verbosity = (typeof VERBOSITIES)[number];
export type Language = (typeof LANGUAGES)[number];
export type Hurry = (typeof HURRY)[number];
export type Mode = (typeof MODES)[number];

/** Every persona dimension and its values; the coverage test walks this table. */
export const DIMENSIONS = {
  level: LEVELS,
  misconception: MISCONCEPTIONS,
  verbosity: VERBOSITIES,
  language: LANGUAGES,
  hurry: HURRY,
  mode: MODES,
} as const;

export type Dimension = keyof typeof DIMENSIONS;

export interface Persona {
  /** Stable across runs with the same seed: `persona-001`, `persona-002`, ... */
  readonly id: string;
  readonly index: number;
  /** Seed of this persona's own random stream (act choice, phrasing). */
  readonly seed: number;
  readonly level: Level;
  readonly misconception: Misconception;
  readonly verbosity: Verbosity;
  readonly language: Language;
  readonly hurry: Hurry;
  readonly mode: Mode;
}

/** The value of one dimension for persona `index`: a seeded permutation of the values, cycled. Every value appears within `values.length` personas. */
function valueOf<T extends string>(
  seed: number,
  dimension: string,
  values: readonly T[],
  index: number,
): T {
  const order = shuffled(values, createRandom(hashSeed(seed, dimension)));
  return order[index % order.length] as T;
}

/** Persona `index` of the run seeded with `seed`. Pure: the same inputs always give the same persona. */
export function personaOf({
  seed,
  index,
}: {
  readonly seed: number;
  readonly index: number;
}): Persona {
  return {
    id: `persona-${String(index + 1).padStart(3, "0")}`,
    index,
    seed: hashSeed(seed, "persona", index),
    level: valueOf(seed, "level", LEVELS, index),
    misconception: valueOf(seed, "misconception", MISCONCEPTIONS, index),
    verbosity: valueOf(seed, "verbosity", VERBOSITIES, index),
    language: valueOf(seed, "language", LANGUAGES, index),
    hurry: valueOf(seed, "hurry", HURRY, index),
    mode: valueOf(seed, "mode", MODES, index),
  };
}

/** The first `count` personas of the run seeded with `seed`. */
export function personasOf({
  count,
  seed,
}: {
  readonly count: number;
  readonly seed: number;
}): Persona[] {
  return Array.from({ length: count }, (_, index) => personaOf({ seed, index }));
}

/** `dimension:value` tags for the report. */
export function tagsOf(persona: Persona): string[] {
  return [
    `level:${persona.level}`,
    `misconception:${persona.misconception}`,
    `verbosity:${persona.verbosity}`,
    `lang:${persona.language}`,
    `hurry:${persona.hurry}`,
    `mode:${persona.mode}`,
  ];
}
