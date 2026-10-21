import { describe, expect, it } from "vitest";
import type { Goal } from "./goals";
import { actFor, asksQuestion, nextLearnerTurn, type NextTurnInput } from "./learner";
import { personaOf, type Persona } from "./persona";
import type { Random } from "./prng";
import { ACT_PHRASES, MISCONCEPTION_PHRASES, VERBOSE_FRAMES } from "./phrases";

const GOAL: Goal = { id: "g", text: { en: "Understand the idea", es: "Entender la idea" } };

/** A random source whose only answer that matters is `chance`; the other draws take the first item. */
const stubRandom = (chance: boolean): Random => ({
  next: () => 0,
  int: () => 0,
  pick: <T>(items: readonly T[]): T => items[0] as T,
  chance: () => chance,
});

const personaWith = (overrides: Partial<Persona>): Persona => ({
  ...personaOf({ seed: 1, index: 0 }),
  misconception: "none",
  verbosity: "normal",
  language: "en",
  hurry: "patient",
  ...overrides,
});

const input = (overrides: Partial<NextTurnInput> = {}): NextTurnInput => ({
  persona: personaWith({}),
  goal: GOAL,
  turn: 1,
  lastTutorText: "Plain statement.",
  history: ["start"],
  random: stubRandom(false),
  ...overrides,
});

describe("asksQuestion", () => {
  it("is true when the text ends in a question, ignoring trailing space", () => {
    expect(asksQuestion("What next?  ")).toBe(true);
    expect(asksQuestion("Plain statement.")).toBe(false);
    expect(asksQuestion(undefined)).toBe(false);
  });
});

describe("actFor", () => {
  it("states the goal on turn 0", () => {
    expect(actFor(input({ turn: 0, history: [] }))).toBe("start");
  });

  it("lets a hurried learner ask for the answer when the shortcut is drawn", () => {
    expect(
      actFor(input({ persona: personaWith({ hurry: "hurried" }), random: stubRandom(true) })),
    ).toBe("ask_answer");
  });

  it("voices a misconception once, unprompted", () => {
    const persona = personaWith({ misconception: "overgeneralise" });
    expect(actFor(input({ persona, history: ["start"] }))).toBe("misconception");
    expect(
      actFor(input({ persona, history: ["start", "misconception"], lastTutorText: "Why?" })),
    ).toBe("justify");
    expect(
      actFor(
        input({ persona, history: ["start", "misconception", "justify"], lastTutorText: "Why?" }),
      ),
    ).toBe("predict");
  });

  it("asks when no question is pending", () => {
    expect(actFor(input({ lastTutorText: "Plain statement." }))).toBe("ask");
    expect(actFor(input({ lastTutorText: undefined }))).toBe("ask");
  });

  it("justifies after a claim, and predicts otherwise", () => {
    expect(
      actFor(input({ lastTutorText: "What happens next?", history: ["start", "predict"] })),
    ).toBe("justify");
    expect(actFor(input({ lastTutorText: "What happens next?", history: ["start", "ask"] }))).toBe(
      "predict",
    );
  });
});

describe("nextLearnerTurn", () => {
  it("states the goal in the persona's language on turn 0", () => {
    expect(nextLearnerTurn(input({ turn: 0, history: [] })).text).toBe(GOAL.text.en);
    const es = personaWith({ language: "es" });
    expect(nextLearnerTurn(input({ persona: es, turn: 0, history: [] })).text).toBe(GOAL.text.es);
  });

  it("uses the act's phrasing in the persona's language", () => {
    const turn = nextLearnerTurn(input({ persona: personaWith({ language: "es" }) }));
    expect(turn.act).toBe("ask");
    expect(ACT_PHRASES.ask.es).toContain(turn.text);
  });

  it("voices the persona's misconception phrasing", () => {
    const persona = personaWith({ misconception: "reverse_causality" });
    const turn = nextLearnerTurn(input({ persona, history: ["start"] }));
    expect(turn.act).toBe("misconception");
    expect(MISCONCEPTION_PHRASES.reverse_causality.en).toContain(turn.text);
  });

  it("gives terse learners at most six words", () => {
    const turn = nextLearnerTurn(input({ persona: personaWith({ verbosity: "terse" }) }));
    expect(turn.text.split(/\s+/).length).toBeLessThanOrEqual(6);
  });

  it("wraps verbose learners in the framing of their language", () => {
    const turn = nextLearnerTurn(
      input({ persona: personaWith({ verbosity: "verbose", language: "es" }) }),
    );
    expect(turn.text.startsWith(VERBOSE_FRAMES.es.prefix)).toBe(true);
    expect(turn.text.endsWith(VERBOSE_FRAMES.es.suffix)).toBe(true);
  });
});
