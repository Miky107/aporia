import { describe, expect, it } from "vitest";
import { createProject } from "./project.js";
import { applyRecord } from "./record.js";
import { recall, recallText } from "./recall.js";
import { renderReadme } from "./readme.js";

const AT = "2026-01-01T00:00:00.000Z";
const make = (slug: string, concept: string, updated: string) =>
  applyRecord(
    {
      ...createProject({ slug: slug, goal: `Goal ${slug}`, mode: "learn", locale: "en" }, AT),
      updatedAt: updated,
    },
    [
      { kind: "concept", text: concept, provenance: "person", status: "seen" },
      {
        kind: "hypothesis",
        text: "energy is conserved",
        quote: "is conserved",
        provenance: "person",
      },
      {
        kind: "evidence",
        text: "explained it",
        provenance: "person",
        concept,
        evidenceType: "justify",
      },
    ],
    AT,
  ).project;

const a = make("physics", "Energy", "2026-01-02");
const b = make("chemistry", "energy", "2026-01-03");

describe("recall", () => {
  it("lists projects most recent first with due reviews", () => {
    const r = recall([a, b], {}, new Date("2026-02-01"));
    expect(r.projects.map((p) => p.project)).toEqual(["chemistry", "physics"]);
    expect(r.projects[0]?.due).toBe(1);
    expect(r.matches).toEqual([]);
  });

  it("finds matches and unconfirmed bridges", () => {
    const r = recall([a, b], { query: "ENERGY", project: "physics" }, new Date(AT));
    expect(r.matches.every((m) => m.project === "physics")).toBe(true);
    expect(r.matches.length).toBeGreaterThan(0);
    expect(r.bridges).toEqual([
      { concept: "energy", projects: ["physics", "chemistry"], confirmed: false },
    ]);
    expect(recallText(r)).toContain("not confirmed");
  });

  it("marks confirmed bridges and handles no projects", () => {
    const linked = {
      ...a,
      bridges: [{ concept: "energy", project: "chemistry", confirmedAt: AT }],
    };
    expect(recall([linked, b], {}, new Date(AT)).bridges[0]?.confirmed).toBe(true);
    expect(recallText(recall([], {}, new Date(AT)))).toBe("No projects yet.");
  });
});

describe("renderReadme", () => {
  it("renders concepts, nodes by kind and figures", () => {
    const md = renderReadme({
      ...a,
      figures: [{ figure: 1, title: "Pendulum", latest: 2, state: "exploring" }],
      coverage: [{ section: "Ch. 1", marks: ["introduced"] }],
    });
    expect(md).toContain("# Goal physics");
    expect(md).toContain("## Hypotheses");
    expect(md).toContain('"is conserved"');
    expect(md).toContain("Fig. 1 · v2 · Pendulum");
    expect(md).toContain("Ch. 1: introduced");
  });
});
