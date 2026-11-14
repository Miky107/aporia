import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { claudeCatalog, MAIN_CATALOG } from "./build-marketplace.js";

const REPO_ROOT = join(fileURLToPath(import.meta.url), "..", "..", "..", "..");

describe("main-branch Claude catalog", () => {
  it("matches the committed .claude-plugin/marketplace.json", () => {
    const committed: unknown = JSON.parse(
      readFileSync(join(REPO_ROOT, ".claude-plugin", "marketplace.json"), "utf8"),
    );
    expect(committed).toEqual(MAIN_CATALOG);
  });
});

describe("marketplace-branch Claude catalog", () => {
  // Claude Code installs a plugin declared in a project's .claude/settings.json only when its source is a path inside
  // the marketplace; an external source (github, git-subdir, npm) needs user settings. The README's project snippet
  // depends on this.
  it("lists every plugin by a relative path inside the branch", () => {
    for (const plugin of claudeCatalog.plugins) {
      expect(plugin.source).toMatch(/^\.\/plugins\/[a-z-]+$/);
    }
  });

  it("is the catalog the project snippet in the README enables", () => {
    const readme = readFileSync(join(REPO_ROOT, "README.md"), "utf8");
    const names = claudeCatalog.plugins.map(
      (plugin) => `"${plugin.name}@${claudeCatalog.name}": true`,
    );
    for (const name of names) expect(readme).toContain(name);
    expect(readme).toContain(`"${claudeCatalog.name}": { "source": { "source": "github"`);
  });
});
