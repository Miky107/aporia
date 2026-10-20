import type { JSONObject, SharedV4ProviderOptions } from "@ai-sdk/provider";
import type { ModelRequest } from "../../domain/request.js";

/**
 * Everything that differs between vendors lives in this table, so the mapping code stays vendor-free.
 * `name` is the key under which the SDK reads `providerOptions` (verified: it is spread into the request body).
 */
export interface Family {
  readonly name: string;
  /** Provider option attached to a system block that should be cached; `undefined` = no explicit markers. */
  readonly cacheMarker: SharedV4ProviderOptions | undefined;
  /** Vendor option that switches thinking off when the SDK-level `reasoning` option is not enough. */
  readonly reasoningOff: JSONObject | undefined;
  /** Whether the SDK-level `reasoning: 'none' | 'low'` option is honored by this family. */
  readonly sdkReasoning: boolean;
}

export const FAMILIES: Readonly<Record<string, Family>> = {
  anthropic: { name: "anthropic", cacheMarker: { anthropic: { cacheControl: { type: "ephemeral" } } }, reasoningOff: undefined, sdkReasoning: true },
  openai: { name: "openai", cacheMarker: undefined, reasoningOff: undefined, sdkReasoning: true },
  google: { name: "google", cacheMarker: undefined, reasoningOff: undefined, sdkReasoning: true },
  // Verified: the adapter sends the unified level verbatim as `reasoning_effort` ('none' disables thinking on Ollama).
  "openai-compatible": { name: "openai-compatible", cacheMarker: undefined, reasoningOff: undefined, sdkReasoning: true },
};

const REASONING_LEVEL = { off: "none", low: "low", default: "provider-default" } as const;

export const sdkReasoningOf = (family: Family, level: ModelRequest["reasoning"]): "none" | "low" | "provider-default" | undefined =>
  family.sdkReasoning ? REASONING_LEVEL[level] : undefined;

/** `providerOptions` for this request: only families that need a vendor body flag to switch thinking off set one. */
export function providerOptionsOf(family: Family, providerName: string, level: ModelRequest["reasoning"]): SharedV4ProviderOptions | undefined {
  if (level !== "off" || !family.reasoningOff) return undefined;
  return { [providerName]: family.reasoningOff };
}
