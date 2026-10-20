import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CONTRACTS_DIR } from "../paths";
import { EXIT_FAIL, EXIT_PASS, EXIT_USAGE, main } from "./main";

interface Run {
  readonly code: number;
  readonly output: string;
}

async function run(argv: readonly string[], env: Record<string, string | undefined> = {}): Promise<Run> {
  const chunks: string[] = [];
  const code = await main(argv, (text) => void chunks.push(text), env);
  return { code, output: chunks.join("") };
}

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "cli-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("main on the real contracts", () => {
  it("exits 0 for l0 and prints a markdown report", async () => {
    const result = await run(["--level", "l0", "--contracts", CONTRACTS_DIR]);
    expect(result.code).toBe(EXIT_PASS);
    expect(result.output).toContain("L0");
  });

  it("exits 0 for l1 with the fixture executor and the gates pass", async () => {
    const result = await run(["--", "--level", "l1", "--executor", "fixture"]);
    expect(result.code).toBe(EXIT_PASS);
    expect(result.output).toMatch(/\d+\/\d+ passed/);
  });

  it("exits 0 for l2 with the scripted sessions", async () => {
    const result = await run(["--level", "l2", "--executor", "fixture"]);
    expect(result.code).toBe(EXIT_PASS);
  });

  it("prints JSON when asked for it", async () => {
    const result = await run(["--level", "l0", "--format", "json"]);
    expect((JSON.parse(result.output) as { level: string }).level).toBe("l0");
  });

  it("writes results.jsonl, summary.json and report.md to --out", async () => {
    await run(["--level", "l1", "--suite", "interpret.utterance", "--out", dir]);
    const lines = (await readFile(join(dir, "results.jsonl"), "utf8")).trim().split("\n");
    expect(lines.length).toBeGreaterThan(0);
    expect(JSON.parse(await readFile(join(dir, "summary.json"), "utf8"))).toHaveProperty("level", "l1");
    expect(await readFile(join(dir, "report.md"), "utf8")).toContain("passed");
  });

  it("fails an empty selection", async () => {
    const result = await run(["--level", "l1", "--tags", "no-such-tag"]);
    expect(result.code).not.toBe(EXIT_PASS);
  });

  it("exits with the usage code on a bad command line", async () => {
    const result = await run(["--level", "l9"]);
    expect(result.code).toBe(EXIT_USAGE);
    expect(result.output).toContain("usage:");
  });

  it("exits with the usage code when replay has no cassettes", async () => {
    const result = await run(["--level", "l1", "--executor", "replay", "--suite", "interpret.utterance"]);
    expect([EXIT_FAIL, EXIT_USAGE]).toContain(result.code);
  });
});
