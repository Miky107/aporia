export type ModelId = string;
export type ProviderId = string;
export type TaskId = string;
export type Sha256Hex = string;
export type Tier = "economy" | "intermediate" | "advanced";
/** Tier ordering from most to least capable; the ladder walks it downwards. */
export const TIER_ORDER: readonly Tier[] = ["advanced", "intermediate", "economy"];
