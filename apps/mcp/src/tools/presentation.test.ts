import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeAll, beforeEach, expect, test } from "vitest";
import { createFsStore } from "../adapters/fs-store.js";
import { createPlaybooks } from "../guide/playbooks.js";
import { loadLibrary } from "../scenes/library.js";
import { ensureRenderers } from "../scenes/renderers.js";
import { beginTool } from "./begin.js";
import { invoke, type ToolDeps } from "./context.js";
import { showTool } from "./show.js";
import { updateTool } from "./update.js";
import { figureStateTool } from "./figure-state.js";
import { projectTool } from "./project.js";
const root = fileURLToPath(new URL("../..", import.meta.url));
let home: string, deps: ToolDeps, project: string;
const spec = {
  model: {
    kind: "custom",
    checks: [],
    params: { stage: { init: 0, range: [0, 1], owner: "agent" }, size: { init: 1, range: [1, 5] } },
  },
  primitives: [
    {
      type: "sandbox",
      id: "scene",
      aspect: 1.5,
      libs: [],
      code: "export default function setup(ctx) { ctx.root.textContent = String(ctx.params.size); }",
      readouts: [],
      fallback: "Geometry",
    },
  ],
  presentation: {
    initial: "whole",
    states: { whole: { params: { stage: 0 } }, detail: { params: { stage: 1 }, focus: ["scene"] } },
  },
};
beforeAll(ensureRenderers);
beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), "aporia-presentation-"));
  deps = {
    home,
    store: createFsStore(home),
    clock: { now: () => new Date("2026-10-22T00:00:00Z") },
    library: loadLibrary(root),
    playbooks: createPlaybooks(root),
  };
  const started = await invoke(beginTool(deps), { goal: "Explore geometry", locale: "es" });
  project = String(started.structuredContent?.project);
});
afterEach(async () => {
  await rm(home, { recursive: true, force: true });
});
const state = () => invoke(figureStateTool(deps), { project, figure: 1, version: 1, follow: true });
test("starts a presentation, changes it and restores it through the real saved figure", async () => {
  const shown = await invoke(showTool(deps), { project, spec });
  expect(shown.isError).not.toBe(true);
  expect(shown._meta?.presentation).toBe("whole");
  const updated = await invoke(updateTool(deps), { project, figure: 1, presentation: "detail" });
  expect(updated.isError).not.toBe(true);
  expect((await state()).structuredContent).toMatchObject({
    presentation: "detail",
    set: { stage: 1 },
  });
  const reopened = await invoke(projectTool({ ...deps, store: createFsStore(home) }), {
    project,
    figure: 1,
  });
  expect(reopened.structuredContent?.live).toMatchObject({ presentation: "detail" });
  const refused = await invoke(updateTool(deps), { project, figure: 1, presentation: "missing" });
  expect(refused.isError).toBe(true);
  expect((await state()).structuredContent?.presentation).toBe("detail");
});
test("carries compatible values and view state through patches, then clears them for a new question", async () => {
  await invoke(showTool(deps), { project, spec });
  await invoke(updateTool(deps), { project, figure: 1, presentation: "detail", set: { size: 4 } });
  await invoke(figureStateTool(deps), {
    project,
    figure: 1,
    version: 1,
    view: { selection: ["scene"], cameras: { scene: { position: [1, 2, 3], target: [0, 0, 0] } } },
    trail: [{ control: "size", value: 4, at: "now" }],
  });
  await invoke(updateTool(deps), {
    project,
    figure: 1,
    patch: { primitives: spec.primitives },
    title: "Updated",
  });
  const carried = await state();
  expect(carried.structuredContent).toMatchObject({
    presentation: "detail",
    set: { size: 4 },
    view: { selection: ["scene"] },
  });
  await invoke(updateTool(deps), {
    project,
    figure: 1,
    patch: { question: { text: "What changes?", expects: { kind: "choice_free" } } },
  });
  const clean = await state();
  expect(clean.structuredContent?.presentation).toBe("whole");
  expect(clean.structuredContent?.view).toBeUndefined();
  expect(clean.structuredContent?.trail).toEqual([]);
  expect(
    (await invoke(updateTool(deps), { project, figure: 1, presentation: "detail" })).isError,
  ).toBe(true);
});

test("saving the same view twice does not advance its display revision", async () => {
  await invoke(showTool(deps), { project, spec });
  const input = { project, figure: 1, version: 1, view: { selection: ["scene.entry-1"] } };
  const first = await invoke(figureStateTool(deps), input),
    second = await invoke(figureStateTool(deps), input);
  expect(second.structuredContent?.rev).toBe(first.structuredContent?.rev);
  expect(second.structuredContent?.view).toEqual(input.view);
});

test("reopens the final state of an older version without replaying transitions", async () => {
  await invoke(showTool(deps), { project, spec });
  await invoke(updateTool(deps), { project, figure: 1, presentation: "detail", set: { size: 3 } });
  await invoke(updateTool(deps), { project, figure: 1, patch: { primitives: spec.primitives } });
  await invoke(updateTool(deps), { project, figure: 1, presentation: "whole" });
  const historical = await invoke(figureStateTool(deps), { project, figure: 1, version: 1 });
  expect(historical.structuredContent).toMatchObject({
    presentation: "detail",
    set: { stage: 1, size: 3 },
  });
  const latest = await state();
  expect(latest.structuredContent?.presentation).toBe("whole");
  const source = await invoke(projectTool(deps), { project, figure: 1, version: 1 });
  expect(source.structuredContent?.live).toMatchObject({ presentation: "detail" });
});

test("drops opaque sandbox parts when the program defining them changes", async () => {
  await invoke(showTool(deps), { project, spec });
  await invoke(figureStateTool(deps), {
    project,
    figure: 1,
    version: 1,
    view: { selection: ["scene.entry-1"] },
  });
  await invoke(updateTool(deps), {
    project,
    figure: 1,
    patch: { primitives: [{ ...spec.primitives[0], code: "export default function setup() {}" }] },
  });
  expect((await state()).structuredContent?.view).toMatchObject({ selection: [] });
});
