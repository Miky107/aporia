import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CONTRACTS_DIR } from "../../../paths";
import { runL2 } from "../run-l2";
import { loadSessions } from "../session-loader";
import { createRecordingSessionDriver, createReplaySessionDriver } from "./event-log";
import { createScriptedSessionDriver } from "./scripted";

const SESSIONS_DIR = join(CONTRACTS_DIR, "evals", "sessions");
const signal = new AbortController().signal;
let root: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "l2-drv-"));
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe("scripted tutor driver", () => {
  it("passes every golden session in contracts/evals/sessions", async () => {
    const report = await runL2({ contractsDir: CONTRACTS_DIR, sessionsDir: SESSIONS_DIR, driver: createScriptedSessionDriver() });
    const failing = report.results.filter((result) => !result.pass);
    expect(failing).toEqual([]);
    expect(report.results.length).toBeGreaterThan(10);
  });

  it("falls back (never throws) when the script has no reply for a task", async () => {
    const [session] = await loadSessions(SESSIONS_DIR);
    if (session === undefined) throw new Error("no sessions");
    const events = await createScriptedSessionDriver().runSession({ ...session, script: {} }, signal);
    expect(events.some((event) => event.event === "tutor.fallback")).toBe(true);
  });
});

describe("event log record and replay", () => {
  it("replays a recording identically with zero model calls", async () => {
    const sessions = await loadSessions(SESSIONS_DIR);
    const session = sessions[0];
    if (session === undefined) throw new Error("no sessions");
    const live = await createRecordingSessionDriver(createScriptedSessionDriver(), root).runSession(session, signal);
    const replayed = await createReplaySessionDriver(root).runSession(session, signal);
    expect(replayed).toEqual(JSON.parse(JSON.stringify(live)));
  });

  it("fails explicitly when no log was recorded", async () => {
    const [session] = await loadSessions(SESSIONS_DIR);
    if (session === undefined) throw new Error("no sessions");
    await expect(createReplaySessionDriver(root).runSession(session, signal)).rejects.toThrow(/no event log/);
  });

  it("fails explicitly when the session changed since the recording", async () => {
    const [session] = await loadSessions(SESSIONS_DIR);
    if (session === undefined) throw new Error("no sessions");
    await createRecordingSessionDriver(createScriptedSessionDriver(), root).runSession(session, signal);
    const edited = { ...session, turns: session.turns.map((turn) => ({ ...turn, user: `${turn.user}!` })) };
    await expect(createReplaySessionDriver(root).runSession(edited, signal)).rejects.toThrow(/stale event log/);
  });
});
