/**
 * JSON-RPC 2.0 between a figure and its slow-layer sandbox. The host sends `load` (a request) and `update`
 * (a notification); the sandbox sends `ready` once its bootstrap runs and answers `load` with a result or an error.
 * Every payload is plain JSON: no code, function or DOM node ever crosses the boundary after the frame is built.
 */

import type { SandboxTheme } from "./sandboxSdk";
import type { Drawn } from "./swap";

export const RPC = "2.0";

/** What the sandboxed code is given: the model of truth as JSON, the params now, and how to draw. */
export interface LoadParams {
  readonly model: unknown;
  readonly params: Readonly<Record<string, number>>;
  readonly width: number;
  readonly height: number;
  readonly reducedMotion: boolean;
  /** The theme colours the code may use, by name, as CSS colour strings. */
  readonly theme: SandboxTheme;
}

export type HostMessage =
  | {
      readonly jsonrpc: typeof RPC;
      readonly id: number;
      readonly method: "load";
      readonly params: LoadParams;
    }
  | {
      readonly jsonrpc: typeof RPC;
      readonly method: "update";
      readonly params: { readonly params: Readonly<Record<string, number>> };
    };

export type SandboxMessage =
  | { readonly kind: "ready" }
  /** `drawn` is what the figure painted, when it said. */
  | { readonly kind: "result"; readonly id: number; readonly drawn?: Drawn }
  | { readonly kind: "error"; readonly id: number | null; readonly message: string };

export const loadRequest = (id: number, params: LoadParams): HostMessage => ({
  jsonrpc: RPC,
  id,
  method: "load",
  params,
});

export const updateNotice = (params: Readonly<Record<string, number>>): HostMessage => ({
  jsonrpc: RPC,
  method: "update",
  params: { params },
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const MAX_MESSAGE = 300;
const MAX_DRAWN = 100_000;

const countOf = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isFinite(value) && value >= 0
    ? Math.min(Math.floor(value), MAX_DRAWN)
    : undefined;

/** O(1) What the figure says it painted: two bounded counts, or undefined when either is missing or not a count. */
function drawnOf(value: unknown): Drawn | undefined {
  if (!isRecord(value)) return undefined;
  const shapes = countOf(value["shapes"]);
  const texts = countOf(value["texts"]);
  return shapes === undefined || texts === undefined ? undefined : { shapes, texts };
}

/** O(1) A successful `load` reply, with what the figure painted when it reported it. */
function resultOf(id: number, result: Record<string, unknown>): SandboxMessage {
  const drawn = drawnOf(result["drawn"]);
  return drawn === undefined ? { kind: "result", id } : { kind: "result", id, drawn };
}

/** O(1) An error reply: its id (null for an error outside a request) and a bounded message. */
function errorOf(id: unknown, error: unknown): SandboxMessage | undefined {
  if (!isRecord(error) || (typeof id !== "number" && id !== null)) return undefined;
  const message =
    typeof error["message"] === "string"
      ? error["message"].slice(0, MAX_MESSAGE)
      : "the sandboxed code failed";
  return { kind: "error", id, message };
}

/** O(1) A sandbox message, or undefined for anything that is not well-formed JSON-RPC from the bootstrap. Never throws. */
export function parseSandboxMessage(data: unknown): SandboxMessage | undefined {
  if (!isRecord(data) || data["jsonrpc"] !== RPC) return undefined;
  const id = data["id"];
  if (data["method"] === "ready" && id === undefined) return { kind: "ready" };
  const result = data["result"];
  if (typeof id === "number" && isRecord(result)) return resultOf(id, result);
  return errorOf(id, data["error"]);
}
