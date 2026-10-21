import type { Context } from "hono";
import { getCookie } from "hono/cookie";
import { z } from "zod";
import type { Principal } from "../ports/auth.js";
import { enforceAccess, type RouteAccess } from "./access.js";
import { binaryResponse, type BinaryStream } from "./binary.js";
import { clientInfo } from "./client-info.js";
import type { AppEnv } from "./env.js";
import { HttpProblem } from "./problem.js";
import { emptyResponse, jsonResponse } from "./responses.js";
import { parseWith } from "./validation.js";

export const API_BASE_PATH = "/v1";

export type HttpMethod = "get" | "post" | "put" | "patch" | "delete";

/** Success status → body schema. `null` means the status carries no body. */
export type ResponseMap = Readonly<Record<number, z.ZodType | null>>;

/** Request facts that routes need beyond the parsed input: client address, user agent and cookies. */
export interface RouteClient {
  readonly ip: string | undefined;
  readonly userAgent: string | undefined;
  readonly cookies: Readonly<Record<string, string>>;
}

export interface RouteResult {
  readonly status: number;
  readonly body?: unknown;
  /** Extra response headers, for example `location` on redirects. */
  readonly headers?: Readonly<Record<string, string>>;
  /** Each entry is sent as one Set-Cookie header. */
  readonly cookies?: readonly string[];
  /** A binary body streamed as is. The status must still be declared in `responses`, with `null`. */
  readonly stream?: BinaryStream;
}

interface RouteInputBase<P extends z.ZodType, Q extends z.ZodType, B extends z.ZodType> {
  readonly params: z.output<P>;
  readonly query: z.output<Q>;
  readonly body: z.output<B>;
  readonly origin: string;
  readonly client: RouteClient;
}

/** Principal routes receive a verified principal and its user id. Public routes receive it only when one was presented. */
export type RouteInput<
  P extends z.ZodType,
  Q extends z.ZodType,
  B extends z.ZodType,
  A extends RouteAccess = "principal",
> = RouteInputBase<P, Q, B> &
  (A extends "public"
    ? { readonly principal: Principal | undefined }
    : { readonly principal: Principal; readonly userId: string });

export interface RouteSpec<
  P extends z.ZodType,
  Q extends z.ZodType,
  B extends z.ZodType,
  A extends RouteAccess,
> {
  readonly operationId: string;
  readonly method: HttpMethod;
  /** OpenAPI path relative to API_BASE_PATH, e.g. `/threads/{threadId}`. */
  readonly path: string;
  readonly params?: P;
  readonly query?: Q;
  readonly body?: B;
  readonly responses: ResponseMap;
  /** Defaults to `principal`: anonymous callers get 401 before any parsing. */
  readonly access?: A;
  readonly handler: (input: RouteInput<P, Q, B, A>) => Promise<RouteResult>;
}

/** Type-erased entry for the route table. The typed handler is captured inside `handle`. */
export interface RouteEntry {
  readonly operationId: string;
  readonly method: HttpMethod;
  readonly path: string;
  /** Omitted by hand-written entries, which the route table treats as `principal`. */
  readonly access?: RouteAccess;
  readonly handle: (c: Context<AppEnv>) => Promise<Response>;
}

const EMPTY_OBJECT = z.object({});

/** OpenAPI `{name}` path templates to Hono `:name` syntax. */
export function toHonoPath(openApiPath: string): string {
  return openApiPath.replace(/\{(\w+)\}/gu, ":$1");
}

async function readJsonBody(c: Context<AppEnv>): Promise<unknown> {
  const text = await c.req.text();
  if (text.trim() === "") return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new HttpProblem(
      { status: 400, code: "malformed-json", title: "Malformed JSON" },
      "Request body is not valid JSON",
    );
  }
}

function responseHeaders(result: RouteResult): Headers {
  const headers = new Headers(result.headers);
  for (const cookie of result.cookies ?? []) headers.append("set-cookie", cookie);
  return headers;
}

function renderResult(responses: ResponseMap, result: RouteResult): Response {
  const schema = responses[result.status];
  if (schema === undefined)
    throw new Error(`Handler returned undeclared status ${String(result.status)}`);
  const headers = responseHeaders(result);
  if (result.stream !== undefined) return binaryResponse(result.stream, result.status, headers);
  if (schema === null) return emptyResponse(result.status, headers);
  return jsonResponse(parseWith(schema, result.body, "response"), result.status, headers);
}

function clientOf(c: Context<AppEnv>): RouteClient {
  const info = clientInfo(c);
  return { ip: info.ip, userAgent: info.userAgent, cookies: getCookie(c) };
}

export function defineRoute<
  P extends z.ZodType = typeof EMPTY_OBJECT,
  Q extends z.ZodType = typeof EMPTY_OBJECT,
  B extends z.ZodType = z.ZodUndefined,
  A extends RouteAccess = "principal",
>(spec: RouteSpec<P, Q, B, A>): RouteEntry {
  const access: RouteAccess = spec.access ?? "principal";
  return {
    operationId: spec.operationId,
    method: spec.method,
    path: spec.path,
    access,
    handle: async (c) => {
      const principal = enforceAccess(access, c);
      const params = parseWith(spec.params ?? EMPTY_OBJECT, c.req.param(), "path");
      const query = parseWith(spec.query ?? EMPTY_OBJECT, c.req.query(), "query");
      const rawBody = spec.body === undefined ? undefined : await readJsonBody(c);
      const body = parseWith(spec.body ?? z.undefined(), rawBody, "body");
      const result = await spec.handler({
        params,
        query,
        body,
        origin: new URL(c.req.url).origin,
        client: clientOf(c),
        principal,
        userId: principal?.userId,
      } as RouteInput<P, Q, B, A>);
      return renderResult(spec.responses, result);
    },
  };
}
