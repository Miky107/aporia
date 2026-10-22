import { describe, expect, it } from "vitest";
import {
  closingMisconception,
  ensureConcept,
  findConcept,
  misconceptionId,
  updateConcept,
  withEvidence,
  withMisconception,
  withStatus,
} from "./concepts.js";
import { createProject } from "./project.js";

const AT = "2026-01-01T00:00:00.000Z";
const base = createProject(
  { slug: "p", goal: "Understand Ohm's law", mode: "learn", locale: "en" },
  AT,
);

describe("concepts", () => {
  it("creates once per key", () => {
    const a = ensureConcept(base, "Ohm's law");
    const b = ensureConcept(a.project, "ohm's   law");
    expect(b.project.concepts).toHaveLength(1);
    expect(a.concept.status).toBe("seen");
    expect(findConcept(b.project, a.concept.id)?.key).toBe(a.concept.key);
  });

  it("sets status with the person's quote and figure", () => {
    const { concept } = updateConcept(base, "Ohm", withStatus("practiced", "the current drops", 2));
    expect(concept).toMatchObject({ status: "practiced", quote: "the current drops", figure: 2 });
  });

  it("schedules reviews from evidence", () => {
    const { concept } = updateConcept(
      base,
      "Ohm",
      withEvidence({ type: "solve", node: "n1", at: AT, tension: false }),
    );
    expect(concept.evidence).toHaveLength(1);
    expect(concept.dueAt).toBe("2026-01-04T00:00:00.000Z");
  });

  it("opens and closes misconceptions", () => {
    const { project, id } = misconceptionId(base);
    const opened = updateConcept(
      project,
      "Ohm",
      withMisconception(id, "thinks R has no effect", AT, "R does not matter"),
    );
    expect(opened.concept.misconceptions[0]?.open).toBe(true);
    expect(opened.concept.dueAt).toBe("2026-01-02T12:00:00.000Z");
    const closed = updateConcept(
      opened.project,
      "Ohm",
      closingMisconception("thinks R has no effect", AT),
    );
    expect(closed.concept.misconceptions[0]).toMatchObject({ open: false, closedAt: AT });
  });
});
