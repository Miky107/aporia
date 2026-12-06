import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { afterEach, expect, it } from "vitest";
import { createFsStore } from "../adapters/fs-store.js";
import { createPlaybooks } from "../guide/playbooks.js";
import { loadLibrary } from "../scenes/library.js";
import { localize } from "../domain/localization.js";
import { invoke, localizationOf, type ToolDeps } from "./context.js";
import { beginTool } from "./begin.js";
import { showTool } from "./show.js";
import { figureStateTool } from "./figure-state.js";
let home: string | undefined;
afterEach(async () => {
  if (home) await rm(home, { recursive: true, force: true });
});
async function setup(): Promise<ToolDeps> {
  home = await mkdtemp(join(tmpdir(), "aporia-localization-"));
  const root = fileURLToPath(new URL("../..", import.meta.url));
  return {
    home,
    store: createFsStore(home),
    clock: { now: () => new Date("2026-10-24T00:00:00Z") },
    playbooks: createPlaybooks(root),
    library: loadLibrary(root),
  };
}
async function firstFigure(deps: ToolDeps, slug: string) {
  const entry = (await deps.store.load(slug))?.figures[0];
  if (!entry) throw new Error("missing test figure");
  return entry;
}
it("persists UI translations, merges on reopen and clears them when the language changes", async () => {
  const deps = await setup();
  const begun = await invoke(beginTool(deps), {
    goal: "Understand geometry",
    locale: "es-CO",
    messages: { "widget.resetView": "Restablecer vista" },
  });
  const project = String(begun.structuredContent?.project);
  await invoke(beginTool(deps), { project, messages: { "widget.controls": "Controles" } });
  await invoke(beginTool(deps), { project });
  const saved = await deps.store.load(project);
  if (!saved) throw new Error("missing test project");
  expect(localizationOf(saved)).toEqual({
    locale: "es-CO",
    messages: {
      "widget.resetView": "Restablecer vista",
      "widget.controls": "Controles",
    },
  });
  await invoke(beginTool(deps), { project, locale: "fr" });
  expect((await deps.store.load(project))?.localization).toEqual({ locale: "fr" });
  expect(() =>
    localize(
      {
        locale: "en",
        messages: Object.fromEntries(
          Array.from({ length: 200 }, (_, i) => [`key${String(i)}`, "text"]),
        ),
      },
      { messages: { extra: "text" } },
    ),
  ).toThrow("200 entries");
});

it("refreshes open figures for changed messages without inventing figure versions", async () => {
  const deps = await setup();
  const begun = await invoke(beginTool(deps), {
    goal: "Understand geometry",
    locale: "es",
    messages: { "widget.controls": "Controles" },
  });
  const project = String(begun.structuredContent?.project);
  const shown = await invoke(showTool(deps), { project, scene: "riemann-left" });
  const before = await firstFigure(deps, project),
    known = { rev: Number(shown._meta?.rev), state: "question", locale: "es" };
  const request = {
    project,
    figure: 1,
    version: 1,
    follow: true,
    card: String(shown._meta?.["card"]),
    known,
  };
  expect((await invoke(figureStateTool(deps), request)).structuredContent?.unchanged).toBe(true);
  await invoke(beginTool(deps), {
    project,
    messages: { "widget.controls": "Controles de la figura" },
  });
  const updated = await invoke(figureStateTool(deps), request),
    after = await firstFigure(deps, project);
  expect(updated.structuredContent?.unchanged).toBeUndefined();
  expect(updated.structuredContent?.localization).toMatchObject({
    messages: { "widget.controls": "Controles de la figura" },
  });
  expect(after.latest).toBe(before.latest);
  expect(after.live).toMatchObject({ rev: known.rev + 1 });
  await invoke(beginTool(deps), {
    project,
    messages: { "widget.controls": "Controles de la figura" },
  });
  expect((await firstFigure(deps, project)).live).toEqual(after.live);
});
