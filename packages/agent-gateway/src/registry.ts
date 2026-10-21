import type { AgentId } from "./ports";

/** Output dialect of a headless CLI, selecting the line parser. */
export type HeadlessFormat = "claude-stream-json" | "codex-jsonl";

interface CommandBase {
  readonly command: string;
  readonly args: readonly string[];
  /** Arguments that print a version string; omitted when the probe would itself fetch packages. */
  readonly versionArgs?: readonly string[];
}

export type AgentCommand =
  | (CommandBase & { readonly transport: "acp" })
  | (CommandBase & { readonly transport: "headless"; readonly headlessFormat: HeadlessFormat });

export interface AgentDefinition {
  readonly label: string;
  readonly installHint: string;
  /** Tried in order; the first whose command resolves on PATH wins. ACP is listed before headless. */
  readonly candidates: readonly AgentCommand[];
}

/**
 * Data only. Logic branches on `transport`, never on agent id.
 * Adapter packages are pinned; bump them deliberately.
 */
export const AGENT_REGISTRY: Record<AgentId, AgentDefinition> = {
  "claude-code": {
    label: "Claude Code",
    installHint: "Log in once with `claude`. The ACP adapter is fetched via npx on first use.",
    candidates: [
      {
        transport: "acp",
        command: "npx",
        args: ["--yes", "@agentclientprotocol/claude-agent-acp@0.94.0"],
      },
      {
        transport: "headless",
        command: "claude",
        args: ["-p", "--output-format", "stream-json", "--verbose", "--permission-mode", "dontAsk"],
        versionArgs: ["--version"],
        headlessFormat: "claude-stream-json",
      },
    ],
  },
  codex: {
    label: "Codex",
    installHint: "Log in once with `codex login`. The ACP adapter is fetched via npx on first use.",
    candidates: [
      { transport: "acp", command: "npx", args: ["--yes", "@agentclientprotocol/codex-acp@2.2.2"] },
      {
        transport: "headless",
        command: "codex",
        args: ["exec", "--json", "-"],
        versionArgs: ["--version"],
        headlessFormat: "codex-jsonl",
      },
    ],
  },
  gemini: {
    label: "Gemini CLI",
    installHint: "Install the Gemini CLI and log in once with `gemini`.",
    candidates: [
      { transport: "acp", command: "gemini", args: ["--acp"], versionArgs: ["--version"] },
    ],
  },
  copilot: {
    label: "GitHub Copilot CLI",
    installHint: "Install the Copilot CLI and sign in once with `copilot`.",
    candidates: [
      {
        transport: "acp",
        command: "copilot",
        args: ["--acp", "--stdio"],
        versionArgs: ["--version"],
      },
    ],
  },
};
