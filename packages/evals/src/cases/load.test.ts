import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CONTRACTS_DIR } from "../paths";
import { loadCases, parseCase } from "./load";

const HEDGE_FILE = join(CONTRACTS_DIR, "evals", "cases", "interpret.utterance.hedge-es-001.yaml");
const EVALS_DIR = join(CONTRACTS_DIR, "evals");

const CASE_YAML = (id: string, task: string) =>
  `id: ${id}\ntask: ${task}\ntags: [t]\ninput: { text: hello }\nexpect: { intent: meta }\ngraders: [field-match]\n`;

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "cases-load-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("parseCase on the real hedge case", () => {
  it("parses the committed contract file", async () => {
    const evalCase = parseCase(await readFile(HEDGE_FILE, "utf8"), HEDGE_FILE);
    expect(evalCase.id).toBe("interpret.utterance/hedge-es-001");
    expect(evalCase.task).toBe("interpret.utterance");
    expect(evalCase.tags).toContain("lang:es");
    expect(evalCase.graders).toEqual(["schema", "expect"]);
    expect(evalCase.rev).toBe(2);
    expect(evalCase.expect["prediction.value"]).toBe("up");
  });

  it("names the source file in the error for an invalid case", () => {
    expect(() => parseCase("id: nope\ntask: x\n", "inline.yaml")).toThrow(/Invalid eval case inline\.yaml/);
  });
});

describe("loadCases", () => {
  it("loads the real evals folder including the hedge case", async () => {
    const cases = await loadCases(EVALS_DIR);
    expect(cases.map((evalCase) => evalCase.id)).toContain("interpret.utterance/hedge-es-001");
  });

  it("loads nested case folders and skips the sessions folder", async () => {
    await mkdir(join(dir, "cases", "deep"), { recursive: true });
    await mkdir(join(dir, "sessions"), { recursive: true });
    await writeFile(join(dir, "cases", "deep", "a.yaml"), CASE_YAML("demo/a", "demo"));
    await writeFile(join(dir, "sessions", "s.yaml"), "not a case at all");
    const cases = await loadCases(dir);
    expect(cases.map((evalCase) => evalCase.id)).toEqual(["demo/a"]);
  });

  it("rejects two files that declare the same case id", async () => {
    await writeFile(join(dir, "one.yaml"), CASE_YAML("demo/a", "demo"));
    await writeFile(join(dir, "two.yaml"), CASE_YAML("demo/a", "demo"));
    await expect(loadCases(dir)).rejects.toThrow("Duplicate eval case id demo/a");
  });
});

describe("loadCases skips suite files", () => {
  it("ignores the suites folder and suite.schema.yaml", async () => {
    await mkdir(join(dir, "suites"), { recursive: true });
    await writeFile(join(dir, "suites", "s.yaml"), "id: s\n");
    await writeFile(join(dir, "suite.schema.yaml"), "$schema: x\n");
    await writeFile(join(dir, "a.yaml"), CASE_YAML("demo/a", "demo"));
    expect((await loadCases(dir)).map((evalCase) => evalCase.id)).toEqual(["demo/a"]);
  });

  it("returns no cases for a missing folder", async () => {
    expect(await loadCases(join(dir, "nope"))).toEqual([]);
  });
});
