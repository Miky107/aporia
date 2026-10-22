import { describe, expect, it } from "vitest";
import type { Props } from "../../props/read.js";
import { draw } from "../text-structure.harness.js";
import { accepts, longestStep, readAutomaton } from "./automaton.js";
import { stateMachine } from "./index.js";

/** An identifier: a letter, then letters or digits. */
const ident: Props = {
  type: "state-machine",
  id: "id",
  states: [{ id: "start" }, { id: "name", accepting: true }],
  transitions: [
    { from: "start", to: "name", on: "letter", match: "letter" },
    { from: "name", to: "name", on: "letter|digit", match: "alnum" },
  ],
};

describe("state-machine input classes", () => {
  it("consumes one character of a class, Unicode letters included", () => {
    const a = readAutomaton(ident);
    expect(accepts(a, "x1")).toBe(true);
    expect(accepts(a, "ñandú9")).toBe(true);
    expect(accepts(a, "1x")).toBe(false);
  });

  it("prefers a literal over a class of the same length", () => {
    const a = readAutomaton({
      ...ident,
      transitions: [
        { from: "start", to: "name", on: "letter", match: "letter" },
        { from: "start", to: "start", on: "s" },
      ],
    });
    expect(longestStep(a, "start", "s")?.transition.to).toBe("start");
    expect(longestStep(a, "start", "t")?.transition.to).toBe("name");
  });

  it("matches spaces and any character", () => {
    const a = readAutomaton({
      ...ident,
      transitions: [
        { from: "start", to: "start", on: "space", match: "space" },
        { from: "start", to: "name", on: "any", match: "any" },
      ],
    });
    expect(longestStep(a, "start", " x")?.transition.match).toBe("space");
    expect(longestStep(a, "start", "😀")?.length).toBe(2);
  });

  it("never takes a dashed transition, and draws it dashed in its tone", () => {
    const missing: Props = {
      ...ident,
      transitions: [{ from: "start", to: "name", on: "a", dashed: true, tone: "tension" }],
    };
    expect(accepts(readAutomaton(missing), "a")).toBe(false);
    expect(draw(stateMachine, [missing], 0).svg).toContain('stroke-dasharray="5 4"');
  });

  it("ignores an unknown class and treats the symbol as literal", () => {
    const a = readAutomaton({
      ...ident,
      transitions: [{ from: "start", to: "name", on: "a", match: "vowel" }],
    });
    expect(a.transitions[0]?.match).toBeUndefined();
    expect(accepts(a, "a")).toBe(true);
  });
});

describe("state-machine in half a row", () => {
  it("fits four states in a narrow region", () => {
    const four: Props = {
      type: "state-machine",
      id: "four",
      states: [{ id: "q0" }, { id: "q1" }, { id: "q2" }, { id: "q3", accepting: true }],
      transitions: [
        { from: "q0", to: "q1", on: "a" },
        { from: "q1", to: "q2", on: "b" },
        { from: "q2", to: "q3", on: "c" },
        { from: "q3", to: "q0", on: "d" },
      ],
      current: "q0",
    };
    expect(() => draw(stateMachine, [four], 0, { width: 180, height: 260 })).not.toThrow();
  });
});
