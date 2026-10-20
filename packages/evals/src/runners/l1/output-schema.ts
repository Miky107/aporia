import { dirname, join, resolve } from "node:path";
import { z } from "zod";
import { readYamlAs } from "../../contracts/yaml-io";

const RecordSchema = z.record(z.string(), z.unknown());

const PromptSchema = z.looseObject({
  outputSchema: z.strictObject({ $ref: z.string().min(1) }),
});

/** Resolves the output schema of a task: `contracts/prompts/<task>.yaml` -> `outputSchema.$ref`, with relative `$ref` files inlined. */
export async function loadOutputSchema(contractsDir: string, task: string): Promise<Readonly<Record<string, unknown>>> {
  const promptFile = join(contractsDir, "prompts", `${task}.yaml`);
  const prompt = await readYamlAs(promptFile, PromptSchema);
  return loadBundled(resolve(dirname(promptFile), prompt.outputSchema.$ref));
}

async function loadBundled(file: string): Promise<Record<string, unknown>> {
  const schema = await readYamlAs(file, RecordSchema);
  return (await inlineRefs(schema, dirname(file))) as Record<string, unknown>;
}

/** Replaces `{ $ref: "./other.yaml" }` nodes by the referenced document, so one compiled schema is self-contained. */
async function inlineRefs(node: unknown, dir: string): Promise<unknown> {
  if (Array.isArray(node)) {
    return Promise.all(node.map(async (item) => inlineRefs(item, dir)));
  }
  if (typeof node !== "object" || node === null) {
    return node;
  }
  const entries = Object.entries(node);
  const ref = entries.length === 1 ? entries[0] : undefined;
  if (ref !== undefined && ref[0] === "$ref" && typeof ref[1] === "string" && ref[1].startsWith(".")) {
    const inlined = await loadBundled(resolve(dir, ref[1]));
    return Object.fromEntries(Object.entries(inlined).filter(([key]) => key !== "$id" && key !== "$schema"));
  }
  return Object.fromEntries(await Promise.all(entries.map(async ([key, value]) => [key, await inlineRefs(value, dir)] as const)));
}
