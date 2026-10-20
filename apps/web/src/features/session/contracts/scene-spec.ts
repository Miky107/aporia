// TODO(contracts): replace with generated
// Mirrors contracts/schemas/scene-spec.schema.yaml (ADR-018 §8, R-05). Rendering lives in @aporia/scene-runtime.
import { z } from "zod";

export const SCENE_MODEL_KINDS = [
  "function",
  "dataset",
  "state-machine",
  "vector-field",
  "graph",
  "timeline",
  "document",
  "simulation",
  "engine",
  "custom",
] as const;

const sceneModelSchema = z.object({
  kind: z.enum(SCENE_MODEL_KINDS),
  expr: z.string().optional(),
  domain: z.tuple([z.number(), z.number()]).optional(),
  params: z.record(z.string(), z.unknown()).optional(),
  derived: z.record(z.string(), z.string()).optional(),
  simulation: z.looseObject({}).optional(),
  data: z.record(z.string(), z.unknown()).optional(),
  checks: z.array(z.looseObject({})).min(1),
});

const sceneControlSchema = z.object({
  type: z.enum(["slider", "stepper", "toggle"]),
  param: z.string(),
  range: z.tuple([z.number(), z.number()]).optional(),
  step: z.number().optional(),
  label: z.string(),
  unit: z.string().optional(),
});

const sceneInteractionSchema = z.object({
  id: z.string().regex(/^[a-z][a-z0-9_-]{0,30}$/).optional(),
  kind: z.enum(["slider", "stepper", "toggle", "drag", "select", "order", "type", "draw"]),
  label: z.string(),
  sets: z.string().optional(),
  capture: z.string().optional(),
  as: z.string().optional(),
  constrain: z.string().optional(),
  values: z.array(z.union([z.number(), z.string()])).optional(),
  items: z.array(z.string()).optional(),
  range: z.tuple([z.number(), z.number()]).optional(),
  step: z.number().optional(),
  maxLength: z.int().optional(),
});

const sceneQuestionSchema = z.object({
  text: z.string(),
  expects: z.looseObject({
    kind: z.enum(["direction", "value", "order", "shape", "choice_free", "span_ref", "form", "stance"]),
  }),
  probe: z.looseObject({}).optional(),
});

const sceneTourStepSchema = z.object({
  say: z.string(),
  focus: z.string(),
  set: z.record(z.string(), z.union([z.number(), z.string(), z.boolean()])).optional(),
});

export const sceneSpecSchema = z.object({
  version: z.enum(["1", "2"]),
  citations: z.array(z.looseObject({})).optional(),
  claims: z.array(z.looseObject({})).optional(),
  model: sceneModelSchema,
  primitives: z
    .array(
      z.looseObject({
        type: z.string(),
        id: z.string().regex(/^[a-z][a-z0-9_-]{0,30}$/),
      }),
    )
    .min(1)
    .max(12),
  layout: z.looseObject({}).optional(),
  interaction: z.array(sceneInteractionSchema).max(2).optional(),
  /** Deprecated alias of interaction[0] (kept so version 1 specs parse). */
  control: sceneControlSchema.nullish(),
  bindings: z
    .array(z.object({ param: z.string(), to: z.array(z.string()) }))
    .optional(),
  question: sceneQuestionSchema.nullish(),
  annotations: z.array(z.record(z.string(), z.unknown())).optional(),
  tour: z.array(sceneTourStepSchema).optional(),
});

export type SceneSpec = z.infer<typeof sceneSpecSchema>;
export type ScenePrimitive = SceneSpec["primitives"][number];
