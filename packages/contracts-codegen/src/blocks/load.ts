import { z } from "zod";
import type { GeneratorContext } from "../generators/types.js";
import { loadPrompts } from "../prompts/load.js";
import { ContractError } from "../schema/types.js";

const FILE = "prompts/blocks.yaml";

export const BLOCK_SOURCES = ["engine", "interpreter", "verifier", "thread", "moment", "learner", "memory"] as const;
export const BLOCK_OVERFLOWS = ["truncate", "omit", "keep-last"] as const;
export const BLOCK_FRESHNESS = ["turn", "moment"] as const;

const BlockSchema = z.strictObject({
  id: z.string().min(1),
  source: z.enum(BLOCK_SOURCES),
  maxTokens: z.number().int().positive(),
  priority: z.number().int().nonnegative(),
  overflow: z.enum(BLOCK_OVERFLOWS),
  freshness: z.enum(BLOCK_FRESHNESS),
  tasks: z.array(z.string().min(1)).min(1),
});

/** Mirror of schemas/context-blocks.schema.yaml, which documents the same shape for readers and tooling. */
const BlocksFileSchema = z.strictObject({
  charsPerToken: z.number().int().positive(),
  keepLastTurns: z.number().int().positive(),
  blocks: z.array(BlockSchema).min(1),
});

export type BlocksFile = z.infer<typeof BlocksFileSchema>;

const duplicates = (ids: readonly string[]): string[] => ids.filter((id, i) => ids.indexOf(id) !== i);

/** Every listed task must exist and name the block in its own `context` (blocks.yaml and the prompt must agree). */
function crossProblems(file: BlocksFile, ctx: GeneratorContext): readonly string[] {
  const contexts = new Map(
    loadPrompts(ctx).map(({ prompt }) => [prompt.id, new Set((prompt.context ?? []).map((ref) => ref.split(":")[0]))] as const),
  );
  return file.blocks.flatMap((b) =>
    b.tasks.flatMap((task) => {
      const wanted = contexts.get(task);
      if (wanted === undefined) return [`${FILE}: block "${b.id}" lists unknown task "${task}"`];
      return wanted.has(b.id) ? [] : [`${FILE}: block "${b.id}" lists ${task}, whose context does not name it`];
    }),
  );
}

/** Loads and validates `prompts/blocks.yaml`. */
export function loadBlocks(ctx: GeneratorContext): BlocksFile {
  const result = BlocksFileSchema.safeParse(ctx.load(FILE));
  if (!result.success) {
    throw new ContractError(`${FILE}: ${result.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`).join("; ")}`);
  }
  const problems = [
    ...duplicates(result.data.blocks.map((b) => b.id)).map((id) => `${FILE}: duplicate block "${id}"`),
    ...crossProblems(result.data, ctx),
  ];
  if (problems.length > 0) throw new ContractError(problems.join("\n"));
  return result.data;
}
