import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeAll, beforeEach, expect, test } from "vitest";
import { createFsStore } from "../adapters/fs-store.js";
import { createPlaybooks } from "../guide/playbooks.js";
import { loadLibrary } from "../scenes/library.js";
import { ensureRenderers } from "../scenes/renderers.js";
import type { ReadoutState } from "../shared/types.js";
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
    params: {
      phase: { init: 0, range: [0, 1], owner: "agent" },
      size: { init: 1, range: [1, 5] },
    },
  },
  primitives: [
    {
      id: "scene",
      type: "stage",
      composition: {
        nodes: [{ id: "point", kind: "circle", x: "size", label: "Position", drag: { x: "size" } }],
      },
    },
  ],
  presentation: { initial: "a", states: { a: {}, b: {} } },
};
beforeAll(ensureRenderers);
beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), "aporia-reader-view-"));
  deps = {
    home,
    store: createFsStore(home),
    clock: { now: () => new Date("2026-10-22T00:00:00Z") },
    library: loadLibrary(root),
    playbooks: createPlaybooks(root),
  };
  const begun = await invoke(beginTool(deps), {
    goal: "Explore a geometric relation",
    locale: "en",
  });
  project = String(begun.structuredContent?.project);
  expect((await invoke(showTool(deps), { project, spec })).isError).not.toBe(true);
});
afterEach(async () => {
  await rm(home, { recursive: true, force: true });
});
const state = () => invoke(figureStateTool(deps), { project, figure: 1, version: 1, follow: true });
/** The card of the view on screen: only the live card's gestures are heard. */
let card = "";
const liveCard = async (): Promise<string> => String((await state()).structuredContent?.["card"]);
async function observation(size = 3): Promise<ReadoutState> {
  const current = (await state()).structuredContent;
  return {
    params: { size },
    presentation: String(current?.presentation),
    presentationRevision: Number(current?.presentationRevision ?? 0),
  };
}
function save(version: number, observed: ReadoutState, names = ["size"]) {
  return invoke(figureStateTool(deps), {
    project,
    figure: 1,
    version,
    card,
    view: { parameters: names },
    readoutState: observed,
    readouts: [],
    trail: [
      { control: "size", value: observed.params["size"], at: String(observed.params["size"]) },
    ],
  });
}
test("roundtrips valid reader ownership through reconnect, compatible patches and progression", async () => {
  card = await liveCard();
  const saved = await save(1, await observation(), ["size", "phase", "missing", "size"]);
  expect(saved.structuredContent?.view).toEqual({ parameters: ["size"] });
  const reopened = await invoke(projectTool({ ...deps, store: createFsStore(home) }), {
    project,
    figure: 1,
  });
  expect(reopened.structuredContent?.live).toMatchObject({ view: { parameters: ["size"] } });
  await invoke(showTool(deps), { project, figure: 1, patch: { primitives: spec.primitives } });
  expect((await state()).structuredContent?.view).toEqual({ parameters: ["size"] });
  await invoke(updateTool(deps), { project, figure: 1, presentation: "b" });
  expect((await state()).structuredContent?.view).toEqual({ parameters: [] });
});
test("rejects queued saves from an old presentation even after returning to its identifier", async () => {
  card = await liveCard();
  const old = await observation();
  await save(1, old);
  await invoke(updateTool(deps), { project, figure: 1, presentation: "b" });
  expect((await save(1, old)).structuredContent?.view).toEqual({ parameters: [] });
  await invoke(updateTool(deps), { project, figure: 1, presentation: "a" });
  expect((await save(1, old)).structuredContent?.view).toEqual({ parameters: [] });
  const fresh = await observation(4);
  expect((await save(1, fresh)).structuredContent?.view).toEqual({ parameters: ["size"] });
  const second = await save(1, { ...fresh, params: { size: 5 } });
  expect(second.structuredContent?.set).toMatchObject({ size: 5 });
  expect(second.structuredContent?.presentationRevision).toBe(fresh.presentationRevision);
});
test("preserves optional reader ownership when an older widget only updates selection", async () => {
  card = await liveCard();
  await save(1, await observation());
  const legacy = await invoke(figureStateTool(deps), {
    project,
    figure: 1,
    version: 1,
    card,
    view: { selection: ["scene.point"] },
  });
  expect(legacy.structuredContent?.view).toEqual({
    selection: ["scene.point"],
    parameters: ["size"],
  });
});
