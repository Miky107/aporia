import { validateScene, type SourceSpan } from "@aporia/core";
import { CATALOG_RULES, PRIMITIVES } from "@aporia/core/generated";
import { z } from "zod";
import type { GradeContext, GradeResult } from "../types";
import { NO_SCENE, sceneSpecOf } from "./spec";

const SpanSchema = z.object({ sourceDocumentId: z.string(), spanId: z.string(), text: z.string() });
const FactSchema = z.object({ id: z.string() });

/** Spans and facts of the scene request (`input.spans`, `input.facts`); malformed entries are ignored. */
export function materialOf(input: GradeContext["input"]): { sources: SourceSpan[]; facts: { id: string }[] } {
  const parse = <T extends z.ZodType>(schema: T, raw: unknown): z.infer<T>[] =>
    Array.isArray(raw) ? (raw as unknown[]).flatMap((item) => {
      const parsed = schema.safeParse(item);
      return parsed.success ? [parsed.data] : [];
    }) : [];
  return { sources: parse(SpanSchema, input?.["spans"]), facts: parse(FactSchema, input?.["facts"]) };
}

/** Runs every composition rule of core `validateScene` against the spec; ruleIds are the violated rule ids. */
export function gradeSceneValid(_expected: unknown, actual: unknown, context?: GradeContext): GradeResult {
  const spec = sceneSpecOf(actual);
  if (spec === undefined) return { ...NO_SCENE, ruleIds: ["scene.missing"] };
  const { sources, facts } = materialOf(context?.input);
  const result = validateScene(
    spec,
    { rules: CATALOG_RULES.rules, primitives: PRIMITIVES },
    { ...(sources.length > 0 ? { sources } : {}), ...(facts.length > 0 ? { facts } : {}) },
  );
  if (result.ok) return { pass: true, score: 1, details: "scene satisfies every composition rule" };
  return {
    pass: false,
    score: 0,
    details: result.violations.map((v) => `${v.rule} at ${v.path}: ${v.message}`).join("; "),
    ruleIds: [...new Set(result.violations.map((v) => v.rule))],
  };
}
