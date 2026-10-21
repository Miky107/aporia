import { constants } from "node:fs";
import { access, stat } from "node:fs/promises";
import { delimiter, isAbsolute, join } from "node:path";
import { AGENT_IDS, type AgentAvailability, type AgentId } from "./ports";
import type { AgentCommand, AgentDefinition } from "./registry";

/** Resolves a command name to an absolute path, or null when it is not runnable. */
export type Which = (command: string) => Promise<string | null>;
export type VersionProbe = (command: string, args: readonly string[]) => Promise<string | null>;

async function isExecutableFile(file: string): Promise<boolean> {
  try {
    await access(file, constants.X_OK);
    return (await stat(file)).isFile();
  } catch {
    return false;
  }
}

/** PATH lookup without a shell. Absolute or relative paths with a slash are checked directly. */
export async function defaultWhich(command: string): Promise<string | null> {
  if (command.includes("/")) {
    return (await isExecutableFile(command)) ? command : null;
  }
  for (const dir of (process.env.PATH ?? "").split(delimiter)) {
    if (dir === "" || !isAbsolute(dir)) continue;
    const candidate = join(dir, command);
    if (await isExecutableFile(candidate)) return candidate;
  }
  return null;
}

export interface ResolvedCandidate {
  readonly candidate: AgentCommand;
  readonly command: string;
}

/** Picks the first candidate, in registry order, whose command resolves. */
export async function resolveCandidate(
  definition: AgentDefinition,
  which: Which,
): Promise<ResolvedCandidate | undefined> {
  for (const candidate of definition.candidates) {
    const command = await which(candidate.command);
    if (command !== null) return { candidate, command };
  }
  return undefined;
}

export interface DetectDeps {
  readonly which: Which;
  readonly probe: VersionProbe;
}

async function detectOne(
  agentId: AgentId,
  definition: AgentDefinition,
  deps: DetectDeps,
): Promise<AgentAvailability> {
  const resolved = await resolveCandidate(definition, deps.which);
  if (resolved === undefined) {
    return {
      agentId,
      label: definition.label,
      available: false,
      installHint: definition.installHint,
      reason: "No launch command found on PATH",
    };
  }
  const { candidate, command } = resolved;
  const version = candidate.versionArgs ? await deps.probe(command, candidate.versionArgs) : null;
  return {
    agentId,
    label: definition.label,
    available: true,
    transport: candidate.transport,
    command,
    ...(version !== null ? { version } : {}),
  };
}

export async function detectAgents(
  registry: Record<AgentId, AgentDefinition>,
  deps: DetectDeps,
): Promise<AgentAvailability[]> {
  return Promise.all(AGENT_IDS.map((agentId) => detectOne(agentId, registry[agentId], deps)));
}
