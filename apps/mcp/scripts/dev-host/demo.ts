// What the dev host's update buttons pick from a spec: the first param with a range (for set and the demo patch) and
// the callout targets (for focus).
import { isRecord } from "./fixtures.js";

export interface RangedParam {
  readonly name: string;
  readonly min: number;
  readonly max: number;
}

/** The first param of the spec's model with a numeric range. O(params). */
export function firstRangedParam(spec: unknown): RangedParam | undefined {
  const model = isRecord(spec) ? spec["model"] : undefined;
  const params = isRecord(model) ? model["params"] : undefined;
  if (!isRecord(params)) return undefined;
  for (const [name, decl] of Object.entries(params)) {
    const range = isRecord(decl) ? decl["range"] : undefined;
    if (Array.isArray(range) && typeof range[0] === "number" && typeof range[1] === "number")
      return { name, min: range[0], max: range[1] };
  }
  return undefined;
}

/** The targets the spec's callouts point at, else the ids of its primitives. O(primitives + callouts). */
export function calloutTargetsOf(spec: unknown): string[] {
  const primitives = isRecord(spec) && Array.isArray(spec["primitives"]) ? spec["primitives"] : [];
  const records = primitives.filter(isRecord);
  const targets = records
    .filter((p) => p["type"] === "callouts" && Array.isArray(p["items"]))
    .flatMap((p) => (p["items"] as unknown[]).filter(isRecord))
    .map((item) => item["target"])
    .filter((t): t is string => typeof t === "string");
  return targets.length > 0
    ? targets
    : records.map((p) => p["id"]).filter((id): id is string => typeof id === "string");
}
