import { randomUUID } from "node:crypto";
import type { Hono } from "hono";
import type { AppEnv } from "../http/env.js";
import type { Persistence } from "../ports/persistence.js";
import { bodyOf, sendJson } from "./http.js";
import { OWNER_LEARNER } from "./tokens.js";

/** Drawing code a foreign response must never carry. */
export const SANDBOX_CODE =
  "aporia.register({load(c){this.c=c},update(p){/* owner-only-sandbox */}});";
export const SANDBOX_CONCEPT = "pendulum period";

export interface SeededSandbox {
  readonly sandboxRef: string;
  readonly sessionId: string;
  readonly momentId: string;
  readonly turnId: string;
}

/** A thread and session of the learner and one slow layer saved through the store, as the tutor's job saves it. */
export async function seedSandbox(
  world: { readonly app: Hono<AppEnv>; readonly persistence: Persistence },
  learner: string = OWNER_LEARNER,
): Promise<SeededSandbox> {
  const created = await sendJson(world.app, {
    method: "POST",
    path: "/v1/threads",
    body: { goal: "Pendulums" },
    as: learner,
  });
  const threadId = String(bodyOf(created).id);
  const started = await sendJson(world.app, {
    method: "POST",
    path: `/v1/threads/${threadId}/sessions`,
    as: learner,
  });
  const seeded = {
    sandboxRef: randomUUID(),
    sessionId: String(bodyOf(started).sessionId),
    momentId: "m_1",
    turnId: randomUUID(),
  };
  await world.persistence.slowLayers.save({
    ...seeded,
    threadId,
    kind: "svg",
    code: SANDBOX_CODE,
    concept: SANDBOX_CONCEPT,
  });
  return seeded;
}
