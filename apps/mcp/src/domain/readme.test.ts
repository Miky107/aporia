import { describe, expect, it } from "vitest";
import { renderReadme } from "./readme.js";
import { createProject } from "./project.js";
import { addNode, supersede } from "./nodes.js";
import type { ProjectFile } from "./types.js";

const AT = "2026-01-01T00:00:00.000Z";

const populated = (): ProjectFile => {
  const base = createProject(
    { slug: "ohm", goal: "Ohm's law: resistance and current", mode: "learn", locale: "en" },
    AT,
  );
  const first = addNode(
    base,
    {
      kind: "prediction",
      text: "The current goes up",
      quote: "it goes up if I raise the voltage",
      provenance: "person",
    },
    AT,
  );
  const second = addNode(
    first.project,
    { kind: "prediction", text: "The current drops", provenance: "person" },
    AT,
  );
  const superseded = supersede(second.project, first.node.id, second.node.id);
  return {
    ...superseded,
    concepts: [
      {
        id: "c1",
        key: "ley-ohm",
        title: "Ohm's law",
        status: "practiced",
        assistance: "unknown",
        quote: "I = V / R",
        dueAt: "2026-01-04T00:00:00.000Z",
        evidence: [],
        misconceptions: [],
        reviewStep: 0,
      } as unknown as ProjectFile["concepts"][number],
    ],
    figures: [{ figure: 1, title: "Circuit", latest: 2 }] as unknown as ProjectFile["figures"],
    coverage: [{ section: "2.1 Circuits", marks: ["introduced"] }],
  };
};

describe("renderReadme", () => {
  it("names the project, its mode and goal, and says it is generated", () => {
    const text = renderReadme(
      createProject({ slug: "ohm", goal: "Ohm's law", mode: "discover", locale: "en" }, AT),
    );
    expect(text).toContain("# Ohm's law");
    expect(text).toContain("Mode: discover · Goal: Ohm's law");
    expect(text).toContain("Do not edit by hand");
  });

  it("writes concepts, live nodes with their quotes and provenance, figures and coverage", () => {
    const text = renderReadme(populated());
    expect(text).toContain('- **Ohm\'s law** · practiced — "I = V / R" · review 2026-01-04');
    expect(text).toContain("## Predictions");
    expect(text).toContain("- The current drops · _person_");
    expect(text).not.toContain("The current goes up");
    expect(text).toContain("## Figures");
    expect(text).toContain("## Coverage");
    expect(text).toContain("- 2.1 Circuits: introduced");
  });

  it("omits sections that have nothing in them", () => {
    const text = renderReadme(
      createProject({ slug: "empty", goal: "Empty", mode: "learn", locale: "en" }, AT),
    );
    expect(text).not.toContain("## Concepts");
    expect(text).not.toContain("## Coverage");
  });
});
