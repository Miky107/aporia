import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { MAIN_CATALOG } from "./build-marketplace.js";

const REPO_ROOT = join(fileURLToPath(import.meta.url), "..", "..", "..", "..");

describe("main-branch Claude catalog", () => {
  it("matches the committed .claude-plugin/marketplace.json", () => {
    const committed: unknown = JSON.parse(
      readFileSync(join(REPO_ROOT, ".claude-plugin", "marketplace.json"), "utf8"),
    );
    expect(committed).toEqual(MAIN_CATALOG);
  });
});
