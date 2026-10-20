import { z } from "zod";
import type { GeneratorContext } from "../generators/types.js";
import { loadDomainSchemas } from "../schema/domain.js";
import { ContractError } from "../schema/types.js";

export const DEFAULT_GUIDANCE = "_default";
const DIR = "prompts/includes/domains";

const GuidanceFileSchema = z.strictObject({
  id: z.string().min(1),
  epistemicType: z.string().min(1).optional(),
  purpose: z.string().min(1),
  promptVersion: z.number().int().positive(),
  text: z.string().min(20),
});

export interface Guidance {
  readonly id: string;
  readonly promptVersion: number;
  readonly text: string;
}

function parse(file: string, raw: unknown): Guidance {
  const result = GuidanceFileSchema.safeParse(raw);
  if (!result.success) {
    throw new ContractError(`${DIR}/${file}: ${result.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`).join("; ")}`);
  }
  const { id, promptVersion, text } = result.data;
  if (file !== `${id}.yaml`) throw new ContractError(`${DIR}/${file}: id "${id}" must match the file name`);
  return { id, promptVersion, text: text.trimEnd() };
}

/** Domain guidance fragments by id; `_default` is mandatory because it is the resolver's fallback. */
export function loadGuidance(ctx: GeneratorContext): readonly Guidance[] {
  const items = Object.entries(ctx.loadDir(DIR, ".yaml")).map(([file, raw]) => parse(file, raw));
  if (!items.some((g) => g.id === DEFAULT_GUIDANCE)) throw new ContractError(`${DIR}/${DEFAULT_GUIDANCE}.yaml is required (fallback guidance)`);
  return items;
}

/** The planner's `epistemicType` enum must list exactly the guidance files (minus `_default`). */
export function guidanceProblems(ctx: GeneratorContext, guidance: readonly Guidance[]): readonly string[] {
  const plan = loadDomainSchemas(ctx).find((d) => d.file === "turn-plan.schema.yaml");
  const declared = [...(plan?.schema.properties?.["epistemicType"]?.enum ?? [])].map(String).sort();
  const files = guidance.map((g) => g.id).filter((id) => id !== DEFAULT_GUIDANCE).sort();
  return declared.join("|") === files.join("|")
    ? []
    : [`turn-plan epistemicType [${declared.join(", ")}] differs from ${DIR} [${files.join(", ")}]`];
}
