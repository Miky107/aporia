import { intersectParameterDomain } from "@aporia/core";
import type { InteractionSpec, ParamDecl } from "../spec-extensions.js";
import { InteractionError } from "./errors.js";
import { KINDS } from "./kinds.js";
import type {
  InteractionEvent,
  InteractionHost,
  InteractionRuntime,
  InteractionValue,
} from "./types.js";

/** Dispatch key: the declared `id`, else the index in the list. */
const keyOf = (spec: InteractionSpec, index: number): string => spec.id ?? String(index);

/** The event of one dispatch: `key` names the interaction; `predictionKey` is the prediction it refers to. */
function buildEvent(
  key: string,
  spec: InteractionSpec,
  value: InteractionValue,
  predictionKey: string | undefined,
): InteractionEvent {
  return {
    interactionId: key,
    kind: spec.kind,
    value,
    ...(predictionKey === undefined ? {} : { predictionRef: predictionKey }),
    ...(spec.as === "probe" ? { probeValue: value } : {}),
  };
}

function applySets(spec: InteractionSpec, value: InteractionValue, host: InteractionHost): void {
  if (spec.sets !== undefined && typeof value === "number") host.setParams({ [spec.sets]: value });
}

type Decls = Readonly<Record<string, ParamDecl>>;

/** O(1) Crop a setter to its model's range without moving the model step grid. */
function inheritSpan(spec: InteractionSpec, params: Decls): InteractionSpec {
  const decl = spec.sets === undefined ? undefined : params[spec.sets];
  if (!decl) return spec;
  const range = spec.range ?? decl.range;
  const step = decl.step ?? spec.step;
  const cropped = range ? croppedRange(decl.range ?? range, range, step ?? 0) : undefined;
  return {
    ...spec,
    ...(cropped ? { range: cropped } : {}),
    ...(step === undefined ? {} : { step }),
  };
}

/**
 * O(s) build (index by key); each dispatch is O(1) for scalar kinds and O(n) in the value size otherwise. `params`
 * are the declared parameters: a setter without its own range or step takes its param's.
 */
export function createInteractionRuntime(
  specs: readonly InteractionSpec[],
  host: InteractionHost,
  params: Decls = {},
): InteractionRuntime {
  const keyed = specs.map((spec, index) => ({
    key: keyOf(spec, index),
    spec: inheritSpan(spec, params),
  }));
  const byKey = new Map(keyed.map(({ key, spec }) => [key, spec] as const));
  const predictionKey = keyed.find(({ spec }) => spec.as === "prediction")?.key;
  return {
    ids: keyed.map(({ key }) => key),
    dispatch(interactionId, raw) {
      const key = String(interactionId);
      const spec = byKey.get(key);
      if (!spec) throw new InteractionError("unknown-interaction", `unknown interaction ${key}`);
      const value = KINDS[spec.kind].normalise(spec, raw);
      applySets(spec, value, host);
      return buildEvent(key, spec, value, predictionKey);
    },
  };
}

function croppedRange(
  model: readonly number[],
  requested: readonly number[],
  step: number,
): [number, number] {
  const domain = intersectParameterDomain(
    { min: Math.min(...model), max: Math.max(...model), step },
    { min: Math.min(...requested), max: Math.max(...requested) },
  );
  return [domain.min, domain.max];
}
