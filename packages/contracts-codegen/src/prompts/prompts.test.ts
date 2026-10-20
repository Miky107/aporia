import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createContext } from "../generators/types.js";
import { FIXTURE_CTX } from "../testing/contexts.js";
import { canonicalize, computeHash, normalizeText } from "./canonical.js";
import { fixHashes, withHash } from "./fix.js";
import { loadPrompts, type PromptFile } from "./load.js";
import { validatePrompts } from "./validate.js";

const base = (): PromptFile => {
  const first = loadPrompts(FIXTURE_CTX)[0];
  if (first === undefined) throw new Error("fixture has no prompts");
  return first.prompt;
};
const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function copyFixture(): string {
  const dir = mkdtempSync(join(tmpdir(), "prompts-"));
  dirs.push(dir);
  cpSync(FIXTURE_CTX.contractsDir, dir, { recursive: true });
  return dir;
}

describe("canonical hash", () => {
  it("normalizes line endings, trailing spaces and unicode form", () => {
    expect(normalizeText("a  \r\nb\t\n\n")).toBe("a\nb");
    expect(normalizeText("é")).toBe("é");
  });
  it("ignores trailing whitespace and key order, but not content", () => {
    const p = base();
    const spaced = { ...p, sections: { state: "Lang: {{lang}}   ", system: "Say hi.\r\n" } };
    expect(computeHash(spaced)).toBe(computeHash(p));
    expect(computeHash({ ...p, sections: { ...p.sections, system: "Say bye." } })).not.toBe(computeHash(p));
    expect(computeHash({ ...p, run: { temperature: 0.9 } })).not.toBe(computeHash(p));
  });
  it("ignores fields that do not change behaviour", () => {
    const p = base();
    expect(computeHash({ ...p, purpose: "other", templateHash: "x", promptVersion: 9 })).toBe(computeHash(p));
    expect(canonicalize(p)).toContain('"outputSchema":"../schemas/widget.schema.yaml"');
  });
});

describe("validatePrompts", () => {
  it("is clean for the fixture", () => {
    expect(validatePrompts(FIXTURE_CTX)).toEqual([]);
  });
  it("reports a stale hash and a missing eval suite", () => {
    const dir = copyFixture();
    const file = join(dir, "prompts", "demo.task.yaml");
    writeFileSync(file, readFileSync(file, "utf8").replace("Say hi.", "Say bye."));
    rmSync(join(dir, "evals", "suites", "demo.task.yaml"));
    const problems = validatePrompts(createContext(dir));
    expect(problems.some((p) => p.includes("templateHash is stale"))).toBe(true);
    expect(problems.some((p) => p.includes('evalSuite "demo.task"'))).toBe(true);
  });
  it("reports an unresolved schema ref and an unknown include", () => {
    const dir = copyFixture();
    const file = join(dir, "prompts", "demo.task.yaml");
    writeFileSync(file, readFileSync(file, "utf8").replace("widget.schema.yaml", "ghost.schema.yaml").replace("run: {", "run: { includes: [nope],"));
    const problems = validatePrompts(createContext(dir));
    expect(problems.some((p) => p.includes("unresolved schema ref"))).toBe(true);
    expect(problems.some((p) => p.includes('unknown prompt "nope"'))).toBe(true);
  });
});

describe("hash fixer", () => {
  it("rewrites the hash line, is idempotent, and inserts a missing line", () => {
    const dir = copyFixture();
    const ctx = createContext(dir);
    const file = join(dir, "prompts", "demo.task.yaml");
    writeFileSync(file, readFileSync(file, "utf8").replace("Say hi.", "Say bye."));
    expect(fixHashes(ctx)).toEqual(["demo.task.yaml"]);
    expect(validatePrompts(ctx).some((p) => p.includes("stale"))).toBe(false);
    expect(fixHashes(ctx)).toEqual([]);
    expect(withHash("promptVersion: 1\nid: x\n", "sha256:abc")).toBe('promptVersion: 1\ntemplateHash: "sha256:abc"\nid: x\n');
  });
});
