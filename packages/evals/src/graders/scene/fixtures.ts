import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** Loads a JSON fixture of the evals package (test helper). */
export function loadFixture(task: string, name: string): Record<string, unknown> {
  const url = new URL(`../../../fixtures/${task}/${name}.json`, import.meta.url);
  return JSON.parse(readFileSync(fileURLToPath(url), "utf8")) as Record<string, unknown>;
}
