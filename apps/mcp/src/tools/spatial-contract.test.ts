import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { createFsStore } from "../adapters/fs-store.js";
import { createPlaybooks } from "../guide/playbooks.js";
import { loadLibrary } from "../scenes/library.js";
import { beginTool } from "./begin.js";
import { invoke, type ToolDeps } from "./context.js";
import { showTool } from "./show.js";
import { updateTool } from "./update.js";
import { figureStateTool } from "./figure-state.js";
const spec = {
  primitives: [
    {
      id: "s",
      type: "stage",
      composition: {
        nodes: [
          { id: "world", kind: "space3d", scene: { objects: [{ id: "part", shape: "box" }] } },
        ],
      },
    },
  ],
  presentation: { initial: "a", states: { a: {} } },
};
it("refuses ignored native tracks before saving a version, then accepts a corrected world transform", async () => {
  const root = fileURLToPath(new URL("../..", import.meta.url)),
    home = await mkdtemp(join(tmpdir(), "aporia-spatial-contract-")),
    deps: ToolDeps = {
      home,
      store: createFsStore(home),
      clock: { now: () => new Date("2026-10-25T00:00:00Z") },
      playbooks: createPlaybooks(root),
      library: loadLibrary(root),
    };
  try {
    const begun = await invoke(beginTool(deps), {
        goal: "Inspect a spatial transform",
        locale: "en",
      }),
      project = String(begun.structuredContent?.project);
    const shown = await invoke(showTool(deps), { project, spec });
    expect(shown.isError).not.toBe(true);
    const bad = await invoke(showTool(deps), {
      project,
      figure: 1,
      patch: { presentation: { states: { b: { objects: { "s.world.part": { x: 5 } } } } } },
    });
    expect(bad.isError).toBe(true);
    expect(JSON.stringify(bad.content)).toContain("use position");
    expect(await deps.store.loadFigure(project, 1, 2)).toBeUndefined();
    const state = await invoke(figureStateTool(deps), { project, figure: 1, version: 1 });
    expect(state.structuredContent).toMatchObject({ version: 1, presentation: "a" });
    const patched = await invoke(showTool(deps), {
      project,
      figure: 1,
      patch: {
        presentation: { states: { b: { objects: { "s.world.part": { position: [5, 0, 0] } } } } },
      },
    });
    expect(patched.isError).not.toBe(true);
    const corrected = await invoke(updateTool(deps), { project, figure: 1, presentation: "b" });
    expect(corrected.isError).not.toBe(true);
    expect(corrected.structuredContent).toMatchObject({ version: 2, presentation: "b" });
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});
