import type { SessionEventDraft } from "@aporia/tutor";
import { describe, expect, it, vi } from "vitest";
import { silentLogger } from "../adapters/logging/silent-logger.js";
import { systemClock } from "../adapters/system/clock.js";
import { uuidGenerator } from "../adapters/system/ids.js";
import type { Session } from "../domain/session/session.js";
import { createMemoryPersistence } from "../infrastructure/memory/persistence.js";
import type { Persistence } from "../ports/persistence.js";
import { REPLAY_USAGE } from "./args.js";
import { EXIT_FAILED, EXIT_OK, EXIT_USAGE, runReplay, type ReplayIo } from "./run.js";

const OWNER = ["--owner", "learner-1"];
const SESSION: Session = {
  id: "s-1",
  threadId: "t-1",
  ownerId: "learner-1",
  createdAt: new Date("2026-10-20T10:00:00Z"),
  endedAt: null,
};

function draft(event: string): SessionEventDraft {
  return { event, data: {} } as unknown as SessionEventDraft;
}

interface Harness {
  readonly io: ReplayIo;
  readonly out: string[];
  readonly err: string[];
  readonly open: ReturnType<typeof vi.fn>;
  readonly close: ReturnType<typeof vi.fn>;
}

/** A replay wired to in-memory storage. The session lookup is overridable; events are real. */
async function harness(
  options: { findById?: Persistence["sessions"]["findById"]; env?: Record<string, string> } = {},
): Promise<Harness> {
  const memory = createMemoryPersistence({
    clock: systemClock,
    ids: uuidGenerator,
    logger: silentLogger,
  });
  // Two turns: delta, turn boundary, delta, turn boundary.
  for (const event of ["tutor.delta", "turn.completed", "tutor.delta", "turn.completed"])
    await memory.events.append("s-1", draft(event));
  const close = vi.fn(() => Promise.resolve());
  const findById = options.findById ?? (() => Promise.resolve(SESSION));
  const persistence: Persistence = { ...memory, sessions: { ...memory.sessions, findById }, close };
  const out: string[] = [];
  const err: string[] = [];
  const open = vi.fn(() => persistence);
  const io: ReplayIo = {
    env: options.env ?? { APORIA_PERSISTENCE: "memory" },
    open,
    out: (line) => {
      out.push(line);
    },
    err: (line) => {
      err.push(line);
    },
  };
  return { io, out, err, open, close };
}

describe("runReplay", () => {
  it("prints the whole timeline and a summary, then closes storage", async () => {
    const run = await harness();
    expect(await runReplay(["s-1", ...OWNER], run.io)).toBe(EXIT_OK);
    expect(run.out).toHaveLength(5);
    expect(run.out[4]).toBe("4 of 4 events, 2 completed turns");
    expect(run.close).toHaveBeenCalledTimes(1);
  });

  it("keeps the events through the requested turn", async () => {
    const run = await harness();
    expect(await runReplay(["s-1", ...OWNER, "--until", "turn1"], run.io)).toBe(EXIT_OK);
    expect(run.out).toHaveLength(3);
    expect(run.out[1]).toMatch(/turn\.completed/u);
    expect(run.out[2]).toBe("2 of 4 events, 1 completed turns");
  });

  it("fails when the session has fewer completed turns than --until asks for", async () => {
    const run = await harness();
    expect(await runReplay(["s-1", ...OWNER, "--until", "turn3"], run.io)).toBe(EXIT_FAILED);
    expect(run.err).toEqual(["session has 2 completed turns, fewer than --until turn3"]);
    expect(run.out).toEqual([]);
    expect(run.close).toHaveBeenCalledTimes(1);
  });

  it("reports a session that is not owned by the learner, then closes storage", async () => {
    const run = await harness({ findById: () => Promise.resolve(undefined) });
    expect(await runReplay(["s-1", ...OWNER], run.io)).toBe(EXIT_FAILED);
    expect(run.err).toEqual(["session not found"]);
    expect(run.close).toHaveBeenCalledTimes(1);
  });

  it("answers a usage error with exit 2 and the usage text, without opening storage", async () => {
    const run = await harness();
    expect(await runReplay(["--owner", "learner-1"], run.io)).toBe(EXIT_USAGE);
    expect(run.err[0]).toMatch(/a session id is required/u);
    expect(run.err.join("\n")).toContain(REPLAY_USAGE);
    expect(run.open).not.toHaveBeenCalled();
  });
});

describe("runReplay: refusals and failures", () => {
  it("refuses live AI in Phase 0 with exit 2 and without opening storage", async () => {
    const run = await harness();
    expect(await runReplay(["s-1", ...OWNER, "--live-ai"], run.io)).toBe(EXIT_USAGE);
    expect(run.err).toEqual([
      "live AI replay is not available in Phase 0; use --recorded-ai (the default)",
    ]);
    expect(run.open).not.toHaveBeenCalled();
  });

  it("prints the usage text for --help with exit 0", async () => {
    const run = await harness();
    expect(await runReplay(["--help"], run.io)).toBe(EXIT_OK);
    expect(run.out).toEqual([REPLAY_USAGE]);
  });

  it("reports an invalid configuration with exit 1, without opening storage", async () => {
    const run = await harness({ env: { APORIA_PERSISTENCE: "db" } });
    expect(await runReplay(["s-1", ...OWNER], run.io)).toBe(EXIT_FAILED);
    expect(run.err[0]).toMatch(/^invalid configuration: /u);
    expect(run.open).not.toHaveBeenCalled();
  });

  it("reports a storage failure with exit 1 and still closes storage", async () => {
    const run = await harness({ findById: () => Promise.reject(new Error("connection reset")) });
    expect(await runReplay(["s-1", ...OWNER], run.io)).toBe(EXIT_FAILED);
    expect(run.err).toEqual(["replay failed: connection reset"]);
    expect(run.close).toHaveBeenCalledTimes(1);
  });
});
