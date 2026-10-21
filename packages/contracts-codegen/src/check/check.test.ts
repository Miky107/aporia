import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { build, check, type Paths } from "../commands.js";
import { createContext } from "../generators/types.js";
import { readGenerated } from "../io/files.js";
import { FIXTURE_CTX } from "../testing/contexts.js";
import { diffFiles } from "./diff.js";
import { missingExamples, validateExamples } from "./examples.js";
import type { ZodType } from "zod";
import { z } from "zod";

const HERE = dirname(fileURLToPath(import.meta.url));
const dirs: string[] = [];
const out = (): string => {
  const dir = mkdtempSync(join(tmpdir(), "codegen-out-"));
  dirs.push(dir);
  return dir;
};
afterEach(() => {
  vi.restoreAllMocks();
  dirs.splice(0).forEach((d) => {
    rmSync(d, { recursive: true, force: true });
  });
});

describe("diffFiles", () => {
  it("is empty when equal and describes changed, added and removed files otherwise", () => {
    expect(diffFiles(new Map([["a", "x\n"]]), new Map([["a", "x\n"]]))).toEqual([]);
    const diffs = diffFiles(
      new Map([
        ["a", "new\n"],
        ["b", "b\n"],
      ]),
      new Map([
        ["a", "old\n"],
        ["c", "c\n"],
      ]),
    );
    expect(diffs).toHaveLength(3);
    expect(diffs[0]).toContain("-old");
    expect(diffs[0]).toContain("+new");
  });
});

describe("validateExamples", () => {
  const reg = (
    schema: ZodType,
  ): { SCHEMAS: Record<string, ZodType>; PRIMITIVE_PROPS_SCHEMAS: Record<string, ZodType> } => ({
    SCHEMAS: {
      SceneSpec: z.unknown(),
      Widget: schema,
      GraphNode: z.unknown(),
      GraphEdge: z.unknown(),
      Progression: z.unknown(),
      TurnPlan: z.unknown(),
    },
    PRIMITIVE_PROPS_SCHEMAS: {
      dot: z.strictObject({ at: z.array(z.number()).optional(), size: z.number().optional() }),
    },
  });

  it("passes valid examples and reports invalid ones with their path", () => {
    expect(validateExamples(FIXTURE_CTX, reg(z.unknown()))).toEqual([]);
    const problems = validateExamples(FIXTURE_CTX, reg(z.object({ size: z.string() })));
    expect(problems[0]).toMatch(/widget\.schema\.yaml examples\[0\] size:/);
  });

  it("reports unknown schemas and bad primitive examples", () => {
    const problems = validateExamples(FIXTURE_CTX, {
      SCHEMAS: {},
      PRIMITIVE_PROPS_SCHEMAS: { dot: z.strictObject({ size: z.number() }) },
    });
    expect(problems.some((p) => p.includes("no generated schema found"))).toBe(true);
    expect(problems.some((p) => p.startsWith("primitives/dot examples[0]"))).toBe(true);
  });

  it("warns about schemas without examples", () => {
    expect(missingExamples(FIXTURE_CTX)).toEqual([]);
  });
});

describe("build and check commands", () => {
  const paths = (outDir: string): Paths => ({
    contractsDir: join(HERE, "..", "__fixtures__", "contracts"),
    outDir,
    scratchRoot: join(HERE, "..", "..", ".tmp"),
  });

  it("build then check passes; edited, deleted and stray files are drift", async () => {
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const dir = out();
    expect(await build(paths(dir))).toBe(0);
    expect(await check(paths(dir))).toBe(0);
    writeFileSync(join(dir, "templates.ts"), "// tampered\n");
    expect(await check(paths(dir))).toBe(1);
    expect(errors.mock.calls.flat().join("\n")).toContain("DRIFT");
    expect(await build(paths(dir))).toBe(0);
    expect(readGenerated(dir).get("templates.ts")).toContain("GENERATED");
    expect(await check(paths(dir))).toBe(0);
  });

  it("check fails when nothing has been generated yet", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await check(paths(join(out(), "absent")))).toBe(1);
  });

  it("check fails on an invalid contract example", async () => {
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const contracts = out();
    const { cpSync } = await import("node:fs");
    cpSync(join(HERE, "..", "__fixtures__", "contracts"), contracts, { recursive: true });
    writeFileSync(
      join(contracts, "schemas", "primitives", "dot.yaml"),
      (await import("node:fs"))
        .readFileSync(join(contracts, "schemas", "primitives", "dot.yaml"), "utf8")
        .replace("at: [1, 2]", "at: [1, x]"),
    );
    const p = { ...paths(out()), contractsDir: contracts };
    await build(p);
    expect(await check(p)).toBe(1);
    expect(errors.mock.calls.flat().join("\n")).toContain("INVALID EXAMPLES");
    expect(createContext(contracts).contractsDir).toBe(contracts);
  });
});
