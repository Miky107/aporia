import { describe, expect, it } from "vitest";
import { confirmBridge, markCoverage } from "./coverage.js";
import { addNode, GraphError, link, liveNodes, supersede } from "./nodes.js";
import { allocate, createProject, touch } from "./project.js";

const AT = "2026-01-01T00:00:00.000Z";
const base = createProject(
  { slug: "p", goal: "x".repeat(100), mode: "discover", locale: "en" },
  AT,
);

describe("project", () => {
  it("truncates long titles and allocates ids", () => {
    expect(base.title.length).toBe(80);
    expect(allocate(base, "c").id).toBe("c1");
    expect(touch(base, "later").updatedAt).toBe("later");
  });
});

describe("nodes", () => {
  const a = addNode(base, { kind: "hypothesis", text: "la luz limita", provenance: "person" }, AT);
  const b = addNode(
    a.project,
    { kind: "hypothesis", text: "el agua limita", provenance: "person" },
    AT,
  );

  it("supersedes without rewriting", () => {
    const p = supersede(b.project, a.node.id, b.node.id);
    expect(p.nodes[0]?.supersededBy).toBe(b.node.id);
    expect(p.nodes[0]?.text).toBe("la luz limita");
    expect(liveNodes(p).map((n) => n.id)).toEqual([b.node.id]);
  });

  it("links and rejects unknown ids", () => {
    expect(link(b.project, b.node.id, [a.node.id]).edges).toEqual([{ from: "n2", to: "n1" }]);
    expect(() => link(b.project, b.node.id, ["n99"])).toThrow(GraphError);
    expect(() => supersede(b.project, "n99", "n1")).toThrow(GraphError);
  });
});

describe("coverage and bridges", () => {
  it("adds marks once and keeps section order", () => {
    let p = markCoverage(base, "Ch. 1", "introduced");
    p = markCoverage(p, "Ch. 2", "introduced");
    p = markCoverage(p, "Ch. 1", "practiced");
    p = markCoverage(p, "Ch. 1", "practiced");
    expect(p.coverage).toEqual([
      { section: "Ch. 1", marks: ["introduced", "practiced"] },
      { section: "Ch. 2", marks: ["introduced"] },
    ]);
  });
  it("confirms bridges idempotently", () => {
    const bridge = { concept: "energy", project: "other", confirmedAt: AT };
    expect(confirmBridge(confirmBridge(base, bridge), bridge).bridges).toHaveLength(1);
  });
});
