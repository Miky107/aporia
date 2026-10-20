import { createInMemoryCounters, type GuardrailsKit } from "@aporia/guardrails";
import type { HostResolver } from "../infrastructure/net/host-resolver.js";
import type { UrlPolicy } from "../ports/url-policy.js";
import { guardContext } from "./guarded-runtime.js";

function hostOf(url: string): string | undefined {
  try {
    return new URL(url).hostname.replace(/^\[|\]$/gu, "");
  } catch {
    return undefined;
  }
}

/** TL-03 over a learner-supplied base URL: the literal URL plus the addresses its host resolves to. */
export function createUrlPolicy(kit: GuardrailsKit, resolve: HostResolver): UrlPolicy {
  const context = guardContext(kit, createInMemoryCounters(), false);
  return {
    violations: async (url) => {
      const host = hostOf(url);
      const resolved = host === undefined ? [] : await resolve(host);
      const result = kit.baseUrl.check({ url, resolved }, context);
      return result.verdict === "block" ? result.reasons : [];
    },
  };
}
