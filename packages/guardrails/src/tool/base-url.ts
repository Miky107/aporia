// TL-03: BYOK baseUrl must be https and must not reach private space, before or after DNS resolution or redirects.
import { defineGuard } from "../define.js";
import { block, pass } from "../results.js";
import type { Guard } from "../types.js";
import { classifyAddress } from "./ip.js";

export interface BaseUrlCheck {
  readonly url: string;
  /** Addresses the caller resolved for the host (anti DNS-rebinding). */
  readonly resolved?: readonly string[];
  /** Final URL after redirects, when the caller already followed them. */
  readonly redirectedTo?: string;
}

function parse(url: string): URL | undefined {
  try {
    return new URL(url);
  } catch {
    return undefined;
  }
}

const bareHost = (u: URL): string => u.hostname.replace(/^\[|\]$/g, "");
const LOCAL_NAMES = new Set(["localhost", "localhost.localdomain"]);

function urlReasons(u: URL): string[] {
  const host = bareHost(u);
  const reasons: string[] = [];
  if (u.protocol !== "https:") reasons.push("ssrf.scheme");
  if (u.username !== "" || u.password !== "") reasons.push("ssrf.credentials");
  if (LOCAL_NAMES.has(host) || host.endsWith(".localhost") || host.endsWith(".internal")) reasons.push("ssrf.local_name");
  if (classifyAddress(host) === "private") reasons.push("ssrf.private_address");
  return reasons;
}

export function baseUrlReasons(check: BaseUrlCheck): string[] {
  const u = parse(check.url);
  if (!u) return ["ssrf.malformed"];
  const reasons = urlReasons(u);
  if ((check.resolved ?? []).some((a) => classifyAddress(a) !== "public")) reasons.push("ssrf.resolved_private");
  if (check.redirectedTo !== undefined) {
    const r = parse(check.redirectedTo);
    if (!r || r.host !== u.host) reasons.push("ssrf.redirect_host");
  }
  return reasons;
}

export const baseUrlGuard = (): Guard<BaseUrlCheck> =>
  defineGuard("TL-03", (check) => {
    const reasons = baseUrlReasons(check);
    return reasons.length === 0 ? pass(check) : block(check, { reasons });
  });
