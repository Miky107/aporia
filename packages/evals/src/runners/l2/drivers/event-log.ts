import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { z } from "zod";
import type { SessionEvent } from "@aporia/core/generated";
import { canonical } from "../../../executors/cassette/key";
import { scrub } from "../../../executors/cassette/redact";
import type { SessionDriver } from "../session-driver";
import type { GoldenSession } from "../session-schema";

const EventLogSchema = z.object({ version: z.literal(1), key: z.string(), sessionId: z.string(), events: z.array(z.unknown()) });

/** What the recorded run answered: the learner turns (and nothing the grading expects), so editing `expect` never stales it. */
export const sessionKey = (session: GoldenSession): string =>
  createHash("sha256").update(canonical({ id: session.id, users: session.turns.map((t) => t.user), script: session.script ?? null })).digest("hex");

export const sessionLogPath = (root: string, sessionId: string): string => join(root, "sessions", `${sessionId}.json`);

/** Replays a recorded event log: zero model calls. A missing or stale log is an explicit failure, never a live call. */
export function createReplaySessionDriver(root: string): SessionDriver {
  return {
    name: "replay",
    async runSession(session): Promise<readonly SessionEvent[]> {
      const path = sessionLogPath(root, session.id);
      const text = await readFile(path, "utf8").catch(() => undefined);
      if (text === undefined) throw new Error(`no event log for ${session.id} at ${path} (record with APORIA_EVALS_RECORD=1)`);
      const parsed = EventLogSchema.safeParse(JSON.parse(text));
      if (!parsed.success) throw new Error(`invalid event log ${path}`);
      if (parsed.data.key !== sessionKey(session)) throw new Error(`stale event log for ${session.id}: turns or script changed, re-record`);
      return parsed.data.events as SessionEvent[];
    },
  };
}

/** Decorator: runs the inner driver and persists the redacted event log (APORIA_EVALS_RECORD=1). */
export function createRecordingSessionDriver(inner: SessionDriver, root: string): SessionDriver {
  return {
    name: `record(${inner.name})`,
    async runSession(session, signal): Promise<readonly SessionEvent[]> {
      const events = await inner.runSession(session, signal);
      const path = sessionLogPath(root, session.id);
      await mkdir(dirname(path), { recursive: true });
      const doc = { version: 1, key: sessionKey(session), sessionId: session.id, events: scrub(events) };
      await writeFile(path, `${JSON.stringify(doc, null, 2)}\n`, "utf8");
      return events;
    },
  };
}
