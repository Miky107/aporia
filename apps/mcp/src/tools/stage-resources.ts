import { prepareStageResources } from "../scenes/stages.js";
import { ToolFailure } from "./context.js";
export async function requireStageResources(spec: unknown): Promise<void> {
  try {
    await prepareStageResources(spec);
  } catch (error) {
    throw new ToolFailure(
      `stage preparation failed: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}
