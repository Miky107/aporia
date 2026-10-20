import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { computeHash } from "@aporia/contracts-codegen/src/prompts/canonical";
import type { PromptFile } from "@aporia/contracts-codegen/src/prompts/load";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { checkPromptsWithCodegen, groupPromptProblems } from "./prompt-validation";

const base = (): PromptFile => ({
  id: "demo.task",
  purpose: "demo",
  kind: "task",
  tier: "economy",
  promptVersion: 1,
  templateHash: "",
  evalSuite: "demo",
  text: "Say hello.",
});

const yamlOf = (prompt: PromptFile): string =>
  Object.entries(prompt)
    .map(([key, value]) => `${key}: ${JSON.stringify(value)}`)
    .join("\n");

let dir: string;

async function seed(prompt: PromptFile, withSuite: boolean): Promise<void> {
  await mkdir(join(dir, "prompts"), { recursive: true });
  await mkdir(join(dir, "schemas"), { recursive: true });
  await mkdir(join(dir, "evals", "suites"), { recursive: true });
  await writeFile(join(dir, "prompts", `${prompt.id}.yaml`), yamlOf(prompt));
  if (withSuite) await writeFile(join(dir, "evals", "suites", "demo.yaml"), "id: demo\n");
}

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "l0-prompts-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("groupPromptProblems", () => {
  it("no problems yields one passing result", () => {
    expect(groupPromptProblems([])).toEqual([{ id: "prompts:validate", pass: true, score: 1, details: "ok" }]);
  });

  it("groups problems by prompt file with the prompt.validate rule id", () => {
    const results = groupPromptProblems(["prompts/a.yaml: one", "prompts/a.yaml: two", "prompts/b.yaml: three", "stray"]);
    expect(results.map((r) => r.id)).toEqual(["prompts:a.yaml", "prompts:b.yaml", "prompts:prompts"]);
    expect(results[0]?.details).toBe("prompts/a.yaml: one; prompts/a.yaml: two");
    expect(results.every((r) => !r.pass && r.ruleIds?.[0] === "prompt.validate")).toBe(true);
  });
});

describe("checkPromptsWithCodegen", () => {
  it("passes vacuously when the contracts folder has no prompts directory", () => {
    expect(checkPromptsWithCodegen(dir)).toEqual([{ id: "prompts:validate", pass: true, score: 1, details: "ok" }]);
  });

  it("passes a prompt with a correct hash and an existing eval suite", async () => {
    const prompt = base();
    await seed({ ...prompt, templateHash: computeHash(prompt) }, true);
    expect(checkPromptsWithCodegen(dir)).toEqual([{ id: "prompts:validate", pass: true, score: 1, details: "ok" }]);
  });

  it("reports a stale hash and a missing eval suite as problems", async () => {
    await seed({ ...base(), templateHash: "sha256:stale" }, false);
    const results = checkPromptsWithCodegen(dir);
    expect(results).toHaveLength(1);
    expect(results[0]?.pass).toBe(false);
    expect(results[0]?.ruleIds).toEqual(["prompt.validate"]);
    expect(results[0]?.details).toContain("templateHash is stale");
    expect(results[0]?.details).toContain('evalSuite "demo" has no');
  });

  it("reports an unknown include", async () => {
    const prompt = { ...base(), run: { includes: ["ghost"] } };
    await seed({ ...prompt, templateHash: computeHash(prompt) }, true);
    const [result] = checkPromptsWithCodegen(dir);
    expect(result?.details).toContain('includes unknown prompt "ghost"');
  });

  it("turns a validator crash (malformed prompt) into a failing result instead of throwing", async () => {
    await mkdir(join(dir, "prompts"), { recursive: true });
    await writeFile(join(dir, "prompts", "broken.yaml"), "id: broken\n");
    const [result] = checkPromptsWithCodegen(dir);
    expect(result?.pass).toBe(false);
    expect(result?.ruleIds).toEqual(["prompt.validate"]);
    expect(result?.details).toContain("validator failed");
  });
});
