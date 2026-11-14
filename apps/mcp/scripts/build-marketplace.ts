import { PRODUCT_DESCRIPTION } from "./guidance.js";
// Stages a complete Git marketplace for Claude and Codex. CI publishes this directory as the `marketplace` branch, and
// people install from GitHub with no zip and no npm:
// - Codex (public repo):  codex plugin marketplace add miguelcsx/aporia --ref marketplace
// - Codex (private repo): codex plugin marketplace add git@github.com:miguelcsx/aporia.git --ref marketplace
// - Claude: add the repository miguelcsx/aporia as a marketplace (its main branch points here; see MAIN_CATALOG).
// One plugin folder serves both hosts: Codex reads plugin.json and mcp.json, Claude reads .claude-plugin/plugin.json and
// .mcp.json, and both start the same bundled server. Run `pnpm plugin` first (it stages the Claude manifests).
import { cp, mkdir, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { packageRoot } from "../src/guide/playbooks.js";
import { buildCodexPlugin, CODEX_STAGE } from "./build-codex-plugin.js";

const ROOT = packageRoot(fileURLToPath(import.meta.url));
const OUT = join(ROOT, "dist", "github-marketplace");
const CLAUDE_STAGE = join(ROOT, "dist", "plugin");
const PLUGIN_DIR = join(OUT, "plugins", "aporia");
const OWNER = { name: "Miguel Cárdenas", url: "https://github.com/miguelcsx" };
const DESCRIPTION = PRODUCT_DESCRIPTION;

const codexCatalog = {
  name: "aporia",
  interface: { displayName: "Aporia" },
  plugins: [
    {
      name: "aporia",
      source: { source: "local", path: "./plugins/aporia" },
      policy: { installation: "AVAILABLE", authentication: "ON_INSTALL" },
      category: "Education",
    },
  ],
};

/**
 * Claude's catalog on this branch, for `claude plugin marketplace add miguelcsx/aporia#marketplace` and for a project's
 * `.claude/settings.json` (`extraKnownMarketplaces` with `ref: "marketplace"` or a `marketplace-v<version>` tag). The
 * plugin is a relative path, the only kind Claude Code installs from project settings.
 */
export const claudeCatalog = {
  name: "aporia",
  description: DESCRIPTION,
  owner: OWNER,
  plugins: [{ name: "aporia", source: "./plugins/aporia", category: "education" }],
};

/**
 * Claude's catalog on the main branch (the repository root's .claude-plugin/marketplace.json), so adding the repository
 * with no ref, as claude.ai's Add marketplace does, installs the built plugin from this branch. Written here only so
 * `pnpm marketplace` can check it matches; it is committed by hand. Its source is external (git-subdir), so Claude Code
 * installs it only from user settings; project settings use the marketplace branch, whose catalog is relative.
 */
export const MAIN_CATALOG = {
  name: "aporia",
  description: DESCRIPTION,
  owner: OWNER,
  plugins: [
    {
      name: "aporia",
      description: DESCRIPTION,
      category: "education",
      source: {
        source: "git-subdir",
        url: "miguelcsx/aporia",
        path: "plugins/aporia",
        ref: "marketplace",
      },
    },
  ],
};

/**
 * Codex's catalog on the main branch (the repository root's .agents/plugins/marketplace.json), so
 * `codex plugin marketplace add miguelcsx/aporia` with no ref installs the built plugin from the marketplace branch.
 * Codex accepts only local, url, git-subdir and npm sources and skips an entry it cannot resolve, so this one is a
 * git-subdir with a full clone URL. Committed by hand like MAIN_CATALOG; the test keeps the two equal.
 */
export const MAIN_CODEX_CATALOG = {
  ...codexCatalog,
  plugins: codexCatalog.plugins.map((plugin) => ({
    ...plugin,
    source: {
      source: "git-subdir",
      url: "https://github.com/miguelcsx/aporia.git",
      path: "./plugins/aporia",
      ref: "marketplace",
    },
  })),
};

const README = `# Aporia plugin marketplace

Generated from https://github.com/miguelcsx/aporia by CI. Do not edit by hand.

- Codex, public repo: \`codex plugin marketplace add miguelcsx/aporia --ref marketplace\`.
- Codex, private repo: \`codex plugin marketplace add git@github.com:miguelcsx/aporia.git --ref marketplace\`.
- Then install with \`codex plugin add aporia@aporia\`.
- Claude (Desktop, claude.ai, Code): add the repository \`miguelcsx/aporia\` as a plugin marketplace and install \`aporia\`.
- Claude Code project settings: declare \`{"source": "github", "repo": "miguelcsx/aporia", "ref": "marketplace"}\` in
  \`extraKnownMarketplaces\` (or a \`marketplace-v<version>\` tag to pin a release) and enable \`aporia@aporia\`.
- The plugin's launcher downloads the server executable from the GitHub release named by \`plugins/aporia/server/VERSION\`.
`;

const json = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;

/** Adds Claude's manifest and server config to the shared plugin folder. */
async function addClaudeManifests(): Promise<void> {
  await stat(join(CLAUDE_STAGE, ".claude-plugin", "plugin.json")).catch(() => {
    throw new Error(`${CLAUDE_STAGE} is missing: run pnpm plugin first`);
  });
  await cp(join(CLAUDE_STAGE, ".claude-plugin"), join(PLUGIN_DIR, ".claude-plugin"), {
    recursive: true,
  });
  await cp(join(CLAUDE_STAGE, ".mcp.json"), join(PLUGIN_DIR, ".mcp.json"));
  await cp(join(CLAUDE_STAGE, "README.md"), join(PLUGIN_DIR, "README.md"));
}

async function main(): Promise<void> {
  await buildCodexPlugin();
  await rm(OUT, { recursive: true, force: true });
  await mkdir(join(OUT, ".agents", "plugins"), { recursive: true });
  await mkdir(join(OUT, ".claude-plugin"), { recursive: true });
  await cp(CODEX_STAGE, PLUGIN_DIR, { recursive: true });
  await addClaudeManifests();
  await writeFile(join(OUT, ".agents", "plugins", "marketplace.json"), json(codexCatalog));
  await writeFile(join(OUT, ".claude-plugin", "marketplace.json"), json(claudeCatalog));
  await writeFile(join(OUT, "README.md"), README);
  console.log(`GitHub marketplace written to ${OUT}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error: unknown) => {
    console.error(
      `build-marketplace failed: ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exitCode = 1;
  });
}
