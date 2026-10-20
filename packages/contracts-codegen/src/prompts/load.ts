import { z } from "zod";
import type { GeneratorContext } from "../generators/types.js";
import { ContractError } from "../schema/types.js";

const SchemaRef = z.object({ $ref: z.string().min(1) }).nullable();

const PromptFileSchema = z.looseObject({
  id: z.string().min(1),
  purpose: z.string().min(1),
  kind: z.enum(["task", "fragment"]).default("task"),
  tier: z.string().min(1),
  promptVersion: z.number().int().positive(),
  templateHash: z.string().min(1),
  inputSchema: SchemaRef.optional(),
  outputSchema: SchemaRef.optional(),
  evalSuite: z.string().min(1),
  run: z.record(z.string(), z.unknown()).optional(),
  context: z.array(z.string()).optional(),
  sections: z.record(z.string(), z.string()).optional(),
  text: z.string().optional(),
});

export type PromptFile = z.infer<typeof PromptFileSchema>;

export interface LoadedPrompt {
  readonly file: string;
  readonly prompt: PromptFile;
}

function parse(file: string, raw: unknown): LoadedPrompt {
  const result = PromptFileSchema.safeParse(raw);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`).join("; ");
    throw new ContractError(`prompts/${file}: ${issues}`);
  }
  const prompt = result.data;
  if (prompt.sections === undefined && prompt.text === undefined) throw new ContractError(`prompts/${file}: needs sections or text`);
  if (file !== `${prompt.id}.yaml`) throw new ContractError(`prompts/${file}: id "${prompt.id}" must match the file name`);
  return { file, prompt };
}

/** Files in `prompts/` that are not prompts (their own loaders read them). */
const NOT_PROMPTS: ReadonlySet<string> = new Set(["blocks.yaml"]);

/** Loads and validates every `prompts/*.yaml` that is a prompt, sorted by file name. */
export function loadPrompts(ctx: GeneratorContext): readonly LoadedPrompt[] {
  return Object.entries(ctx.loadDir("prompts", ".yaml"))
    .filter(([file]) => !NOT_PROMPTS.has(file))
    .map(([file, raw]) => parse(file, raw));
}
