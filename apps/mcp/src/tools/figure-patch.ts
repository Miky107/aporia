// The checked spec of a new figure or version: boilerplate filled, refused with every problem when it does not validate,
// and the version a JSON Merge Patch makes of the latest one. Shared by aporia_show and aporia_update.
import { mergePatch } from "../domain/merge-patch.js";
import type { FigureVersion } from "../domain/types.js";
import { checkedSpec, problemsText } from "../scenes/validate.js";
import { ToolFailure } from "./context.js";
import { nextVersion } from "./figure-version.js";

/**
 * The spec to store: its boilerplate filled (version, a neutral model, checks, ids). Refuses one that does not validate,
 * listing every problem with its path and the minimal shapes of the primitives involved. `tool` names the call to repeat.
 */
export function checkSpec(spec: unknown, tool = "aporia_show"): unknown {
  const checked = checkedSpec(spec);
  if (checked.problems.length > 0) {
    throw new ToolFailure(
      `the spec is not valid; fix these and call ${tool} again:\n${problemsText(checked.problems, checked.spec)}`,
    );
  }
  return checked.spec;
}

export interface PatchChange {
  readonly patch: unknown;
  readonly title: string | undefined;
  readonly now: string;
  readonly tool?: string;
}

/** The version after a patch, checked against the validator. */
export function patchedVersion(base: FigureVersion, change: PatchChange): FigureVersion {
  const spec = checkSpec(mergePatch(base.spec, change.patch), change.tool);
  return nextVersion(base, { spec, title: change.title ?? base.title, now: change.now });
}
