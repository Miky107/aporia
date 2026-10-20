export interface ModelCapabilities {
  readonly structuredOutput: { readonly jsonSchema: "none" | "loose" | "strict"; readonly jsonObject: boolean };
  readonly tools: { readonly calling: boolean; readonly forcedChoice: boolean };
  readonly reasoning: {
    readonly mode: "none" | "optional" | "default-on";
    readonly controllable: boolean;
    readonly format: "channel" | "inline-think-tags";
  };
  readonly promptCache: {
    readonly kind: "none" | "explicit-markers" | "automatic";
    readonly maxMarkers: number;
    readonly minPrefixTokens: number;
  };
  readonly streaming: { readonly usageInStream: boolean };
  readonly contextWindow: number;
  readonly maxOutputTokens: number;
  readonly p50FirstTokenMs: number;
  /** Extra output tokens to budget for models that think by default and cannot be switched off. */
  readonly reasoningAllowance: number;
}

/** Coarse routing capabilities (SPEC-12), indexed as a bitmask by the registry. */
export const CAPABILITIES = ["text_reasoning", "structured_output", "tool_calling", "vision"] as const;
export type Capability = (typeof CAPABILITIES)[number];

export function capabilityMask(list: readonly Capability[]): number {
  return list.reduce((mask, c) => mask | (1 << CAPABILITIES.indexOf(c)), 0);
}
