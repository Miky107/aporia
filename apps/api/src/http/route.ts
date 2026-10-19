import type { Context } from "hono";
import { z } from "zod";
import type { AppEnv } from "./env.js";
import { HttpProblem } from "./problem.js";
import { emptyResponse, jsonResponse } from "./responses.js";
import { parseWith } from "./validation.js";

export const API_BASE_PATH = "/v1";

export type HttpMethod = "get" | "post" | "put";

/** Success status → body schema. `null` means the status carries no body. */
export type ResponseMap = Readonly<Record<number, z.ZodType | null>>;

export interface RouteResult {
  readonly status: number;
  readonly body?: unknown;
}

export interface RouteInput<P extends z.ZodType, Q extends z.ZodType, B extends z.ZodType> {
  readonly params: z.output<P>;
  readonly query: z.output<Q>;
  readonly body: z.output<B>;
  readonly userId: string;
  readonly origin: string;
}

export interface RouteSpec<P extends z.ZodType, Q extends z.ZodType, B extends z.ZodType> {
  readonly operationId: string;
  readonly method: HttpMethod;
  /** OpenAPI path relative to API_BASE_PATH, e.g. `/threads/{threadId}`. */
  readonly path: string;
  readonly params?: P;
  readonly query?: Q;
  readonly body?: B;
  readonly responses: ResponseMap;
  readonly handler: (input: RouteInput<P, Q, B>) => Promise<RouteResult>;
}

/** Type-erased entry for the route table. The typed handler is captured inside `handle`. */
export interface RouteEntry {
  readonly operationId: string;
  readonly method: HttpMethod;
  readonly path: string;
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
    throw new HttpProblem({ status: 400, code: "malformed-json", title: "Malformed JSON" }, "Request body is not valid JSON");
  }
}

function renderResult(responses: ResponseMap, result: RouteResult): Response {
  const schema = responses[result.status];
  if (schema === undefined) throw new Error(`Handler returned undeclared status ${String(result.status)}`);
  if (schema === null) return emptyResponse(result.status);
  return jsonResponse(parseWith(schema, result.body, "response"), result.status);
}

export function defineRoute<
  P extends z.ZodType = typeof EMPTY_OBJECT,
  Q extends z.ZodType = typeof EMPTY_OBJECT,
  B extends z.ZodType = z.ZodUndefined,
>(spec: RouteSpec<P, Q, B>): RouteEntry {
  return {
    operationId: spec.operationId,
    method: spec.method,
    path: spec.path,
    handle: async (c) => {
      const params = parseWith(spec.params ?? EMPTY_OBJECT, c.req.param(), "path");
      const query = parseWith(spec.query ?? EMPTY_OBJECT, c.req.query(), "query");
      const rawBody = spec.body === undefined ? undefined : await readJsonBody(c);
      const body = parseWith(spec.body ?? z.undefined(), rawBody, "body");
      const result = await spec.handler({
        params,
        query,
        body,
        userId: c.get("userId"),
        origin: new URL(c.req.url).origin,
      } as RouteInput<P, Q, B>);
      return renderResult(spec.responses, result);
    },
  };
}
