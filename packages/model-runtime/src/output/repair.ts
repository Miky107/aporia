import type { ModelRequest, SystemBlock } from "../domain/request.js";

/** Extra system block listing Zod issues (path and message only, never the rejected output). */
export function repairBlock(issues: readonly string[]): SystemBlock {
  const lines = issues.map((i) => `- ${i}`).join("\n");
  return {
    text: `Your previous response did not satisfy the required schema. Fix these issues and answer again with only the corrected JSON:\n${lines}`,
    cache: false,
  };
}

export const withRepair = (req: ModelRequest, issues: readonly string[]): ModelRequest => ({
  ...req,
  system: [...req.system, repairBlock(issues)],
});
