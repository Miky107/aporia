import { APICallError, LoadAPIKeyError } from "@ai-sdk/provider";
import { runtimeError, type ErrorKind, type RuntimeError } from "../../domain/errors.js";

/** HTTP status -> error kind (first match wins; ranges are checked after exact codes). */
const STATUS_KIND: ReadonlyMap<number, ErrorKind> = new Map([
  [401, "auth"],
  [403, "auth"],
  [402, "quota"],
  [408, "timeout"],
  [413, "context_overflow"],
  [429, "rate_limit"],
  [503, "overloaded"],
  [529, "overloaded"],
  [400, "invalid_request"],
  [422, "invalid_request"],
]);

/** Message needles (lowercase, plain `includes`: no regex backtracking) -> kind. */
const NEEDLES: readonly (readonly [string, ErrorKind])[] = [
  ["context length", "context_overflow"],
  ["context window", "context_overflow"],
  ["too many tokens", "context_overflow"],
  ["prompt is too long", "context_overflow"],
  ["maximum context", "context_overflow"],
  ["overloaded", "overloaded"],
  ["rate_limit", "rate_limit"],
  ["rate limit", "rate_limit"],
  ["insufficient_quota", "quota"],
  ["credit balance", "quota"],
  ["econnreset", "network"],
  ["fetch failed", "network"],
  ["etimedout", "timeout"],
  ["socket", "network"],
];

const byNeedle = (text: string): ErrorKind | undefined => {
  const lower = text.toLowerCase();
  return NEEDLES.find(([needle]) => lower.includes(needle))?.[1];
};

function retryAfterMs(headers: Record<string, string> | undefined): number | undefined {
  const raw = headers?.["retry-after-ms"] ?? headers?.["retry-after"];
  if (raw === undefined) return undefined;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return undefined;
  return headers?.["retry-after-ms"] === undefined ? Math.round(n * 1000) : Math.round(n);
}

const textOf = (e: unknown): string => {
  if (e instanceof Error) return e.message;
  if (typeof e === "string") return e;
  try {
    return JSON.stringify(e);
  } catch {
    return "unknown error";
  }
};

function kindOfStatus(status: number): ErrorKind {
  return STATUS_KIND.get(status) ?? (status >= 500 ? "server" : "invalid_request");
}

function fromApiCall(e: APICallError): RuntimeError {
  const status = e.statusCode;
  const body = `${e.message} ${e.responseBody ?? ""}`;
  const needle = byNeedle(body);
  const kind =
    needle === "context_overflow" || status === undefined
      ? (needle ?? "network")
      : kindOfStatus(status);
  const wait = retryAfterMs(e.responseHeaders);
  return runtimeError(kind, e.message, {
    ...(status === undefined ? {} : { status }),
    ...(wait === undefined ? {} : { retryAfterMs: wait }),
  });
}

/** Total: any thrown or streamed value becomes a classified `RuntimeError`. */
export function classifyError(e: unknown, signal?: AbortSignal): RuntimeError {
  if (signal?.aborted || (e instanceof Error && e.name === "AbortError"))
    return runtimeError("aborted", "aborted");
  if (APICallError.isInstance(e)) return fromApiCall(e);
  // A provider with no key configured cannot succeed on retry; the walk moves to the next candidate at once.
  if (LoadAPIKeyError.isInstance(e)) return runtimeError("auth", e.message);
  const message = textOf(e);
  return runtimeError(byNeedle(message) ?? "server", message);
}
