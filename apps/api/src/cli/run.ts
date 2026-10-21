import { loadConfig, type AppConfig, type EnvSource } from "../config.js";
import type { Persistence } from "../ports/persistence.js";
import { parseReplayArgs, REPLAY_USAGE, ReplayUsageError, type ReplayArgs } from "./args.js";
import { readAllEvents } from "./read-events.js";
import { countTurns, formatTimeline, takeThroughTurn } from "./timeline.js";

export const EXIT_OK = 0;
/** Configuration, lookup or read failure. */
export const EXIT_FAILED = 1;
/** The command line cannot be run as written. */
export const EXIT_USAGE = 2;

/** Everything the replay touches from outside. Tests pass fakes; the entry point passes the real ones. */
export interface ReplayIo {
  readonly env: EnvSource;
  /** Opens the storage the server would use for this configuration. The replay closes it when done. */
  readonly open: (config: AppConfig) => Persistence;
  readonly out: (line: string) => void;
  readonly err: (line: string) => void;
}

/** Prints one session's timeline. Read-only: it never appends, records or calls a model. Returns the exit code. */
export async function runReplay(argv: readonly string[], io: ReplayIo): Promise<number> {
  const parsed = parseOrReport(argv, io);
  if (parsed === undefined) return EXIT_USAGE;
  if (parsed === "help") {
    io.out(REPLAY_USAGE);
    return EXIT_OK;
  }
  if (parsed.ai === "live") {
    io.err("live AI replay is not available in Phase 0; use --recorded-ai (the default)");
    return EXIT_USAGE;
  }
  let config: AppConfig;
  try {
    config = loadConfig(io.env);
  } catch (error: unknown) {
    io.err(`invalid configuration: ${messageOf(error)}`);
    return EXIT_FAILED;
  }
  let persistence: Persistence | undefined;
  try {
    persistence = io.open(config);
    return await replay(persistence, parsed, io);
  } catch (error: unknown) {
    io.err(`replay failed: ${messageOf(error)}`);
    return EXIT_FAILED;
  } finally {
    await persistence?.close();
  }
}

function parseOrReport(argv: readonly string[], io: ReplayIo): ReplayArgs | "help" | undefined {
  try {
    return parseReplayArgs(argv);
  } catch (error: unknown) {
    if (!(error instanceof ReplayUsageError)) throw error;
    io.err(`${error.message}\n\n${REPLAY_USAGE}`);
    return undefined;
  }
}

async function replay(persistence: Persistence, args: ReplayArgs, io: ReplayIo): Promise<number> {
  const session = await persistence.sessions.findById(args.owner, args.sessionId);
  if (session === undefined) {
    io.err("session not found");
    return EXIT_FAILED;
  }
  const events = await readAllEvents(persistence.events, args.sessionId);
  const shown = args.until === undefined ? events : takeThroughTurn(events, args.until);
  if (shown === undefined) {
    io.err(
      `session has ${String(countTurns(events))} completed turns, fewer than --until turn${String(args.until ?? "")}`,
    );
    return EXIT_FAILED;
  }
  for (const line of formatTimeline(shown)) io.out(line);
  io.out(
    `${String(shown.length)} of ${String(events.length)} events, ${String(countTurns(shown))} completed turns`,
  );
  return EXIT_OK;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
