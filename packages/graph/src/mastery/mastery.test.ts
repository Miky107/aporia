import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { estimate, evidenceWeight, uncertainty, updatePosterior } from "./beta.js";
import { confidenceOf } from "./confidence.js";
import { decayPosterior } from "./decay.js";
import { nextIntervalDays, nextReviewAt, REVIEW_LADDER_DAYS } from "./retention.js";
import { applyEvidence, emptyMastery } from "./update.js";
import type { EvidenceInput } from "./types.js";

const outcomes = fc.constantFrom("consistent", "partial", "tension", "inconclusive" as const);
const input = fc.record({
  outcome: outcomes,
  weight: fc.double({ min: 0, max: 3, noNaN: true }),
  confidence: fc.double({ min: 0, max: 1, noNaN: true }),
  helpLevel: fc.integer({ min: 0, max: 3 }),
}) as fc.Arbitrary<EvidenceInput>;

describe("beta posterior", () => {
  it("keeps the estimate within [0,1] and counts never shrink", () => {
    fc.assert(fc.property(fc.array(input, { maxLength: 40 }), (events) => {
      let p = { alpha: 1, beta: 1 };
      for (const e of events) {
        const next = updatePosterior(p, e);
        expect(next.alpha).toBeGreaterThanOrEqual(p.alpha);
        expect(next.beta).toBeGreaterThanOrEqual(p.beta);
        p = next;
      }
      expect(estimate(p)).toBeGreaterThanOrEqual(0);
      expect(estimate(p)).toBeLessThanOrEqual(1);
      expect(uncertainty(p)).toBeGreaterThan(0);
    }));
  });

  it("is monotone: a consistent evidence never lowers the estimate, a tension never raises it", () => {
    fc.assert(fc.property(fc.double({ min: 0.5, max: 50, noNaN: true }), fc.double({ min: 0.5, max: 50, noNaN: true }), input, (alpha, beta, e) => {
      const p = { alpha, beta };
      expect(estimate(updatePosterior(p, { ...e, outcome: "consistent" }))).toBeGreaterThanOrEqual(estimate(p) - 1e-12);
      expect(estimate(updatePosterior(p, { ...e, outcome: "tension" }))).toBeLessThanOrEqual(estimate(p) + 1e-12);
    }));
  });

  it("ignores inconclusive evidence and penalises help", () => {
    const base = { weight: 1, confidence: 1, helpLevel: 0 };
    expect(updatePosterior({ alpha: 2, beta: 3 }, { ...base, outcome: "inconclusive" })).toEqual({ alpha: 2, beta: 3 });
    expect(evidenceWeight({ ...base, outcome: "consistent", helpLevel: 3 })).toBeCloseTo(0.4);
  });

  it("confidence grows with evidence and stays in [0,1]", () => {
    expect(confidenceOf({ alpha: 1, beta: 1 })).toBeCloseTo(0, 5);
    expect(confidenceOf({ alpha: 40, beta: 5 })).toBeGreaterThan(confidenceOf({ alpha: 4, beta: 1 }));
    fc.assert(fc.property(fc.double({ min: 0.1, max: 500, noNaN: true }), fc.double({ min: 0.1, max: 500, noNaN: true }), (a, b) => {
      const c = confidenceOf({ alpha: a, beta: b });
      expect(c).toBeGreaterThanOrEqual(0);
      expect(c).toBeLessThanOrEqual(1);
    }));
  });
});

describe("decay and retention", () => {
  const now = new Date("2026-03-20T00:00:00Z");
  it("does not decay before the review is due and shrinks toward the prior after", () => {
    const fresh = { alpha: 9, beta: 2, nextReviewAt: new Date("2026-03-25T00:00:00Z"), intervalDays: 7 };
    expect(decayPosterior(fresh, now)).toEqual({ alpha: 9, beta: 2 });
    const overdue = decayPosterior({ ...fresh, nextReviewAt: new Date("2026-03-01T00:00:00Z") }, now);
    expect(overdue.alpha).toBeLessThan(9);
    expect(overdue.alpha).toBeGreaterThanOrEqual(1);
    expect(overdue.beta).toBeGreaterThanOrEqual(1);
  });

  it("climbs the ladder on success, halves on tension, and schedules after now", () => {
    expect(nextIntervalDays(null, "consistent")).toBe(REVIEW_LADDER_DAYS[0]);
    expect(nextIntervalDays(3, "consistent")).toBe(7);
    expect(nextIntervalDays(120, "consistent")).toBe(120);
    expect(nextIntervalDays(21, "tension")).toBeLessThan(21);
    expect(nextReviewAt(now, 7, 0.1).getTime()).toBeGreaterThan(now.getTime());
  });
});

describe("applyEvidence", () => {
  const at = new Date("2026-03-01T10:00:00Z");
  const ev = (kind: string, outcome: EvidenceInput["outcome"]) => ({ kind, outcome, weight: 1, confidence: 1, helpLevel: 0, at });

  it("starts introduced, progresses, and records counts", () => {
    let row = applyEvidence(emptyMastery("k"), ev("explain", "consistent"));
    expect(row.state).toBe("introduced");
    for (let i = 0; i < 6; i += 1) {
      row = applyEvidence(row, ev(i % 2 === 0 ? "solve" : "transfer", "consistent"));
    }
    expect(["practiced", "demonstrated", "consolidated"]).toContain(row.state);
    expect(row.counts["consistent"]).toBe(7);
    expect(row.lastTransferAt).toEqual(at);
    expect(row.nextReviewAt).not.toBeNull();
  });

  it("registers tension and leaves inconclusive rows unchanged", () => {
    const tense = applyEvidence(applyEvidence(emptyMastery("k"), ev("solve", "consistent")), ev("solve", "tension"));
    expect(tense.counts["recentTension"]).toBe(1);
    const same = applyEvidence(emptyMastery("k"), ev("solve", "inconclusive"));
    expect(same.alpha).toBe(1);
    expect(same.beta).toBe(1);
    expect(applyEvidence(emptyMastery("k"), ev("review", "consistent")).lastReviewAt).toEqual(at);
  });
});
