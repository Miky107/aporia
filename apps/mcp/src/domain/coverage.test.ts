import { describe, expect, it } from "vitest";
import { confirmBridge, markCoverage } from "./coverage.js";
import { createProject } from "./project.js";

const AT = "2026-01-01T00:00:00.000Z";
const base = () =>
  createProject({ slug: "course", goal: "Calculus course", mode: "learn", locale: "en" }, AT);

describe("markCoverage", () => {
  it("creates a section in the order it is first marked", () => {
    const project = markCoverage(
      markCoverage(base(), "1.1 Limits", "introduced"),
      "1.2 Derivatives",
      "introduced",
    );
    expect(project.coverage.map((s) => s.section)).toEqual(["1.1 Limits", "1.2 Derivatives"]);
  });

  it("adds a new mark to an existing section once, and trims the section name", () => {
    let project = markCoverage(base(), " 1.1 Limits ", "introduced");
    project = markCoverage(project, "1.1 Limits", "practiced");
    project = markCoverage(project, "1.1 Limits", "practiced");
    expect(project.coverage).toEqual([
      { section: "1.1 Limits", marks: ["introduced", "practiced"] },
    ]);
  });

  it("leaves the input project unchanged", () => {
    const project = base();
    markCoverage(project, "1.1", "demonstrated");
    expect(project.coverage).toEqual([]);
  });
});

describe("confirmBridge", () => {
  it("adds a confirmed link once", () => {
    const bridge = { concept: "derivada", project: "physics", confirmedAt: AT };
    const once = confirmBridge(base(), bridge);
    expect(confirmBridge(once, bridge).bridges).toEqual([bridge]);
  });
});
