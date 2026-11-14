import { PRODUCT_DESCRIPTION } from "./guidance.js";
// Packs the Claude plugin into dist/aporia-plugin.zip: the manifest, the Aporia skill, and the same self-contained server
// the extension ships (copied from the mcpb stage), started through .mcp.json by the launcher, which runs this platform's
// executable from the GitHub release and falls back to that server on Node (scripts/launcher-stage.ts). Chat on claude.ai and in the desktop app
// loads the skill and ignores the local server (that one comes from the .mcpb extension); Cowork and Claude Code load
// both. Run `pnpm mcpb` and `pnpm skill` first. The archive is written with the system `zip`.
import { execFileSync } from "node:child_process";
import { cp, mkdir, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { packageRoot } from "../src/guide/playbooks.js";
import { LAUNCHER, stageLauncher } from "./launcher-stage.js";
import { releaseVersion } from "./release-version.js";

const ROOT = packageRoot(fileURLToPath(import.meta.url));
const MCPB_STAGE = join(ROOT, "dist", "mcpb");
const STAGE = join(ROOT, "dist", "plugin");
const OUT = join(ROOT, "dist", "aporia-plugin.zip");
/** What the server reads at runtime, relative to the mcpb stage; manifest.json is the extension's own and stays out. */
const SERVER_FILES = [
  "server",
  "node_modules",
  "playbooks",
  "library",
  "dist",
  "licenses",
  "package.json",
];

const README = `# Aporia

Aporia helps you work toward a goal through explanations, useful attempts and interactive figures.
It adapts to your questions, keeps the reasoning in project memory and uses predictions when they help.
Figures expose relationships through drawings, 3D objects or simulations; the conversation carries the explanation.

## Install

In Claude Code: \`/plugin install aporia --marketplace miguelcsx/aporia\`. In Claude Desktop or claude.ai: Customize >
Plugins > Add marketplace, enter \`miguelcsx/aporia\`, then install Aporia.

## Use it

Tell Claude what you want to understand or solve. It starts a project with aporia_begin, asks, shows figures with
aporia_show and tells you your progress in words.

## Requirements

None on macOS and Linux: on first start the plugin downloads Aporia's executable for your computer from the GitHub
release, checks its SHA-256 and keeps it with the plugin's data. Claude connects at once meanwhile: with Node 22 or
newer the bundled server serves that first session, and without Node the plugin answers from files it ships until the
executable is ready. Offline, or on another system, it runs the bundled server with Node 22 or newer.

## Data

Projects are files on your computer under ~/.aporia/projects. The plugin sends nothing anywhere else; what you write
reaches Claude like any conversation.
`;

function manifestOf(version: string): object {
  return {
    name: "aporia",
    displayName: "Aporia",
    version,
    description: PRODUCT_DESCRIPTION,
    author: { name: "Miguel Cárdenas" },
    license: "UNLICENSED",
  };
}

const MCP_CONFIG = {
  mcpServers: {
    aporia: { command: "sh", args: [`\${CLAUDE_PLUGIN_ROOT}/${LAUNCHER}`] },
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
  if (!(await stageLauncher(ROOT, STAGE, version)))
    console.warn("dist/bin/SHA256SUMS is missing: the plugin will run the server with Node");

  await rm(OUT, { force: true });
  execFileSync("zip", ["-qrX", OUT, ".", "-x", "*.DS_Store"], { cwd: STAGE });
  const { size } = await stat(OUT);
  console.log(`plugin written to ${OUT} (${String(Math.round(size / 1024))} KB)`);
}

main().catch((error: unknown) => {
  console.error(`build-plugin failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
