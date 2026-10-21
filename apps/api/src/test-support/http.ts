import type { Hono } from "hono";
import type { AppEnv } from "../http/env.js";
import { tokenFor } from "./tokens.js";

export interface JsonCall {
  readonly method: string;
  readonly path: string;
  readonly body?: unknown;
  readonly headers?: Readonly<Record<string, string>>;
  readonly rawBody?: string;
  /** Learner whose personal access token is sent. Defaults to the owner learner. */
  readonly as?: string;
  /** Sends this raw credential as the bearer token instead of a learner's token. */
  readonly token?: string;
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

/** The bearer header for a call: the explicit token, else the learner's personal access token, else none. */
export async function authorizationFor(
  app: Hono<AppEnv>,
  call: Pick<JsonCall, "anonymous" | "as" | "token">,
): Promise<string | undefined> {
  if (call.anonymous === true) return undefined;
  const token = call.token ?? (await tokenFor(app, call.as));
  return `Bearer ${token}`;
}

/** Sends a request through `app.request` with a learner's personal access token by default and parses a JSON body when present. */
export async function sendJson(app: Hono<AppEnv>, call: JsonCall): Promise<JsonResult> {
  const headers: Record<string, string> = { ...call.headers };
  const authorization = await authorizationFor(app, call);
  if (authorization !== undefined && headers["authorization"] === undefined)
    headers["authorization"] = authorization;
  const body = bodyInit(call, headers);
  const response = await app.request(call.path, {
    method: call.method,
    headers,
    ...(body === undefined ? {} : { body }),
  });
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
