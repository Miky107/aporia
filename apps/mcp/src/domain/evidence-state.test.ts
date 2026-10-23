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
  status: "explained",
  assistance: "independent",
};

describe("evidence and concept status", () => {
  it("applies the supplied status and retains the actual support and limits", () => {
    const p = applyRecord(
      base(),
      [{ ...entry, limitations: "Transfer to nonlinear cases has not been checked" }],
      at,
    ).project;
    expect(p.nodes[0]?.status).toBe("explained");
    expect(p.concepts[0]).toMatchObject({
      status: "explained",
      quote: entry.quote,
      evidence: [
        {
          assistance: "independent",
          limitations: "Transfer to nonlinear cases has not been checked",
        },
      ],
    });
  });
  it("does not infer a higher status just from adding evidence", () => {
    const p = applyRecord(base(), [{ ...entry, status: undefined }], at).project;
    expect(p.concepts[0]?.status).toBe("seen");
  });
  it.each([
    { provenance: "aporia" as const },
    { assistance: undefined },
    { quote: undefined },
    { assistance: "worked" as const },
    { status: "mastered" },
  ])("refuses an unsupported or invalid learning status: %j", (change) => {
    expect(() => applyRecord(base(), [{ ...entry, ...change }], at)).toThrow();
  });
  it("preserves guided evidence without treating it as an independent retention success", () => {
    const p = applyRecord(
      base(),
      [{ ...entry, assistance: "guided", status: "practiced" }],
      at,
    ).project;
    expect(p.concepts[0]).toMatchObject({
      status: "practiced",
      reviewStep: 0,
      evidence: [{ assistance: "guided" }],
    });
    const later = applyRecord(
      p,
      [{ ...entry, assistance: "unknown", status: undefined }],
      "2026-10-23T12:00:00.000Z",
    ).project;
    expect(later.concepts[0]?.dueAt).toBe(p.concepts[0]?.dueAt);
  });
});
