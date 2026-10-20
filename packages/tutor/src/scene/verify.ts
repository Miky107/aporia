import { CATALOG_RULES, PRIMITIVES, type SceneSpec } from "@aporia/core/generated";
import { runChecks, validateScene, type SourceSpan } from "@aporia/core";
import { createSceneInstance } from "@aporia/scene-runtime";

export type Rung = "none" | "primitive" | "table" | "text";
const RANK: Readonly<Record<Rung, number>> = { none: 0, primitive: 1, table: 2, text: 3 };

export interface VerifyOptions {
  /** Worst render rung accepted: `primitive` for a first draft, `table` once the draft was already degraded. */
  readonly maxRung: Rung;
  readonly sources?: readonly SourceSpan[] | undefined;
  readonly facts?: readonly { readonly id: string }[] | undefined;
}

export type Verification =
  | { readonly ok: true; readonly spec: SceneSpec; readonly rung: Rung }
  | { readonly ok: false; readonly errors: readonly string[]; readonly paths: readonly string[] };

const CATALOG = { rules: CATALOG_RULES.rules, primitives: PRIMITIVES } as unknown as Parameters<typeof validateScene>[1];

function violationsOf(spec: SceneSpec, opts: VerifyOptions): { errors: string[]; paths: string[] } {
  const found = validateScene(spec, CATALOG, {
    ...(opts.sources ? { sources: opts.sources } : {}),
    ...(opts.facts ? { facts: opts.facts } : {}),
  });
  return {
    errors: found.violations.map((v) => `${v.rule} ${v.path}: ${v.message}`),
    paths: found.violations.map((v) => v.path),
  };
}

function failedChecks(spec: SceneSpec): string[] {
  return runChecks(spec.model as never)
    .filter((c) => !c.ok)
    .map((c) => `check[${String(c.index)}] ${c.kind}: ${c.message}`);
}

function smoke(spec: SceneSpec, maxRung: Rung): { rung: Rung; error?: string } {
  try {
    const { degradation } = createSceneInstance(spec);
    const rung = degradation.rung;
    return RANK[rung] <= RANK[maxRung] ? { rung } : { rung, error: `render degraded to ${rung}: ${degradation.reasons.join("; ")}` };
  } catch (error) {
    return { rung: "text", error: `render threw: ${error instanceof Error ? error.message : String(error)}` };
  }
}

/** Deterministic acceptance of a drafted scene: composition rules, model checks, render smoke test (R-07 §5). */
export function verifyScene(spec: SceneSpec, opts: VerifyOptions): Verification {
  const rules = violationsOf(spec, opts);
  const checks = rules.errors.length === 0 ? failedChecks(spec) : [];
  const errors = [...rules.errors, ...checks];
  if (errors.length > 0) return { ok: false, errors, paths: rules.paths };
  const rendered = smoke(spec, opts.maxRung);
  return rendered.error ? { ok: false, errors: [rendered.error], paths: [] } : { ok: true, spec, rung: rendered.rung };
}

const PRIMITIVE_PATH = /^primitives\[(\d+)\]/;
const OPTIONAL_SECTIONS = ["interaction", "bindings", "annotations", "claims", "citations", "tour", "control", "slowLayer"] as const;

/**
 * Degradation of a failing draft, not a template: drops the primitives and optional sections the verifier pointed at
 * and keeps the verified model. Returns undefined when nothing could be removed or nothing renderable is left.
 */
export function degradeSpec(spec: SceneSpec, paths: readonly string[]): SceneSpec | undefined {
  const bad = new Set(paths.flatMap((p) => PRIMITIVE_PATH.exec(p)?.[1] ?? []).map(Number));
  const sections = new Set(paths.map((p) => p.split(/[.[]/)[0] ?? ""));
  const primitives = spec.primitives.filter((_, i) => !bad.has(i));
  const dropped = OPTIONAL_SECTIONS.filter((s) => sections.has(s) || s === "claims" || s === "citations");
  if (primitives.length === 0 || (bad.size === 0 && dropped.length === 0)) return undefined;
  const kept = Object.entries({ ...spec, primitives }).filter(([key]) => !(dropped as readonly string[]).includes(key));
  return Object.fromEntries(kept) as unknown as SceneSpec;
}
