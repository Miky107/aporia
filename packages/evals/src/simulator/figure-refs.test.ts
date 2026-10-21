import { describe, expect, it } from "vitest";
import { figureRefProblems } from "./figure-refs";

const KNOWN: ReadonlySet<string> = new Set(["moment-1"]);
const NONE: ReadonlySet<string> = new Set();

describe("figureRefProblems", () => {
  it("is empty for text with no references", () => {
    expect(
      figureRefProblems({ say: "Let's take it one step at a time.", refs: [], known: NONE }),
    ).toEqual([]);
  });

  it("accepts references to moments the session created", () => {
    expect(figureRefProblems({ say: "Here it is.", refs: ["moment-1"], known: KNOWN })).toEqual([]);
  });

  it("reports references to unknown moments", () => {
    expect(figureRefProblems({ say: "Here it is.", refs: ["moment-7"], known: KNOWN })).toEqual([
      "moment ref moment-7 names no moment of this session",
    ]);
  });

  it("reports a raw figure marker in the learner text", () => {
    expect(figureRefProblems({ say: "Look at [[fig:1]].", refs: [], known: KNOWN })).toEqual([
      "raw figure marker in learner text",
    ]);
  });

  it("reports a question about a figure when the session has no moments", () => {
    expect(
      figureRefProblems({ say: "Which figure shows the change?", refs: [], known: NONE }),
    ).toEqual(["a question points at a figure, but the session has none"]);
    expect(
      figureRefProblems({ say: "¿Qué muestra la gráfica?", refs: [], known: NONE }),
    ).toHaveLength(1);
  });

  it("allows a question about a figure once the session has a moment", () => {
    expect(
      figureRefProblems({ say: "Which figure shows the change?", refs: [], known: KNOWN }),
    ).toEqual([]);
  });

  it("ignores a figure word that is not part of a question", () => {
    expect(
      figureRefProblems({
        say: "This figure shows the change. What do you notice?",
        refs: [],
        known: NONE,
      }),
    ).toEqual([]);
  });
});
