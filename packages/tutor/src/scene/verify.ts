import { CATALOG_RULES, PRIMITIVES, type SceneSpec } from "@aporia/core/generated";
import { runChecks, validateScene, type SourceSpan } from "@aporia/core";
import { createSceneInstance, displayReport, type DisplayReport } from "@aporia/scene-runtime";
import { pruneDangling } from "./refs.js";
import { bareProblem, thinProblem, type Asked } from "./thin.js";

export type Rung = "none" | "primitive" | "table" | "text";
const RANK: Readonly<Record<Rung, number>> = { none: 0, primitive: 1, table: 2, text: 3 };

export interface VerifyOptions extends Asked {
  /** Worst render rung accepted: `primitive` for a first draft, `table` once the draft was already degraded. */
  readonly maxRung: Rung;
  readonly sources?: readonly SourceSpan[] | undefined;
  readonly facts?: readonly { readonly id: string }[] | undefined;
}

export type Verification =
  | { readonly ok: true; readonly spec: SceneSpec; readonly rung: Rung }
  | {
      readonly ok: false;
      readonly errors: readonly string[];
      readonly paths: readonly string[];
      /** Every error is about quality, not integrity: the figure is sound but thin, so it may be shown when no repair mends it. */
      readonly soft: boolean;
    };

/** Errors of one kind of check, with the path of each failing entry. */
interface Found {
  readonly errors: string[];
  readonly paths: string[];
}

const CATALOG = { rules: CATALOG_RULES.rules, primitives: PRIMITIVES } as unknown as Parameters<
  typeof validateScene
>[1];

function violationsOf(spec: SceneSpec, opts: VerifyOptions): Found {
  const found = validateScene(spec, CATALOG, {
    ...(opts.sources ? { sources: opts.sources } : {}),
    ...(opts.facts ? { facts: opts.facts } : {}),
  });
  return {
    errors: found.violations.map((v) => `${v.rule} ${v.path}: ${v.message}`),
    paths: found.violations.map((v) => v.path),
  };
}

/** Failing model checks, each at its `model.checks[i]` path; a model left with no check cannot pass by default. */
function checkViolations(spec: SceneSpec): Found {
  if (spec.model.checks.length === 0) {
    return {
      errors: ["check model.checks: no check left to verify the model"],
      paths: ["model.checks"],
    };
  }
  const failed = runChecks(spec.model as never).filter((c) => !c.ok);
  return {
    errors: failed.map((c) => `check model.checks[${String(c.index)}]: ${c.kind}: ${c.message}`),
    paths: failed.map((c) => `model.checks[${String(c.index)}]`),
  };
}

interface Smoke {
  readonly rung: Rung;
  readonly errors: readonly string[];
  readonly paths: readonly string[];
  readonly soft?: boolean;
}

/**
 * `primitives[i]` paths of the primitives the runtime replaced by their fallback (each reported as `id: from -> to`),
 * so `degradeSpec` can drop them.
 */
const replacedPaths = (spec: SceneSpec, replaced: readonly string[]): string[] => {
  const ids = new Set(replaced.map((r) => r.split(": ")[0]));
  return spec.primitives.flatMap((p, i) => (ids.has(p.id) ? [`primitives[${String(i)}]`] : []));
};

/** One soft error naming `ids` (none when there is nothing to name). */
const flaw = (ids: readonly string[], say: (named: string) => string): string[] =>
  ids.length === 0 ? [] : [say(ids.join(", "))];

/** Flaws of quality in a figure that is otherwise sound: nothing drawn, joints that come apart or turn nothing, bands off their pieces, controls that move none of what was asked. */
function softProblems(spec: SceneSpec, report: DisplayReport, asked: Asked): string[] {
  const found = [bareProblem(spec), thinProblem(report.sweep, asked)].flatMap((why) =>
    why === undefined ? [] : [`display thin: ${why}`],
  );
  const idle = flaw(
    report.idle,
    (ids) =>
      `display idle: ${ids} turns no piece; set joint to its id on the pieces that swing with it, or drop the joint`,
  );
  const loose = flaw(
    report.loose,
    (ids) =>
      `display detached: the pieces joined at ${ids} come apart as the joint turns; ` +
      "set pivotAt to the end of the piece the joint holds, or draw the pieces touching there",
  );
  const stranded = flaw(
    report.stranded,
    (ids) =>
      `display stranded: ${ids} end off the pieces they hold; set fromJoint and toJoint on a band to the joint of the piece ` +
      "each end rests on, or move the ends onto the pieces; a joint every piece rides turns the whole figure, " +
      "so leave the piece that stays put without it",
  );
  return [...idle, ...loose, ...stranded, ...found];
}

/**
 * Render smoke test and display gate: a figure the learner would see with raw ids, clipped or overlapping text, an
 * unbound control or a primitive swapped for its fallback table fails here, so it is repaired or omitted, never shipped.
 * A sound figure whose controls move nothing the request names, or whose joints come apart as they turn, fails softly
 * (see `bareProblem`, `thinProblem`, `looseJoints`, `unusedJoints` and `strandedPieces`).
 */
function smoke(spec: SceneSpec, opts: VerifyOptions): Smoke {
  try {
    const { degradation } = createSceneInstance(spec);
    const rung = degradation.rung;
    if (RANK[rung] > RANK[opts.maxRung])
      return {
        rung,
        errors: [`render degraded to ${rung}: ${degradation.reasons.join("; ")}`],
        paths: [],
      };
    const report = displayReport(spec);
    const errors = report.problems.map((p) => `display ${p.code}: ${p.message}`);
    const soft = errors.length === 0 ? softProblems(spec, report, opts) : [];
    if (soft.length > 0) return { rung, errors: soft, paths: [], soft: true };
    return { rung, errors, paths: replacedPaths(spec, degradation.replaced) };
  } catch (error) {
    return {
      rung: "text",
      errors: [`render threw: ${error instanceof Error ? error.message : String(error)}`],
      paths: [],
    };
  }
}

/**
 * Deterministic acceptance of a drafted scene (R-07 §5). Composition rules and model checks always run, so every
 * failure is reported with its path; the render smoke test and the display gate run only once they pass.
 */
export function verifyScene(spec: SceneSpec, opts: VerifyOptions): Verification {
  const rules = violationsOf(spec, opts);
  const checks = checkViolations(spec);
  const errors = [...rules.errors, ...checks.errors];
  if (errors.length > 0)
    return { ok: false, errors, paths: [...rules.paths, ...checks.paths], soft: false };
  const rendered = smoke(spec, opts);
  if (rendered.errors.length === 0) return { ok: true, spec, rung: rendered.rung };
  return {
    ok: false,
    errors: rendered.errors,
    paths: rendered.paths,
    soft: rendered.soft === true,
  };
}

const PRIMITIVE_PATH = /^primitives\[(\d+)\]/;
const CHECK_PATH = /^model\.checks\[(\d+)\]/;
const CLAIM_PATH = /^claims\[(\d+)\]/;
const CITATION_PATH = /^citations\[(\d+)\]/;
/** Sections dropped whole when a path points into them; claims and citations are dropped entry by entry. */
const OPTIONAL_SECTIONS = [
  "interaction",
  "bindings",
  "annotations",
  "tour",
  "control",
  "slowLayer",
] as const;

/** Entries a path points at: `<section>[i]...` names entry i, a bare `<section>` names every entry. */
function pointedAt(
  paths: readonly string[],
  section: string,
  pattern: RegExp,
  count: number,
): Set<number> {
  const hit = new Set<number>();
  for (const path of paths) {
    const index = pattern.exec(path)?.[1];
    if (index !== undefined && Number(index) < count) hit.add(Number(index));
    if (path === section) for (let i = 0; i < count; i += 1) hit.add(i);
  }
  return hit;
}

interface Drops {
  readonly primitives: ReadonlySet<number>;
  readonly checks: ReadonlySet<number>;
  readonly claims: ReadonlySet<number>;
  readonly citations: ReadonlySet<number>;
  readonly sections: ReadonlySet<string>;
}

function dropsOf(spec: SceneSpec, paths: readonly string[]): Drops {
  const heads = new Set(paths.map((p) => p.split(/[.[]/)[0] ?? ""));
  return {
    primitives: pointedAt(paths, "primitives", PRIMITIVE_PATH, spec.primitives.length),
    checks: pointedAt(paths, "model.checks", CHECK_PATH, spec.model.checks.length),
    claims: pointedAt(paths, "claims", CLAIM_PATH, spec.claims?.length ?? 0),
    citations: pointedAt(paths, "citations", CITATION_PATH, spec.citations?.length ?? 0),
    sections: new Set(OPTIONAL_SECTIONS.filter((s) => heads.has(s))),
  };
}

const keepAt = <T>(list: readonly T[], drop: ReadonlySet<number>): T[] =>
  list.filter((_, i) => !drop.has(i));

/**
 * Degradation of a failing draft, not a template: drops the primitives, checks, claims and citations the verifier
 * pointed at, and the optional sections it pointed into, then prunes every reference left dangling. Returns
 * undefined when nothing could be removed, or when no primitive or check is left to verify and render.
 */
export function degradeSpec(spec: SceneSpec, paths: readonly string[]): SceneSpec | undefined {
  const drop = dropsOf(spec, paths);
  const removed =
    drop.primitives.size +
    drop.checks.size +
    drop.claims.size +
    drop.citations.size +
    drop.sections.size;
  const primitives = keepAt(spec.primitives, drop.primitives);
  const checks = keepAt(spec.model.checks, drop.checks);
  if (removed === 0 || primitives.length === 0 || checks.length === 0) return undefined;
  const next = {
    ...spec,
    primitives,
    model: { ...spec.model, checks },
    claims: spec.claims && keepAt(spec.claims, drop.claims),
    citations: spec.citations && keepAt(spec.citations, drop.citations),
  };
  const kept = Object.entries(next).filter(
    ([key, value]) => value !== undefined && !drop.sections.has(key),
  );
  return pruneDangling(Object.fromEntries(kept) as unknown as SceneSpec);
}
