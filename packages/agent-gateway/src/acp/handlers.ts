import { readFile } from "node:fs/promises";
import {
  RequestError,
  type PermissionOption,
  type ReadTextFileRequest,
  type ReadTextFileResponse,
  type RequestPermissionRequest,
  type RequestPermissionResponse,
} from "@agentclientprotocol/sdk";
import { GatewayError } from "../errors";
import type { PermissionDecision } from "../ports";
import type { PromptRun } from "../prompt-run";
import { resolveReadablePath } from "../security/paths";
import type { PermissionPolicy, PermissionRequestView } from "../security/permissions";
import { mapToolKind } from "./mapping";

/** Client-side state the handlers need. Accessors defer until the handshake has completed. */
export interface ClientHandlerState {
  readonly readRoots: readonly string[];
  readonly policy: PermissionPolicy;
  readonly currentRun: () => PromptRun | undefined;
  readonly upstreamSessionId: () => string | undefined;
}

/** Maps gateway errors to JSON-RPC errors so the agent sees a refusal, not a crash. */
export function toRequestError(error: unknown): RequestError {
  if (error instanceof RequestError) return error;
  if (error instanceof GatewayError) return RequestError.invalidParams(undefined, error.message);
  const message = error instanceof Error ? error.message : "Internal error";
  return RequestError.internalError(undefined, message);
}

/** Applies ACP's 1-based `line` and `limit` window. Defaults return the whole text. */
export function sliceLines(
  text: string,
  line: number | null | undefined,
  limit: number | null | undefined,
): string {
  const lines = text.split("\n");
  const start = Math.max(0, (line ?? 1) - 1);
  const end = limit === undefined || limit === null ? lines.length : start + Math.max(0, limit);
  return lines.slice(start, end).join("\n");
}

function assertSession(state: ClientHandlerState, sessionId: string): void {
  if (sessionId !== state.upstreamSessionId()) {
    throw new GatewayError("invalid_request", "Unknown session");
  }
}

export async function readTextFile(
  state: ClientHandlerState,
  params: ReadTextFileRequest,
): Promise<ReadTextFileResponse> {
  try {
    assertSession(state, params.sessionId);
    const real = await resolveReadablePath(params.path, state.readRoots);
    const text = await readFile(real, "utf8");
    return { content: sliceLines(text, params.line, params.limit) };
  } catch (error) {
    throw toRequestError(error);
  }
}

/** Picks the least-privileged option matching the decision, or none when the agent offered no match. */
export function pickOption(
  options: readonly PermissionOption[],
  decision: PermissionDecision,
): PermissionOption | undefined {
  const preferred: ReadonlyArray<PermissionOption["kind"]> =
    decision === "allow" ? ["allow_once"] : ["reject_once", "reject_always"];
  for (const kind of preferred) {
    const option = options.find((candidate) => candidate.kind === kind);
    if (option) return option;
  }
  return undefined;
}

/** A throwing or rejecting policy is treated as a denial. */
function decide(
  state: ClientHandlerState,
  request: PermissionRequestView,
): Promise<PermissionDecision> {
  return Promise.resolve()
    .then(() => state.policy(request, state.readRoots))
    .catch((): PermissionDecision => "deny");
}

export async function requestPermission(
  state: ClientHandlerState,
  params: RequestPermissionRequest,
): Promise<RequestPermissionResponse> {
  const { toolCall } = params;
  const kind = mapToolKind(toolCall.kind);
  const locations = (toolCall.locations ?? []).map((location) => location.path);
  const decision = await decide(state, { kind, locations });
  const option = pickOption(params.options, decision);
  state.currentRun()?.push({
    type: "permission_request",
    toolCallId: toolCall.toolCallId,
    title: toolCall.title ?? "",
    kind,
    decision,
    ...(option ? { optionId: option.optionId } : {}),
  });
  return option
    ? { outcome: { outcome: "selected", optionId: option.optionId } }
    : { outcome: { outcome: "cancelled" } };
}
