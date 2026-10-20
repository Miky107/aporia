import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createFixtureExecutor } from "./fixture-executor";
import type { TaskInput } from "./task-executor";

const SIGNAL = new AbortController().signal;
const TASK: TaskInput = {
  caseId: "demo.task/first",
  task: "demo.task",
  input: {},
  context: {},
};

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "fixture-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("createFixtureExecutor", () => {
  it("is named fixture", () => {
    expect(createFixtureExecutor(dir).name).toBe("fixture");
  });

  it("serves the JSON snapshot stored under the case id", async () => {
    await mkdir(join(dir, "demo.task"), { recursive: true });
    await writeFile(join(dir, "demo.task", "first.json"), '{"intent":"prediction"}\n');
    await expect(createFixtureExecutor(dir).execute(TASK, SIGNAL)).resolves.toMatchObject({ output: { intent: "prediction" }, meta: { source: "fixture" } });
  });

  it("names the missing fixture when none exists", async () => {
    await expect(createFixtureExecutor(dir).execute(TASK, SIGNAL)).rejects.toThrow(
      `no fixture for demo.task/first at ${join(dir, "demo.task", "first.json")}`,
    );
  });
});
