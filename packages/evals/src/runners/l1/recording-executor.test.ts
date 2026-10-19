import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createFixtureExecutor } from "./fixture-executor";
import { createRecordingExecutor } from "./recording-executor";
import type { TaskExecutor, TaskInput } from "./task-executor";

const TASK: TaskInput = {
  caseId: "demo.task/rec",
  task: "demo.task",
  input: { text: "hola" },
  context: {},
};

const INNER: TaskExecutor = {
  name: "inner",
  execute: () => Promise.resolve({ intent: "meta", nested: { ok: true } }),
};

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "recording-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("createRecordingExecutor", () => {
  it("names itself after the wrapped executor", () => {
    expect(createRecordingExecutor(INNER, dir).name).toBe("record(inner)");
  });

  it("returns the inner output and stores it as a pretty-printed snapshot", async () => {
    const output = await createRecordingExecutor(INNER, dir).execute(TASK);
    expect(output).toEqual({ intent: "meta", nested: { ok: true } });
    const stored = await readFile(join(dir, "demo.task", "rec.json"), "utf8");
    expect(stored).toBe('{\n  "intent": "meta",\n  "nested": {\n    "ok": true\n  }\n}\n');
  });

  it("produces snapshots that the fixture executor can replay", async () => {
    await createRecordingExecutor(INNER, dir).execute(TASK);
    await expect(createFixtureExecutor(dir).execute(TASK)).resolves.toEqual({
      intent: "meta",
      nested: { ok: true },
    });
  });

  it("stores nothing when the inner executor fails", async () => {
    const failing: TaskExecutor = {
      name: "failing",
      execute: () => Promise.reject(new Error("model down")),
    };
    await expect(createRecordingExecutor(failing, dir).execute(TASK)).rejects.toThrow("model down");
    await expect(readFile(join(dir, "demo.task", "rec.json"), "utf8")).rejects.toThrow();
  });
});
