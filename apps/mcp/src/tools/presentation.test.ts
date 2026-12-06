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
/** The card a view of the figure on screen sends with what the person did: only the live card is heard. */
const liveCard = async (): Promise<string> => String((await state()).structuredContent?.["card"]);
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
    card: await liveCard(),
    view: { selection: ["scene"], cameras: { scene: { position: [1, 2, 3], target: [0, 0, 0] } } },
    trail: [{ control: "size", value: 4, at: "now" }],
  });
  await invoke(showTool(deps), {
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
  await invoke(showTool(deps), {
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
  const input = {
    project,
    figure: 1,
    version: 1,
    card: await liveCard(),
    view: { selection: ["scene.entry-1"] },
  };
  const first = await invoke(figureStateTool(deps), input),
    second = await invoke(figureStateTool(deps), input);
  expect(second.structuredContent?.rev).toBe(first.structuredContent?.rev);
  expect(second.structuredContent?.view).toEqual(input.view);
});

test("reopens the final state of an older version without replaying transitions", async () => {
  await invoke(showTool(deps), { project, spec });
  await invoke(updateTool(deps), { project, figure: 1, presentation: "detail", set: { size: 3 } });
  await invoke(showTool(deps), { project, figure: 1, patch: { primitives: spec.primitives } });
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
    card: await liveCard(),
    view: { selection: ["scene.entry-1"] },
  });
  await invoke(showTool(deps), {
    project,
    figure: 1,
    patch: { primitives: [{ ...spec.primitives[0], code: "export default function setup() {}" }] },
  });
  expect((await state()).structuredContent?.view).toMatchObject({ selection: [] });
});

test("recovers computed readouts only while their rendered inputs are still current", async () => {
  await invoke(showTool(deps), { project, spec });
  const readouts = [{ key: "result", label: "Result", value: 4, provenance: "computed" }];
  await invoke(figureStateTool(deps), {
    project,
    figure: 1,
    version: 1,
    card: await liveCard(),
    readouts,
    readoutState: { params: { stage: 0, size: 1 }, presentation: "whole" },
  });
  expect(
    (await invoke(projectTool(deps), { project, figure: 1 })).structuredContent?.readouts,
  ).toEqual(readouts);
  await invoke(updateTool(deps), { project, figure: 1, set: { size: 3 } });
  const stale = await invoke(projectTool(deps), { project, figure: 1 });
  expect(stale.structuredContent?.readouts).toEqual([]);
  await invoke(figureStateTool(deps), {
    project,
    figure: 1,
    version: 1,
    card: await liveCard(),
    readouts,
    readoutState: { params: { stage: 0, size: 1 }, presentation: "whole" },
  });
  expect(
    (await invoke(projectTool(deps), { project, figure: 1 })).structuredContent?.readouts,
  ).toEqual([]);
  await invoke(figureStateTool(deps), {
    project,
    figure: 1,
    version: 1,
    card: await liveCard(),
    readouts,
    readoutState: { params: { stage: 0, size: 3 }, presentation: "whole" },
  });
  expect(
    (await invoke(projectTool(deps), { project, figure: 1 })).structuredContent?.readouts,
  ).toEqual(readouts);
});

test("computes native readouts at the narrated parameters instead of their defaults", async () => {
  const native = {
    model: {
      kind: "custom",
      params: { x: { init: 1, range: [1, 5] } },
      derived: { square: "$x * $x" },
    },
    primitives: [
      { id: "result", type: "label-readout", label: "Area", value: "$x * $x", chip: true },
    ],
  };
  const shown = await invoke(showTool(deps), { project, spec: native, set: { x: 3 } });
  expect(shown.isError).not.toBe(true);
  expect(shown.structuredContent?.readouts).toMatchObject([{ key: "result", value: "9" }]);
  await invoke(updateTool(deps), { project, figure: 1, set: { x: 4 } });
  const view = await state();
  expect(view.content[0]?.text).toContain("16");
});

test("quiet polls do not read or render the figure source", async () => {
  const shown = await invoke(showTool(deps), { project, spec });
  let sourceReads = 0;
  const inner = deps.store;
  deps = {
    ...deps,
    store: {
      ...inner,
      transact: (slug, work) =>
        inner.transact(slug, (tx) =>
          work({
            ...tx,
            loadFigure: async (figure, version) => {
              sourceReads += 1;
              return tx.loadFigure(figure, version);
            },
          }),
        ),
    },
  };
  const known = { rev: Number(shown._meta?.rev), state: "exploring", locale: "es" };
  const quiet = await invoke(figureStateTool(deps), {
    project,
    figure: 1,
    version: 1,
    card: String(shown._meta?.["card"]),
    follow: true,
    known,
  });
  expect(quiet.structuredContent?.unchanged).toBe(true);
  expect(sourceReads).toBe(0);
  const changedLocale = await invoke(figureStateTool(deps), {
    project,
    figure: 1,
    version: 1,
    card: String(shown._meta?.["card"]),
    follow: true,
    known: { ...known, locale: "fr" },
  });
  expect(changedLocale.structuredContent?.unchanged).toBeUndefined();
  expect(sourceReads).toBe(1);
});

test("one gesture snapshot writes the figure and project once and duplicates write nothing", async () => {
  await invoke(showTool(deps), { project, spec });
  let figures = 0,
    projects = 0;
  const inner = deps.store;
  deps = {
    ...deps,
    store: {
      ...inner,
      transact: (slug, work) =>
        inner.transact(slug, (tx) =>
          work({
            ...tx,
            saveFigure: async (v) => {
              figures += 1;
              await tx.saveFigure(v);
            },
            save: async (p) => {
              projects += 1;
              await tx.save(p);
            },
          }),
        ),
    },
  };
  const input = {
    project,
    figure: 1,
    version: 1,
    card: await liveCard(),
    trail: [{ control: "size", value: 4, at: "now" }],
    readouts: [{ key: "result", label: "Result", value: 16, provenance: "computed" }],
    readoutState: { params: { stage: 0, size: 4 }, presentation: "whole" },
    view: { selection: ["scene"], cameras: { scene: { position: [1, 2, 3], target: [0, 0, 0] } } },
  };
  await invoke(figureStateTool(deps), input);
  expect([figures, projects]).toEqual([1, 1]);
  await invoke(figureStateTool(deps), input);
  expect([figures, projects]).toEqual([1, 1]);
});

test("presentation updates cut by default and animate only when the author requests it", async () => {
  await invoke(showTool(deps), { project, spec });
  await invoke(updateTool(deps), { project, figure: 1, presentation: "detail" });
  expect((await state()).structuredContent?.transition).toBe("cut");
  await invoke(updateTool(deps), {
    project,
    figure: 1,
    presentation: "whole",
    transition: "animate",
  });
  expect((await state()).structuredContent?.transition).toBe("animate");
  const invalid = await invoke(updateTool(deps), {
    project,
    figure: 1,
    set: { size: 2 },
    transition: "animate",
  });
  expect(invalid.isError).toBe(true);
});
test("persists native object presentation and refuses invalid choreography before publishing", async () => {
  const scene = nativeStageDraft();
  expect((await invoke(showTool(deps), { project, spec: scene })).isError).not.toBe(true);
  expect(
    (
      await invoke(updateTool(deps), {
        project,
        figure: 1,
        presentation: "b",
        transition: "animate",
      })
    ).isError,
  ).not.toBe(true);
  expect((await state()).structuredContent).toMatchObject({
    presentation: "b",
    transition: "animate",
  });
  const reopened = await invoke(projectTool({ ...deps, store: createFsStore(home) }), {
    project,
    figure: 1,
  });
  expect(reopened.structuredContent?.live).toMatchObject({ presentation: "b" });
  const bad = await invoke(updateTool(deps), {
    project,
    figure: 1,
    patch: {
      presentation: {
        transitions: [
          {
            from: "a",
            to: "b",
            clips: {
              kind: "tween",
              target: "scene.missing",
              property: "x",
              from: 0,
              to: 1,
              duration: 100,
            },
          },
        ],
      },
    },
  });
  expect(bad.isError).toBe(true);
  expect((await state()).structuredContent?.version).toBe(1);
});
test("rejects a broken packaged formula with repair text before saving a figure", async () => {
  const result = await invoke(showTool(deps), {
    project,
    spec: {
      primitives: [
        {
          type: "stage",
          id: "scene",
          composition: { nodes: [{ id: "formula", kind: "math", tex: "\\frac{" }] },
        },
      ],
    },
  });
  expect(result.isError).toBe(true);
  const first = result.content[0];
  if (first?.type !== "text") throw new Error("missing refusal");
  expect(first.text).toContain("stage preparation failed");
  expect((await deps.store.load(project))?.figures).toHaveLength(0);
});

function nativeStageDraft() {
  return {
    primitives: [
      {
        type: "stage",
        id: "scene",
        composition: { nodes: [{ id: "point", kind: "circle", x: 0, y: 50 }] },
      },
    ],
    presentation: {
      initial: "a",
      states: {
        a: { objects: { "scene.point": { x: 0 } } },
        b: { objects: { "scene.point": { x: 100 } } },
      },
      transitions: [
        {
          from: "a",
          to: "b",
          clips: { kind: "tween", target: "scene.point", property: "x", to: 100, duration: 500 },
        },
      ],
    },
  };
}

test("rejects transitions that do not reach their declared destination", async () => {
  const scene = nativeStageDraft();
  const transition = scene.presentation.transitions[0];
  if (!transition) throw new Error("missing transition fixture");
  transition.clips.to = 50;
  const result = await invoke(showTool(deps), { project, spec: scene });
  expect(result.isError).toBe(true);
  expect(JSON.stringify(result.content)).toContain("does not reach");
  expect((await deps.store.load(project))?.figures).toHaveLength(0);
});
test("keeps mathematical part references on copied objects", async () => {
  const scene = {
    primitives: [
      {
        type: "stage",
        id: "s",
        composition: {
          nodes: [
            { id: "a", kind: "math", tex: "{{term}}", parts: { term: "x" } },
            { id: "b", copyOf: "a", x: 100 },
          ],
        },
      },
    ],
    presentation: { initial: "a", states: { a: { objects: { "s.b.term": { x: 10 } } } } },
  };
  expect((await invoke(showTool(deps), { project, spec: scene })).isError).not.toBe(true);
});

test("round-trips complete camera poses through storage and compatible updates", async () => {
  await invoke(showTool(deps), { project, spec });
  const pose = { position: [0, 0, 7], target: [0, 0, 0], quaternion: [0, 0, 1, 0], distance: 7 };
  const saved = await invoke(figureStateTool(deps), {
    project,
    figure: 1,
    version: 1,
    card: await liveCard(),
    view: { cameras: { scene: pose } },
  });
  expect(saved.isError).not.toBe(true);
  const reopened = await invoke(figureStateTool({ ...deps, store: createFsStore(home) }), {
    project,
    figure: 1,
    version: 1,
  });
  expect(reopened.structuredContent?.view).toEqual({ cameras: { scene: pose } });
  await invoke(showTool(deps), { project, figure: 1, patch: { primitives: spec.primitives } });
  const updated = await invoke(figureStateTool(deps), { project, figure: 1, version: 2 });
  expect(updated.structuredContent?.view).toEqual({ cameras: { scene: pose } });
  expect(() =>
    invoke(figureStateTool(deps), {
      project,
      figure: 1,
      version: 2,
      view: { cameras: { scene: { ...pose, quaternion: [0, 0, 0, 0] } } },
    }),
  ).toThrow("zero quaternion");
  const retained = await invoke(figureStateTool(deps), { project, figure: 1, version: 2 });
  expect(retained.structuredContent?.view).toEqual({ cameras: { scene: pose } });
});
