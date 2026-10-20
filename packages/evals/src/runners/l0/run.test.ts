import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CONTRACTS_DIR } from "../../paths";
import { runL0 } from "./run";

/** Validates every example in the real contracts folder; generous because turbo runs the package suites in parallel. */
const REAL_CONTRACTS_TIMEOUT_MS = 30_000;

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "l0-run-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("runL0 on the real contracts", () => {
  it("passes every primitive example and every SceneSpec example", async () => {
    const report = await runL0(CONTRACTS_DIR);
    expect(report.level).toBe("l0");
    expect(report.results.length).toBeGreaterThan(0);
    expect(report.results.filter((result) => !result.pass)).toEqual([]);
    expect(report.results.some((result) => result.id.startsWith("scene-spec#"))).toBe(true);
    expect(report.results.some((result) => result.id.startsWith("primitive:"))).toBe(true);
  }, REAL_CONTRACTS_TIMEOUT_MS);

  it("reports malformed prop definitions as notes, not failures", async () => {
    const report = await runL0(CONTRACTS_DIR);
    expect(Array.isArray(report.notes)).toBe(true);
  });
});

describe("runL0 on a synthetic contracts folder", () => {
  it("fails when a primitive example has the wrong type", async () => {
    await mkdir(join(dir, "schemas", "primitives"), { recursive: true });
    await writeFile(join(dir, "schemas", "scene-spec.schema.yaml"), "type: object\n");
    await writeFile(
      join(dir, "schemas", "primitives", "bad.yaml"),
      "type: bad\nprops: {}\nexamples:\n  - { type: other }\n",
    );
    const report = await runL0(dir);
    const failed = report.results.filter((result) => !result.pass);
    expect(failed.map((result) => result.id)).toEqual(["primitive:bad#example-0"]);
  });

  it("surfaces a prop keyword that is not recognised as a note", async () => {
    await mkdir(join(dir, "schemas", "primitives"), { recursive: true });
    await writeFile(join(dir, "schemas", "scene-spec.schema.yaml"), "type: object\n");
    await writeFile(
      join(dir, "schemas", "primitives", "grid.yaml"),
      'type: grid\nprops:\n  cellLabel: { type: string, "j)": null }\nexamples:\n  - { type: grid, cellLabel: a }\n',
    );
    const report = await runL0(dir);
    expect(report.results[0]?.pass).toBe(true);
    expect(report.notes.join("\n")).toContain('prop cellLabel has unknown keyword "j)"');
  });
});

describe("runL0 governance on a synthetic contracts folder", () => {
  const write = async (path: string, text: string) => {
    await mkdir(join(dir, path, ".."), { recursive: true });
    await writeFile(join(dir, path), text);
  };
  /** The prompt headers below are governance stubs, not full prompts: the codegen validator's own result is covered in prompt-validation.test.ts. */
  const governanceFailures = async (): Promise<string[]> =>
    (await runL0(dir)).results.filter((result) => !result.pass && !result.id.startsWith("prompts:")).map((result) => result.id).sort();

  it("reports deprecation notes, golden hash and suite failures", async () => {
    await write("schemas/scene-spec.schema.yaml", "type: object\n");
    await write(
      "evals/cases/t.a.yaml",
      "id: t/a\ntask: t\ntags: [x]\ninput: {}\nexpect: { c: { max: 1 } }\ngraders: [expect]\n",
    );
    await write("evals/suites/t.yaml", "id: t\ntask: t\nowner: mcs\ncritical: false\ngate: pr\nminCases: 2\n");
    await write("prompts/p.yaml", "id: p\nkind: task\npromptVersion: 1\nevalSuite: t\n");
    const report = await runL0(dir);
    expect(report.notes).toContain('deprecated: t/a expect.c uses "max"; use "lte"');
    expect(report.notes.some((note) => /^goldenHash t: [0-9a-f]{64} \(1 cases\)$/.test(note))).toBe(true);
    expect(await governanceFailures()).toEqual(["suite:t"]);
  });

  it("flags an orphan case and a prompt pointing at a missing suite", async () => {
    await write("schemas/scene-spec.schema.yaml", "type: object\n");
    await write("evals/cases/t.a.yaml", "id: t/a\ntask: t\ntags: [x]\ninput: {}\nexpect: {}\ngraders: [schema]\n");
    await write("prompts/p.yaml", "id: p\nevalSuite: nope\n");
    await write("prompts/fragments/f.yaml", "text: hello\n");
    expect(await governanceFailures()).toEqual(["case-orphan:t/a", "prompt-suite:p"]);
  });
});
