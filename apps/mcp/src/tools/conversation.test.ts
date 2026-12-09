// Scripted multi-turn integration over the real MCP transport. These tests verify
// contracts and state, not whether a language model chooses a good explanation.
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { afterEach, beforeEach, expect, it } from "vitest";
import { createFsStore } from "../adapters/fs-store.js";
import { createAporiaServer } from "../server.js";
import type { ProjectFile } from "../domain/types.js";

let home: string;
let client: Client;
let server: ReturnType<typeof createAporiaServer>;
let project: string;
const at = "2026-10-22T12:00:00.000Z";
/** The MCP Apps capability a host declares at initialize (`io.modelcontextprotocol/ui`). */
const APPS = {
  extensions: { "io.modelcontextprotocol/ui": { mimeTypes: ["text/html;profile=mcp-app"] } },
};
async function connect(capabilities: ConstructorParameters<typeof Client>[1] = {}) {
  server = createAporiaServer({
    home,
    store: createFsStore(home),
    clock: { now: () => new Date(at) },
  });
  const [a, b] = InMemoryTransport.createLinkedPair();
  client = new Client({ name: "synthetic-conversation-test", version: "1" }, capabilities);
  await server.connect(b);
  await client.connect(a);
}
beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), "aporia-conversation-"));
  await connect();
});
afterEach(async () => {
  await client.close();
  await server.close();
  await rm(home, { recursive: true, force: true });
});
const text = (r: Awaited<ReturnType<Client["callTool"]>>) =>
  (r.content as { type: string; text?: string }[])
    .filter((c) => c.type === "text")
    .map((c) => c.text ?? "")
    .join("\n");
async function call(name: string, args: Record<string, unknown>) {
  const r = await client.callTool({ name, arguments: args });
  expect(r.isError, text(r)).not.toBe(true);
  return { ...r, structuredContent: (r.structuredContent ?? {}) as Record<string, unknown> };
}
async function loadProject(): Promise<ProjectFile> {
  const stored = await createFsStore(home).load(project);
  if (!stored) throw new Error("missing project");
  return stored;
}
const spec = (withOutput = false) => ({
  primitives: [
    {
      type: "graph-nodes",
      id: "dependency",
      layout: "layered",
      nodes: [
        { id: "a", label: "Input" },
        { id: "b", label: "Transformation" },
        ...(withOutput ? [{ id: "c", label: "Output" }] : []),
      ],
      edges: [{ from: "a", to: "b" }, ...(withOutput ? [{ from: "b", to: "c" }] : [])],
    },
  ],
});
const cases = [
  { mode: "learn", goal: "Explain how a transformation changes its input" },
  { mode: "discover", goal: "I want to test a hypothesis about the observed relation" },
  { mode: "create", goal: "I want to write a short story" },
  { mode: "build", goal: "I want to design a process that meets a requirement" },
  { mode: "diagnose", goal: "Why does the output fail after this stage?" },
] as const;

it.each(cases)(
  "preserves a changing workspace and task through $mode and reconnect",
  async ({ mode, goal }) => {
    const begun = await call("aporia_begin", { goal, locale: "en", mode });
    project = String(begun.structuredContent.project);
    expect(begun.structuredContent.mode).toBe(mode);
    // Leave an earlier synthetic exercise open, then replace the workspace.
    await call("aporia_show", { project, scene: "riemann-left" });
    const inspected = await call("aporia_preview", {
      spec: spec(),
      locale: "en",
      theme: "dark",
      width: 390,
    });
    const review = {
      draftHash: inspected.structuredContent.draftHash,
      inference: "The input is linked to its transformation",
      evidence: ["390px dark PNG rendered; report is synthetic test data"],
      limitations: "This integration test does not judge aesthetic or explanatory quality",
    };
    await call("aporia_show", { project, spec: spec(), review });
    const checkpoint = await call("aporia_record", {
      project,
      continuation: {
        focus: "Inspect the transformation",
        outcome: "Use the relation in the original task",
        gap: "How does the output depend on the input?",
        returnTo: goal,
        next: "Compare a changed input",
        figure: 2,
        relation: "Dependency from input through transformation",
      },
    });
    expect(text(checkpoint)).not.toContain("Fig. 1 still waits");
    // A local clarification keeps the purpose and does not fabricate evidence.
    let stored = await loadProject();
    expect(stored.concepts).toEqual([]);
    expect(stored.mode).toBe(mode);
    await call("aporia_show", { project, figure: 2, patch: spec(true) });
    const changed = await call("aporia_project", { project, figure: 2 });
    expect(changed.structuredContent.version).toBe(2);
    expect(changed.structuredContent.review).toBeUndefined();
    expect(
      (changed.structuredContent.spec as ReturnType<typeof spec>).primitives[0]?.nodes,
    ).toHaveLength(3);
    await call("aporia_record", {
      project,
      continuation: { focus: "Apply the output to the original task", returnTo: goal, figure: 2 },
      figures: [{ figure: 1, activity: "closed" }],
    });
    await client.close();
    await server.close();
    await connect();
    const reopened = await call("aporia_begin", { project });
    expect(text(reopened)).toContain("Apply the output to the original task");
    expect(text(reopened)).not.toContain("Unresolved: How does");
    expect(text(reopened)).not.toContain("Fig. 1 still waits");
    stored = await loadProject();
    expect(stored.figures).toHaveLength(2);
    expect(stored.activeFigure).toBe(2);
    expect(stored.figures[0]?.activity).toBe("closed");
  },
);

it("records guided work, later independent application and a real change of purpose", async () => {
  const start = await call("aporia_begin", { goal: "Explain this paper", locale: "en" });
  project = String(start.structuredContent.project);
  const evidence = {
    kind: "evidence",
    concept: "Dependence",
    provenance: "person",
    text: "Uses a demonstrated relation",
    quote: "With your hint I can trace the changed input",
    status: "self-explained",
    evidenceType: "interpret",
    assistance: "guided",
    limitations: "Independent transfer is not checked",
  };
  await call("aporia_record", { project, entries: [evidence] });
  let stored = await loadProject();
  expect(stored.concepts[0]?.events.map((e) => e.event)).toEqual(["self-explained"]);
  expect(stored.concepts[0]).not.toHaveProperty("reviewStep");
  await call("aporia_record", {
    project,
    entries: [
      {
        ...evidence,
        quote: "For the new input the result reverses because the relation reverses",
        text: "Explains a different input",
        status: "checked",
        evidenceType: "transfer",
        assistance: "independent",
        limitations: "Long-term retention is not checked",
      },
    ],
  });
  stored = await loadProject();
  expect(stored.concepts[0]?.events.map((e) => e.event)).toEqual(["self-explained", "checked"]);
  await call("aporia_record", {
    project,
    entries: [
      {
        kind: "mode",
        mode: "discover",
        text: "The person now wants an experiment",
        quote: "I want to test a new hypothesis instead",
        provenance: "person",
      },
    ],
    continuation: {
      focus: "Design a discriminating experiment",
      next: "Identify an observation that distinguishes alternatives",
      figure: null,
    },
  });
  const reopened = await call("aporia_begin", { project });
  expect(reopened.structuredContent.mode).toBe("discover");
  expect(text(reopened)).toContain("Design a discriminating experiment");
});

it("distinguishes a returned interactive card from an inspection preview", async () => {
  await client.close();
  await server.close();
  await connect({ capabilities: APPS });
  const begun = await call("aporia_begin", { goal: "Understand a relation", locale: "en" });
  const draft = { scene: "riemann-left" };
  const inspected = await call("aporia_preview", draft);
  const shown = await call("aporia_show", { ...draft, project: begun.structuredContent.project });
  expect(text(inspected)).not.toContain("Interactive Aporia card returned");
  expect(text(shown)).toContain("Interactive Aporia card returned for this figure");
  expect(text(shown)).toContain("do not render a second copy");
});

it.each([10, 11])("renders a PNG and checks segmenting for a %i-primitive draft", async (count) => {
  const preview = await call("aporia_preview", {
    spec: {
      primitives: [
        { type: "number-line", id: "line", range: [0, 11] },
        ...Array.from({ length: count - 1 }, (_, i) => ({
          type: "point",
          id: `p${String(i)}`,
          on: "line",
          at: { x: i + 1 },
        })),
      ],
    },
    locale: "en",
  });
  expect(typeof preview.structuredContent.draftHash).toBe("string");
  const image = (preview.content as { type: string; mimeType?: string; data?: string }[]).find(
    (item) => item.type === "image",
  );
  expect(image?.mimeType).toBe("image/png");
  expect(image?.data).toMatch(/^iVBOR/);
  if (count === 11) expect(text(preview)).toContain("Segmenting check: 11 primitives in the draft");
  else expect(text(preview)).not.toContain("Segmenting check");
});

it("rejects a stale inspection and invalid continuation atomically", async () => {
  const start = await call("aporia_begin", { goal: "Understand a relation", locale: "en" });
  project = String(start.structuredContent.project);
  const preview = await call("aporia_preview", { spec: spec(), locale: "en" });
  const rejected = await client.callTool({
    name: "aporia_show",
    arguments: {
      project,
      spec: spec(true),
      review: {
        draftHash: preview.structuredContent.draftHash,
        inference: "An additional dependency",
        evidence: ["Different draft"],
      },
    },
  });
  expect(rejected.isError).toBe(true);
  expect((await createFsStore(home).load(project))?.figures).toEqual([]);
  const invalid = await client.callTool({
    name: "aporia_record",
    arguments: {
      project,
      entries: [{ kind: "claim", text: "Should not save", provenance: "aporia" }],
      continuation: { focus: "Unknown figure", figure: 99 },
    },
  });
  expect(invalid.isError).toBe(true);
  expect((await createFsStore(home).load(project))?.nodes).toEqual([]);
});

it("keeps old projects with missing continuation, assistance and activity readable", async () => {
  const start = await call("aporia_begin", { goal: "Understand a relation", locale: "en" });
  project = String(start.structuredContent.project);
  const store = createFsStore(home);
  await store.transact(project, async (tx) => {
    const current = await tx.load();
    if (!current) throw new Error("missing project");
    const old = {
      ...current,
      concepts: [
        {
          id: "c1",
          key: "relation",
          title: "Relation",
          status: "seen",
          misconceptions: [],
          evidence: [{ type: "interpret", node: "n1", at }],
          reviewStep: 0,
          dueAt: at,
        },
      ],
      coverage: [{ section: "Ch. 1", marks: ["introduced"] }],
    } as unknown as ProjectFile;
    await tx.save(old);
  });
  const reopened = await call("aporia_begin", { project });
  expect(text(reopened)).toContain("- Relation: nothing recorded yet");
  const raw = JSON.parse(
    await readFile(join(home, "projects", project, "project.json"), "utf8"),
  ) as { concepts: unknown[] };
  expect(raw.concepts[0]).toMatchObject({ status: "seen", reviewStep: 0 });
});

it("does not request a reveal when recording a final answer closes the old exercise", async () => {
  const start = await call("aporia_begin", {
    goal: "Understand a changing quantity",
    locale: "en",
  });
  project = String(start.structuredContent.project);
  await call("aporia_show", { project, scene: "riemann-left" });
  const result = await call("aporia_record", {
    project,
    entries: [
      {
        kind: "prediction",
        figure: 1,
        text: "Predicts an increase",
        quote: "It increases",
        provenance: "person",
      },
    ],
    figures: [{ figure: 1, activity: "closed" }],
    continuation: { focus: "The person chose to stop this exercise", figure: null },
  });
  expect(text(result)).not.toContain("Next: reveal");
  const reopened = await call("aporia_begin", { project });
  expect(text(reopened)).not.toContain("reveal it with aporia_update");
  expect((await loadProject()).figures[0]).toMatchObject({
    activity: "closed",
    state: "predicted",
  });
});
