import type { ModelId, Tier } from "../domain/ids.js";
import { TIER_ORDER } from "../domain/ids.js";
import type { ModelEntry } from "../registry/catalog-schema.js";

export type LadderStep =
  | { readonly kind: "same-tier"; readonly providers: "untried" }
  | { readonly kind: "tier-down"; readonly degraded: true }
  | { readonly kind: "give-up"; readonly reason: "socratic_text" };
export type FallbackLadder = readonly LadderStep[];

export const DEFAULT_LADDER: FallbackLadder = [
  { kind: "same-tier", providers: "untried" },
  { kind: "tier-down", degraded: true },
  { kind: "give-up", reason: "socratic_text" },
];

export interface LadderPick { readonly model: ModelEntry; readonly degraded: boolean }

export interface LadderWalker {
  /** Next untried candidate, or `undefined` when the ladder is exhausted (give-up). */
  next(): LadderPick | undefined;
}

const lowerTier = (tier: Tier): Tier | undefined => TIER_ORDER[TIER_ORDER.indexOf(tier) + 1];

interface Cursor { step: number; tier: Tier; degraded: boolean; queue: readonly ModelEntry[] | undefined; pos: number }

function openStep(step: LadderStep, c: Cursor, lookup: (tier: Tier) => readonly ModelEntry[]): readonly ModelEntry[] {
  if (step.kind === "give-up") return [];
  if (step.kind === "tier-down") {
    const lower = lowerTier(c.tier);
    if (!lower) return [];
    c.tier = lower;
    c.degraded = true;
  }
  return lookup(c.tier);
}

/** Walks the data-driven ladder lazily: O(candidates) in total, each model offered at most once. */
export function createLadderWalker(ladder: FallbackLadder, startTier: Tier, lookup: (tier: Tier) => readonly ModelEntry[]): LadderWalker {
  const tried = new Set<ModelId>();
  const c: Cursor = { step: 0, tier: startTier, degraded: false, queue: undefined, pos: 0 };
  return {
    next() {
      for (; c.step < ladder.length; c.step++, c.queue = undefined, c.pos = 0) {
        const step = ladder[c.step];
        if (!step || step.kind === "give-up") return undefined;
        c.queue ??= openStep(step, c, lookup);
        while (c.pos < c.queue.length) {
          const model = c.queue[c.pos++];
          if (model && !tried.has(model.id)) {
            tried.add(model.id);
            return { model, degraded: c.degraded };
          }
        }
      }
      return undefined;
    },
  };
}
