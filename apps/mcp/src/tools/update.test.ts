// aporia_update changes the figure on screen in place (decision 003: one live figure, updated in place and kept live by polling): the reveal waits for the prediction, set and focus
// advance the display revision, a patch saves a new version the open view follows, and figure_state reports it all.
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFsStore } from "../adapters/fs-store.js";
import { createPlaybooks } from "../guide/playbooks.js";
import { loadLibrary } from "../scenes/library.js";
import { ensureRenderers } from "../scenes/renderers.js";
import { type ToolDeps, type ToolResult, invoke } from "./context.js";
import { beginTool } from "./begin.js";
import { figureStateTool } from "./figure-state.js";
import { recordTool } from "./record.js";
import { showTool } from "./show.js";
import { updateTool } from "./update.js";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));

let home: string;
let deps: ToolDeps;

beforeAll(async () => {
  await ensureRenderers();
});

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), "aporia-update-"));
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

async function riemannProject(): Promise<string> {
  const begun = await invoke(beginTool(deps), { goal: "Understand Riemann sums" });
  const project = String(begun.structuredContent?.project);
  await invoke(showTool(deps), { project, scene: "riemann-left" });
  return project;
}

const predict = (project: string): Promise<ToolResult> =>
  invoke(recordTool(deps), {
    project,
    entries: [
      { kind: "prediction", text: "grows", quote: "it grows", provenance: "person", figure: 1 },
    ],
  });

const state = (project: string, extra: Record<string, unknown> = {}): Promise<ToolResult> =>
  invoke(figureStateTool(deps), { project, figure: 1, version: 1, ...extra });

describe("aporia_update", () => {
  it("refuses a call that asks for nothing, and a figure that was never shown", async () => {
    const project = await riemannProject();
    expect(textOf(await invoke(updateTool(deps), { project, figure: 1 }))).toContain(
      "at least one of",
    );
    const missing = await invoke(updateTool(deps), { project, figure: 9, focus: ["a"] });
    expect(textOf(missing)).toContain("show it first");
  });

  it("refuses the reveal until the prediction is recorded, then reveals in place", async () => {
    const project = await riemannProject();
    const early = await invoke(updateTool(deps), { project, figure: 1, reveal: true });
    expect(early.isError).toBe(true);
    expect(textOf(early)).toContain("Record the person's prediction first");
    expect((await state(project)).structuredContent).toMatchObject({ rev: 0, revealed: false });
    await predict(project);
    const shown = await invoke(updateTool(deps), { project, figure: 1, reveal: true });
    expect(shown.isError).toBeFalsy();
    expect(shown._meta).toBeUndefined();
    expect(textOf(shown)).toContain("Fig. 1 · v1 · ");
    expect(textOf(shown)).toContain("revealed on screen");
    expect(textOf(shown)).toContain("Readings:");
    expect((await state(project)).structuredContent).toMatchObject({
      rev: 1,
      revealed: true,
      state: "exploring",
    });
  });
});

describe("aporia_update steps and versions", () => {
  it("refuses a set of the question's param before the reveal, and keeps focus across steps", async () => {
    const project = await riemannProject();
    const refused = await invoke(updateTool(deps), { project, figure: 1, set: { n: 8 } });
    expect(textOf(refused)).toContain("give the answer away");
    await invoke(updateTool(deps), { project, figure: 1, focus: ["sum"] });
    await predict(project);
    await invoke(updateTool(deps), { project, figure: 1, reveal: true, set: { n: 8 } });
    const now = await state(project);
    expect(now.structuredContent).toMatchObject({ rev: 2, set: { n: 8 }, focus: ["sum"] });
    const cleared = await invoke(updateTool(deps), { project, figure: 1, focus: [] });
    expect(textOf(cleared)).toContain("focus cleared");
  });

  it("saves a patch as a new version that a following view swaps to, keeping the old one", async () => {
    const project = await riemannProject();
    await invoke(updateTool(deps), { project, figure: 1, focus: ["sum"] });
    const patched = await invoke(updateTool(deps), {
      project,
      figure: 1,
      patch: { question: null },
      title: "Without the question",
    });
    expect(textOf(patched)).toContain("v2 now on screen (v1 kept)");
    const followed = await state(project, { follow: true });
    expect(followed.structuredContent).toMatchObject({
      version: 2,
      rev: 2,
      title: "Without the question",
    });
    expect(followed.structuredContent).not.toHaveProperty("focus");
    const old = await state(project);
    expect(old.structuredContent).toMatchObject({ version: 1, newerVersion: 2 });
  });

  it("refuses an invalid patch naming aporia_update", async () => {
    const project = await riemannProject();
    const bad = await invoke(updateTool(deps), {
      project,
      figure: 1,
      patch: { primitives: [{ type: "nope" }] },
    });
    expect(bad.isError).toBe(true);
    expect(textOf(bad)).toContain("call aporia_update again");
  });
});

describe("the latest figure shown", () => {
  it("is what figure_state reads with latest, per project or overall, following updates", async () => {
    const { forgetShown, latestShown } = await import("./recent.js");
    forgetShown();
    expect(textOf(await invoke(figureStateTool(deps), { latest: true }))).toContain(
      "no figure has been shown",
    );
    const project = await riemannProject();
    expect(latestShown()).toEqual({ project, figure: 1 });
    await invoke(updateTool(deps), { project, figure: 1, patch: { question: null } });
    const latest = await invoke(figureStateTool(deps), { latest: true });
    expect(latest.structuredContent).toMatchObject({ project, figure: 1, version: 2 });
    expect(latestShown("other")).toBeUndefined();
    expect(textOf(await invoke(figureStateTool(deps), { project }))).toContain("latest true");
  });
});

describe("view_log", () => {
  it("writes the view's diagnostic as one cut line", async () => {
    const { viewLogTool } = await import("./view-log.js");
    const lines: string[] = [];
    const logged = {
      ...deps,
      log: { write: (l: string) => lines.push(l) },
      client: () => "codex/2",
    };
    await invoke(viewLogTool(logged), { event: "connected", detail: "host=codex" });
    expect(lines).toEqual(["2026-10-21T12:00:00.000Z codex/2 view connected host=codex"]);
  });
});

it("reopens with the person's last gesture rather than the agent's earlier set", async () => {
  const project = await riemannProject();
  await predict(project);
  await invoke(updateTool(deps), { project, figure: 1, reveal: true, set: { n: 8 } });
  const trail = [{ control: "n", value: 12, at: "2026-10-21T12:01:00Z" }];
  const saved = await state(project, { trail });
  expect(saved.structuredContent?.set).toEqual({ n: 12 });
  const reopened = await invoke(showTool({ ...deps, store: createFsStore(home) }), {
    project,
    figure: 1,
  });
  expect(reopened._meta?.set).toEqual({ n: 12 });
  const rev = saved.structuredContent?.rev;
  expect((await state(project, { trail })).structuredContent?.rev).toBe(rev);
});
