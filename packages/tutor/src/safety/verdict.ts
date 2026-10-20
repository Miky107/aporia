import type { GuardResult } from "@aporia/guardrails";
import type { SafetyVerdict } from "./port.js";

/** The only parts of a guard result that decide the verdict. */
export type ScreenOutcome = Pick<GuardResult<unknown>, "verdict" | "reasons" | "fallback">;

/** Pipeline reasons are guard-prefixed (`IN-08:harmful`), so the match is on the suffix. */
const HARMFUL_REASON = /(^|:)harmful$/;

/** Declarative mapping: the crisis fallback wins; a blocked harmful request redirects; anything else is clear. */
export function verdictOf(outcome: ScreenOutcome): SafetyVerdict {
  if (outcome.fallback === "crisis") return { kind: "crisis", category: "self_harm" };
  const harmful = outcome.verdict === "block" && outcome.fallback === "ask" && outcome.reasons.some((r) => HARMFUL_REASON.test(r));
  return harmful ? { kind: "redirect", category: "harmful" } : { kind: "clear" };
}
