import type { ChildProcessWithoutNullStreams } from "node:child_process";
import { createInterface } from "node:readline";
import { GatewayError } from "../errors";
import { describeExit, onExit, spawnAgentProcess, terminate, type ExitInfo } from "../process";
import { PromptRun, watchPrompt } from "../prompt-run";
import type { AgentEvent, PromptOptions } from "../ports";
import type { HeadlessFormat } from "../registry";
import type { TransportSession, TransportTimeouts } from "../transport";
import { parserFor } from "./parsers";

export interface HeadlessSessionOptions {
  readonly format: HeadlessFormat;
  readonly command: string;
  readonly args: readonly string[];
  readonly cwd: string;
  readonly env: NodeJS.ProcessEnv;
  readonly timeouts: TransportTimeouts;
}

/** One prompt is one process. The prompt goes to stdin and stdin is closed right after. */
interface Turn {
  readonly run: PromptRun;
  readonly child: ChildProcessWithoutNullStreams;
  cancelled: boolean;
}

const SESSION_ENDED: AgentEvent = {
  type: "error",
  code: "process_exited",
  message: "Agent session has ended; start a new session",
};

/** Terminal events end the run; everything else is streamed. */
function emit(run: PromptRun, event: AgentEvent): void {
  if (event.type === "done" || event.type === "error") {
    run.finish(event);
  } else {
    run.push(event);
  }
}

/** A run that has not produced a terminal event when the process exits ends here. */
function finalize(turn: Turn, info: ExitInfo): void {
  if (turn.run.isSettled) return;
  turn.run.finish(
    turn.cancelled
      ? { type: "done", stopReason: "cancelled" }
      : { type: "error", code: "process_exited", message: describeExit(info) },
  );
}

/**
 * Headless CLI adapter. Headless agents have no permission channel and do not
 * honour the read grant: the CLI applies its own permissions, so the grant is
 * only the working directory. The UI should say so before running headless.
 */
export class HeadlessSession implements TransportSession {
  readonly transport = "headless" as const;
  private readonly options: HeadlessSessionOptions;
  private turn: Turn | undefined;
  private closed = false;

  constructor(options: HeadlessSessionOptions) {
    this.options = options;
  }

  async *prompt(text: string, options: PromptOptions = {}): AsyncIterable<AgentEvent> {
    if (this.closed) {
      yield SESSION_ENDED;
      return;
    }
    if (this.turn !== undefined)
      throw new GatewayError("busy", "A prompt is already running on this session");
    const turn = this.begin();
    const dispose = watchPrompt(
      turn.run,
      {
        signal: options.signal,
        promptMs: this.options.timeouts.promptMs,
        cancelGraceMs: this.options.timeouts.cancelGraceMs,
      },
      { cancel: () => this.cancel(), kill: () => terminate(turn.child) },
    );
    try {
      this.launch(turn, text);
      yield* turn.run.events();
    } finally {
      dispose();
      this.turn = undefined;
      // No-op when the run already settled; otherwise the consumer stopped early.
      turn.run.finish({ type: "done", stopReason: "cancelled" });
      void terminate(turn.child);
    }
  }

  async cancel(): Promise<void> {
    const turn = this.turn;
    if (turn === undefined) return;
    turn.cancelled = true;
    await terminate(turn.child);
  }

  async close(): Promise<void> {
    this.closed = true;
    await this.cancel();
  }

  private begin(): Turn {
    const child = spawnAgentProcess({
      command: this.options.command,
      args: this.options.args,
      cwd: this.options.cwd,
      env: this.options.env,
    });
    const turn: Turn = { run: new PromptRun(), child, cancelled: false };
    this.turn = turn;
    return turn;
  }

  private launch(turn: Turn, text: string): void {
    const { child, run } = turn;
    if (child.pid === undefined) {
      run.finish({
        type: "error",
        code: "spawn_failed",
        message: `Could not start ${this.options.command}`,
      });
      return;
    }
    const parse = parserFor(this.options.format);
    const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
    lines.on("line", (line) => {
      for (const event of parse(line)) emit(run, event);
    });
    // Wait for stdout to drain as well as for exit, so no trailing line is lost.
    const drained = new Promise<void>((resolve) => {
      lines.once("close", () => {
        resolve();
      });
    });
    void Promise.all([onExit(child), drained]).then(([info]) => {
      finalize(turn, info);
    });
    child.stdin.end(text);
  }
}
