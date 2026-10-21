import { parseArgs } from "node:util";

export const REPLAY_USAGE = `Usage: pnpm replay <sessionId> --owner <learnerId> [--until turn<N>] [--recorded-ai | --live-ai]

Prints the event timeline of one session, read-only. Nothing is written.
  --owner        learner id that owns the session (required; repositories are scoped by learner)
  --until        stop after the Nth completed turn, for example turn3 or 3 (default: whole session)
  --recorded-ai  replay the recorded model output (default)
  --live-ai      call the model again; not available in Phase 0

Persistence follows APORIA_PERSISTENCE and DATABASE_URL, as for the server.`;

export type AiMode = "recorded" | "live";

export interface ReplayArgs {
  readonly sessionId: string;
  readonly owner: string;
  /** Completed turns to keep, counted from the first turn. Undefined replays the whole session. */
  readonly until: number | undefined;
  readonly ai: AiMode;
}

/** A command line the replay cannot run as written. The message names the problem, not the usage. */
export class ReplayUsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReplayUsageError";
  }
}

const UNTIL_PATTERN = /^(?:turn)?(\d+)$/i;

/** Parses the replay arguments. Returns "help" for --help and throws `ReplayUsageError` on anything malformed. */
export function parseReplayArgs(argv: readonly string[]): ReplayArgs | "help" {
  const parsed = parseOptions(argv);
  if (parsed.values.help) return "help";
  if (parsed.values["recorded-ai"] && parsed.values["live-ai"]) {
    throw new ReplayUsageError("--recorded-ai and --live-ai cannot be combined");
  }
  return {
    sessionId: sessionIdOf(parsed.positionals),
    owner: ownerOf(parsed.values.owner),
    until: parseUntil(parsed.values.until),
    ai: parsed.values["live-ai"] ? "live" : "recorded",
  };
}

/** The single positional argument is the session id; a second one is a usage error. */
function sessionIdOf(positionals: readonly string[]): string {
  const [sessionId, ...extra] = positionals;
  if (sessionId === undefined || sessionId.trim() === "")
    throw new ReplayUsageError("a session id is required");
  if (extra.length > 0) throw new ReplayUsageError(`unexpected argument "${extra[0] ?? ""}"`);
  return sessionId.trim();
}

function ownerOf(raw: string | undefined): string {
  const owner = raw?.trim();
  if (owner === undefined || owner === "")
    throw new ReplayUsageError("--owner <learnerId> is required");
  return owner;
}

function parseOptions(argv: readonly string[]) {
  try {
    return parseArgs({
      args: [...argv],
      allowPositionals: true,
      options: {
        owner: { type: "string" },
        until: { type: "string" },
        "recorded-ai": { type: "boolean", default: false },
        "live-ai": { type: "boolean", default: false },
        help: { type: "boolean", short: "h", default: false },
      },
      strict: true,
    });
  } catch (error: unknown) {
    throw new ReplayUsageError(error instanceof Error ? error.message : "invalid arguments");
  }
}

function parseUntil(raw: string | undefined): number | undefined {
  if (raw === undefined) return undefined;
  const match = UNTIL_PATTERN.exec(raw.trim());
  const turns = match === null ? Number.NaN : Number(match[1]);
  if (!Number.isSafeInteger(turns) || turns < 1)
    throw new ReplayUsageError(`--until expects turn<N> with N >= 1, got "${raw}"`);
  return turns;
}
