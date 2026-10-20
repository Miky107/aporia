import type { Hono } from "hono";
import type { AppEnv } from "../http/env.js";
import { bodyOf, sendJson, type JsonResult } from "./http.js";

export interface ThreadSession {
  readonly threadId: string;
  readonly sessionId: string;
}

/** Creates a thread and starts a session on it through the public API. */
export async function createThreadAndSession(app: Hono<AppEnv>, as?: string): Promise<ThreadSession> {
  const who = as === undefined ? {} : { as };
  const thread = await sendJson(app, { method: "POST", path: "/v1/threads", body: { goal: "Understand f(x)" }, ...who });
  const threadId = String(bodyOf(thread).id);
  const session = await sendJson(app, { method: "POST", path: `/v1/threads/${threadId}/sessions`, ...who });
  return { threadId, sessionId: String(bodyOf(session).sessionId) };
}

export function utteranceBody(clientSeq: number, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { clientSeq, modality: "text", text: "What is f(x)?", lang: "en", ...overrides };
}

export function postTurn(app: Hono<AppEnv>, sessionId: string, body: Record<string, unknown>, as?: string): Promise<JsonResult> {
  return sendJson(app, { method: "POST", path: `/v1/sessions/${sessionId}/turns`, body, ...(as === undefined ? {} : { as }) });
}
