import { describe, expect, it } from "vitest";
import {
  closingMisconception,
  ensureConcept,
  findConcept,
  happenedText,
  misconceptionId,
  updateConcept,
  withEvent,
  withEvidence,
  withMisconception,
} from "./concepts.js";
import { createProject } from "./project.js";

const AT = "2026-01-01T00:00:00.000Z";
const base = createProject(
  { slug: "p", goal: "Understand Ohm's law", mode: "learn", locale: "en" },
  AT,
);

describe("concepts", () => {
  it("creates once per key, with nothing recorded", () => {
    const a = ensureConcept(base, "Ohm's law");
    const b = ensureConcept(a.project, "ohm's   law");
    expect(b.project.concepts).toHaveLength(1);
    expect(a.concept.events).toEqual([]);
    expect(happenedText(a.concept)).toBe("nothing recorded yet");
    expect(findConcept(b.project, a.concept.id)?.key).toBe(a.concept.key);
  });

  it("appends what happened with its record id, the person's quote and figure", () => {
    const { concept } = updateConcept(
      base,
      "Ohm",
      withEvent({
        event: "self-explained",
        at: AT,
        node: "n4",
        quote: "the current drops",
        figure: 2,
      }),
    );
    expect(concept).toMatchObject({ quote: "the current drops", figure: 2 });
    expect(concept.events).toEqual([
      { event: "self-explained", at: AT, node: "n4", quote: "the current drops" },
    ]);
    expect(happenedText(concept)).toBe("self-explained (n4)");
  });

  it("adds evidence without any schedule or level", () => {
    const { concept } = updateConcept(
      base,
      "Ohm",
      withEvidence({ type: "solve", node: "n1", at: AT }),
    );
    expect(concept.evidence).toHaveLength(1);
    expect(concept).not.toHaveProperty("dueAt");
    expect(concept).not.toHaveProperty("reviewStep");
    expect(concept).not.toHaveProperty("status");
  });

  it("opens and closes misconceptions", () => {
    const { project, id } = misconceptionId(base);
    const opened = updateConcept(
      project,
      "Ohm",
      withMisconception(id, "thinks R has no effect", AT, "R does not matter"),
    );
    expect(opened.concept.misconceptions[0]?.open).toBe(true);
    const closed = updateConcept(
      opened.project,
      "Ohm",
      closingMisconception("thinks R has no effect", AT),
    );
    expect(closed.concept.misconceptions[0]).toMatchObject({ open: false, closedAt: AT });
  });
});
