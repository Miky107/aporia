import type { PermissionDecision, ToolKind } from "../ports";
import { realpathWithin } from "./paths";

export interface PermissionRequestView {
  readonly kind: ToolKind;
  readonly locations: readonly string[];
}

/** Decides a tool permission request. Must not throw; any doubt resolves to "deny". */
export type PermissionPolicy = (
  request: PermissionRequestView,
  readRoots: readonly string[],
) => Promise<PermissionDecision>;

/**
 * Default-deny. Reasoning is harmless; reads and searches are allowed only when
 * every location is inside a granted folder. Edits, deletes, moves, commands,
 * fetches and mode switches are refused.
 */
export const defaultPermissionPolicy: PermissionPolicy = (request, readRoots) => {
  switch (request.kind) {
    case "think":
      return Promise.resolve("allow");
    case "read":
    case "search":
      return allLocationsGranted(request.locations, readRoots);
    default:
      return Promise.resolve("deny");
  }
};

async function allLocationsGranted(
  locations: readonly string[],
  roots: readonly string[],
): Promise<PermissionDecision> {
  if (locations.length === 0) return "deny";
  const resolved = await Promise.all(locations.map((location) => realpathWithin(location, roots)));
  return resolved.every((real) => real !== undefined) ? "allow" : "deny";
}
