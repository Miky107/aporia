import {
  GUIDANCE_BY_TYPE,
  GUIDANCE_DEFAULT,
  PROMPTS,
  type EpistemicType,
  type PromptId,
} from "@aporia/core/generated";
import { hashOf, type JsonSchema, type PromptContract } from "@aporia/model-runtime";
import { z } from "zod";

/** The JSON Schema of a task's output, as the model runtime sends it to the provider. */
export const jsonSchemaOf = (schema: z.ZodType): JsonSchema =>
  z.toJSONSchema(schema, { io: "output", unrepresentable: "any" });

const RunSchema = z.object({
  cache: z.enum(["none", "by-hash"]),
  maxTokens: z.number().int().positive(),
  needs: z.array(z.enum(["text_reasoning", "structured_output", "tool_calling", "vision"])),
  reasoning: z.enum(["off", "low", "default"]),
  temperature: z.number(),
  timeoutMs: z.number().int().positive(),
  includes: z.array(z.string()).default([]),
});

const TemplateSchema = z.object({
  system: z.string(),
  /** Thread-stable context (layer C): identical across the turns of a thread, so it is cached. */
  stable: z.string().optional(),
  /** Per-turn volatile context (layer D): never cached. */
  state: z.string().optional(),
  untrusted: z.string().optional(),
  catalog: z.string().optional(),
  examples: z.string().optional(),
});

const TIERS = ["economy", "intermediate", "advanced"] as const;
const tierOf = (tier: string): (typeof TIERS)[number] =>
  TIERS.find((t) => t === tier) ?? "intermediate";

const DOMAIN_INCLUDE = /^domains\/\{\{[\w.]+\}\}$/;

/** Known epistemic types map to their guidance file; anything else (unknown, empty, absent) to `_default`. */
export function guidanceKey(domain: string | null | undefined): string {
  return domain !== undefined && domain !== null && domain in GUIDANCE_BY_TYPE
    ? domain
    : GUIDANCE_DEFAULT.id;
}

const guidanceText = (key: string): string =>
  key === GUIDANCE_DEFAULT.id ? GUIDANCE_DEFAULT.text : GUIDANCE_BY_TYPE[key as EpistemicType].text;

/** One include: `domains/{{var}}` resolves to the guidance of `domain`; any other name is a prompt fragment (tutor.system). */
function fragmentOf(name: string, domainKey: string): string[] {
  if (DOMAIN_INCLUDE.test(name)) return [guidanceText(domainKey)];
  const fragment = PROMPTS[name as PromptId] as (typeof PROMPTS)[PromptId] | undefined;
  return fragment && typeof fragment.template === "string" ? [fragment.template] : [];
}

const join = (parts: readonly (string | undefined)[]): string =>
  parts.filter((p) => p !== undefined && p !== "").join("\n");

/**
 * `domain` picks the `domains/{{...}}` include (R-07 §2): a known epistemic type gets its guidance, anything else `_default`.
 * Generated prompt (contracts/prompts) to the runtime's `PromptContract`: `run.*` settings come from the file, the shared
 * fragments form the cacheable prefix, thread-stable context is cached separately, per-turn state and the untrusted slot stay volatile.
 */
export function contractOf(id: PromptId, domain?: string | null): PromptContract {
  const domainKey = guidanceKey(domain);
  const cacheKey = `${id}|${domainKey}`;
  const hit = CONTRACTS.get(cacheKey);
  if (hit) return hit;
  const built = buildContract(id, domainKey);
  CONTRACTS.set(cacheKey, built);
  return built;
}

/** Resolved contracts per (prompt, domain guidance): the template is composed once, never per turn. */
const CONTRACTS = new Map<string, PromptContract>();

function buildContract(id: PromptId, domainKey: string): PromptContract {
  const prompt = PROMPTS[id];
  const run = RunSchema.parse(prompt.run);
  const template = TemplateSchema.parse(prompt.template);
  return {
    taskId: prompt.id,
    promptVersion: prompt.version,
    // The runtime memoizes compiled templates by (task, hash): each domain variant needs its own hash.
    templateHash: run.includes.some((name) => DOMAIN_INCLUDE.test(name))
      ? hashOf({ base: prompt.hash, domain: domainKey })
      : prompt.hash,
    costTier: tierOf(prompt.tier),
    needs: run.needs,
    timeoutMs: run.timeoutMs,
    maxTokens: run.maxTokens,
    temperature: run.temperature,
    reasoning: run.reasoning,
    cache: run.cache,
    strategy: "auto",
    sections: sectionsOf(run, template, domainKey),
  };
}

type RunOf = z.infer<typeof RunSchema>;
type TemplateOf = z.infer<typeof TemplateSchema>;

/**
 * Layer A is every shared include (tutor.system). The per-thread domain guidance joins the task instructions (layer B),
 * so the shared prefix stays identical across domains and tasks.
 */
function sectionsOf(
  run: RunOf,
  template: TemplateOf,
  domainKey: string,
): PromptContract["sections"] {
  const includes = (domain: boolean): string[] =>
    run.includes
      .filter((name) => DOMAIN_INCLUDE.test(name) === domain)
      .flatMap((name) => fragmentOf(name, domainKey));
  const stable = join([template.stable, template.catalog]);
  return {
    prefix: join(includes(false)),
    system: join([...includes(true), template.system, template.examples]),
    ...(stable === "" ? {} : { stable }),
    ...(template.state === undefined ? {} : { state: template.state }),
    ...(template.untrusted === undefined ? {} : { user: template.untrusted }),
  };
}
