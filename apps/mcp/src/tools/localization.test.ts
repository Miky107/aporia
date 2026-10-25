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
let home: string | undefined;
afterEach(async () => {
  if (home) await rm(home, { recursive: true, force: true });
});
it("persists UI translations, merges on reopen and clears them when the language changes", async () => {
  home = await mkdtemp(join(tmpdir(), "aporia-localization-"));
  const root = fileURLToPath(new URL("../..", import.meta.url));
  const deps: ToolDeps = {
    home,
    store: createFsStore(home),
    clock: { now: () => new Date("2026-10-24T00:00:00Z") },
    playbooks: createPlaybooks(root),
    library: loadLibrary(root),
  };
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
