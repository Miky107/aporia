// The display gate the server applies before saving or showing a figure. Generic: it delegates to
// scene-runtime's displayProblems, which covers every primitive the runtime knows, and adds JSON paths for repair.
import { stageProblems } from "./stages.js";
import { displayProblems } from "@aporia/scene-runtime";
import { pathOf, withoutLeadingPath } from "./json-path.js";
import { neutralModel, normalizeSpec } from "./normalize.js";
import { allPrimitives } from "./registry.js";
import { shapeHints } from "./shape-hints.js";

export interface SpecProblem {
  readonly code: string;
  readonly message: string;
  readonly path?: string;
}

/** Specs larger than this are refused before rendering (illustrations, code and sandboxes have their own limits). */
export const MAX_SPEC_BYTES = 200_000;

/**
 * What the runtime's fallback adds when a spec cannot be parsed: a consequence of the other problems, never a cause, so it
 * is dropped when they are listed.
 */
const FALLBACK_NOISE: readonly RegExp[] = [
  /^the spec has no valid model$/,
  /^model of kind \S+ cannot be sampled$/,
  /^model has no domain to tabulate$/,
];

const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const isNoise = (p: SpecProblem): boolean => FALLBACK_NOISE.some((re) => re.test(p.message));

/** The problems with the fallback's echo removed, unless it is all there is. */
const withoutNoise = (problems: readonly SpecProblem[]): SpecProblem[] => {
  const causes = problems.filter((p) => !isNoise(p));
  return causes.length > 0 ? causes : [...problems];
};

const UNKNOWN_TYPE = /'[^']*' is not in the catalog$/;

/** The gate's message, with the way to repair it when the message alone does not say (an unknown primitive type). */
const repairable = (message: string): string =>
  UNKNOWN_TYPE.test(message)
    ? `${message}; use one of: ${allPrimitives()
        .map((entry) => entry.type)
        .join(", ")}`
    : message;

/** The display gate's problems, each with its path when one can be found. */
const gateProblems = (spec: Record<string, unknown>): SpecProblem[] =>
  withoutNoise(
    displayProblems(spec).map((p): SpecProblem => {
      const path = pathOf(spec, p.message);
      const message = repairable(p.message);
      return path === undefined ? { code: p.code, message } : { code: p.code, message, path };
    }),
  );

const TOP_KEY = /^[A-Za-z_]\w*/;
const KEPT_KEYS: ReadonlySet<string> = new Set(["primitives", "version"]);

/** The top-level keys the problems point at, other than the primitives: a schema failure there hides the rest. */
const brokenKeys = (problems: readonly SpecProblem[]): Set<string> =>
  new Set(
    problems.flatMap((p) => {
      const key = TOP_KEY.exec(p.path ?? "")?.[0];
      return key === undefined || KEPT_KEYS.has(key) ? [] : [key];
    }),
  );

/**
 * The problems a second pass finds once the broken top-level parts are set aside (a neutral model in place of a broken
 * one), so the primitives' own problems come in the same answer instead of after the next call.
 */
function hiddenProblems(
  spec: Record<string, unknown>,
  first: readonly SpecProblem[],
): SpecProblem[] {
  const broken = brokenKeys(first);
  if (broken.size === 0) return [];
  const rest = Object.fromEntries(Object.entries(spec).filter(([key]) => !broken.has(key)));
  const seen = new Set(first.map((p) => p.message));
  return gateProblems(broken.has("model") ? { ...rest, model: neutralModel() } : rest).filter(
    (p) => !seen.has(p.message) && brokenKeys([p]).size === 0,
  );
}

/** Every reason the spec must not be shown, each with the path it refers to when one can be found. */
export function validateSpec(spec: unknown): SpecProblem[] {
  if (!isObject(spec))
    return [
      { code: "invalid_spec", message: "the spec must be an object (a SceneSpec)", path: "$" },
    ];
  const size = new TextEncoder().encode(JSON.stringify(spec)).byteLength;
  if (size > MAX_SPEC_BYTES)
    return [
      {
        code: "too_large",
        message: `the spec is ${String(size)} bytes; the maximum is ${String(MAX_SPEC_BYTES)}`,
        path: "$",
      },
    ];
  const first = gateProblems(spec);
  // Stage expressions need a valid native scope; a schema fallback has no model parameters.
  return [...first, ...hiddenProblems(spec, first), ...(first.length ? [] : stageProblems(spec))];
}

/** The spec aporia_show stores and its problems: the boilerplate filled first (normalize.ts), then the display gate. */
export function checkedSpec(spec: unknown): {
  readonly spec: unknown;
  readonly problems: SpecProblem[];
} {
  const normalized = normalizeSpec(spec);
  return { spec: normalized, problems: validateSpec(normalized) };
}

const lineOf = (p: SpecProblem): string =>
  p.path === undefined
    ? `- ${p.message} [${p.code}]`
    : `- ${p.path}: ${withoutLeadingPath(p.message)} [${p.code}]`;

/** The repair text the model reads: one line per problem, path first, then the minimal shapes when `spec` is given. */
export const problemsText = (problems: readonly SpecProblem[], spec?: unknown): string =>
  [
    ...problems.map(lineOf),
    ...(spec === undefined || problems.length === 0
      ? []
      : shapeHints(
          spec,
          problems.map((p) => p.path),
        )),
  ].join("\n");
