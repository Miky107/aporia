// Automatic mode selection end to end: begin infers the mode, record kind mode switches it with a short delta, and
// aporia_project tells progress per mode and the timeline.
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { LEARNING_HANDOFF } from "../guide/continuity.js";
import { createFsStore } from "../adapters/fs-store.js";
import { createPlaybooks } from "../guide/playbooks.js";
import type { Clock } from "../ports/clock.js";
import { beginTool } from "./begin.js";
import { type ToolDeps, type ToolResult, invoke } from "./context.js";
import { projectTool } from "./project.js";
import { recordTool } from "./record.js";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const clock: Clock = { now: () => new Date("2026-10-21T12:00:00.000Z") };

let home: string;
let deps: ToolDeps;

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), "aporia-modes-"));
  deps = {
    store: createFsStore(home),
    clock,
    home,
    playbooks: createPlaybooks(ROOT),
    library: new Map(),
  };
});

afterEach(async () => {
  await rm(home, { recursive: true, force: true });
});

const textOf = (result: ToolResult): string => result.content.map((part) => part.text).join("\n");

const begin = (args: Record<string, unknown>): Promise<ToolResult> => invoke(beginTool(deps), args);

const record = (project: string, entries: Record<string, unknown>[]): Promise<ToolResult> =>
  invoke(recordTool(deps), { project, entries });

const modeEntry = (mode: string, reason: string, quote: string): Record<string, unknown> => ({
  kind: "mode",
  mode,
  text: reason,
  quote,
  provenance: "person",
});

it("reopens with working context without flooding or deleting the recoverable history", async () => {
  const slug = String(
    (await begin({ goal: "Understand a system end to end" })).structuredContent?.project,
  );
  await record(
    slug,
    Array.from({ length: 40 }, (_, i) => ({
      kind: "source",
      provenance: "source",
      text: `Source ${String(i)}: ${"Detailed background. ".repeat(30)}`,
    })),
  );
  await invoke(recordTool(deps), {
    project: slug,
    continuation: {
      focus: "Follow the current state change",
      outcome: "Explain the whole mechanism",
      gap: "The update rule is still unclear",
      returnTo: "Evaluate the method after the trace",
    },
  });
  const before = await deps.store.load(slug);
  const compact = await begin({ project: slug });
  const full = await begin({ project: slug, detail: "full" });
  expect(compact.structuredContent).toMatchObject({
    detail: "summary",
    goal: "Understand a system end to end",
    guide: "mode.learn",
    continuation: {
      outcome: "Explain the whole mechanism",
      gap: "The update rule is still unclear",
    },
  });
  expect(textOf(compact)).toContain("Evaluate the method after the trace");
  expect(textOf(compact)).not.toContain("Detailed background.");
  expect(textOf(compact).length).toBeLessThan(textOf(full).length / 3);
  expect(textOf(full)).toContain("Detailed background.");
  expect(textOf(full)).toContain("## Steps");
  expect(full.structuredContent?.goal).toBe("Understand a system end to end");
  expect(await deps.store.load(slug)).toEqual(before);
  expect(textOf(await invoke(projectTool(deps), { project: slug, view: "claims" }))).toContain(
    "Source 39:",
  );
});

describe("aporia_begin mode inference", () => {
  it("infers diagnose from an error message and says which signal it used", async () => {
    const result = await begin({ goal: "TypeError: cannot read properties of undefined" });
    expect(result.structuredContent).toMatchObject({ mode: "diagnose", inferred: true });
    expect(textOf(result)).toContain('Mode inferred: diagnose, from "typeerror"');
    expect(textOf(result)).toContain("# Mode: diagnose");
  });

  it("keeps the agent's mode and does not claim an inference", async () => {
    const result = await begin({ goal: "TypeError in my code", mode: "learn" });
    expect(result.structuredContent).toMatchObject({ mode: "learn" });
    expect(result.structuredContent?.inferred).toBeUndefined();
    expect(textOf(result)).not.toContain("Mode inferred");
  });

  it("falls back to learn only when nothing matches", async () => {
    const result = await begin({ goal: "the tides" });
    expect(result.structuredContent).toMatchObject({ mode: "learn" });
    expect(textOf(result)).toContain("learn is the default");
  });
});

it("offers recoverable record pages and rejects a cursor from outside the project", async () => {
  const slug = String((await begin({ goal: "Inspect a history" })).structuredContent?.project);
  await record(
    slug,
    Array.from({ length: 35 }, (_, i) => ({
      kind: "source",
      provenance: "source",
      text: `Item ${String(i)}`,
    })),
  );
  const first = await invoke(projectTool(deps), { project: slug, view: "claims", limit: 20 });
  expect(first.structuredContent).toMatchObject({ pagination: { total: 35, shown: 20 } });
  const cursor = (first.structuredContent?.pagination as { nextBefore: string }).nextBefore;
  const older = await invoke(projectTool(deps), {
    project: slug,
    view: "claims",
    before: cursor,
    limit: 20,
  });
  expect(older.structuredContent).toMatchObject({
    pagination: { total: 35, shown: 15, nextBefore: null },
  });
  expect(textOf(older)).toContain("Item 0");
  const bad = await invoke(projectTool(deps), { project: slug, before: "missing" });
  expect(bad.isError).toBe(true);
  expect(textOf(bad)).toContain("unknown before node");
});

it("switches the mode and returns only the new mode's delta, with the way back as Next", async () => {
  const begun = await begin({ goal: "Why does my cache function fail?" });
  const slug = String(begun.structuredContent?.project);
  const switched = await record(slug, [
    modeEntry("learn", "the person does not know what a closure is", "what is a closure?"),
  ]);
  const text = textOf(switched);
  expect(switched.structuredContent).toMatchObject({ mode: "learn" });
  expect(text).toContain("Mode is now learn (was diagnose)");
  const stances = (value: string) =>
    value.split("\n").filter((line) => line.startsWith("Stance: "));
  const expectedStance = stances(deps.playbooks.mode("learn"));
  expect(expectedStance).toHaveLength(1);
  expect(stances(text)).toEqual(expectedStance);
  expect(text).toContain("Progress here:");
  expect(text).not.toContain("## Steps");
  expect(text).toContain("continue learning");
  expect(text).not.toContain("return to diagnosing when it is closed");
});

it("refuses a mode entry without the person's words", async () => {
  const slug = String((await begin({ goal: "I want to understand X" })).structuredContent?.project);
  const refused = await record(slug, [
    { kind: "mode", mode: "build", text: "wants to build", provenance: "person" },
  ]);
  expect(refused.isError).toBe(true);
  expect(textOf(refused)).toContain("needs quote");
});

it("notes flapping past two switches in three turns", async () => {
  const slug = String((await begin({ goal: "I want to understand X" })).structuredContent?.project);
  await record(slug, [modeEntry("build", "a", "a")]);
  await record(slug, [modeEntry("learn", "b", "b")]);
  const third = await record(slug, [modeEntry("build", "c", "c")]);
  expect(textOf(third)).toContain("changed 3 times in the last 3 recorded updates");
});

it("reports progress per mode used and the timeline in aporia_project and on reopen", async () => {
  const slug = String((await begin({ goal: "my app crashes on save" })).structuredContent?.project);
  await record(slug, [
    {
      kind: "symptom",
      text: "crash on save",
      quote: "se cierra al guardar",
      provenance: "person",
    },
  ]);
  await record(slug, [modeEntry("learn", "the gap in file locks showed up", "what is a lock?")]);
  await record(slug, [
    {
      kind: "concept",
      text: "file locks",
      status: "explained",
      assistance: "unknown",
      provenance: "person",
      quote: "The second writer must wait while the first holds the lock",
    },
  ]);
  await record(slug, [modeEntry("diagnose", "the gap in locks was closed", "ya entiendo")]);
  const read = textOf(await invoke(projectTool(deps), { project: slug }));
  expect(read).toContain("- diagnosing: 1 symptom(s), 0 explained");
  expect(read).toContain("- learning: 1 concept(s): 'file locks' explained");
  expect(read).toContain(
    "Mode timeline: started diagnosing; switched to learning when the gap in file locks showed up",
  );
  const reopened = textOf(await begin({ project: slug }));
  expect(reopened).toContain("back to diagnosing when the gap in locks was closed");
});

it("records a mode set on reopen in the timeline", async () => {
  const slug = String((await begin({ goal: "I want to understand X" })).structuredContent?.project);
  const reopened = textOf(await begin({ project: slug, mode: "build" }));
  expect(reopened).toContain("switched to building when the agent reopened it in this mode");
});

it("confirms a provisional reopen with the recorded purpose and literal words", async () => {
  const slug = String((await begin({ goal: "why does it fail" })).structuredContent?.project);
  await begin({ project: slug, mode: "discover" });
  await record(slug, [
    modeEntry("discover", "Explore new hypotheses", "I no longer want to diagnose"),
  ]);
  const p = await deps.store.load(slug);
  expect(p?.modeHistory?.at(-1)).toMatchObject({
    mode: "discover",
    reason: "Explore new hypotheses",
    quote: "I no longer want to diagnose",
  });
  expect(p?.modeHistory?.at(-1)?.provisional).toBeUndefined();
});

it("keeps the learning response contract in compact openings without imposing it on other work", async () => {
  const learned = await begin({ goal: "Understand how reference identity works", mode: "learn" });
  expect(textOf(learned)).toContain(LEARNING_HANDOFF);
  const built = await begin({ goal: "Build a working artifact", mode: "build" });
  expect(textOf(built)).not.toContain(LEARNING_HANDOFF);
  expect(learned.structuredContent?.goal).toBe("Understand how reference identity works");
  expect(built.structuredContent?.goal).toBe("Build a working artifact");
});
