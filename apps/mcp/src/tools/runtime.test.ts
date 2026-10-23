import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { continueProject } from "../domain/continuation.js";
import { createFsStore } from "../adapters/fs-store.js";
import { createPlaybooks } from "../guide/playbooks.js";
import { runtimeIdentity } from "../guide/runtime.js";
import { loadLibrary } from "../scenes/library.js";
import { beginTool } from "./begin.js";
import { invoke } from "./context.js";
const root = fileURLToPath(new URL("../..", import.meta.url));
it("reports runtime compatibility on start and reopen without rewriting project evidence", async () => {
  const home = await mkdtemp(join(tmpdir(), "aporia-runtime-"));
  const runtime = runtimeIdentity(root);
  const store = createFsStore(home);
  const deps = {
    home,
    store,
    runtime,
    clock: { now: () => new Date("2026-10-22T12:00:00Z") },
    playbooks: createPlaybooks(root),
    library: loadLibrary(root),
  };
  try {
    const start = await invoke(beginTool(deps), { goal: "Explain a relationship", locale: "en" });
    expect(start.structuredContent).toMatchObject({
      ...runtime,
      guidanceCompatibility: { status: "unreported" },
    });
    const project = String(start.structuredContent?.project);
    await store.transact(project, async (tx) => {
      const saved = await tx.load();
      if (!saved) throw new Error("missing project");
      await tx.save(
        continueProject(
          saved,
          {
            focus: "Compare the next source with the current explanation",
            outcome: "Evaluate a feasible alternative",
            gap: "Which assumption differs?",
          },
          deps.clock.now().toISOString(),
        ),
      );
    });
    const before = await store.load(project);
    const match = await invoke(beginTool(deps), {
      project,
      guidanceRevision: runtime.guidanceRevision,
    });
    expect(match.structuredContent).toMatchObject({
      guidanceCompatibility: { status: "matching" },
    });
    const briefing = match.content
      .filter((item) => item.type === "text")
      .map((item) => item.text)
      .join("\n");
    expect(briefing.indexOf("Evaluate a feasible alternative")).toBeGreaterThan(-1);
    expect(briefing.indexOf("Evaluate a feasible alternative")).toBeLessThan(
      briefing.indexOf("# Mode: learn"),
    );
    const mismatch = await invoke(beginTool(deps), { project, guidanceRevision: "0".repeat(64) });
    expect(mismatch.isError).not.toBe(true);
    expect(mismatch.structuredContent).toMatchObject({
      guidanceCompatibility: { status: "mismatched" },
    });
    expect(await store.load(project)).toEqual(before);
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});
