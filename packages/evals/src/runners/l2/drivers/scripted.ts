import type { SessionEvent } from "@aporia/core/generated";
import { createSessionDriver } from "@aporia/tutor";
import {
  createHarness,
  drive,
  momentOf,
  SESSION_ID,
  THREAD_ID,
  type Reply,
  type Scripts,
} from "@aporia/tutor/testing";
import type { SessionDriver } from "../session-driver";
import type { GoldenSession } from "../session-schema";

type Script = NonNullable<GoldenSession["script"]>;

const replyOf = (
  r: Script[keyof Script] extends readonly (infer R)[] | undefined ? R : never,
): Reply => (r.delayMs === undefined ? { json: r.json } : { json: r.json, delayMs: r.delayMs });

/** Session script (zod shape) to the harness' `Scripts`. */
export function scriptsOf(script: GoldenSession["script"]): Scripts {
  return Object.fromEntries(
    Object.entries(script ?? {}).map(([task, replies]) => [task, replies.map(replyOf)]),
  );
}

/** The real tutor over memory ports and a scripted model runtime on a virtual clock: deterministic, zero network. */
export function createScriptedSessionDriver(): SessionDriver {
  return {
    name: "tutor(scripted)",
    async runSession(session): Promise<readonly SessionEvent[]> {
      const scripts = scriptsOf(session.script);
      const harness = createHarness(
        session.onScreen
          ? { scripts, anchor: momentOf(), state: { activeMomentId: momentOf().id } }
          : { scripts },
      );
      const inner = createSessionDriver({
        tutor: harness.tutor,
        sessionId: SESSION_ID,
        threadId: THREAD_ID,
        lang: session.lang,
      });
      return (await drive(harness.clock, inner.runSession(session))) as SessionEvent[];
    },
  };
}
