import type { ModelCapabilities } from "../domain/capabilities.js";
import type { StructuredStrategy } from "../domain/request.js";

export interface StrategyInput {
  readonly order: readonly StructuredStrategy[];
  readonly caps: ModelCapabilities;
  readonly schemaStrictOk: boolean;
  readonly allowPrompted: boolean;
  readonly override: "auto" | StructuredStrategy;
}

/** Declarative requirement per strategy (ADR-034 §4.1). */
const REQUIREMENTS: Readonly<Record<StructuredStrategy, (i: StrategyInput) => boolean>> = {
  "json-schema-strict": (i) => i.caps.structuredOutput.jsonSchema === "strict" && i.schemaStrictOk,
  "forced-tool": (i) => i.caps.tools.calling && i.caps.tools.forcedChoice,
  "json-schema": (i) => i.caps.structuredOutput.jsonSchema !== "none",
  "json-object": (i) => i.caps.structuredOutput.jsonObject,
  prompted: (i) => i.allowPrompted,
};

/** First strategy of the policy order the model can honor; pure, so the runtime memoizes it per (task, model). */
export function selectStrategy(input: StrategyInput): StructuredStrategy | undefined {
  if (input.override !== "auto") return REQUIREMENTS[input.override](input) ? input.override : undefined;
  return input.order.find((s) => REQUIREMENTS[s](input));
}
