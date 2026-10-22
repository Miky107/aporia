import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createFileLog } from "../adapters/file-log.js";
import { argsSummary, requestLine, viewLine } from "./summary.js";

describe("request log lines", () => {
  it("keep ids, show a spec as its keys, entries as their kinds, and never a quote", () => {
    const line = requestLine({
      at: "2026-10-22T00:00:00.000Z",
      client: "codex/1.0",
      method: "tools/call",
      name: "aporia_show",
      args: { project: "p", figure: 2, spec: { primitives: [], model: {} }, quote: "secret words" },
      isError: false,
      ms: 12.4,
    });
    expect(line).toBe(
      '2026-10-22T00:00:00.000Z codex/1.0 tools/call aporia_show project="p" figure=2 spec={primitives,model} ok 12ms',
    );
    expect(argsSummary({ entries: [{ kind: "prediction", quote: "x" }], focus: ["a", "b"] })).toBe(
      "entries=[prediction] focus=[2]",
    );
    expect(argsSummary({ goal: "x".repeat(200) })).toHaveLength(`goal="`.length + 80 + 1);
  });

  it("cut a view diagnostic at 300 characters", () => {
    expect(viewLine("t", "c", "connected", "y".repeat(400)).length).toBeLessThan(320);
  });
});

describe("file log", () => {
  it("appends lines and rotates past its size, keeping two files", async () => {
    const dir = await mkdtemp(join(tmpdir(), "aporia-log-"));
    const path = join(dir, "logs", "server.log");
    const log = createFileLog(path, 100);
    for (let i = 0; i < 6; i += 1) log.write(`line ${String(i)} ${"x".repeat(20)}`);
    expect((await readFile(path, "utf8")).split("\n").length).toBeGreaterThan(1);
    expect((await stat(`${path}.1`)).size).toBeGreaterThan(0);
    await rm(dir, { recursive: true, force: true });
  });
});
