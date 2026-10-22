import { isRecord } from "../props/read.js";
import {
  ExtensionsSchema,
  NO_EXTENSIONS,
  withDefaults,
  type SpecExtensions,
} from "../spec-extensions.js";

/**
 * A raw spec split into what `@aporia/core` understands (v1) and the v2 extensions it does not carry yet.
 * TODO(R-11 §7): remove once `contracts/` ships the v2 fields; `core` then parses everything.
 */
export interface SplitSpec {
  /** Input for `SceneSpecSchema`: v2-only fields removed, version "2" normalised to "1" (any other version is kept for core to reject). */
  readonly core: unknown;
  readonly ext: SpecExtensions;
  /** True when any v2 field was present (selects the v2 validation rules). */
  readonly extended: boolean;
  /** Problems found while parsing the extensions themselves. */
  readonly problems: readonly string[];
}

const TOP_LEVEL = ["interaction", "layout", "claims", "citations", "presentation"] as const;
const MODEL_KINDS_AS_CUSTOM: ReadonlySet<unknown> = new Set(["simulation", "engine"]);
/** Satisfies `checks.minItems = 1` when every declared check is a trajectory check; passes on any acyclic (or empty) model.data. */
const PLACEHOLDER_CHECK = { structure: "acyclic" } as const;

const omit = (record: Record<string, unknown>, keys: readonly string[]): Record<string, unknown> =>
  Object.fromEntries(Object.entries(record).filter(([key]) => !keys.includes(key)));

const pick = (record: Record<string, unknown>, keys: readonly string[]): Record<string, unknown> =>
  Object.fromEntries(
    keys.filter((key) => record[key] !== undefined).map((key) => [key, record[key]]),
  );

const isTrajectoryCheck = (check: unknown): boolean =>
  isRecord(check) && check["over"] === "trajectory";

/** `model.params` entries that are declarations (objects); numeric or string constants stay for core. */
function splitParams(params: unknown): {
  declared: Record<string, unknown>;
  constants: Record<string, unknown>;
} {
  const entries = isRecord(params) ? Object.entries(params) : [];
  return {
    declared: Object.fromEntries(entries.filter(([, v]) => isRecord(v))),
    constants: Object.fromEntries(entries.filter(([, v]) => !isRecord(v))),
  };
}

function coreModel(
  model: Record<string, unknown>,
  constants: Record<string, unknown>,
): Record<string, unknown> {
  const checks = Array.isArray(model["checks"]) ? (model["checks"] as unknown[]) : undefined;
  const kept = checks?.filter((c) => !isTrajectoryCheck(c));
  const hasConstants = Object.keys(constants).length > 0;
  return {
    ...omit(model, ["derived", "simulation", "params", "checks", "kind"]),
    kind: MODEL_KINDS_AS_CUSTOM.has(model["kind"]) ? "custom" : model["kind"],
    ...(hasConstants ? { params: constants } : {}),
    ...(kept === undefined
      ? {}
      : { checks: kept.length === 0 && checks ? [PLACEHOLDER_CHECK] : kept }),
  };
}

function isExtended(
  raw: Record<string, unknown>,
  model: Record<string, unknown> | undefined,
  extRaw: object,
): boolean {
  const checks = Array.isArray(model?.["checks"]) ? (model["checks"] as unknown[]) : [];
  return Object.keys(extRaw).length > 0 || raw["version"] === "2" || checks.some(isTrajectoryCheck);
}

/** O(size of the extension fields): shallow copies only, the spec is never mutated. */
export function splitSpec(raw: unknown): SplitSpec {
  if (!isRecord(raw)) return { core: raw, ext: NO_EXTENSIONS, extended: false, problems: [] };
  const model = isRecord(raw["model"]) ? raw["model"] : undefined;
  const { declared, constants } = splitParams(model?.["params"]);
  const extRaw = {
    ...pick(raw, TOP_LEVEL),
    ...(model ? pick(model, ["derived", "simulation"]) : {}),
    ...(Object.keys(declared).length > 0 ? { params: declared } : {}),
  };
  const extended = isExtended(raw, model, extRaw);
  if (!extended) return { core: raw, ext: NO_EXTENSIONS, extended: false, problems: [] };
  const parsed = ExtensionsSchema.safeParse(extRaw);
  const core = {
    ...omit(raw, [...TOP_LEVEL, "model", "version"]),
    version: raw["version"] === "2" ? "1" : raw["version"],
    ...(model ? { model: coreModel(model, constants) } : {}),
  };
  if (parsed.success) return { core, ext: withDefaults(parsed.data), extended, problems: [] };
  const problems = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
  return { core, ext: NO_EXTENSIONS, extended, problems };
}
