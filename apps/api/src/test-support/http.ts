import type { Hono } from "hono";
import type { AppEnv } from "../http/env.js";

export const TEST_TOKEN = "test-token";

export const AUTH_HEADERS: Readonly<Record<string, string>> = {
  authorization: `Bearer ${TEST_TOKEN}`,
};

export interface JsonCall {
  readonly method: string;
  readonly path: string;
  readonly body?: unknown;
  readonly headers?: Readonly<Record<string, string>>;
  readonly rawBody?: string;
}

export interface JsonResult {
  readonly status: number;
  readonly body: unknown;
  readonly contentType: string | null;
}

/** Sends a request through `app.request` with auth applied by default and parses a JSON body when present. */
export async function sendJson(app: Hono<AppEnv>, call: JsonCall): Promise<JsonResult> {
  const headers: Record<string, string> = { ...AUTH_HEADERS, ...call.headers };
  const init: RequestInit = { method: call.method, headers };
  if (call.rawBody !== undefined) {
    init.body = call.rawBody;
    headers["content-type"] = "application/json";
  } else if (call.body !== undefined) {
    init.body = JSON.stringify(call.body);
    headers["content-type"] = "application/json";
  }
  const response = await app.request(call.path, init);
  const text = await response.text();
  return {
    status: response.status,
    body: text === "" ? undefined : (JSON.parse(text) as unknown),
    contentType: response.headers.get("content-type"),
  };
}
