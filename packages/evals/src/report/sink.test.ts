import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createJsonlSink, NULL_SINK } from "./sink";
import type { CheckResult } from "./types";

let dir = "";

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "evals-sink-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function result(id: string, details = "ok"): CheckResult {
  return { id, pass: true, score: 1, details };
}

describe("createJsonlSink", () => {
  it("writes one JSON line per result, in order, and closes cleanly", async () => {
    const path = join(dir, "out.jsonl");
    const sink = createJsonlSink(path);
    const written = [result("a"), result("b"), result("c")];
    for (const item of written) {
      await sink.write(item);
    }
    await sink.close();
    const text = readFileSync(path, "utf8");
    expect(text.endsWith("\n")).toBe(true);
    const lines = text.trimEnd().split("\n");
    expect(lines.map((line) => JSON.parse(line) as CheckResult)).toEqual(written);
  });

  it("creates missing parent directories", async () => {
    const path = join(dir, "nested", "deeper", "out.jsonl");
    const sink = createJsonlSink(path);
    await sink.write(result("a"));
    await sink.close();
    expect(readFileSync(path, "utf8")).toBe(`${JSON.stringify(result("a"))}\n`);
  });

  it("keeps embedded newlines inside a single line", async () => {
    const path = join(dir, "out.jsonl");
    const sink = createJsonlSink(path);
    await sink.write(result("a", "line1\nline2"));
    await sink.close();
    const lines = readFileSync(path, "utf8").trimEnd().split("\n");
    expect(lines).toHaveLength(1);
    expect((JSON.parse(lines[0] ?? "") as CheckResult).details).toBe("line1\nline2");
  });

  it("preserves order across many concurrent writes", async () => {
    const path = join(dir, "out.jsonl");
    const sink = createJsonlSink(path);
    const ids = Array.from({ length: 500 }, (_, i) => `case-${String(i)}`);
    await Promise.all(ids.map((id) => sink.write(result(id, "x".repeat(1000)))));
    await sink.close();
    const lines = readFileSync(path, "utf8").trimEnd().split("\n");
    expect(lines.map((line) => (JSON.parse(line) as CheckResult).id)).toEqual(ids);
  });

  it("produces an empty file when nothing was written", async () => {
    const path = join(dir, "empty.jsonl");
    const sink = createJsonlSink(path);
    await sink.close();
    expect(readFileSync(path, "utf8")).toBe("");
  });
});

describe("NULL_SINK", () => {
  it("accepts writes and close without effect", async () => {
    await expect(NULL_SINK.write(result("a"))).resolves.toBeUndefined();
    await expect(NULL_SINK.close()).resolves.toBeUndefined();
  });
});
