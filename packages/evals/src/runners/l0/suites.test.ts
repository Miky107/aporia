import { describe, expect, it } from "vitest";
import { defineCase } from "../../cases/define-case";
import type { SuiteFile } from "../../suites/load";
import { SuiteSchema } from "../../suites/schema";
import type { PromptFile } from "./prompts";
import { checkSuites } from "./suites";

const suite = SuiteSchema.parse({ id: "demo", task: "demo", owner: "mcs", critical: true, gate: "pr", pins: { promptVersion: 2 } });
const suiteFile: SuiteFile = { file: "demo.yaml", name: "demo", suite };
const evalCase = defineCase({ id: "demo/a", task: "demo", tags: ["t"], input: {}, expect: {}, graders: ["schema"] });
const orphan = defineCase({ id: "lost/a", task: "lost", tags: ["t"], input: {}, expect: {}, graders: ["schema"] });

function prompt(over: Partial<{ evalSuite: string; promptVersion: number }> = {}): PromptFile {
  return { ok: true, prompt: { file: "p.yaml", id: "demo.prompt", kind: "task", promptVersion: 2, evalSuite: "demo", ...over } };
}

const failures = (results: { pass: boolean; id: string }[]) => results.filter((r) => !r.pass).map((r) => r.id);

describe("checkSuites", () => {
  it("passes a consistent set and notes the golden hash", () => {
    const { results, notes } = checkSuites({ suites: [suiteFile], cases: [evalCase], prompts: [prompt()] });
    expect(failures(results)).toEqual([]);
    expect(notes[0]).toMatch(/^goldenHash demo: [0-9a-f]{64} \(1 cases\)$/);
  });

  it("fails when fewer than minCases are selected", () => {
    const { results } = checkSuites({ suites: [suiteFile], cases: [], prompts: [] });
    expect(failures(results)).toEqual(["suite:demo"]);
  });

  it("fails on a missing evalSuite and on a pin mismatch", () => {
    expect(failures(checkSuites({ suites: [suiteFile], cases: [evalCase], prompts: [prompt({ evalSuite: "gone" })] }).results)).toEqual(["prompt-suite:demo.prompt"]);
    expect(failures(checkSuites({ suites: [suiteFile], cases: [evalCase], prompts: [prompt({ promptVersion: 1 })] }).results)).toEqual(["prompt-suite:demo.prompt"]);
  });

  it("ignores prompts without evalSuite and reports unreadable ones", () => {
    const fragment: PromptFile = { ok: true, prompt: { file: "f.yaml", id: "frag", kind: "fragment", promptVersion: undefined, evalSuite: undefined } };
    const broken: PromptFile = { ok: false, file: "/x/bad.yaml", error: "oops" };
    expect(failures(checkSuites({ suites: [suiteFile], cases: [evalCase], prompts: [fragment, broken] }).results)).toEqual(["prompt:bad.yaml"]);
  });

  it("flags orphan cases and invalid suite files", () => {
    const bad: SuiteFile = { file: "bad.yaml", name: "bad", error: "nope" };
    const { results } = checkSuites({ suites: [suiteFile, bad], cases: [evalCase, orphan], prompts: [] });
    expect(failures(results).sort()).toEqual(["case-orphan:lost/a", "suite:bad"]);
  });
});
