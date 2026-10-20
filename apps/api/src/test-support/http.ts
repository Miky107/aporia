import type { Hono } from "hono";
import type { AppEnv } from "../http/env.js";
import { mintToken } from "./tokens.js";

export interface JsonCall {
  readonly method: string;
  readonly path: string;
  readonly body?: unknown;
  readonly headers?: Readonly<Record<string, string>>;
  readonly rawBody?: string;
  /** Learner id of the minted token. */
  readonly as?: string;
  /** Send no Authorization header. */
  readonly anonymous?: boolean;
}

export interface JsonResult {
  readonly status: number;
  readonly body: unknown;
  readonly contentType: string | null;
  readonly headers: Headers;
}

function bodyInit(call: JsonCall, headers: Record<string, string>): string | undefined {
  const text = call.rawBody ?? (call.body === undefined ? undefined : JSON.stringify(call.body));
  if (text !== undefined) headers["content-type"] = "application/json";
  return text;
}

/** Sends a request through `app.request` with a valid bearer token by default and parses a JSON body when present. */
export async function sendJson(app: Hono<AppEnv>, call: JsonCall): Promise<JsonResult> {
  const headers: Record<string, string> = { ...call.headers };
  if (call.anonymous !== true) headers["authorization"] = `Bearer ${await mintToken(call.as === undefined ? {} : { sub: call.as })}`;
  const body = bodyInit(call, headers);
  const response = await app.request(call.path, { method: call.method, headers, ...(body === undefined ? {} : { body }) });
  const text = await response.text();
  return {
    status: response.status,
    body: text === "" ? undefined : (JSON.parse(text) as unknown),
    contentType: response.headers.get("content-type"),
    headers: response.headers,
  };
}

export function bodyOf(result: JsonResult): Record<string, unknown> {
  return result.body as Record<string, unknown>;
}
