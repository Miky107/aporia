// Builds a portable Codex/ChatGPT Desktop plugin from the same self-contained stage as the Claude MCPB.
// No Aporia npm publication is needed: GitHub Releases and the generated marketplace carry the runtime.
import { execFileSync } from "node:child_process";
import { cp, mkdir, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { packageRoot } from "../src/guide/playbooks.js";
import { releaseVersion } from "./release-version.js";

const ROOT = packageRoot(fileURLToPath(import.meta.url));
const MCPB_STAGE = join(ROOT, "dist", "mcpb");
export const CODEX_STAGE = join(ROOT, "dist", "codex-plugin");
const OUT = join(ROOT, "dist", "aporia-codex-plugin.zip");
const SERVER_FILES = ["server", "node_modules", "playbooks", "library", "dist", "package.json"];

const manifestOf = (version: string): object => ({
  $schema: "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
  name: "aporia",
  version,
  description:
    "Learn, discover, create, build or diagnose by predicting before seeing, with interactive figures and local project memory.",
  author: { name: "Miguel Cárdenas" },
  repository: "https://github.com/miguelcsx/aporia",
  keywords: ["learning", "visualization", "mcp", "mcp-apps"],
  extensions: {
    "com.openai": {
      requires_local_executor: true,
      onboardingSkill: "./skills/aporia/SKILL.md",
      interface: {
        displayName: "Aporia",
        shortDescription: "Understand by predicting before seeing.",
        longDescription:
          "A local-first method for learning and problem solving with interactive figures and project memory.",
        developerName: "Miguel Cárdenas",
        category: "Education",
        capabilities: ["Read", "Write"],
      },
    },
  },
});

const mcpConfig = {
  $schema: "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json",
  mcpServers: {
    aporia: {
      type: "stdio",
      command: "node",
      args: ["${PLUGIN_ROOT}/server/main.js"],
      cwd: "${PLUGIN_ROOT}",
    },
  },
};

async function requireBuilt(path: string, hint: string): Promise<void> {
  await stat(path).catch(() => {
    throw new Error(`${path} is missing: run ${hint} first`);
  });
}

export async function buildCodexPlugin(): Promise<void> {
  await requireBuilt(join(MCPB_STAGE, "server", "main.js"), "pnpm mcpb");
  await requireBuilt(join(ROOT, "skills", "aporia", "SKILL.md"), "pnpm skill");
  const version = await releaseVersion(ROOT);

  await rm(CODEX_STAGE, { recursive: true, force: true });
  await mkdir(CODEX_STAGE, { recursive: true });
  await writeFile(
    join(CODEX_STAGE, "plugin.json"),
    `${JSON.stringify(manifestOf(version), null, 2)}\n`,
  );
  await writeFile(join(CODEX_STAGE, "mcp.json"), `${JSON.stringify(mcpConfig, null, 2)}\n`);
  await cp(join(ROOT, "skills"), join(CODEX_STAGE, "skills"), { recursive: true });
  for (const name of SERVER_FILES)
    await cp(join(MCPB_STAGE, name), join(CODEX_STAGE, name), { recursive: true });

  await rm(OUT, { force: true });
  execFileSync("zip", ["-qrX", OUT, ".", "-x", "*.DS_Store"], { cwd: CODEX_STAGE });
  const { size } = await stat(OUT);
  console.log(`Codex plugin written to ${OUT} (${String(Math.round(size / 1024))} KB)`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  buildCodexPlugin().catch((error: unknown) => {
    console.error(
      `build-codex-plugin failed: ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exitCode = 1;
  });
}
