// PR-01 route eligibility by capability class, consent and minor status; OP-08 fallback never lowers privacy.
import type { GuardrailsConfig } from "../config/schema.js";
import { defineGuard } from "../define.js";
import { block, pass } from "../results.js";
import type { Guard, GuardCapabilities, GuardContext } from "../types.js";

export type CapabilityClass = "local" | "cloud_zdr" | "cloud_no_zdr";

export const capabilityClass = (caps: GuardCapabilities): CapabilityClass =>
  caps.locality === "local" ? "local" : caps.zdr ? "cloud_zdr" : "cloud_no_zdr";

export interface RouteCandidate {
  readonly id: string;
  readonly caps: GuardCapabilities;
}

interface Rule {
  readonly reason: string;
  readonly denies: (cls: CapabilityClass, ctx: GuardContext, cfg: GuardrailsConfig) => boolean;
}

const RULES: readonly Rule[] = [
  { reason: "minor_class_not_allowed", denies: (c, x, cfg) => x.learner.minor && !cfg.privacy.minors.allow.includes(c) },
  { reason: "guardian_consent_missing", denies: (c, x) => x.learner.minor && c === "cloud_zdr" && !x.learner.consents.has("guardian_consent") },
  { reason: "provider_without_zdr_consent_missing", denies: (c, x) => c === "cloud_no_zdr" && !x.learner.consents.has("provider_without_zdr") },
];

export const routeFilterGuard = (cfg: GuardrailsConfig): Guard<RouteCandidate> =>
  defineGuard("PR-01", (cand, ctx) => {
    const cls = capabilityClass(cand.caps);
    const reasons = RULES.filter((r) => r.denies(cls, ctx, cfg)).map((r) => r.reason);
    return reasons.length === 0 ? pass(cand) : block(cand, { reasons, fallback: "text" });
  });

/** Filters candidates through any route guard; denials never throw and keep their reasons for the trace. */
export function eligibleRoutes(
  candidates: readonly RouteCandidate[],
  guard: Guard<RouteCandidate>,
  ctx: GuardContext,
): { readonly allowed: RouteCandidate[]; readonly denied: ReadonlyMap<string, readonly string[]> } {
  const allowed: RouteCandidate[] = [];
  const denied = new Map<string, readonly string[]>();
  for (const c of candidates) {
    const r = guard.check(c, ctx);
    if (r.verdict === "block") denied.set(c.id, r.reasons);
    else allowed.push(c);
  }
  return { allowed, denied };
}

export interface FallbackHop {
  readonly from: GuardCapabilities;
  readonly to: GuardCapabilities;
}

const LOWERS: readonly { readonly reason: string; readonly test: (h: FallbackHop) => boolean }[] = [
  { reason: "local_to_cloud", test: (h) => h.from.locality === "local" && h.to.locality === "cloud" },
  { reason: "zdr_to_no_zdr", test: (h) => h.from.zdr && !h.to.zdr },
];

/** OP-08: a fallback that lowers privacy is dropped unless the learner consented or policy allows it. */
export const fallbackPrivacyGuard = (cfg: GuardrailsConfig): Guard<FallbackHop> =>
  defineGuard("OP-08", (hop, ctx) => {
    if (cfg.privacy.fallbackMayLowerPrivacy || ctx.learner.consents.has("provider_without_zdr")) return pass(hop);
    const reasons = LOWERS.filter((l) => l.test(hop)).map((l) => l.reason);
    return reasons.length === 0 ? pass(hop) : block(hop, { reasons });
  });
