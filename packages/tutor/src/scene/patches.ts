import type { Moment, SceneSpec } from "@aporia/core/generated";
import type { Draft } from "../domain/types.js";

type Created = Draft & { event: "moment.created" };
type Patch = Draft & { event: "moment.patch" };

/** Sections streamed after the verified core, in composition order (compose.scene `stream.order`). */
export const PATCH_SECTIONS = ["layout", "interaction", "bindings", "question", "annotations", "citations", "claims", "tour", "control", "slowLayer"] as const;

const present = (spec: SceneSpec, key: string): boolean => (spec as Record<string, unknown>)[key] !== undefined && (spec as Record<string, unknown>)[key] !== null;

/** What the client needs to paint a first frame: the model and the primitives, nothing optional. */
export function coreOf(spec: SceneSpec): SceneSpec {
  return { version: spec.version, model: spec.model, primitives: spec.primitives };
}

export function createdEvent(moment: Moment): Created {
  return { event: "moment.created", data: { ...moment, spec: coreOf(moment.spec) } };
}

/** One RFC 6902 `add` per remaining section; the last patch carries `final: true` (an empty one when nothing remains). */
export function patchEvents(moment: Moment): Patch[] {
  const keys = PATCH_SECTIONS.filter((k) => present(moment.spec, k));
  const ops = keys.map((k) => ({ op: "add", path: `/${k}`, value: (moment.spec as Record<string, unknown>)[k] }));
  const make = (patchSeq: number, patchOps: typeof ops, final: boolean): Patch =>
    ({ event: "moment.patch", data: { turnId: moment.turnId, momentId: moment.id, patchSeq, ops: patchOps, ...(final ? { final: true } : {}) } });
  if (ops.length === 0) return [make(1, [], true)];
  return ops.map((op, i) => make(i + 1, [op], i === ops.length - 1));
}
