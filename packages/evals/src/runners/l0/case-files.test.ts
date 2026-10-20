import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readCaseFiles } from "../../cases/load";
import { checkCaseFiles } from "./case-files";

const GOOD = `id: interpret.utterance/good-one
task: interpret.utterance
tags: [lang:en]
input: { utterance: hello }
expect: { intent: question }
graders: [schema]
`;

const BAD = `id: not-a-valid-id
task: interpret.utterance
tags: []
input: { utterance: hello }
expect: {}
graders: [schema]
`;

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "l0-cases-"));
  await mkdir(join(dir, "cases"), { recursive: true });
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("checkCaseFiles", () => {
  it("passes a valid case with no rule ids", async () => {
    await writeFile(join(dir, "cases", "good.yaml"), GOOD);
    const results = checkCaseFiles(await readCaseFiles(dir));
    expect(results).toHaveLength(1);
    expect(results[0]).toEqual({ id: "case-schema:interpret.utterance/good-one", pass: true, score: 1, details: "ok" });
  });

  it("fails an invalid case with the case.schema rule id and the issue details", async () => {
    await writeFile(join(dir, "cases", "bad.yaml"), BAD);
    const [result] = checkCaseFiles(await readCaseFiles(dir));
    expect(result?.pass).toBe(false);
    expect(result?.score).toBe(0);
    expect(result?.id).toBe("case-schema:bad.yaml");
    expect(result?.ruleIds).toEqual(["case.schema"]);
    expect(result?.details).toContain("id");
  });

  it("reports unparseable YAML as a failure instead of throwing", async () => {
    await writeFile(join(dir, "cases", "broken.yaml"), "id: [unclosed\n  : :");
    const [result] = checkCaseFiles(await readCaseFiles(dir));
    expect(result?.pass).toBe(false);
    expect(result?.ruleIds).toEqual(["case.schema"]);
  });

  it("returns one result per file, mixing good and bad", async () => {
    await writeFile(join(dir, "cases", "good.yaml"), GOOD);
    await writeFile(join(dir, "cases", "bad.yaml"), BAD);
    const results = checkCaseFiles(await readCaseFiles(dir));
    expect(results.map((r) => r.pass).sort()).toEqual([false, true]);
  });

  it("an empty list yields no results", () => {
    expect(checkCaseFiles([])).toEqual([]);
  });
});
