// Writes the files each host reads, under hosts/: an instruction file (AGENTS.md, GEMINI.md, Cursor, Copilot and Cline rules)
// and a config for the stdio server. Paths mirror where the host looks: project files at the top, personal files under user/.
// The server path is a placeholder to replace with the absolute path of dist/main.js on the machine. The instructions come
// from guidance.ts, the same text the Skill uses. Run with `pnpm --dir apps/mcp hosts`.
import { rm, mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { packageRoot } from "../src/guide/playbooks.js";
import { NOT_FOR, USE_WHEN } from "../src/guide/scope.js";
import { DESCRIPTION, OVERVIEW, ROUTING, MODE_CHECK } from "./guidance.js";

const ROOT = packageRoot(fileURLToPath(import.meta.url));
const OUT = join(ROOT, "hosts");
const SERVER_PATH = "/absolute/path/to/aporia/apps/mcp/dist/main.js";
const SERVER = { command: "node", args: [SERVER_PATH] };

interface HostFile {
  readonly path: string;
  readonly body: string;
}

/** Writes a file, creating its directory first. */
async function write(file: HostFile, out: string): Promise<void> {
  const path = join(out, file.path);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, file.body.endsWith("\n") ? file.body : `${file.body}\n`);
}

const instructionBody = (): string =>
  [
    "# Aporia",
    "",
    OVERVIEW,
    "",
    "## Scope",
    "",
    `Use Aporia ${USE_WHEN}. Not for ${NOT_FOR}.`,
    "",
    "## Start",
    "",
    ...ROUTING.map((rule) => `- ${rule}`),
    "",
    MODE_CHECK,
    "",
    "## Prompts",
    "",
    "The server offers one prompt per mode (learn, discover, create, build, diagnose) and per flow (course, stuck, explanation, review, defense, urgency).",
  ].join("\n");

const json = (path: string, value: unknown): HostFile => ({
  path,
  body: JSON.stringify(value, null, 2),
});

function instructionFiles(): HostFile[] {
  const body = instructionBody();
  return [
    { path: "AGENTS.md", body },
    { path: "GEMINI.md", body },
    { path: ".github/copilot-instructions.md", body },
    { path: ".clinerules/aporia.md", body },
    {
      path: ".cursor/rules/aporia.mdc",
      body: [
        "---",
        `description: ${JSON.stringify(DESCRIPTION)}`,
        "alwaysApply: false",
        "---",
        "",
        body,
      ].join("\n"),
    },
  ];
}

function configFiles(): HostFile[] {
  return [
    // Cursor's STDIO field table marks `type` required (its examples omit it); the value is "stdio".
    json(".cursor/mcp.json", { mcpServers: { aporia: { type: "stdio", ...SERVER } } }),
    json(".vscode/mcp.json", { servers: { aporia: { type: "stdio", ...SERVER } } }),
    json(".gemini/settings.json", { mcpServers: { aporia: SERVER } }),
    json(".omp/mcp.json", { mcpServers: { aporia: SERVER } }),
    json("opencode.json", { mcp: { aporia: { type: "local", command: ["node", SERVER_PATH] } } }),
    json("user/claude_desktop_config.json", { mcpServers: { aporia: SERVER } }),
    json("user/cline_mcp_settings.json", { mcpServers: { aporia: SERVER } }),
    json("user/zed-settings.json", {
      context_servers: { aporia: { command: "node", args: [SERVER_PATH], env: {} } },
    }),
    {
      path: "user/codex-config.toml",
      body: [
        "# Codex reads this table from ~/.codex/config.toml. The stdio server is written here; the remote form (url with",
        "# bearer_token_env_var) is documented by Codex but is not generated, since the server is run locally.",
        "[mcp_servers.aporia]",
        'command = "node"',
        `args = [${JSON.stringify(SERVER_PATH)}]`,
      ].join("\n"),
    },
    {
      path: "user/hermes-mcp-servers.yaml",
      body: [
        "# Merge this mcp_servers block into ~/.hermes/config.yaml, which holds Hermes's other settings. Hermes documents no",
        "# project-level file. Secrets go in ~/.hermes/.env; header interpolation is not confirmed, so no remote entry is generated.",
        "mcp_servers:",
        "  aporia:",
        '    command: "node"',
        `    args: [${JSON.stringify(SERVER_PATH)}]`,
      ].join("\n"),
    },
    {
      path: "user/goose-config.yaml",
      body: [
        "# Goose reads this from ~/.config/goose/config.yaml. The stdio extension is written here. Goose documents no",
        "# environment interpolation for this file, and the streamable_http header value form is not confirmed, so no remote",
        "# entry is generated.",
        "extensions:",
        "  aporia:",
        "    name: aporia",
        "    type: stdio",
        "    enabled: true",
        "    cmd: node",
        "    args:",
        `      - ${JSON.stringify(SERVER_PATH)}`,
        "    envs: {}",
        "    timeout: 300",
      ].join("\n"),
    },
  ];
}

export async function buildHosts(out = OUT): Promise<void> {
  await rm(out, { recursive: true, force: true });
  const files = [...instructionFiles(), ...configFiles()];
  for (const file of files) await write(file, out);
  console.log(
    `host files written to ${out}: ${String(files.length)} files, server path ${SERVER_PATH}`,
  );
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  buildHosts().catch((error: unknown) => {
    console.error(`build-hosts failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  });
