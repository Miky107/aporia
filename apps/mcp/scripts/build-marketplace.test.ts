import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { claudeCatalog, MAIN_CATALOG, MAIN_CODEX_CATALOG } from "./build-marketplace.js";

const REPO_ROOT = join(fileURLToPath(import.meta.url), "..", "..", "..", "..");

describe("main-branch Claude catalog", () => {
  it("matches the committed .claude-plugin/marketplace.json", () => {
    const committed: unknown = JSON.parse(
      readFileSync(join(REPO_ROOT, ".claude-plugin", "marketplace.json"), "utf8"),
    );
    expect(committed).toEqual(MAIN_CATALOG);
  });
});

describe("main-branch Codex catalog", () => {
  const committed: unknown = JSON.parse(
    readFileSync(join(REPO_ROOT, ".agents", "plugins", "marketplace.json"), "utf8"),
  );

  it("matches the committed .agents/plugins/marketplace.json", () => {
    expect(committed).toEqual(MAIN_CODEX_CATALOG);
  });

  // Codex resolves only these sources and silently skips any other entry, such as Claude's "github".
  it("uses only sources Codex resolves, each with policy and category", () => {
    for (const plugin of MAIN_CODEX_CATALOG.plugins) {
      expect(["local", "url", "git-subdir", "npm"]).toContain(plugin.source.source);
      expect(plugin.policy.installation).toBe("AVAILABLE");
      expect(plugin.policy.authentication).toBeTruthy();
      expect(plugin.category).toBeTruthy();
    }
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
