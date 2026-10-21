import type { ChildProcessWithoutNullStreams } from "node:child_process";
import { Readable, Writable } from "node:stream";
import {
  client,
  methods,
  ndJsonStream,
  PROTOCOL_VERSION,
  RequestError,
  type ClientConnection,
  type InitializeRequest,
  type InitializeResponse,
  type SessionNotification,
} from "@agentclientprotocol/sdk";
import { GatewayError, toGatewayError } from "../errors";
import { describeExit, onExit, spawnAgentProcess, terminate, type ExitInfo } from "../process";
import { PromptRun, watchPrompt } from "../prompt-run";
import type { AgentEvent, PromptOptions } from "../ports";
import type { PermissionPolicy } from "../security/permissions";
import type { TransportSession, TransportTimeouts } from "../transport";
import { withTimeout } from "../util";
import { readTextFile, requestPermission, type ClientHandlerState } from "./handlers";
import { mapSessionUpdate } from "./mapping";

export interface AcpSessionOptions {
  readonly command: string;
  readonly args: readonly string[];
  readonly cwd: string;
  readonly env: NodeJS.ProcessEnv;
  readonly readRoots: readonly string[];
  readonly policy: PermissionPolicy;
  readonly timeouts: TransportTimeouts;
}

const CLIENT_INFO = { name: "aporia-agent-gateway", version: "0.1.0" } as const;

const SESSION_ENDED: AgentEvent = {
  type: "error",
  code: "process_exited",
  message: "Agent session has ended; start a new session",
};

/**
 * The SDK runs each notification through a chain of awaits, while a response resolves its
 * request synchronously. Settling on the next macrotask lets any session/update that the
 * agent sent before its response reach the run first.
 */
function afterPendingUpdates(settle: () => void): void {
  setImmediate(settle);
}

function errorEvent(error: unknown): AgentEvent {
  const gateway = toGatewayError(error, "agent_error");
  return { type: "error", code: gateway.code, message: gateway.message };
}

/**
 * One ACP agent process and its single upstream session. The client advertises
 * read-only file access and no terminal, and refuses every other client method.
 */
export class AcpSession implements TransportSession {
  readonly transport = "acp" as const;
  private readonly child: ChildProcessWithoutNullStreams;
  private readonly options: AcpSessionOptions;
  private readonly exited: Promise<ExitInfo>;
  private readonly state: ClientHandlerState;
  private readonly connection: ClientConnection;
  private upstreamId: string | undefined;
  private run: PromptRun | undefined;
  private closing = false;
  private dead = false;

  private constructor(child: ChildProcessWithoutNullStreams, options: AcpSessionOptions) {
    this.child = child;
    this.options = options;
    this.exited = onExit(child);
    this.state = {
      readRoots: options.readRoots,
      policy: options.policy,
      currentRun: () => this.run,
      upstreamSessionId: () => this.upstreamId,
    };
    this.connection = this.connect();
    void this.exited.then((info) => {
      this.onProcessGone(info);
    });
    void this.connection.closed.then(
      () => {
        this.onConnectionClosed();
      },
      () => {
        this.onConnectionClosed();
      },
    );
  }

  /** Spawns the agent and completes initialize + session/new. Any failure tears the process down. */
  static async start(options: AcpSessionOptions): Promise<AcpSession> {
    const child = spawnAgentProcess({
      command: options.command,
      args: options.args,
      cwd: options.cwd,
      env: options.env,
    });
    if (child.pid === undefined) {
      throw new GatewayError("spawn_failed", `Could not start ${options.command}`);
    }
    const session = new AcpSession(child, options);
    try {
      await session.handshake();
    } catch (error) {
      await session.close();
      throw toGatewayError(error, "protocol_error");
    }
    return session;
  }

  async *prompt(text: string, options: PromptOptions = {}): AsyncIterable<AgentEvent> {
    if (this.dead || this.closing) {
      yield SESSION_ENDED;
      return;
    }
    const run = this.beginRun();
    const dispose = watchPrompt(
      run,
      {
        signal: options.signal,
        promptMs: this.options.timeouts.promptMs,
        cancelGraceMs: this.options.timeouts.cancelGraceMs,
      },
      { cancel: () => this.cancel(), kill: () => this.close() },
    );
    try {
      this.sendPrompt(run, text);
      yield* run.events();
    } finally {
      dispose();
      this.run = undefined;
      if (!run.isSettled) {
        run.finish({ type: "done", stopReason: "cancelled" });
        void this.cancel();
      }
    }
  }

  /** Sends session/cancel. The in-flight prompt then settles with stopReason "cancelled". */
  async cancel(): Promise<void> {
    if (this.dead || this.closing || this.upstreamId === undefined) return;
    await this.connection.agent
      .notify(methods.agent.session.cancel, { sessionId: this.upstreamId })
      .catch(() => undefined);
  }

  async close(): Promise<void> {
    if (!this.closing) {
      this.closing = true;
      this.run?.finish({ type: "done", stopReason: "cancelled" });
      this.connection.close();
    }
    await terminate(this.child);
  }

  private connect(): ClientConnection {
    const app = client({ name: "aporia-agent-gateway" });
    app.onRequest(methods.client.session.requestPermission, (context) =>
      requestPermission(this.state, context.params),
    );
    app.onRequest(methods.client.fs.readTextFile, (context) =>
      readTextFile(this.state, context.params),
    );
    // Writes, terminals, elicitation and anything unknown are refused by default.
    app.onRequest("*", (context) => {
      throw RequestError.methodNotFound(context.method);
    });
    app.onNotification(methods.client.session.update, (context) => {
      this.onUpdate(context.params);
    });
    const stdin = Writable.toWeb(this.child.stdin) as WritableStream<Uint8Array>;
    const stdout = Readable.toWeb(this.child.stdout) as ReadableStream<Uint8Array>;
    return app.connect(ndJsonStream(stdin, stdout));
  }

  private async handshake(): Promise<void> {
    const exitFailure = this.exited.then((info) => {
      throw new GatewayError("process_exited", describeExit(info));
    });
    await Promise.race([this.negotiate(), exitFailure]);
  }

  private async negotiate(): Promise<void> {
    const { handshakeMs } = this.options.timeouts;
    const initParams: InitializeRequest = {
      protocolVersion: PROTOCOL_VERSION,
      clientCapabilities: { fs: { readTextFile: true, writeTextFile: false }, terminal: false },
      clientInfo: CLIENT_INFO,
    };
    const init: InitializeResponse = await withTimeout(
      this.connection.agent.request(methods.agent.initialize, initParams),
      handshakeMs,
      "initialize",
    );
    if (init.protocolVersion !== PROTOCOL_VERSION) {
      throw new GatewayError(
        "protocol_error",
        `Agent speaks ACP protocol version ${String(init.protocolVersion)}`,
      );
    }
    const created = await withTimeout(
      this.connection.agent.request(methods.agent.session.new, {
        cwd: this.options.cwd,
        mcpServers: [],
      }),
      handshakeMs,
      "session/new",
    );
    this.upstreamId = created.sessionId;
  }

  private beginRun(): PromptRun {
    if (this.run) throw new GatewayError("busy", "A prompt is already running on this session");
    this.run = new PromptRun();
    return this.run;
  }

  private requireUpstreamId(): string {
    if (this.upstreamId === undefined)
      throw new GatewayError("protocol_error", "Session was not created");
    return this.upstreamId;
  }

  private sendPrompt(run: PromptRun, text: string): void {
    const request = this.connection.agent.request(methods.agent.session.prompt, {
      sessionId: this.requireUpstreamId(),
      prompt: [{ type: "text", text }],
    });
    // Connection-level failures are reported by onProcessGone once the process exits.
    // Only an explicit JSON-RPC error from the agent is terminal here.
    void request.then(
      (response) => {
        afterPendingUpdates(() => {
          run.finish({ type: "done", stopReason: response.stopReason });
        });
      },
      (error: unknown) => {
        if (error instanceof RequestError) {
          afterPendingUpdates(() => {
            run.finish(errorEvent(error));
          });
        }
      },
    );
  }

  private onUpdate(notification: SessionNotification): void {
    if (notification.sessionId !== this.upstreamId) return;
    const event = mapSessionUpdate(notification.update);
    if (event !== undefined) this.run?.push(event);
  }

  private onProcessGone(info: ExitInfo): void {
    this.dead = true;
    this.run?.finish({ type: "error", code: "process_exited", message: describeExit(info) });
  }

  private onConnectionClosed(): void {
    if (this.closing) return;
    void terminate(this.child);
  }
}
