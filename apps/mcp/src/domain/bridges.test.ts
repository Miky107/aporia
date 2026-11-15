import { describe, expect, it } from "vitest";
import { confirmBridge } from "./bridges.js";
import { createProject } from "./project.js";

const AT = "2026-01-01T00:00:00.000Z";
const base = () =>
  createProject({ slug: "calc", goal: "Derivatives", mode: "learn", locale: "en" }, AT);

describe("confirmBridge", () => {
  it("adds a confirmed link once", () => {
    const bridge = { concept: "derivada", project: "physics", confirmedAt: AT };
    const once = confirmBridge(base(), bridge);
    expect(confirmBridge(once, bridge).bridges).toEqual([bridge]);
  });

  it("leaves the input project unchanged", () => {
    const project = base();
    confirmBridge(project, { concept: "x", project: "y", confirmedAt: AT });
    expect(project.bridges).toEqual([]);
  });
});
