import type { JsonSchema } from "./json.js";
import type { ModelId } from "./ids.js";

export type StructuredStrategy = "json-schema-strict" | "forced-tool" | "json-schema" | "json-object" | "prompted";

export interface SystemBlock { readonly text: string; readonly cache: boolean }
export interface RequestMessage { readonly role: "user" | "assistant"; readonly text: string }

export type OutputSpec =
  | { readonly kind: "text" }
  | { readonly kind: "json"; readonly strategy: StructuredStrategy; readonly name: string; readonly schema: JsonSchema };

/** Canonical, provider-agnostic request. Hashed before any adapter translates it. */
export interface ModelRequest {
  readonly model: { readonly modelId: ModelId; readonly providerModelId: string };
  readonly system: readonly SystemBlock[];
  readonly messages: readonly RequestMessage[];
  readonly output: OutputSpec;
  readonly maxOutputTokens: number;
  readonly temperature?: number;
  readonly seed?: number;
  readonly reasoning: "off" | "low" | "default";
}
