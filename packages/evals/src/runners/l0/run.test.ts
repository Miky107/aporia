import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CONTRACTS_DIR } from "../../paths";
import { runL0 } from "./run";

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "l0-run-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("runL0 on the real contracts", () => {
  it("passes every primitive example and every template", async () => {
    const report = await runL0(CONTRACTS_DIR);
    expect(report.level).toBe("l0");
    expect(report.results.length).toBeGreaterThan(0);
    expect(report.results.filter((result) => !result.pass)).toEqual([]);
    expect(report.results.some((result) => result.id.startsWith("template:"))).toBe(true);
    expect(report.results.some((result) => result.id.startsWith("primitive:"))).toBe(true);
  });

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
    expect(report.results).toHaveLength(1);
    expect(report.results[0]?.pass).toBe(false);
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
