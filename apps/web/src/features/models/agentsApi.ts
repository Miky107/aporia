// The coding agents the desktop API finds on this computer (Claude Code, Codex). Not in contracts/openapi.yaml yet,
// so the body is checked here field by field, and a 404 or 405 means this API cannot list agents.
import { apiFetch } from "../session/api/apiRuntime";
import { ApiError } from "../session/api/http";
import type { FetchLike } from "../session/api/http";

export interface CodingAgent {
  readonly id: string;
  readonly name: string;
  readonly transport: string;
  readonly available: boolean;
  readonly version: string | null;
  readonly notes: string | null;
  /** Whether sessions may pick it as their backend. Absent means no: the list is read-only. */
  readonly selectable: boolean;
}

export type AgentsResult =
  | { readonly kind: "ready"; readonly agents: readonly CodingAgent[] }
  | { readonly kind: "unavailable" };

const PATH = "/settings/agents";

const text = (value: unknown): string | null =>
  typeof value === "string" && value !== "" ? value : null;

/** One entry, or null when it lacks an id or a name. */
export function parseAgent(value: unknown): CodingAgent | null {
  if (typeof value !== "object" || value === null) return null;
  const raw = value as Record<string, unknown>;
  const id = text(raw.id);
  const name = text(raw.name);
  if (id === null || name === null) return null;
  return {
    id,
    name,
    transport: text(raw.transport) ?? "",
    available: raw.available === true,
    version: text(raw.version),
    notes: text(raw.notes),
    selectable: raw.selectable === true,
  };
}

/** Accepts a bare array or a list envelope ({ items }). */
export function parseAgents(body: unknown): readonly CodingAgent[] {
  return entriesOf(body)
    .map(parseAgent)
    .filter((agent): agent is CodingAgent => agent !== null);
}

function entriesOf(body: unknown): readonly unknown[] {
  if (Array.isArray(body)) return body as unknown[];
  if (typeof body !== "object" || body === null) return [];
  const items = (body as { items?: unknown }).items;
  return Array.isArray(items) ? (items as unknown[]) : [];
}

export async function listAgents(fetchImpl: FetchLike = fetch): Promise<AgentsResult> {
  const response = await apiFetch(fetchImpl, PATH, { headers: { accept: "application/json" } });
  if (response.status === 404 || response.status === 405) {
    return { kind: "unavailable" };
  }
  if (!response.ok) {
    throw new ApiError(response.status, PATH);
  }
  return { kind: "ready", agents: parseAgents(await response.json()) };
}
