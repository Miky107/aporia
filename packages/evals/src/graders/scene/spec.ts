import type { SceneSpec } from "@aporia/core";
import { asRecord } from "../checks";

/** The SceneSpec inside a SceneDraft (`{title, spec}`), or the output itself when it already is a spec. */
export function sceneSpecOf(output: unknown): SceneSpec | undefined {
  const record = asRecord(output);
  if (record === undefined) return undefined;
  const inner = asRecord(record["spec"]);
  const candidate = inner ?? record;
  return Array.isArray(candidate["primitives"]) && asRecord(candidate["model"]) !== undefined ? (candidate as unknown as SceneSpec) : undefined;
}

/** Plain-object view of a spec property, tolerant of malformed model output. */
export function objectsOf(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? (value as unknown[]).map(asRecord).filter((item): item is Record<string, unknown> => item !== undefined) : [];
}

export const NO_SCENE = { pass: false, score: 0, details: "output has no scene spec (expected {spec: {model, primitives}})" } as const;
