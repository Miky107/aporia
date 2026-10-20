import { asRecord } from "../checks";
import { objectsOf, sceneSpecOf } from "./spec";

export interface SceneFacets {
  readonly primitives: readonly string[];
  readonly interactions: readonly string[];
}

const strings = (values: readonly unknown[]): string[] => values.filter((value): value is string => typeof value === "string");

/**
 * Distinct primitive `type`s and interaction kinds of a scene output (draft or spec).
 * Interactions: `interaction[].kind`, the deprecated `control.type`, and `question.expects.kind`.
 */
export function sceneFacets(output: unknown): SceneFacets {
  const spec = sceneSpecOf(output);
  if (spec === undefined) return { primitives: [], interactions: [] };
  const raw: Record<string, unknown> = { ...spec };
  const expects = asRecord(asRecord(raw["question"])?.["expects"]);
  return {
    primitives: [...new Set(strings(objectsOf(raw["primitives"]).map((primitive) => primitive["type"])))],
    interactions: [
      ...new Set(strings([...objectsOf(raw["interaction"]).map((item) => item["kind"]), asRecord(raw["control"])?.["type"], expects?.["kind"]])),
    ],
  };
}
