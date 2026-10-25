import { assetRefs, sceneAssets } from "../assets/store.js";
import { prepareStageResources } from "../scenes/stages.js";
import { ToolFailure } from "./context.js";
export async function requireStageResources(
  spec: unknown,
  location?: { home: string; project: string },
): Promise<void> {
  try {
    if (assetRefs(spec).length && !location)
      throw new Error("project is required for referenced assets");
    const assets = location ? await sceneAssets(location.home, location.project, spec) : {};
    await prepareStageResources(spec, assets);
  } catch (error) {
    throw new ToolFailure(
      `stage preparation failed: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}
