import type { SceneSpec } from "@aporia/core";
import { detachedJoints, idleJoints } from "../primitives/assembly/attach.js";
import { strandedBands } from "../primitives/assembly/stranded.js";
import { parseAssembly, type Assembly } from "../primitives/assembly/model.js";
import type { Props } from "../props/read.js";

/** `assembly.id` for each joint or band `pick` names in the spec's assemblies; an assembly that cannot be parsed is skipped. */
function named(spec: SceneSpec, pick: (a: Assembly) => string[]): string[] {
  return spec.primitives.flatMap((primitive) => {
    if (primitive.type !== "assembly") return [];
    try {
      return pick(parseAssembly(primitive as unknown as Props)).map(
        (id) => `${primitive.id}.${id}`,
      );
    } catch {
      return [];
    }
  });
}

/**
 * O(assemblies * joints * pieces^2 * vertices^2) The rotate joints of the spec's assemblies that still pull what they
 * connect apart as they turn, written `assembly.joint`, after the runtime has re-centred each pivot on the contact it
 * holds. What is left is a pivot the composer placed far from the pieces, or pieces that never touched. An assembly whose
 * geometry reads a param (not a literal) cannot be judged here and is skipped. Never throws.
 */
export const looseJoints = (spec: SceneSpec): string[] => named(spec, detachedJoints);

/**
 * O(assemblies * joints * pieces) The joints, written `assembly.joint`, that no piece rides: declared but never set as
 * the `joint` of the piece that swings, so turning them moves nothing. Never throws.
 */
export const unusedJoints = (spec: SceneSpec): string[] => named(spec, idleJoints);

/**
 * O(assemblies * joints * pieces * vertices^2) The bands (tendons, ligaments, cords), written `assembly.band`, with an end
 * drawn off every solid piece or left standing where the piece it should hold has moved away as a joint turns: set
 * `fromJoint` or `toJoint` to the joint of the piece an end rests on. Never throws.
 */
export const strandedPieces = (spec: SceneSpec): string[] => named(spec, strandedBands);
