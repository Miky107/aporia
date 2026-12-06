// Decision 004: the newest card of a figure is live, earlier cards are history. Each aporia_show opens a card with its own
// id; a patch opens a new card; a superseded card reads its own version, records nothing, and recovery never leaves
// its figure.
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFsStore } from "../adapters/fs-store.js";
import { withLive } from "../domain/figures.js";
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
  home = await mkdtemp(join(tmpdir(), "aporia-cards-"));
  deps = {
    store: createFsStore(home),
    clock: { now: () => new Date("2026-12-05T12:00:00.000Z") },
    home,
    playbooks: createPlaybooks(ROOT),
    library: loadLibrary(ROOT),
  };
});
afterEach(async () => {
  await rm(home, { recursive: true, force: true });
});

const textOf = (result: ToolResult): string => result.content.map((part) => part.text).join("\n");
const cardOf = (result: ToolResult): unknown => result._meta?.["card"];

async function revealedProject(): Promise<{ project: string; first: ToolResult }> {
  const begun = await invoke(beginTool(deps), { goal: "Understand Riemann sums" });
  const project = String(begun.structuredContent?.project);
  const first = await invoke(showTool(deps), { project, scene: "riemann-left" });
  await invoke(recordTool(deps), {
    project,
    entries: [
      { kind: "prediction", text: "grows", quote: "it grows", provenance: "person", figure: 1 },
    ],
  });
  await invoke(updateTool(deps), { project, figure: 1, reveal: true, set: { n: 8 } });
  return { project, first };
}

const read = (args: Record<string, unknown>): Promise<ToolResult> =>
  invoke(figureStateTool(deps), args);

describe("one card per show", () => {
  it("gives every aporia_show its own card id and makes the newest one current", async () => {
    const { project, first } = await revealedProject();
    const again = await invoke(showTool(deps), { project, figure: 1 });
    expect(typeof cardOf(first)).toBe("string");
    expect(typeof cardOf(again)).toBe("string");
    expect(cardOf(again)).not.toBe(cardOf(first));
    const current = await read({ project, figure: 1, version: 1, follow: true });
    expect(current.structuredContent?.["card"]).toBe(cardOf(again));
  });

  it("opens a new card and version for a patch through aporia_show", async () => {
    const { project, first } = await revealedProject();
    const patched = await invoke(showTool(deps), {
      project,
      figure: 1,
      patch: { question: null },
      title: "Without the question",
    });
    expect(patched.isError).toBeFalsy();
    expect(patched._meta).toMatchObject({ version: 2, figure: 1 });
    expect(cardOf(patched)).not.toBe(cardOf(first));
  });

  it("refuses a patch through aporia_update and names aporia_show as the fix", async () => {
    const { project } = await revealedProject();
    const refused = await invoke(updateTool(deps), {
      project,
      figure: 1,
      patch: { question: null },
    });
    expect(refused.isError).toBe(true);
    expect(textOf(refused)).toContain("aporia_show");
    expect(textOf(refused)).toContain("patch");
    const unchanged = await read({ project, figure: 1, version: 1, follow: true });
    expect(unchanged.structuredContent).toMatchObject({ version: 1 });
  });

  it("keeps reveal, set and focus in place on the current card", async () => {
    const begun = await invoke(beginTool(deps), { goal: "Understand Riemann sums" });
    const project = String(begun.structuredContent?.project);
    const shown = await invoke(showTool(deps), { project, scene: "riemann-left" });
    await invoke(updateTool(deps), { project, figure: 1, focus: ["sum"] });
    const after = await read({ project, figure: 1, version: 1, card: String(cardOf(shown)) });
    expect(after.structuredContent).toMatchObject({ card: cardOf(shown), focus: ["sum"], rev: 2 });
  });
});

describe("a superseded card is history", () => {
  it("keeps reading its own version after a newer card is shown or patched", async () => {
    const { project, first } = await revealedProject();
    const old = String(cardOf(first));
    await invoke(showTool(deps), { project, figure: 1, patch: { question: null } });
    const stale = await read({ project, figure: 1, version: 1, card: old, follow: true });
    expect(stale.structuredContent).toMatchObject({ version: 1 });
    expect(stale.structuredContent?.["card"]).not.toBe(old);
    const quiet = await read({
      project,
      figure: 1,
      version: 1,
      card: old,
      known: { rev: 2, state: "exploring", locale: "en" },
    });
    expect(quiet.structuredContent).not.toHaveProperty("unchanged");
  });

  it("records a gesture from the current card only", async () => {
    const { project, first } = await revealedProject();
    const old = String(cardOf(first));
    const current = await invoke(showTool(deps), { project, figure: 1 });
    const trail = [{ control: "n", value: 12, at: "2026-12-05T12:01:00Z" }];
    const ignored = await read({ project, figure: 1, version: 1, card: old, trail });
    expect(ignored.structuredContent?.["set"]).toEqual({ n: 8 });
    const recorded = await read({
      project,
      figure: 1,
      version: 1,
      card: String(cardOf(current)),
      trail,
    });
    expect(recorded.structuredContent?.["set"]).toEqual({ n: 12 });
  });
});

describe("recovery stays in the figure", () => {
  it("never answers with another figure when no figure is named", async () => {
    const { project } = await revealedProject();
    await invoke(showTool(deps), { project, scene: "riemann-left" });
    const lost = await read({ project, latest: true });
    expect(lost.isError).toBe(true);
    expect(lost.structuredContent?.["figure"]).toBeUndefined();
    expect((await read({ latest: true })).isError).toBe(true);
  });
});

describe("a project saved before cards", () => {
  it("hears a card that has no id while live carries none, and treats it as history once a card exists", async () => {
    const { project } = await revealedProject();
    await deps.store.transact(project, async (tx) => {
      const found = await tx.load();
      if (found) await tx.save(withLive(found, 1, { rev: 4, set: { n: 8 } }));
    });
    const trail = [{ control: "n", value: 12, at: "2026-12-05T12:01:00Z" }];
    const heard = await read({ project, figure: 1, version: 1, trail });
    expect(heard.structuredContent?.["set"]).toEqual({ n: 12 });
    expect(heard.structuredContent).not.toHaveProperty("card");
    await invoke(showTool(deps), { project, figure: 1 });
    const later = [{ control: "n", value: 3, at: "2026-12-05T12:02:00Z" }];
    const ignored = await read({ project, figure: 1, version: 1, trail: later });
    expect(ignored.structuredContent?.["set"]).toEqual({ n: 12 });
  });
});
