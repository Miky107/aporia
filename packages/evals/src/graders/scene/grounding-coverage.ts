import { z } from "zod";
import { asRecord } from "../checks";
import type { GradeContext, GradeResult } from "../types";
import { materialOf } from "./scene-valid";
import { NO_SCENE, objectsOf, sceneSpecOf } from "./spec";

const OracleSchema = z.object({ min: z.number().min(0).max(1).default(1) });

interface Material {
  readonly spanIds: ReadonlySet<string>;
  readonly factIds: ReadonlySet<string>;
}

/** Citation id -> span id of the scene's own `citations`. */
function citationSpans(citations: readonly Record<string, unknown>[]): ReadonlyMap<unknown, unknown> {
  return new Map(citations.map((c) => [c["id"], c["spanId"]] as const));
}

function claimGrounded(claim: Record<string, unknown>, spans: ReadonlyMap<unknown, unknown>, material: Material): boolean {
  const grounding = asRecord(claim["grounding"]);
  if (grounding?.["mode"] === "curated") return typeof grounding["factRef"] === "string" && material.factIds.has(grounding["factRef"]);
  if (grounding?.["mode"] !== "cited" || !Array.isArray(grounding["citations"]) || grounding["citations"].length === 0) return false;
  return (grounding["citations"] as unknown[]).every((id) => {
    const spanId = spans.get(id);
    return typeof spanId === "string" && material.spanIds.has(spanId);
  });
}

/** Legacy timeline events cite material through `source` (a span id). */
function eventsGrounded(events: readonly Record<string, unknown>[], material: Material): boolean[] {
  return events.filter((event) => event["source"] !== undefined).map((event) => typeof event["source"] === "string" && material.spanIds.has(event["source"]));
}

function assertionFlags(spec: Record<string, unknown>, material: Material): boolean[] {
  const spans = citationSpans(objectsOf(spec["citations"]));
  const claims = objectsOf(spec["claims"]).filter((claim) => asRecord(claim["grounding"])?.["mode"] !== "computed");
  const events = objectsOf(asRecord(asRecord(spec["model"])?.["data"])?.["events"]);
  return [...claims.map((claim) => claimGrounded(claim, spans, material)), ...eventsGrounded(events, material)];
}

/**
 * Fraction of the scene's material-dependent assertions that cite a span or fact the request provided.
 * Elements: claims whose grounding is not `computed`, plus legacy timeline events with a `source`.
 * A claim is grounded when it is `cited` and every citation resolves to a request span, or `curated` with a request fact.
 * Oracle: `{min}` (default 1). Passes vacuously without request spans/facts, or without such elements.
 */
export function gradeGroundingCoverage(_expected: unknown, actual: unknown, context?: GradeContext): GradeResult {
  const spec = sceneSpecOf(actual);
  if (spec === undefined) return { ...NO_SCENE, ruleIds: ["scene.missing"] };
  const oracle = OracleSchema.safeParse(context?.oracle ?? {});
  if (!oracle.success) return { pass: false, score: 0, details: "grounding-coverage expects oracle.min in [0, 1]" };
  const { sources, facts } = materialOf(context?.input);
  if (sources.length === 0 && facts.length === 0) return { pass: true, score: 1, details: "no grounding material" };
  const material: Material = { spanIds: new Set(sources.map((s) => s.spanId)), factIds: new Set(facts.map((f) => f.id)) };
  const flags = assertionFlags({ ...spec }, material);
  if (flags.length === 0) return { pass: true, score: 1, details: "no claims to ground" };
  const score = flags.filter(Boolean).length / flags.length;
  const details = `${String(flags.filter(Boolean).length)} of ${String(flags.length)} assertions grounded in the request material`;
  return score >= oracle.data.min ? { pass: true, score, details } : { pass: false, score, details, ruleIds: ["grounding.coverage"] };
}
