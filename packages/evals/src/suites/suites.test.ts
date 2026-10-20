import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { defineCase } from "../cases/define-case";
import { goldenHash } from "./golden-hash";
import { loadSuites, parseSuite, readSuiteFiles } from "./load";
import { SuiteSchema } from "./schema";
import { coverageShortfalls, selectCases } from "./select";

const SUITE = { id: "demo.task", task: "demo.task", owner: "mcs", critical: true, gate: "pr" };

function caseOf(slug: string, task: string, tags: string[], rev = 1) {
  return defineCase({
    id: `${task}/${slug}`,
    task,
    rev,
    tags,
    input: {},
    expect: {},
    graders: ["schema"],
    ...(rev > 1 ? { provenance: { source: "authored", author: "mcs", created: "2026-10-19", reason: "r" } } : {}),
  });
}

describe("SuiteSchema", () => {
  it("fills defaults", () => {
    const suite = SuiteSchema.parse(SUITE);
    expect(suite.minCases).toBe(1);
    expect(suite.threshold).toEqual({});
    expect(suite.pins).toEqual({});
    expect(suite.select).toEqual({ tasks: [], tags: [] });
  });

  it("rejects bad gates, ids and unknown keys", () => {
    expect(SuiteSchema.safeParse({ ...SUITE, gate: "weekly" }).success).toBe(false);
    expect(SuiteSchema.safeParse({ ...SUITE, id: "Bad Id" }).success).toBe(false);
    expect(SuiteSchema.safeParse({ ...SUITE, extra: 1 }).success).toBe(false);
  });
});

describe("selectCases", () => {
  const cases = [caseOf("a", "demo.task", ["lang:en"]), caseOf("b", "demo.task", ["lang:es"]), caseOf("c", "other", ["lang:en"])];

  it("selects by the suite task", () => {
    expect(selectCases(SuiteSchema.parse(SUITE), cases).map((c) => c.id)).toEqual(["demo.task/a", "demo.task/b"]);
  });

  it("selects by select.tasks and narrows by tags", () => {
    const suite = SuiteSchema.parse({ ...SUITE, task: undefined, select: { tasks: ["demo.task", "other"], tags: ["lang:en"] } });
    expect(selectCases(suite, cases).map((c) => c.id)).toEqual(["demo.task/a", "other/c"]);
  });
});

describe("coverageShortfalls", () => {
  it("reports prefixes below their minimum", () => {
    const suite = SuiteSchema.parse({ ...SUITE, coverage: { "lang:": 2, "kind:": 1 } });
    const shortfalls = coverageShortfalls(suite, [caseOf("a", "demo.task", ["lang:en"])]);
    expect(shortfalls).toEqual([
      'demo.task coverage "lang:" has 1 of 2 cases',
      'demo.task coverage "kind:" has 0 of 1 cases',
    ]);
  });
});

describe("goldenHash", () => {
  it("is a sha256 independent of order and sensitive to rev", () => {
    const a = caseOf("a", "t", ["x"]);
    const b = caseOf("b", "t", ["x"]);
    expect(goldenHash([a, b])).toMatch(/^[0-9a-f]{64}$/);
    expect(goldenHash([a, b])).toBe(goldenHash([b, a]));
    expect(goldenHash([a, b])).not.toBe(goldenHash([a, caseOf("b", "t", ["x"], 2)]));
    expect(goldenHash([a])).not.toBe(goldenHash([a, b]));
  });
});

describe("loading suites", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "suites-"));
    await mkdir(join(dir, "evals", "suites"), { recursive: true });
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("loads valid suites and tolerates a missing folder", async () => {
    await writeFile(join(dir, "evals", "suites", "demo.task.yaml"), "id: demo.task\nowner: mcs\ncritical: true\ngate: pr\n");
    expect((await loadSuites(dir)).map((s) => s.id)).toEqual(["demo.task"]);
    expect(await readSuiteFiles(join(dir, "nowhere"))).toEqual([]);
  });

  it("requires the id to equal the file name", async () => {
    await writeFile(join(dir, "evals", "suites", "other.yaml"), "id: demo.task\nowner: mcs\ncritical: true\ngate: pr\n");
    const [entry] = await readSuiteFiles(dir);
    expect(entry && "error" in entry && entry.error).toContain("must equal the file name");
    await expect(loadSuites(dir)).rejects.toThrow("must equal the file name");
    expect(() => parseSuite("id: x\n", "x.yaml")).toThrow(/Invalid suite/);
  });
});
