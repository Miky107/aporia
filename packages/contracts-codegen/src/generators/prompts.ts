import { exportConst, unionType } from "../emit/literal.js";
import { loadDomainSchemas } from "../schema/domain.js";
import { ContractError } from "../schema/types.js";
import { computeHash } from "../prompts/canonical.js";
import { loadPrompts, type LoadedPrompt } from "../prompts/load.js";
import type { Generator, GeneratorContext } from "./types.js";

function titleOf(ref: string | undefined, titles: ReadonlyMap<string, string>, id: string): string | null {
  if (ref === undefined) return null;
  const title = titles.get(ref.split("/").pop() ?? ref);
  if (title === undefined) throw new ContractError(`prompts/${id}: unresolvable schema ref ${ref}`);
  return title;
}

function entry({ prompt }: LoadedPrompt, titles: ReadonlyMap<string, string>) {
  return {
    id: prompt.id,
    kind: prompt.kind,
    purpose: prompt.purpose,
    tier: prompt.tier,
    version: prompt.promptVersion,
    hash: computeHash(prompt),
    template: prompt.sections ?? prompt.text ?? "",
    run: prompt.run ?? {},
    context: prompt.context ?? [],
    inputSchema: titleOf(prompt.inputSchema?.$ref, titles, prompt.id),
    outputSchema: titleOf(prompt.outputSchema?.$ref, titles, prompt.id),
    evalSuite: prompt.evalSuite,
  };
}

function generate(ctx: GeneratorContext): string {
  const titles = new Map(loadDomainSchemas(ctx).map((s) => [s.file, s.title]));
  const loaded = loadPrompts(ctx);
  const entries = Object.fromEntries(loaded.map((p) => [p.prompt.id, entry(p, titles)]));
  const tasks = loaded.filter((p) => p.prompt.kind === "task").map((p) => p.prompt.id);
  return [
    `/** Task prompts (fragments such as tutor.system are excluded). */`,
    `export type TaskId = ${unionType(tasks)};\n`,
    `export type PromptId = ${unionType(loaded.map((p) => p.prompt.id))};\n`,
    `export interface PromptContract {`,
    `  readonly id: PromptId;`,
    `  readonly kind: "task" | "fragment";`,
    `  readonly purpose: string;`,
    `  readonly tier: string;`,
    `  readonly version: number;`,
    `  /** \`sha256:<hex>\` of the canonical prompt (see contracts-codegen/src/prompts/canonical.ts). */`,
    `  readonly hash: string;`,
    `  readonly template: string | Readonly<Record<string, string>>;`,
    `  readonly run: Readonly<Record<string, unknown>>;`,
    `  readonly context: readonly string[];`,
    `  /** Title of the schema in \`SCHEMAS\`, or null. */`,
    `  readonly inputSchema: string | null;`,
    `  readonly outputSchema: string | null;`,
    `  readonly evalSuite: string;`,
    `}\n`,
    exportConst("PROMPTS", "Readonly<Record<PromptId, PromptContract>>", entries),
  ].join("\n");
}

export const promptsGenerator: Generator = { file: "prompts.ts", generate };
