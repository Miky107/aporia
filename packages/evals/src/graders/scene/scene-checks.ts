import {
  runChecks,
  type CheckableModel,
  type CheckKind,
  type CheckResult,
  type SceneSpec,
} from "@aporia/core";
import { z } from "zod";
import { foldChecks, type Check } from "../checks";
import { normalizeText } from "../text/normalize";
import type { GradeContext, GradeResult } from "../types";
import { NO_SCENE, objectsOf, sceneSpecOf } from "./spec";

const StringList = z.array(z.string()).optional();
const OracleSchema = z.object({
  structure: z.array(z.enum(["acyclic", "connected", "spans_all_tokens", "ordered"])).optional(),
  checksInclude: z.array(z.enum(["point", "invariant", "structural"])).optional(),
  mustInclude: StringList,
  primitivesInclude: StringList,
  primitivesAnyOf: StringList,
  primitivesExclude: StringList,
});

const DEFAULT_ALIASES = ["f", "model"];

/** Curve ids are valid model-call names inside invariants, next to the defaults. */
function aliasesOf(primitives: readonly Record<string, unknown>[]): string[] {
  const curves = primitives.filter((p) => p["type"] === "curve").map((p) => p["id"]);
  return [...DEFAULT_ALIASES, ...curves.filter((id): id is string => typeof id === "string")];
}

const ruleIdOf = (result: CheckResult): string => result.errorCode ?? `check.${result.kind}`;

function checkLabels(results: readonly CheckResult[]): Check[] {
  return results.map((r) => ({
    ok: r.ok,
    label: `check #${String(r.index)} (${r.kind}): ${r.message}`,
  }));
}

function includeChecks(kinds: readonly CheckKind[], results: readonly CheckResult[]): Check[] {
  const present = new Set(results.map((r) => r.kind));
  return kinds.map((kind) => ({ ok: present.has(kind), label: `no ${kind} check ran` }));
}

function mustInclude(needles: readonly string[], haystack: string): Check[] {
  return needles.map((needle) => ({
    ok: haystack.includes(normalizeText(needle)),
    label: `scene does not mention ${JSON.stringify(needle)}`,
  }));
}

function primitivesInclude(types: readonly string[], present: readonly unknown[]): Check[] {
  const have = new Set(present);
  return types.map((type) => ({ ok: have.has(type), label: `primitive ${type} missing` }));
}

/** At least one of `types` appears (a structural pick among equivalents); vacuous when the list is empty. */
function primitivesAnyOf(types: readonly string[], present: readonly unknown[]): Check[] {
  return types.length === 0
    ? []
    : [
        {
          ok: types.some((t) => present.includes(t)),
          label: `none of ${types.join(", ")} present`,
        },
      ];
}

/** None of `types` appears (e.g. a chart where the concept is a structure). */
function primitivesExclude(types: readonly string[], present: readonly unknown[]): Check[] {
  return types.map((type) => ({
    ok: !present.includes(type),
    label: `primitive ${type} should not be used`,
  }));
}

function expectationChecks(
  oracle: z.infer<typeof OracleSchema>,
  spec: SceneSpec,
  results: readonly CheckResult[],
): Check[] {
  const types = objectsOf(spec.primitives).map((p) => p["type"]);
  return [
    ...includeChecks(oracle.checksInclude ?? [], results),
    ...mustInclude(oracle.mustInclude ?? [], normalizeText(JSON.stringify(spec))),
    ...primitivesInclude(oracle.primitivesInclude ?? [], types),
    ...primitivesAnyOf(oracle.primitivesAnyOf ?? [], types),
    ...primitivesExclude(oracle.primitivesExclude ?? [], types),
  ];
}

/**
 * Runs `model.checks` through core `runChecks`; any check that is not ok fails (ruleIds: expression error code or `check.<kind>`).
 * Oracle (all optional): `structure` (extra structural checks on model.data), `checksInclude` (check kinds that must have run),
 * `mustInclude` (strings the spec must mention, accent/case-insensitive), `primitivesInclude` (primitive types that must appear),
 * `primitivesAnyOf` (at least one must appear) and `primitivesExclude` (none may appear).
 */
export function gradeSceneChecks(
  _expected: unknown,
  actual: unknown,
  context?: GradeContext,
): GradeResult {
  const spec = sceneSpecOf(actual);
  if (spec === undefined) return { ...NO_SCENE, ruleIds: ["scene.missing"] };
  const oracle = OracleSchema.safeParse(context?.oracle ?? {});
  if (!oracle.success)
    return {
      pass: false,
      score: 0,
      details:
        "scene-checks oracle has an invalid structure/checksInclude/mustInclude/primitives* field",
    };
  const model = { ...spec.model, checks: spec.model.checks } as CheckableModel;
  const results = runChecks(model, {
    aliases: aliasesOf(objectsOf(spec.primitives)),
    structural: oracle.data.structure ?? [],
  });
  const expectations = expectationChecks(oracle.data, spec, results);
  const folded = foldChecks([...checkLabels(results), ...expectations]);
  const ruleIds = [
    ...new Set([
      ...results.filter((r) => !r.ok).map(ruleIdOf),
      ...(expectations.some((c) => !c.ok) ? ["scene.expectation"] : []),
    ]),
  ];
  return ruleIds.length === 0 ? folded : { ...folded, ruleIds };
}
