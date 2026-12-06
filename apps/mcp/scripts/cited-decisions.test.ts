// Code that cites a decision states the rule beside it, and no comment points at a document the repository does not have.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const repo = fileURLToPath(new URL("../../..", import.meta.url));
const SKIPPED = new Set([
  "node_modules",
  ".git",
  "dist",
  "generated",
  "__golden__",
  "__snapshots__",
]);
const SOURCE = /\.(?:ts|tsx|mjs|js|yaml|md)$/;

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (SKIPPED.has(entry.name)) return [];
    const path = join(dir, entry.name);
    return entry.isDirectory() ? files(path) : SOURCE.test(entry.name) ? [path] : [];
  });

const ROOTS = ["apps", "packages", "contracts", "tools"].map((name) => join(repo, name));
const sources = ROOTS.flatMap(files).filter((path) => !path.endsWith("cited-decisions.test.ts"));
const text = (path: string): string => readFileSync(path, "utf8");

const RULES: readonly (readonly [RegExp, string])[] = [
  [/decision 002\b/g, "decision 002: the view only draws and never speaks in the chat"],
  [/decision 003\b/g, "decision 003: one live figure, updated in place and kept live by polling"],
  [
    /decision 004\b/g,
    "decision 004: the newest card of a figure is live and earlier cards are history",
  ],
];

describe("cited decisions", () => {
  it("scans the repository's sources", () => {
    expect(sources.length).toBeGreaterThan(100);
  });
  it.each(RULES)("states the rule of %s in one line wherever it is cited", (pattern, rule) => {
    const bare = sources.flatMap((path) =>
      [...text(path).matchAll(pattern)]
        .filter(
          (hit) =>
            !text(path)
              .slice(hit.index, hit.index + rule.length)
              .includes(rule),
        )
        .map(() => path.slice(repo.length)),
    );
    expect(bare).toEqual([]);
  });
  it("cites no ADR-029, ADR-033 or R-05, whose files are not in the repository", () => {
    const dead = sources.filter((path) => /ADR-029|ADR-033|R-05\b/.test(text(path)));
    expect(dead.map((path) => path.slice(repo.length))).toEqual([]);
  });
});
