import { estimateInputTokens } from "../budget/estimate.js";
import { trimContext } from "../budget/fit.js";
import type { AssembledContext, RunContext } from "../domain/context.js";
import type { PromptContract } from "../domain/contract.js";
import { err, ok, type Result } from "../domain/either.js";
import { runtimeError, type RuntimeError } from "../domain/errors.js";
import type {
  ModelRequest,
  OutputSpec,
  StructuredStrategy,
  SystemBlock,
} from "../domain/request.js";
import { isStrictSchemaSubset } from "../output/schema-subset.js";
import { jsonOutputSpec, schemaInstruction } from "../output/spec.js";
import { selectStrategy } from "../output/strategy.js";
import { hashOf } from "../registry/hash.js";
import type { ModelEntry } from "../registry/catalog-schema.js";
import type { TaskOutput } from "../registry/tasks.js";
import { layeredSystem } from "../template/layers.js";
import type { PromptLayers, PromptTemplate, TemplateVars } from "../template/template.js";
import type { ResolvedDeps } from "./types.js";

/** Everything needed to build a request for any candidate model, independent of the task's generics. */
export interface RequestSource {
  readonly deps: ResolvedDeps;
  readonly contract: PromptContract;
  readonly output: TaskOutput<unknown>;
  readonly template: PromptTemplate;
  readonly vars: (context: AssembledContext) => TemplateVars;
  readonly ctx: RunContext;
  readonly strategies: Map<string, StructuredStrategy | undefined>;
}

export interface BuiltRequest {
  readonly request: ModelRequest;
  readonly strategy: StructuredStrategy | "text";
  readonly requestHash: string;
  readonly trimmed: readonly string[];
  readonly estimatedInputTokens: number;
}

function strategyFor(src: RequestSource, entry: ModelEntry): StructuredStrategy | undefined {
  const key = `${src.contract.taskId}|${entry.id}`;
  if (src.strategies.has(key)) return src.strategies.get(key);
  const { output, deps, contract } = src;
  const chosen =
    output.kind === "object"
      ? selectStrategy({
          order: deps.policy.strategyOrder,
          caps: deps.registry.capabilitiesOf(entry),
          schemaStrictOk: isStrictSchemaSubset(output.jsonSchema),
          allowPrompted: deps.policy.allowPrompted,
          override: contract.strategy,
        })
      : undefined;
  src.strategies.set(key, chosen);
  return chosen;
}

function outputSpec(src: RequestSource, strategy: StructuredStrategy | "text"): OutputSpec {
  return src.output.kind === "object" && strategy !== "text"
    ? jsonOutputSpec(strategy, src.contract.taskId, src.output.jsonSchema)
    : { kind: "text" };
}

function systemBlocks(
  src: RequestSource,
  strategy: StructuredStrategy | "text",
  layers: PromptLayers,
): readonly SystemBlock[] {
  const schema =
    src.output.kind === "object" && strategy !== "text"
      ? schemaInstruction(strategy, src.output.jsonSchema)
      : undefined;
  return layeredSystem(layers, schema);
}

/** Thinking-by-default models: switch reasoning off when possible, otherwise widen the output cap. */
function reasoningPlan(
  contract: PromptContract,
  entry: ModelEntry,
): { reasoning: ModelRequest["reasoning"]; maxOutputTokens: number } {
  const r = entry.features.reasoning;
  const off = r.controllable && contract.costTier === "economy";
  const allowance = r.mode === "default-on" && !off ? entry.features.reasoningAllowance : 0;
  return {
    reasoning: off ? "off" : contract.reasoning,
    maxOutputTokens: Math.min(contract.maxTokens + allowance, entry.features.maxOutputTokens),
  };
}

function render(
  src: RequestSource,
  entry: ModelEntry,
  strategy: StructuredStrategy | "text",
  context: AssembledContext,
): ModelRequest {
  const rendered = src.template.render(src.vars(context), src.deps.encodeUntrusted);
  const plan = reasoningPlan(src.contract, entry);
  return {
    model: { modelId: entry.id, providerModelId: entry.providerModelId },
    system: systemBlocks(src, strategy, rendered.layers),
    messages:
      rendered.messages.length > 0 ? rendered.messages : [{ role: "user", text: "Proceed." }],
    output: outputSpec(src, strategy),
    maxOutputTokens: plan.maxOutputTokens,
    temperature: src.contract.temperature,
    reasoning: plan.reasoning,
  };
}

const noStrategy = (entry: ModelEntry): RuntimeError =>
  runtimeError(
    "invalid_request",
    `model ${entry.id} supports no structured-output strategy allowed for this task`,
  );

/** Renders and, if the estimate overflows the model's window, trims low-priority blocks and renders once more. */
export function buildRequest(
  src: RequestSource,
  entry: ModelEntry,
): Result<BuiltRequest, RuntimeError> {
  const strategy: StructuredStrategy | "text" | undefined =
    src.output.kind === "text" ? "text" : strategyFor(src, entry);
  if (strategy === undefined) return err(noStrategy(entry));
  const { charsPerToken } = src.deps.policy;
  let context = src.ctx.assembled;
  let request = render(src, entry, strategy, context);
  let estimate = estimateInputTokens(request, charsPerToken);
  const room = entry.contextWindow - request.maxOutputTokens;
  let trimmed: readonly string[] = [];
  if (estimate > room) {
    const fit = trimContext(context, (estimate - room) * charsPerToken);
    context = fit.context;
    trimmed = fit.trimmed;
    request = render(src, entry, strategy, context);
    estimate = estimateInputTokens(request, charsPerToken);
  }
  return ok({
    request,
    strategy,
    requestHash: hashOf(request),
    trimmed,
    estimatedInputTokens: estimate,
  });
}
