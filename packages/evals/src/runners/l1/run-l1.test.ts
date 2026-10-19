import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CONTRACTS_DIR, FIXTURES_DIR } from "../../paths";
import { createFixtureExecutor } from "./fixture-executor";
import { runL1 } from "./run-l1";
import type { TaskExecutor } from "./task-executor";

const EVALS_DIR = join(CONTRACTS_DIR, "evals");
const HEDGE_ID = "interpret.utterance/hedge-es-001";

function stubExecutor(execute: TaskExecutor["execute"]): TaskExecutor {
  return { name: "stub", execute };
}

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "run-l1-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("runL1 on the hedge case", () => {
  it("passes the hedge case with the fixture executor", async () => {
    const report = await runL1({
      contractsDir: CONTRACTS_DIR,
      evalsDir: EVALS_DIR,
      executor: createFixtureExecutor(FIXTURES_DIR),
    });
    expect(report.level).toBe("l1");
    expect(report.results).toEqual([{ id: HEDGE_ID, pass: true, score: 1, details: "ok" }]);
    expect(report.notes).toEqual(["executor: fixture", "1 eval cases"]);
  });

  it("fails the hedge case when the output does not match the expectations", async () => {
    const report = await runL1({
      contractsDir: CONTRACTS_DIR,
      evalsDir: EVALS_DIR,
      executor: stubExecutor(() => Promise.resolve({ intent: "question" })),
    });
    expect(report.results[0]?.pass).toBe(false);
    expect(report.results[0]?.details).toContain("field-match:");
  });

  it("reports an executor error as a failing check instead of throwing", async () => {
    const report = await runL1({
      contractsDir: CONTRACTS_DIR,
      evalsDir: EVALS_DIR,
      executor: stubExecutor(() => Promise.reject(new Error("boom"))),
    });
    expect(report.results).toEqual([
      { id: HEDGE_ID, pass: false, score: 0, details: "execution failed: boom" },
    ]);
  });

  it("reports a missing fixture as a failing check", async () => {
    const report = await runL1({
      contractsDir: CONTRACTS_DIR,
      evalsDir: EVALS_DIR,
      executor: createFixtureExecutor(dir),
    });
    expect(report.results[0]?.details).toContain("execution failed: no fixture for");
  });
});

describe("runL1 on a synthetic case folder", () => {
  it("does not load an output schema when no case lists the schema grader", async () => {
    await mkdir(join(dir, "cases"), { recursive: true });
    await writeFile(
      join(dir, "cases", "demo.yaml"),
      "id: demo.task/a\ntask: demo.task\ninput: {}\nexpect: { intent: meta }\ngraders: [field-match]\n",
    );
    const report = await runL1({
      contractsDir: dir,
      evalsDir: dir,
      executor: stubExecutor(() => Promise.resolve({ intent: "meta" })),
    });
    expect(report.results).toEqual([{ id: "demo.task/a", pass: true, score: 1, details: "ok" }]);
  });
});
