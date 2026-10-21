// Contract test: contracts/openapi.yaml against the Hono app the API really builds.
//   (a) every documented operation is mounted, and every mounted route is documented;
//   (b) every operation that needs auth answers 401 without a token;
//   (c) the POST /threads example is accepted with the declared success status.
// Not covered: the declared response codes per route. RouteEntry does not expose its `responses`
// map, so comparing it needs a change in http/route.ts, which this test does not make.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Hono } from "hono";
import { parse } from "yaml";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestApp, TEST_WEB_ORIGIN, type TestApp } from "../../test-support/app.js";
import { sendJson } from "../../test-support/http.js";
import type { AppEnv } from "../env.js";

const SPEC_FILE = fileURLToPath(new URL("../../../../../contracts/openapi.yaml", import.meta.url));
const HTTP_METHODS = ["get", "post", "put", "patch", "delete"] as const;
type HttpMethod = (typeof HTTP_METHODS)[number];
const PLACEHOLDER_UUID = "00000000-0000-4000-8000-000000000001";
// Served by the SSE handler (ADR-004) and documented in contracts/asyncapi.yaml, not in openapi.
const SSE_ROUTE = "GET /sessions/{sessionId}/stream";

interface OpenApiOperation {
  readonly security?: readonly unknown[];
  readonly requestBody?: {
    readonly content?: Readonly<
      Record<string, { readonly examples?: Readonly<Record<string, { readonly value: unknown }>> }>
    >;
  };
  readonly responses: Readonly<Record<string, unknown>>;
}

interface OpenApiDocument {
  readonly security?: readonly unknown[];
  readonly paths: Readonly<Record<string, Partial<Record<HttpMethod, OpenApiOperation>>>>;
}

interface ContractOperation {
  /** "METHOD /path" with OpenAPI `{param}` templates, relative to /v1. */
  readonly key: string;
  readonly method: HttpMethod;
  readonly path: string;
  /** True when the effective security (operation override or global) is not empty. */
  readonly secured: boolean;
  readonly successStatuses: readonly number[];
  readonly examples: readonly unknown[];
}

function loadContract(): OpenApiDocument {
  return parse(readFileSync(SPEC_FILE, "utf8")) as OpenApiDocument;
}

function toContractOperation(
  method: HttpMethod,
  path: string,
  operation: OpenApiOperation,
  globalSecurity: readonly unknown[] | undefined,
): ContractOperation {
  const examples = operation.requestBody?.content?.["application/json"]?.examples ?? {};
  return {
    key: `${method.toUpperCase()} ${path}`,
    method,
    path,
    secured: (operation.security ?? globalSecurity ?? []).length > 0,
    successStatuses: Object.keys(operation.responses)
      .filter((code) => /^2\d\d$/.test(code))
      .map(Number),
    examples: Object.values(examples).map((example) => example.value),
  };
}

function listOperations(doc: OpenApiDocument): ContractOperation[] {
  return Object.entries(doc.paths).flatMap(([path, item]) =>
    HTTP_METHODS.flatMap((method) => {
      const operation = item[method];
      return operation === undefined
        ? []
        : [toContractOperation(method, path, operation, doc.security)];
    }),
  );
}

// Hono stores `/v1/...` paths with `:param` segments and one entry per handler in the chain.
function toOpenApiPath(honoPath: string): string {
  return honoPath.replace(/^\/v1(?=\/|$)/u, "").replace(/:(\w+)/gu, "{$1}");
}

function registeredKeys(app: Hono<AppEnv>): string[] {
  const keys = app.routes
    .filter((route) => (HTTP_METHODS as readonly string[]).includes(route.method.toLowerCase()))
    .map((route) => `${route.method.toUpperCase()} ${toOpenApiPath(route.path)}`);
  return [...new Set(keys)].filter((key) => key !== SSE_ROUTE);
}

// One line per drifted operation: documented but not mounted, or mounted but not documented.
function driftLines(documented: readonly string[], registered: readonly string[]): string[] {
  const docs = new Set(documented);
  const mounted = new Set(registered);
  return [
    ...[...docs].filter((key) => !mounted.has(key)).map((key) => `missing in app: ${key}`),
    ...[...mounted].filter((key) => !docs.has(key)).map((key) => `undocumented in openapi: ${key}`),
  ];
}

function concretePath(path: string): string {
  return `/v1${path.replace(/\{\w+\}/gu, PLACEHOLDER_UUID)}`;
}

/** Unsafe anonymous calls name the default web origin, so the CSRF guard lets them reach the 401 check. */
async function statusWithoutToken(
  app: Hono<AppEnv>,
  operation: ContractOperation,
): Promise<number> {
  const result = await sendJson(app, {
    method: operation.method.toUpperCase(),
    path: concretePath(operation.path),
    anonymous: true,
    headers: { origin: TEST_WEB_ORIGIN },
  });
  return result.status;
}

function requireOperation(
  operations: readonly ContractOperation[],
  key: string,
): ContractOperation {
  const found = operations.find((operation) => operation.key === key);
  if (found === undefined) throw new Error(`openapi has no operation ${key}`);
  return found;
}

function singleSuccessStatus(operation: ContractOperation): number {
  const [status, ...rest] = operation.successStatuses;
  if (status === undefined || rest.length > 0) {
    throw new Error(
      `${operation.key} must declare exactly one 2xx status, found [${operation.successStatuses.join(", ")}]`,
    );
  }
  return status;
}

const operations = listOperations(loadContract());
let current: TestApp;

beforeAll(() => {
  current = createTestApp();
});

afterAll(async () => {
  await current.root.shutdown();
});

describe("openapi contract", () => {
  it("documents every mounted route and mounts every documented operation", () => {
    const drift = driftLines(
      operations.map((operation) => operation.key),
      registeredKeys(current.app),
    );
    expect(drift, `Drifted operations:\n${drift.join("\n")}`).toEqual([]);
  });

  it.each(operations.filter((operation) => operation.secured))(
    "$key answers 401 without a token",
    async (operation) => {
      expect(await statusWithoutToken(current.app, operation)).toBe(401);
    },
  );

  it("accepts the POST /threads example with the declared success status", async () => {
    const operation = requireOperation(operations, "POST /threads");
    expect(operation.examples).toHaveLength(1);
    const result = await sendJson(current.app, {
      method: "POST",
      path: "/v1/threads",
      body: operation.examples[0],
    });
    expect(result.status).toBe(singleSuccessStatus(operation));
  });
});
