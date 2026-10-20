import type { PromptContract } from "../domain/contract.js";
import type { RunContext } from "../domain/context.js";
import type { Tier } from "../domain/ids.js";
import type { ModelRegistry } from "../registry/models.js";
import type { ModelEntry } from "../registry/catalog-schema.js";
import { createLadderWalker, type FallbackLadder, type LadderWalker } from "./ladder.js";

/** Tenancy `local` selects the `dev` candidate lists; every other mode uses `cloud`. */
export const profileOf = (mode: RunContext["tenancy"]["mode"]): string => (mode === "local" ? "dev" : "cloud");

export function routeTask(registry: ModelRegistry, contract: PromptContract, ctx: RunContext, ladder: FallbackLadder): LadderWalker {
  const lookup = (tier: Tier): readonly ModelEntry[] =>
    registry.candidates({ tier, profile: profileOf(ctx.tenancy.mode), privacy: ctx.tenancy.privacy, needs: contract.needs });
  return createLadderWalker(ladder, contract.costTier, lookup);
}
