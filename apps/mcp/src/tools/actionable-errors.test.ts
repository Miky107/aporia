// A refused aporia_show or aporia_update names what to change, so the model can retry without asking the person.
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFsStore } from "../adapters/fs-store.js";
import { createPlaybooks } from "../guide/playbooks.js";
import { loadLibrary } from "../scenes/library.js";
import { ensureRenderers } from "../scenes/renderers.js";
import { beginTool } from "./begin.js";
import { type ToolDeps, type ToolResult, invoke } from "./context.js";
import { showTool } from "./show.js";
import { updateTool } from "./update.js";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const NODES = {
  primitives: [
    {
      type: "graph-nodes",
      id: "g",
      layout: "layered",
      nodes: [
        { id: "a", label: "A" },
        { id: "b", label: "B" },
      ],
      edges: [{ from: "a", to: "b" }],
    },
  ],
};

let home: string;
let deps: ToolDeps;

beforeAll(async () => {
  await ensureRenderers();
});

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), "aporia-errors-"));
  deps = {
    store: createFsStore(home),
    clock: { now: () => new Date("2026-10-21T12:00:00.000Z") },
    home,
    playbooks: createPlaybooks(ROOT),
    library: loadLibrary(ROOT),
  };
});

afterEach(async () => {
  await rm(home, { recursive: true, force: true });
});

const textOf = (result: ToolResult): string => result.content.map((part) => part.text).join("\n");

async function shown(): Promise<string> {
  const begun = await invoke(beginTool(deps), { goal: "Understand a pipeline" });
  const project = String(begun.structuredContent?.project);
  await invoke(showTool(deps), { project, spec: NODES });
  return project;
}

describe("aporia_show refusals", () => {
  it("lists the catalog's types when a primitive type is unknown", async () => {
    const project = await shown();
    const refused = await invoke(showTool(deps), {
      project,
      spec: { primitives: [{ type: "blob", id: "x" }] },
    });
    expect(refused.isError).toBe(true);
    expect(textOf(refused)).toContain("'blob' is not in the catalog");
    expect(textOf(refused)).toMatch(/use one of: .*graph-nodes/);
  });

  it("says how many sources the call gave and which to keep", async () => {
    const project = await shown();
    const two = await invoke(showTool(deps), { project, spec: NODES, figure: 1 });
    expect(textOf(two)).toContain("you passed 2");
    const none = await invoke(showTool(deps), { project });
    expect(textOf(none)).toContain("you passed 0");
  });

  it("names the saved figure to pass when a patch or version has none", async () => {
    const project = await shown();
    const refused = await invoke(showTool(deps), { project, spec: NODES, version: 1 });
    expect(textOf(refused)).toContain("pass figure (the saved figure's number) and drop spec");
  });

  it("names the latest version when the version asked for does not exist", async () => {
    const project = await shown();
    const refused = await invoke(showTool(deps), { project, figure: 1, version: 7 });
    expect(textOf(refused)).toContain("has no version 7; the saved versions are 1 to 1");
  });
});

describe("aporia_update refusals", () => {
  it("names the params the figure declares when a set names an unknown one", async () => {
    const begun = await invoke(beginTool(deps), { goal: "Understand Riemann sums" });
    const project = String(begun.structuredContent?.project);
    await invoke(showTool(deps), { project, scene: "riemann-left" });
    const refused = await invoke(updateTool(deps), { project, figure: 1, set: { zzz: 1 } });
    expect(textOf(refused)).toMatch(/no param "zzz"; the params are: .*\bn\b/);
  });

  it("says which presentation states exist when one is unknown", async () => {
    const project = await shown();
    const refused = await invoke(updateTool(deps), { project, figure: 1, presentation: "intro" });
    expect(textOf(refused)).toContain('unknown presentation state "intro"');
    expect(textOf(refused)).toContain("this figure declares no presentation states");
  });

  it("names the other half of a transition", async () => {
    const project = await shown();
    const refused = await invoke(updateTool(deps), { project, figure: 1, transition: "animate" });
    expect(textOf(refused)).toContain("pass presentation");
    expect(textOf(refused)).toContain("or drop transition");
  });

  it("says how to get past a presentation change on a figure still waiting for its prediction", async () => {
    const begun = await invoke(beginTool(deps), { goal: "Understand Riemann sums" });
    const project = String(begun.structuredContent?.project);
    await invoke(showTool(deps), { project, scene: "riemann-left" });
    const refused = await invoke(updateTool(deps), { project, figure: 1, presentation: "intro" });
    expect(textOf(refused)).toContain("record the person's prediction with aporia_record");
  });
});
