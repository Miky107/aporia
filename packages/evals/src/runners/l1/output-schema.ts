import { dirname, join, resolve } from "node:path";
import { z } from "zod";
import { readYamlAs } from "../../contracts/yaml-io";

const RecordSchema = z.record(z.string(), z.unknown());

const PromptSchema = z.looseObject({
  outputSchema: z.strictObject({ $ref: z.string().min(1) }),
});

/** Resolves the output schema of a task: `contracts/prompts/<task>.yaml` -> `outputSchema.$ref`. */
export async function loadOutputSchema(contractsDir: string, task: string): Promise<Readonly<Record<string, unknown>>> {
  const promptFile = join(contractsDir, "prompts", `${task}.yaml`);
  const prompt = await readYamlAs(promptFile, PromptSchema);
  return readYamlAs(resolve(dirname(promptFile), prompt.outputSchema.$ref), RecordSchema);
}
