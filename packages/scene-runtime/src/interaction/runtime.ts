import type { InteractionSpec } from "../spec-extensions.js";
import { InteractionError } from "./errors.js";
import { KINDS, testTypeOf } from "./kinds.js";
import type { EvidenceEvent, EvidenceValue, InteractionHost, InteractionRuntime } from "./types.js";

/** Dispatch key: the declared `id`, else the index in the list. */
const keyOf = (spec: InteractionSpec, index: number): string => spec.id ?? String(index);

/** The event of one dispatch: `target` names the interaction by its key; `predictionKey` is the prediction it refers to. */
function buildEvent(target: { readonly key: string; readonly spec: InteractionSpec }, value: EvidenceValue, host: InteractionHost, predictionKey: string | undefined): EvidenceEvent {
  const { key, spec } = target;
  return {
    momentId: host.momentId,
    interactionId: key,
    kind: spec.kind,
    value,
    atMs: host.now(),
    ...(predictionKey === undefined ? {} : { predictionRef: predictionKey }),
    ...(spec.as === "probe" ? { probeValue: value } : {}),
    testType: testTypeOf(spec),
  };
}

function applySets(spec: InteractionSpec, value: EvidenceValue, host: InteractionHost): void {
  if (spec.sets !== undefined && typeof value === "number") host.setParams({ [spec.sets]: value });
}

/** O(s) build (index by key); each dispatch is O(1) for scalar kinds and O(n) in the value size otherwise. */
export function createInteractionRuntime(specs: readonly InteractionSpec[], host: InteractionHost): InteractionRuntime {
  const keyed = specs.map((spec, index) => ({ key: keyOf(spec, index), spec }));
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
      const event = buildEvent({ key, spec }, value, host, predictionKey);
      host.emit(event);
      return event;
    },
  };
}
