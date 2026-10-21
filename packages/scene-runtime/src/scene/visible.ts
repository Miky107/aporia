import type { SceneSpec } from "@aporia/core";
import { SceneSpecSchema } from "../catalog/index.js";
import { controlsOfSpec, type SceneControl } from "../interaction/controls.js";
import { splitSpec } from "../spec/index.js";
import type { SpecExtensions } from "../spec-extensions.js";
import { pruneEchoReadouts, pruneStaticReadouts } from "./prune.js";

/** A spec as the learner sees it, the extensions that still describe it, and the controls drawn under it. */
export interface VisibleSpec {
  readonly spec: SceneSpec;
  readonly ext: SpecExtensions;
  readonly controls: SceneControl[];
}

/**
 * O(P + regions * listed) The extensions without the ids pruning took out of the spec: a region keeps placing what is
 * drawn, so a readout dropped from beside its table leaves the region whole instead of pointing at nothing. An id the spec
 * never had stays listed, for validation to name.
 */
function withoutDropped(ext: SpecExtensions, drawn: SceneSpec, shown: SceneSpec): SpecExtensions {
  if (ext.layout === undefined || shown.primitives.length === drawn.primitives.length) return ext;
  const kept = new Set(shown.primitives.map((p) => p.id));
  const dropped = new Set(drawn.primitives.map((p) => p.id).filter((id) => !kept.has(id)));
  const regions = ext.layout.regions?.map((r) => ({
    ...r,
    primitives: r.primitives.filter((id) => !dropped.has(id)),
  }));
  return { ...ext, layout: { ...ext.layout, ...(regions === undefined ? {} : { regions }) } };
}

/**
 * O(P^2 + spec) What reaches the learner: readouts that repeat a control's value or cannot change are dropped, and only
 * controls that still drive something are drawn (a param read only by a dropped readout gets no control).
 */
export function visibleSpec(spec: SceneSpec, ext: SpecExtensions): VisibleSpec {
  const declared = new Set(controlsOfSpec(spec, ext).map((c) => c.param));
  const quiet = pruneEchoReadouts(spec, ext, declared);
  const controls = controlsOfSpec(quiet, ext);
  const shown = pruneStaticReadouts(quiet, ext, new Set(controls.map((c) => c.param)));
  return { spec: shown, ext: withoutDropped(ext, spec, shown), controls };
}

/** O(spec) The controls of a raw spec as `visibleSpec` draws them; an unparseable spec has none. Never throws. */
export function controlsOf(input: unknown): SceneControl[] {
  const split = splitSpec(input);
  const parsed = SceneSpecSchema.safeParse(split.core);
  return parsed.success ? visibleSpec(parsed.data, split.ext).controls : [];
}
