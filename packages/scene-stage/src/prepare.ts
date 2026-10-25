import { typesetMath } from "./math/index.js";
import { prepareWith } from "./preparation.js";
import type { CompiledStage, StagePrepared } from "./types.js";
/** Node preparation and browser preparation share the same object and typesetting kernels. */
export async function prepareStage(
  stage: CompiledStage,
  assets: Readonly<Record<string, string>> = {},
): Promise<StagePrepared> {
  return prepareWith(stage, typesetMath, undefined, assets);
}
