// The chat-only prediction flow and the narrated state (decision 002: the view only draws and never speaks in the chat): a prediction needs its figure and the person's
// literal quote, a reveal needs the prediction, and `set` cannot move the question's param before the reveal.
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
import { projectTool } from "./project.js";
import { recordTool } from "./record.js";
import { showTool } from "./show.js";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));

let home: string;
let deps: ToolDeps;

beforeAll(async () => {
  await ensureRenderers();
});

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), "aporia-show-state-"));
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

/** A project with the Riemann figure open as Fig. 1; its question's probe varies `n`. */
async function riemannProject(): Promise<string> {
  const begun = await invoke(beginTool(deps), { goal: "Understand Riemann sums" });
  const project = String(begun.structuredContent?.project);
  await invoke(showTool(deps), { project, scene: "riemann-left" });
  return project;
}

const prediction = (extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  kind: "prediction",
  text: "The sum grows",
  quote: "it gets bigger",
  provenance: "person",
  figure: 1,
  ...extra,
});

describe("aporia_record predictions", () => {
  it("refuses a prediction without the person's literal quote or without its figure", async () => {
    const project = await riemannProject();
    const noQuote = await invoke(recordTool(deps), {
      project,
      entries: [prediction({ quote: undefined })],
    });
    expect(noQuote.isError).toBe(true);
    expect(textOf(noQuote)).toContain("needs quote");
    const noFigure = await invoke(recordTool(deps), {
      project,
      entries: [prediction({ figure: undefined })],
    });
    expect(textOf(noFigure)).toContain("needs figure");
  });

  it("carries the number the person gave to the revealed figure, for the view to draw", async () => {
    const project = await riemannProject();
    await invoke(recordTool(deps), { project, entries: [prediction({ quote: "3", value: 3 })] });
    const revealed = await invoke(showTool(deps), { project, figure: 1, reveal: true });
    expect(revealed._meta?.prediction).toMatchObject({
      label: "3",
      value: 3,
      provenance: "person",
    });
  });
});

describe("aporia_show set and focus", () => {
  it("refuses a set that moves the question's param before the reveal, and saves nothing", async () => {
    const project = await riemannProject();
    const refused = await invoke(showTool(deps), { project, figure: 1, set: { n: 8 } });
    expect(refused.isError).toBe(true);
    expect(textOf(refused)).toContain("give the answer away");
    const fresh = await invoke(showTool(deps), {
      project,
      scene: "riemann-left",
      set: { n: 8 },
    });
    expect(fresh.isError).toBe(true);
    expect((await deps.store.load(project))?.figures).toHaveLength(1);
  });

  it("shows the revealed figure in the narrated state and tells the model which", async () => {
    const project = await riemannProject();
    await invoke(recordTool(deps), { project, entries: [prediction()] });
    const step = await invoke(showTool(deps), {
      project,
      figure: 1,
      reveal: true,
      set: { n: 8 },
      focus: ["sum"],
    });
    expect(step.isError).toBeFalsy();
    expect(step._meta).toMatchObject({ set: { n: 8 }, focus: ["sum"], state: "exploring" });
    expect(textOf(step)).toContain("Shown with set n = 8; focus sum.");
    // The figure keeps its display state (decision 003: one live figure, updated in place and kept live by polling): showing it again shows what is on screen.
    const plain = await invoke(showTool(deps), { project, figure: 1 });
    expect(plain._meta).toMatchObject({ set: { n: 8 }, focus: ["sum"] });
  });

  it("refuses an unknown param with the param's name", async () => {
    const project = await riemannProject();
    const refused = await invoke(showTool(deps), { project, figure: 1, set: { speed: 2 } });
    expect(textOf(refused)).toContain('no param "speed"');
  });
});

describe("aporia_project", () => {
  it("returns text and retrieval metadata without opening a figure UI", async () => {
    const project = await riemannProject();
    const read = await invoke(projectTool(deps), { project });
    expect(read.isError).toBeFalsy();
    expect(read.structuredContent).toMatchObject({ view: "map", pagination: { nextBefore: null } });
    expect(read._meta?.["ui"]).toBeUndefined();
    expect(read._meta).toBeUndefined();
    expect(textOf(read)).toContain("Fig. 1");
  });
});
