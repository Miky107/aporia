// aporia_show with the smallest specs a model writes: no version, no model, no checks. They show on the first call, are
// stored normalized, and a broken one is refused with every problem, its path and the minimal shape, in one answer.
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFsStore } from "../adapters/fs-store.js";
import { createPlaybooks } from "../guide/playbooks.js";
import type { Clock } from "../ports/clock.js";
import { SPANISH_CATALOG } from "../scenes/catalog-es.js";
import { loadLibrary } from "../scenes/library.js";
import { ensureRenderers } from "../scenes/renderers.js";
import { beginTool } from "./begin.js";
import { type ToolDeps, type ToolResult, invoke } from "./context.js";
import { figureStateTool } from "./figure-state.js";
import { projectTool } from "./project.js";
import { updateTool } from "./update.js";
import { showTool } from "./show.js";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const clock: Clock = { now: () => new Date("2026-10-21T12:00:00.000Z") };

/** The spec that took a model three refused calls before normalization. */
const PIPELINE = {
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
  home = await mkdtemp(join(tmpdir(), "aporia-minimal-"));
  deps = {
    store: createFsStore(home),
    clock,
    home,
    playbooks: createPlaybooks(ROOT),
    library: loadLibrary(ROOT),
  };
});

afterEach(async () => {
  await rm(home, { recursive: true, force: true });
});

const textOf = (result: ToolResult): string => result.content.map((part) => part.text).join("\n");

async function startProject(locale = "en"): Promise<string> {
  const started = await invoke(beginTool(deps), { goal: "Explain a compiler pipeline", locale });
  return String(started.structuredContent?.project);
}

describe("aporia_show with a minimal spec", () => {
  it("shows a graph-nodes pipeline with no version and no model on the first call", async () => {
    const slug = await startProject();
    const shown = await invoke(showTool(deps), { project: slug, spec: PIPELINE });
    expect(shown.isError).toBeFalsy();
    expect(textOf(shown)).toContain("Fig. 1");
  });

  it("stores the spec normalized: version 2 and a neutral model with no checks", async () => {
    const slug = await startProject();
    await invoke(showTool(deps), { project: slug, spec: PIPELINE });
    const saved = await deps.store.transact(slug, (tx) => tx.loadFigure(1, 1));
    expect(saved?.spec).toMatchObject({
      version: "2",
      model: { kind: "custom", domain: [0, 1], checks: [] },
      primitives: PIPELINE.primitives,
    });
  });

  it("lists every problem with its path and the minimal shape, in one answer", async () => {
    const slug = await startProject();
    const broken = {
      primitives: [
        { type: "graph-nodes", id: "g", nodes: [{ id: "a" }], edges: [{ from: "a" }], colour: 1 },
        { type: "table", id: "t", rows: 3 },
      ],
      question: { text: "Which stage?" },
    };
    const refused = await invoke(showTool(deps), { project: slug, spec: broken });
    expect(refused.isError).toBe(true);
    const text = textOf(refused);
    expect(text).toContain("- question.expects:");
    expect(text).toContain("- primitives[0].edges[0].to:");
    expect(text).toContain("- primitives[1].rows:");
    expect(text).toContain("Minimal valid shape:");
    expect(text).toContain('- graph-nodes: {"edges"');
    expect(text).toContain("- table: {");
  });

  it("sends the shipped Spanish catalog to the view of a Spanish project", async () => {
    const slug = await startProject("es-MX");
    const shown = await invoke(showTool(deps), { project: slug, spec: PIPELINE });
    expect(shown._meta?.["localization"]).toEqual({
      locale: "es-MX",
      messages: { ...SPANISH_CATALOG },
    });
  });

  it("sends no catalog for a language the server does not ship", async () => {
    const slug = await startProject("ja");
    const shown = await invoke(showTool(deps), { project: slug, spec: PIPELINE });
    expect(shown._meta?.["localization"]).toEqual({ locale: "ja" });
  });
});

describe("continuation in another conversation", () => {
  it.each([
    ["es-CO", "en", { locale: "en" }],
    ["en", "es-MX", { locale: "es-MX", messages: { ...SPANISH_CATALOG } }],
  ])(
    "switches a saved figure from %s to %s without translating source labels",
    async (initial, locale, expected) => {
      const slug = await startProject(initial);
      await invoke(showTool(deps), { project: slug, spec: PIPELINE });
      const reopened = await invoke(beginTool(deps), { project: slug, locale });
      expect(reopened.structuredContent).toMatchObject({ project: slug, created: false, locale });
      const updated = await invoke(updateTool(deps), { project: slug, figure: 1, focus: ["a"] });
      expect(updated.isError).not.toBe(true);
      const view = await invoke(figureStateTool(deps), {
        project: slug,
        figure: 1,
        version: 1,
        follow: true,
      });
      expect(view.structuredContent?.localization).toEqual(expected);
      const source = await invoke(projectTool(deps), { project: slug, figure: 1 });
      expect(source.structuredContent?.version).toBe(1);
      expect(source.structuredContent?.spec).toMatchObject(PIPELINE);
    },
  );
  it("recovers the exact source from a reopened store, patches it and retains the earlier version", async () => {
    const slug = await startProject();
    await invoke(showTool(deps), { project: slug, spec: PIPELINE });
    const reopened = { ...deps, store: createFsStore(home) };
    const source = await invoke(projectTool(reopened), { project: slug, figure: 1 });
    expect(source.structuredContent?.spec).toMatchObject(PIPELINE);
    const spec = source.structuredContent?.spec as { primitives: Record<string, unknown>[] };
    const patch = {
      primitives: spec.primitives.map((p) => ({
        ...p,
        nodes: [
          { id: "a", label: "Source" },
          { id: "b", label: "Result" },
        ],
      })),
    };
    const changed = await invoke(updateTool(reopened), { project: slug, figure: 1, patch });
    expect(changed.isError).not.toBe(true);
    const latest = await invoke(projectTool(reopened), { project: slug, figure: 1 });
    expect(latest.structuredContent?.version).toBe(2);
    const original = await invoke(projectTool(reopened), { project: slug, figure: 1, version: 1 });
    expect(original.structuredContent?.spec).toMatchObject(PIPELINE);
    const shown = await invoke(showTool(reopened), { project: slug, figure: 1 });
    expect(shown.structuredContent?.version).toBe(2);
  });
});
