import { describe, expect, it } from "vitest";
import { applyRecord, type RecordEntry } from "./record.js";
import { createProject } from "./project.js";
const at = "2026-10-22T12:00:00.000Z";
const base = () =>
  createProject({ slug: "test", goal: "Understand a relation", mode: "learn", locale: "en" }, at);
const entry: RecordEntry = {
  kind: "evidence",
  text: "Explains a changed input",
  quote: "It doubles because both contributions double",
  provenance: "person",
  concept: "Linearity",
  evidenceType: "justify",
  status: "self-explained",
  assistance: "independent",
};

describe("evidence and what happened to the concept", () => {
  it("records the event with its node id and retains the actual support and limits", () => {
    const p = applyRecord(
      base(),
      [{ ...entry, limitations: "Transfer to nonlinear cases has not been checked" }],
      at,
    ).project;
    const node = p.nodes[0];
    expect(node?.status).toBe("self-explained");
    expect(p.concepts[0]).toMatchObject({
      quote: entry.quote,
      events: [{ event: "self-explained", node: node?.id, quote: entry.quote }],
      evidence: [
        {
          assistance: "independent",
          limitations: "Transfer to nonlinear cases has not been checked",
        },
      ],
    });
  });
  it("records no event just from adding evidence", () => {
    const p = applyRecord(base(), [{ ...entry, status: undefined }], at).project;
    expect(p.concepts[0]?.events).toEqual([]);
  });
  it.each([
    { provenance: "aporia" as const },
    { assistance: undefined },
    { quote: undefined },
    { assistance: "worked" as const },
    { status: "mastered" },
    { status: "consolidated" },
    { status: "practiced" },
  ])("refuses an unsupported or invalid event: %j", (change) => {
    expect(() => applyRecord(base(), [{ ...entry, ...change }], at)).toThrow();
  });
  it("lets Aporia record its own explanation without a quote from the person", () => {
    const own: RecordEntry = {
      kind: "concept",
      text: "Linearity",
      provenance: "aporia",
      status: "explained",
    };
    const p = applyRecord(base(), [own], at).project;
    expect(p.concepts[0]?.events.map((e) => e.event)).toEqual(["explained"]);
  });
  it("keeps guided evidence as guided, with no schedule", () => {
    const p = applyRecord(
      base(),
      [{ ...entry, assistance: "guided", status: "checked" }],
      at,
    ).project;
    expect(p.concepts[0]).toMatchObject({
      events: [{ event: "checked" }],
      evidence: [{ assistance: "guided" }],
    });
    expect(p.concepts[0]).not.toHaveProperty("dueAt");
  });
});
