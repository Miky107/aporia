import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CONTRACTS_DIR } from "../paths";
import { EXIT_FAIL, EXIT_PASS, EXIT_USAGE, main } from "./main";

interface Run {
  readonly code: number;
  readonly output: string;
}

async function run(argv: readonly string[]): Promise<Run> {
  const chunks: string[] = [];
  const code = await main(argv, (text) => {
    chunks.push(text);
  });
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
    const result = await run(["l0", "--contracts", CONTRACTS_DIR]);
    expect(result.code).toBe(EXIT_PASS);
    expect(result.output).toContain("## L0 contracts");
  });

  it("exits 0 for l1 with the fixture executor", async () => {
    const result = await run(["l1", "--executor", "fixture", "--contracts", CONTRACTS_DIR]);
    expect(result.code).toBe(EXIT_PASS);
    expect(result.output).toContain("1/1 passed");
  });

  it("exits 0 for l2 with no sessions and no driver", async () => {
    const result = await run(["l2", "--contracts", CONTRACTS_DIR]);
    expect(result.code).toBe(EXIT_PASS);
    expect(result.output).toContain("no SessionDriver configured");
  });

  it("prints JSON when asked for it", async () => {
    const result = await run(["l0", "--format", "json", "--contracts", CONTRACTS_DIR]);
    const parsed = JSON.parse(result.output) as { level: string };
    expect(parsed.level).toBe("l0");
  });

  it("passes the l1 gate at a lower threshold", async () => {
    const result = await run(["l1", "--executor", "fixture", "--threshold", "0.5"]);
    expect(result.code).toBe(EXIT_PASS);
  });
});

describe("main exit codes", () => {
  it("exits 2 with usage for an l1 call without an executor", async () => {
    const result = await run(["l1"]);
    expect(result.code).toBe(EXIT_USAGE);
    expect(result.output).toContain("l1 requires --executor");
    expect(result.output).toContain("usage: evals");
  });

  it("exits 2 for an unknown command", async () => {
    const result = await run(["l7"]);
    expect(result.code).toBe(EXIT_USAGE);
  });

  it("exits 2 and reports the message when a contracts folder cannot be read", async () => {
    const result = await run(["l0", "--contracts", join(dir, "absent")]);
    expect(result.code).toBe(EXIT_USAGE);
    expect(result.output.startsWith("evals failed: ")).toBe(true);
  });

  it("exits 1 when a primitive example fails its schema", async () => {
    await mkdir(join(dir, "schemas", "primitives"), { recursive: true });
    await writeFile(join(dir, "schemas", "scene-spec.schema.yaml"), "type: object\n");
    await writeFile(
      join(dir, "schemas", "primitives", "bad.yaml"),
      "type: bad\nprops: {}\nexamples:\n  - { type: other }\n",
    );
    const result = await run(["l0", "--contracts", dir]);
    expect(result.code).toBe(EXIT_FAIL);
    expect(result.output).toContain("FAIL");
  });

  it("exits 1 for l1 when a case has no fixture and the threshold is 1", async () => {
    await mkdir(join(dir, "evals", "cases"), { recursive: true });
    await writeFile(
      join(dir, "evals", "cases", "demo.yaml"),
      "id: demo.task/a\ntask: demo.task\ninput: {}\nexpect: { intent: meta }\ngraders: [field-match]\n",
    );
    const result = await run(["l1", "--executor", "fixture", "--contracts", dir]);
    expect(result.output).toContain("no fixture for demo.task/a");
    expect(result.code).toBe(EXIT_FAIL);
  });
});
