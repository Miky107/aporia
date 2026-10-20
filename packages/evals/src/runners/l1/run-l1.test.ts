import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { CheckResult } from "../../report/types";
import { createFixtureExecutor } from "./fixture-executor";
import { runL1 } from "./run-l1";
import { constantExecutor, outcomeOf, stubExecutor } from "./testing";

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "run-l1-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

const caseYaml = (id: string, graders: string, extra = "tags: [t]"): string =>
  `id: demo.task/${id}\ntask: demo.task\n${extra}\ninput: {}\noracle: { secret: 1 }\nexpect: { intent: meta }\ngraders: ${graders}\n`;

const suiteYaml = (id: string, task = "demo.task"): string =>
  `id: ${id}\ntask: ${task}\nowner: t\ncritical: false\ngate: pr\nminCases: 1\n`;

async function setup(cases: Record<string, string>, suites: Record<string, string> = {}): Promise<void> {
  await mkdir(join(dir, "evals", "cases"), { recursive: true });
  await mkdir(join(dir, "evals", "suites"), { recursive: true });
  for (const [name, text] of Object.entries(cases)) {
    await writeFile(join(dir, "evals", "cases", `${name}.yaml`), text);
  }
  for (const [name, text] of Object.entries(suites)) {
    await writeFile(join(dir, "evals", "suites", `${name}.yaml`), text);
  }
}

const options = (executor: Parameters<typeof runL1>[0]["executor"]) => ({ contractsDir: dir, evalsDir: join(dir, "evals"), executor });
const ids = (results: readonly CheckResult[]): string[] => results.map((r) => r.id);

describe("runL1 grading", () => {
  it("passes a matching output and decorates the result with task, tags and meta", async () => {
    await setup({ a: caseYaml("a", "[field-match]") });
    const report = await runL1(options(constantExecutor({ intent: "meta" })));
    expect(report.level).toBe("l1");
    expect(report.results[0]).toMatchObject({ id: "demo.task/a", pass: true, task: "demo.task", tags: ["t"], expectKeys: ["intent"] });
    expect(report.results[0]?.meta?.source).toBe("fixture");
    expect(report.notes[0]).toBe("executor: stub");
  });

  it("fails when the output does not match", async () => {
    await setup({ a: caseYaml("a", "[field-match]") });
    const report = await runL1(options(constantExecutor({ intent: "question" })));
    expect(report.results[0]?.pass).toBe(false);
  });

  it("turns an executor throw into a failing check", async () => {
    await setup({ a: caseYaml("a", "[field-match]") });
    const report = await runL1(options(stubExecutor(() => Promise.reject(new Error("boom")))));
    expect(report.results[0]).toMatchObject({ id: "demo.task/a", pass: false, details: "execution failed: boom" });
  });

  it("turns a timeout into a failing check", async () => {
    await setup({ a: caseYaml("a", "[field-match]") });
    const never = stubExecutor((_task, signal) => new Promise((_, reject) => {
        signal.addEventListener("abort", () => {
          reject(new Error("aborted"));
        });
      }));
    const report = await runL1({ ...options(never), scheduler: { concurrency: 1, timeoutMs: 10 } });
    expect(report.results[0]?.pass).toBe(false);
    expect(report.results[0]?.details).toContain("execution failed");
  });

  it("reports a missing fixture as a failing check", async () => {
    await setup({ a: caseYaml("a", "[field-match]") });
    const report = await runL1(options(createFixtureExecutor(join(dir, "none"))));
    expect(report.results[0]?.details).toContain("no fixture for demo.task/a");
  });

  it("never passes the oracle to the executor", async () => {
    await setup({ a: caseYaml("a", "[field-match]") });
    let seen: unknown;
    await runL1(options(stubExecutor((request) => { seen = request; return Promise.resolve(outcomeOf({ intent: "meta" })); })));
    expect(JSON.stringify(seen)).not.toContain("secret");
  });

  it("keeps results in case order under concurrency", async () => {
    await setup({ a: caseYaml("a", "[field-match]"), b: caseYaml("b", "[field-match]"), c: caseYaml("c", "[field-match]") });
    const report = await runL1({ ...options(constantExecutor({ intent: "meta" })), scheduler: { concurrency: 3, timeoutMs: 1000 } });
    expect(ids(report.results)).toEqual(["demo.task/a", "demo.task/b", "demo.task/c"]);
  });
});

describe("runL1 deferral", () => {
  it("records a deferred note and skips cases whose graders are all deferred", async () => {
    await setup({ a: caseYaml("a", "[field-match, expr]"), b: caseYaml("b", "[leakage-sem]") });
    const report = await runL1(options(constantExecutor({ intent: "meta" })));
    expect(ids(report.results)).toEqual(["demo.task/a"]);
    expect(report.notes.join("\n")).toContain("deferred grader(s) expr not implemented yet: demo.task/a");
    expect(report.notes.join("\n")).toContain("1 skipped");
  });
});

describe("runL1 selection and gates", () => {
  it("fails the gate of a suite with no cases", async () => {
    await setup({ a: caseYaml("a", "[field-match]") }, { empty: suiteYaml("empty", "nothing.here") });
    const report = await runL1(options(constantExecutor({ intent: "meta" })));
    expect(report.gates?.find((g) => g.suiteId === "empty")?.pass).toBe(false);
  });

  it("filters by tag and gates only suites that still have cases", async () => {
    await setup({ a: caseYaml("a", "[field-match]", "tags: [x]"), b: caseYaml("b", "[field-match]", "tags: [y]") }, { s: suiteYaml("s"), other: suiteYaml("other", "nothing.here") });
    const report = await runL1({ ...options(constantExecutor({ intent: "meta" })), selection: { tags: ["x"] } });
    expect(ids(report.results)).toEqual(["demo.task/a"]);
    expect(report.gates?.map((g) => g.suiteId)).toEqual(["s"]);
  });

  it("rejects an unknown suite id", async () => {
    await setup({ a: caseYaml("a", "[field-match]") }, { s: suiteYaml("s") });
    await expect(runL1({ ...options(constantExecutor({})), selection: { suites: ["nope"] } })).rejects.toThrow("unknown suite");
  });

  it("streams every result to the sink", async () => {
    await setup({ a: caseYaml("a", "[field-match]"), b: caseYaml("b", "[field-match]") });
    const written: string[] = [];
    const sink = { write: (r: CheckResult) => { written.push(r.id); return Promise.resolve(); }, close: () => Promise.resolve() };
    await runL1({ ...options(constantExecutor({ intent: "meta" })), sink });
    expect(written.sort()).toEqual(["demo.task/a", "demo.task/b"]);
  });
});
