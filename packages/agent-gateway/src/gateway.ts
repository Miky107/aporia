import { randomUUID } from "node:crypto";
import { AcpSession } from "./acp/session";
import {
  defaultWhich,
  detectAgents,
  resolveCandidate,
  type ResolvedCandidate,
  type VersionProbe,
  type Which,
} from "./detect";
import { GatewayError } from "./errors";
import { HeadlessSession } from "./headless/session";
import {
  AGENT_IDS,
  type AgentAvailability,
  type AgentEvent,
  type AgentGateway,
  type AgentId,
  type PromptOptions,
  type StartedSession,
  type StartSessionInput,
} from "./ports";
import { AGENT_REGISTRY, type AgentDefinition } from "./registry";
import { probeVersion } from "./process";
import { buildChildEnv } from "./security/env";
import { isInside, prepareFolder, prepareReadRoots } from "./security/paths";
import { defaultPermissionPolicy, type PermissionPolicy } from "./security/permissions";
import type { TransportSession, TransportTimeouts } from "./transport";

export interface GatewayOptions {
  /** Agent definitions. Defaults to the built-in registry. */
  readonly registry?: Record<AgentId, AgentDefinition>;
  /** Command lookup. Defaults to a PATH search. */
  readonly which?: Which;
  /** Version probe. Defaults to running the candidate's version arguments. */
  readonly probe?: VersionProbe;
  /** Source of the agent's environment. Only allowlisted keys are passed on. Defaults to process.env. */
  readonly env?: NodeJS.ProcessEnv;
  /** Decides agent permission requests. Defaults to deny-by-default. */
  readonly policy?: PermissionPolicy;
  readonly timeouts?: Partial<TransportTimeouts>;
}

const DEFAULT_TIMEOUTS: TransportTimeouts = {
  handshakeMs: 30_000,
  promptMs: 10 * 60_000,
  cancelGraceMs: 5_000,
};

function isAgentId(value: string): value is AgentId {
  return (AGENT_IDS as readonly string[]).includes(value);
}

interface Entry {
  readonly agentId: AgentId;
  readonly session: TransportSession;
}

class Gateway implements AgentGateway {
  private readonly registry: Record<AgentId, AgentDefinition>;
  private readonly which: Which;
  private readonly probe: VersionProbe;
  private readonly env: NodeJS.ProcessEnv;
  private readonly policy: PermissionPolicy;
  private readonly timeouts: TransportTimeouts;
  private readonly sessions = new Map<string, Entry>();

  constructor(options: GatewayOptions) {
    this.registry = options.registry ?? AGENT_REGISTRY;
    this.which = options.which ?? defaultWhich;
    this.probe = options.probe ?? probeVersion;
    this.env = options.env ?? process.env;
    this.policy = options.policy ?? defaultPermissionPolicy;
    this.timeouts = { ...DEFAULT_TIMEOUTS, ...options.timeouts };
  }

  detect(): Promise<AgentAvailability[]> {
    return detectAgents(this.registry, { which: this.which, probe: this.probe });
  }

  async startSession(input: StartSessionInput): Promise<StartedSession> {
    const definition = this.definitionFor(input.agentId);
    const readRoots = await prepareReadRoots(input.grants.readFolders);
    const cwd = await prepareFolder(input.cwd);
    if (!readRoots.some((root) => isInside(cwd, root))) {
      throw new GatewayError("invalid_request", "Working folder must be inside a granted folder");
    }
    const resolved = await resolveCandidate(definition, this.which);
    if (resolved === undefined) {
      throw new GatewayError(
        "not_available",
        `${definition.label} is not installed. ${definition.installHint}`,
      );
    }
    const session = await this.open(resolved, cwd, readRoots);
    const sessionId = randomUUID();
    this.sessions.set(sessionId, { agentId: input.agentId, session });
    return { sessionId, agentId: input.agentId, transport: session.transport };
  }

  async *prompt(
    sessionId: string,
    text: string,
    options: PromptOptions = {},
  ): AsyncIterable<AgentEvent> {
    yield* this.entryFor(sessionId).session.prompt(text, options);
  }

  async cancel(sessionId: string): Promise<void> {
    await this.entryFor(sessionId).session.cancel();
  }

  /** Closing an unknown session is a no-op so callers can close idempotently. */
  async close(sessionId: string): Promise<void> {
    const entry = this.sessions.get(sessionId);
    if (entry === undefined) return;
    this.sessions.delete(sessionId);
    await entry.session.close();
  }

  async shutdown(): Promise<void> {
    await Promise.all([...this.sessions.keys()].map((sessionId) => this.close(sessionId)));
  }

  private definitionFor(agentId: string): AgentDefinition {
    if (!isAgentId(agentId)) throw new GatewayError("unknown_agent", `Unknown agent: ${agentId}`);
    return this.registry[agentId];
  }

  private entryFor(sessionId: string): Entry {
    const entry = this.sessions.get(sessionId);
    if (entry === undefined) throw new GatewayError("unknown_session", "Unknown session");
    return entry;
  }

  private async open(
    resolved: ResolvedCandidate,
    cwd: string,
    readRoots: readonly string[],
  ): Promise<TransportSession> {
    const { candidate } = resolved;
    const base = {
      command: resolved.command,
      args: candidate.args,
      cwd,
      env: buildChildEnv(this.env),
      timeouts: this.timeouts,
    };
    if (candidate.transport === "acp") {
      return AcpSession.start({ ...base, readRoots, policy: this.policy });
    }
    return new HeadlessSession({ ...base, format: candidate.headlessFormat });
  }
}

export function createAgentGateway(options: GatewayOptions = {}): AgentGateway {
  return new Gateway(options);
}
