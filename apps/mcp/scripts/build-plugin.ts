// Packs the Claude plugin into dist/aporia-plugin.zip: the manifest, the Aporia skill, and the same self-contained server
// the extension ships (copied from the mcpb stage), started through .mcp.json. Chat on claude.ai and in the desktop app
// loads the skill and ignores the local server (that one comes from the .mcpb extension); Cowork and Claude Code load
// both. Run `pnpm mcpb` and `pnpm skill` first. The archive is written with the system `zip`.
import { execFileSync } from "node:child_process";
import { cp, mkdir, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { packageRoot } from "../src/guide/playbooks.js";
import { releaseVersion } from "./release-version.js";

const ROOT = packageRoot(fileURLToPath(import.meta.url));
const MCPB_STAGE = join(ROOT, "dist", "mcpb");
const STAGE = join(ROOT, "dist", "plugin");
const OUT = join(ROOT, "dist", "aporia-plugin.zip");
/** What the server reads at runtime, relative to the mcpb stage; manifest.json is the extension's own and stays out. */
const SERVER_FILES = ["server", "node_modules", "playbooks", "library", "dist", "package.json"];

const README = `# Aporia

Aporia turns a goal (learn an idea, test a hypothesis, build or diagnose something) into a conversation where you
predict before you see. Claude asks one question at a time, records your answer in your own words, and only then
reveals the figure: a drawing, a 3D object or a simulation computed from a model, never a verdict.

## Install

In Claude Code: \`/plugin install aporia --marketplace miguelcsx/aporia\`. In Claude Desktop or claude.ai: Customize >
Plugins > Add marketplace, enter \`miguelcsx/aporia\`, then install Aporia.

## Use it

Tell Claude what you want to understand or solve. It starts a project with aporia_begin, asks, shows figures with
aporia_show and tells you your progress in words.

## Data

Projects are files on your computer under ~/.aporia/projects. The plugin sends nothing anywhere else; what you write
reaches Claude like any conversation.
`;

function manifestOf(version: string): object {
  return {
    name: "aporia",
    displayName: "Aporia",
    version,
    description:
      "Learn, discover, create, build or diagnose by predicting before seeing: the Aporia method as a skill, with its figures and project memory.",
    author: { name: "Miguel Cárdenas" },
    license: "UNLICENSED",
  };
}

const MCP_CONFIG = {
  mcpServers: {
    aporia: { command: "node", args: ["${CLAUDE_PLUGIN_ROOT}/server/main.js"] },
  },
};

async function requireBuilt(path: string, hint: string): Promise<void> {
  await stat(path).catch(() => {
    throw new Error(`${path} is missing: run ${hint} first`);
  });
}

async function main(): Promise<void> {
  await requireBuilt(join(MCPB_STAGE, "server", "main.js"), "pnpm mcpb");
  await requireBuilt(join(ROOT, "skills", "aporia", "SKILL.md"), "pnpm skill");
  const version = await releaseVersion(ROOT);

  await rm(STAGE, { recursive: true, force: true });
  await mkdir(join(STAGE, ".claude-plugin"), { recursive: true });
  await writeFile(
    join(STAGE, ".claude-plugin", "plugin.json"),
    `${JSON.stringify(manifestOf(version), null, 2)}\n`,
  );
  await writeFile(join(STAGE, ".mcp.json"), `${JSON.stringify(MCP_CONFIG, null, 2)}\n`);
  await writeFile(join(STAGE, "README.md"), README);
  await cp(join(ROOT, "skills"), join(STAGE, "skills"), { recursive: true });
  for (const name of SERVER_FILES)
    await cp(join(MCPB_STAGE, name), join(STAGE, name), { recursive: true });

  await rm(OUT, { force: true });
  execFileSync("zip", ["-qrX", OUT, ".", "-x", "*.DS_Store"], { cwd: STAGE });
  const { size } = await stat(OUT);
  console.log(`plugin written to ${OUT} (${String(Math.round(size / 1024))} KB)`);
}

main().catch((error: unknown) => {
  console.error(`build-plugin failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
