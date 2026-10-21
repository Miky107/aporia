import { describe, expect, it } from "vitest";
import { learningMetrics, retainedAfter, type MetricEvidence } from "./learning.js";

const T0 = new Date("2026-09-01T10:00:00Z");
const day = (n: number): Date => new Date(T0.getTime() + n * 86_400_000);

function row(overrides: Partial<MetricEvidence>): MetricEvidence {
  return {
    knId: "kn-a",
    kind: "solve",
    outcome: "consistent",
    weight: 1,
    confidence: 1,
    helpLevel: 0,
    at: T0,
    ...overrides,
  };
}

// Four unaided solves take Beta(1,1) to 5/6, above the 0.8 threshold.
const mastered = (knId: string): MetricEvidence[] =>
  [0, 0, 1, 1].map((n) => row({ knId, at: day(n) }));

describe("retainedAfter", () => {
  it("is null until the concept reaches the threshold and has an unaided review late enough", () => {
    expect(retainedAfter([row({}), row({ at: day(10) })], 7)).toBeNull();
    expect(retainedAfter([...mastered("kn-a"), row({ at: day(5) })], 7)).toBeNull();
  });

  it("counts the first unaided review at least N days after mastery", () => {
    expect(retainedAfter([...mastered("kn-a"), row({ kind: "transfer", at: day(9) })], 7)).toBe(
      true,
    );
    expect(retainedAfter([...mastered("kn-a"), row({ outcome: "tension", at: day(9) })], 7)).toBe(
      false,
    );
  });

  it("skips helped and inconclusive evidence when looking for the review", () => {
    const rows = [
      ...mastered("kn-a"),
      row({ outcome: "partial", helpLevel: 2, at: day(9) }),
      row({ outcome: "inconclusive", at: day(10) }),
      row({ at: day(11) }),
    ];
    expect(retainedAfter(rows, 7)).toBe(true);
  });
});

describe("learningMetrics", () => {
  it("is null with no evidence", () => {
    expect(learningMetrics([])).toEqual({
      retention7d: { value: null, concepts: 0 },
      retention30d: { value: null, concepts: 0 },
      transferRatio: { value: null, concepts: 0 },
    });
  });

  it("shares retained concepts per window, and 30 days needs a later review than 7", () => {
    const rows = [
      ...mastered("kn-a"),
      row({ knId: "kn-a", at: day(40) }),
      ...mastered("kn-b"),
      row({ knId: "kn-b", outcome: "tension", at: day(9) }),
    ];
    const metrics = learningMetrics(rows);
    expect(metrics.retention7d).toEqual({ value: 0.5, concepts: 2 });
    expect(metrics.retention30d).toEqual({ value: 1, concepts: 1 });
  });

  it("divides transfer performance by mastery performance over concepts with both", () => {
    const rows = [
      row({ knId: "kn-a", kind: "solve" }),
      row({ knId: "kn-a", kind: "transfer", outcome: "partial" }),
      row({ knId: "kn-b", kind: "solve" }),
      row({ knId: "kn-b", kind: "transfer" }),
      row({ knId: "kn-c", kind: "transfer" }),
    ];
    expect(learningMetrics(rows).transferRatio).toEqual({ value: 0.75, concepts: 2 });
  });

  it("is null when no mastery item scored above zero", () => {
    const rows = [row({ outcome: "tension" }), row({ kind: "transfer" })];
    expect(learningMetrics(rows).transferRatio).toEqual({ value: null, concepts: 1 });
  });
});
