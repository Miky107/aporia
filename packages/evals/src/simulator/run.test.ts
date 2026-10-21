import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { main } from "../cli/main";
import { simulateCommand } from "./run";

let root: string;

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "aporia-simulate-"));
});

afterAll(async () => {
  await rm(root, { recursive: true, force: true });
});

describe("simulate CLI", () => {
  it("runs through the eval entry point on a tiny N and M and writes the reports", async () => {
    const out = join(root, "cli");
    const printed: string[] = [];
    const code = await main(
      ["simulate", "--personas", "1", "--turns", "1", "--out", out],
      (text) => printed.push(text),
      {},
    );
    expect(code).toBe(0);
    expect(printed.join("")).toContain(`wrote ${out}`);
    const report = JSON.parse(await readFile(join(out, "report.json"), "utf8")) as {
      level: string;
      results: { id: string; pass: boolean }[];
    };
    expect(report.level).toBe("simulate");
    expect(report.results).toHaveLength(1);
    expect(report.results.every((result) => result.pass)).toBe(true);
    expect(await readFile(join(out, "summary.md"), "utf8")).toContain("Learner simulator");
    expect((await readFile(join(out, "results.jsonl"), "utf8")).trim().split("\n")).toHaveLength(1);
  });

  it("runs a 2 by 3 scripted simulation with the default seed", async () => {
    const out = join(root, "two-by-three");
    const code = await simulateCommand(
      ["--personas", "2", "--turns", "3", "--out", out],
      () => undefined,
      {},
    );
    expect(code).toBe(0);
    const report = JSON.parse(await readFile(join(out, "report.json"), "utf8")) as {
      results: unknown[];
    };
    expect(report.results).toHaveLength(2);
  });
});

describe("simulate CLI flag handling", () => {
  it("refuses bad flags with the usage line", async () => {
    const printed: string[] = [];
    const code = await simulateCommand(
      ["--personas", "0", "--turns", "1"],
      (text) => printed.push(text),
      {},
    );
    expect(code).toBe(2);
    expect(printed.join("")).toContain("usage: pnpm --filter @aporia/evals simulate");
  });

  it("refuses the local profile unless APORIA_PROFILE=local", async () => {
    const printed: string[] = [];
    const code = await simulateCommand(
      ["--personas", "1", "--turns", "1", "--profile", "local"],
      (text) => printed.push(text),
      {},
    );
    expect(code).toBe(2);
    expect(printed.join("")).toContain("APORIA_PROFILE=local");
  });

  it("reports a goals file that does not validate, without running", async () => {
    const goals = join(root, "bad-goals.yaml");
    await writeFile(goals, 'goals:\n  - id: ""\n    text:\n      en: x\n', "utf8");
    const printed: string[] = [];
    const code = await simulateCommand(
      ["--personas", "1", "--turns", "1", "--goals", goals, "--out", join(root, "bad")],
      (text) => printed.push(text),
      {},
    );
    expect(code).toBe(2);
    expect(printed.join("")).toContain("goals file is invalid");
  });
});
