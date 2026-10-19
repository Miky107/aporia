import type { Hono } from "hono";
import type { AppEnv } from "../http/env.js";
import type { Ports } from "../ports/runtime.js";
import { sendJson, type JsonResult } from "./http.js";

export interface ThreadSession {
  readonly threadId: string;
  readonly sessionId: string;
}

export function bodyOf(result: JsonResult): Record<string, unknown> {
  return result.body as Record<string, unknown>;
}

/** Creates a thread and starts a session on it through the public API. */
export async function createThreadAndSession(app: Hono<AppEnv>): Promise<ThreadSession> {
  const thread = await sendJson(app, { method: "POST", path: "/v1/threads", body: { goal: "Entender f(x)" } });
  const threadId = String(bodyOf(thread).id);
  const session = await sendJson(app, { method: "POST", path: `/v1/threads/${threadId}/sessions` });
  return { threadId, sessionId: String(bodyOf(session).sessionId) };
}

export function utteranceBody(clientSeq: number, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { clientSeq, modality: "text", text: "¿Qué es f(x)?", lang: "es", ...overrides };
}

export function postTurn(app: Hono<AppEnv>, sessionId: string, body: Record<string, unknown>): Promise<JsonResult> {
  return sendJson(app, { method: "POST", path: `/v1/sessions/${sessionId}/turns`, body });
}

/** Reads the id of the first moment the session created, from the event log. */
export async function firstMomentId(ports: Ports, sessionId: string): Promise<string> {
  const events = await ports.events.list(sessionId);
  const created = events.find((event) => event.type === "moment.created");
  if (created === undefined) throw new Error("no moment.created event in the session");
  const id = created.body.id;
  if (typeof id !== "string") throw new Error("moment.created event has no string id");
  return id;
}
