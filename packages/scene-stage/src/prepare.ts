import { loadAllRenderers, renderScene } from "@aporia/scene-runtime";
import { typesetMath } from "./math/index.js";
import { prepareWith } from "./preparation.js";
import type { CompiledStage, StagePrepared } from "./types.js";
/** Node preparation and browser preparation share the same object and typesetting kernels. */
export async function prepareStage(stage: CompiledStage): Promise<StagePrepared> {
  return prepareWith(stage, typesetMath, async (primitive, width, height) => {
    await loadAllRenderers();
    return renderScene(
      {
        version: "2",
        model: { kind: "custom", checks: [{ invariant: "1 == 1" }] },
        primitives: [primitive],
      },
      { width, height },
    ).tree;
  });
}
