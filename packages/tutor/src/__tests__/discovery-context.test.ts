import { BLOCKS_CHARS_PER_TOKEN, type ThreadSummary } from "@aporia/core/generated";
import { describe, expect, it } from "vitest";
import {
  buildDiscoveryContext,
  type ContextSection,
  type DiscoveryContext,
} from "../discovery/context-builder.js";
import type { ThreadState, TurnLine } from "../domain/types.js";

const BUDGETS = [0, 5, 10, 20, 40, 80, 200];

/**
 * Rendered turn lines have equal length: "Learner: " is two characters longer than "Tutor: ", so the tutor filler is
 * two longer. Equal lengths keep the drop order exact (a shorter older line would otherwise fit where a longer newer one did not).
 */
const turn = (role: TurnLine["role"], i: number): TurnLine => ({
  role,
  text: `line ${String(i)} ${role === "learner" ? "----" : "------"}`,
});

/** Turns alternate learner, tutor, learner, ... starting with the learner. */
const alternating = (n: number): TurnLine[] =>
  Array.from({ length: n }, (_, i) => turn(i % 2 === 0 ? "learner" : "tutor", i));

const summary: ThreadSummary = {
  established: [{ eventIds: ["e1"], text: "Limits describe approach" }],
  figRefs: [],
  misconceptions: [{ eventIds: ["e2"], text: "Limits are sums" }],
  openHypotheses: [],
  pendingQuestions: [],
};

const emptySummary: ThreadSummary = {
  established: [],
  figRefs: [],
  misconceptions: [],
  openHypotheses: [],
  pendingQuestions: [],
};

/** A brand-new thread: no summary, memory, moment or turns, and a learner without excerpt. */
const fresh: ThreadState = {
  threadId: "thread-1",
  mode: "explore",
  domain: "example",
  lang: "en",
  recent: [],
  turnCount: 0,
  turnsSinceSummary: 0,
  learner: { autonomy: "guided", level: "novice", excerpt: "" },
  ladderRung: 0,
  stuckCounter: 0,
  clarifications: 0,
  hasResponse: false,
  pendingQuestion: false,
  recentEventIds: [],
};

/** Every optional section present, a pending question, and five recent lines (the context keeps the newest four). */
const full: ThreadState = {
  ...fresh,
  summary,
  memoryRecalled: "asked about limits last week",
  activeMomentId: "fig-1",
  learner: { ...fresh.learner, excerpt: "asked about limits" },
  pendingQuestion: true,
  recent: alternating(5),
};

/** Pending question, learner without excerpt, four recent lines: pending is 42 characters, learner 38, each turn 20. */
const tight: ThreadState = { ...fresh, pendingQuestion: true, recent: alternating(4) };

/** Freezes every object and array reachable from `value`, so any write would throw. */
function deepFreeze<T>(value: T): T {
  if (typeof value !== "object" || value === null || Object.isFrozen(value)) return value;
  for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child);
  Object.freeze(value);
  return value;
}

const textOf = (ctx: DiscoveryContext, name: ContextSection["name"]): string | undefined =>
  ctx.sections.find((s) => s.name === name)?.text;

describe("buildDiscoveryContext: empty budget", () => {
  it("gives an empty context at budget 0 and lists every candidate as dropped", () => {
    expect(buildDiscoveryContext(fresh, 0)).toEqual({
      text: "",
      tokens: 0,
      budget: 0,
      sections: [],
      dropped: ["pending", "learner"],
    });

    const ctx = buildDiscoveryContext(full, 0);
    expect(ctx.text).toBe("");
    expect(ctx.tokens).toBe(0);
    expect(ctx.dropped).toEqual([
      "pending",
      "learner",
      "moment",
      "memory",
      "summary",
      "turn:4",
      "turn:3",
      "turn:2",
      "turn:1",
    ]);
  });
});

describe("buildDiscoveryContext: canonical rendering", () => {
  it("includes every candidate with a generous budget, in canonical order", () => {
    const ctx = buildDiscoveryContext(full, 1000);

    expect(ctx.budget).toBe(1000);
    expect(ctx.dropped).toEqual([]);
    expect(ctx.tokens).toBeLessThanOrEqual(1000);
    expect(ctx.sections.map((s) => s.name)).toEqual([
      "summary",
      "memory",
      "moment",
      "learner",
      "pending",
      "turn",
      "turn",
      "turn",
      "turn",
    ]);
    expect(ctx.sections.slice(0, 5).map((s) => s.text)).toEqual([
      "Summary: Limits describe approach; Limits are sums",
      "Memory: asked about limits last week",
      "Active figure: fig-1",
      "Learner: autonomy guided, level novice; excerpt: asked about limits",
      "Pending question: yes\nTutor: line 3 ------",
    ]);
    expect(ctx.sections.slice(5).map((s) => s.text)).toEqual([
      "Tutor: line 1 ------",
      "Learner: line 2 ----",
      "Tutor: line 3 ------",
      "Learner: line 4 ----",
    ]);
    expect(ctx.text).toBe(ctx.sections.map((s) => s.text).join("\n"));
  });
});

describe("buildDiscoveryContext: tight budgets", () => {
  it("keeps pending and learner under a tight budget and drops the oldest turns first", () => {
    const learnerAndPending = buildDiscoveryContext(tight, 27);
    expect(learnerAndPending.sections.map((s) => s.name)).toEqual(["learner", "pending"]);
    expect(learnerAndPending.dropped).toEqual(["turn:3", "turn:2", "turn:1", "turn:0"]);

    const newestOnly = buildDiscoveryContext(tight, 34);
    expect(newestOnly.dropped).toEqual(["turn:2", "turn:1", "turn:0"]);
    expect(newestOnly.sections.at(-1)?.text).toBe("Tutor: line 3 ------");

    const newestTwo = buildDiscoveryContext(tight, 41);
    expect(newestTwo.dropped).toEqual(["turn:1", "turn:0"]);
    expect(newestTwo.sections.map((s) => s.name)).toEqual(["learner", "pending", "turn", "turn"]);
    expect(newestTwo.sections.slice(2).map((s) => s.text)).toEqual([
      "Learner: line 2 ----",
      "Tutor: line 3 ------",
    ]);
    expect(newestTwo.tokens).toBe(41);
  });

  it("never exceeds the budget and reports token counts from the shared estimate", () => {
    for (const state of [fresh, full, tight]) {
      for (const budget of BUDGETS) {
        const ctx = buildDiscoveryContext(state, budget);
        expect(ctx.tokens).toBeLessThanOrEqual(budget);
        expect(ctx.tokens).toBe(Math.ceil(ctx.text.length / BLOCKS_CHARS_PER_TOKEN));
        for (const s of ctx.sections) {
          expect(s.tokens).toBe(Math.ceil(s.text.length / BLOCKS_CHARS_PER_TOKEN));
        }
      }
    }
  });
});

describe("buildDiscoveryContext: purity", () => {
  it("is deterministic for the same input", () => {
    const first = buildDiscoveryContext(full, 41);
    const second = buildDiscoveryContext(full, 41);
    expect(second).toEqual(first);
    expect(JSON.stringify(second)).toBe(JSON.stringify(first));
  });

  it("accepts a deeply frozen state without mutating it", () => {
    const frozen = deepFreeze(structuredClone(full));
    const before = JSON.stringify(frozen);

    expect(buildDiscoveryContext(frozen, 200)).toEqual(buildDiscoveryContext(full, 200));
    expect(JSON.stringify(frozen)).toBe(before);
    expect(Object.isFrozen(frozen.recent)).toBe(true);
  });
});

describe("buildDiscoveryContext: optional sections", () => {
  it("renders memory and summary only when they carry text", () => {
    const blank = buildDiscoveryContext(
      { ...fresh, memoryRecalled: "   ", summary: emptySummary },
      1000,
    );
    expect(blank.sections.map((s) => s.name)).toEqual(["learner", "pending"]);

    const present = buildDiscoveryContext(
      { ...fresh, memoryRecalled: "remembered", summary },
      1000,
    );
    expect(present.sections.map((s) => s.name)).toEqual([
      "summary",
      "memory",
      "learner",
      "pending",
    ]);
    expect(textOf(present, "memory")).toBe("Memory: remembered");
    expect(textOf(present, "summary")).toBe("Summary: Limits describe approach; Limits are sums");
  });

  it("renders the active figure only when one is set", () => {
    expect(buildDiscoveryContext(fresh, 1000).sections.map((s) => s.name)).not.toContain("moment");
    expect(
      textOf(buildDiscoveryContext({ ...fresh, activeMomentId: "fig-2" }, 1000), "moment"),
    ).toBe("Active figure: fig-2");
  });

  it("renders pending with the latest tutor line and the learner excerpt only when non-empty", () => {
    const asked = buildDiscoveryContext(
      { ...fresh, pendingQuestion: true, recent: alternating(2) },
      1000,
    );
    expect(textOf(asked, "pending")).toBe("Pending question: yes\nTutor: line 1 ------");

    expect(textOf(buildDiscoveryContext(fresh, 1000), "pending")).toBe("Pending question: no");
    expect(textOf(buildDiscoveryContext(fresh, 1000), "learner")).toBe(
      "Learner: autonomy guided, level novice",
    );
    const excerpted = buildDiscoveryContext(
      { ...fresh, learner: { ...fresh.learner, excerpt: "asked about limits" } },
      1000,
    );
    expect(textOf(excerpted, "learner")).toBe(
      "Learner: autonomy guided, level novice; excerpt: asked about limits",
    );
  });
});
