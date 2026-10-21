// Trusted reverse proxies (APORIA_TRUSTED_PROXIES, ADR-041 decision b). Only a socket peer inside this list may vouch for a
// client address through X-Forwarded-For or X-Real-IP. An empty list trusts no proxy, so the socket address is used.
import { BlockList, isIP } from "node:net";

export interface ProxyTrust {
  /** True when the socket address belongs to a configured proxy. */
  isTrusted(address: string): boolean;
}

export const NO_PROXY_TRUST: ProxyTrust = { isTrusted: () => false };

type Family = "ipv4" | "ipv6";

interface Cidr {
  readonly address: string;
  readonly family: Family;
  readonly prefix: number;
}

function invalid(entry: string): Error {
  return new Error(`APORIA_TRUSTED_PROXIES entry "${entry}" must be an IP address or a CIDR range`);
}

/** A bare address is a single host (/32 or /128). Anything else that is not a valid address or prefix throws. */
function parseCidr(entry: string): Cidr {
  const [address = "", prefixText, extra] = entry.split("/");
  const version = isIP(address);
  if (version === 0 || extra !== undefined) throw invalid(entry);
  const max = version === 4 ? 32 : 128;
  if (prefixText !== undefined && !/^\d{1,3}$/u.test(prefixText)) throw invalid(entry);
  const prefix = prefixText === undefined ? max : Number(prefixText);
  if (prefix > max) throw invalid(entry);
  return { address, family: version === 4 ? "ipv4" : "ipv6", prefix };
}

/** Validates the comma-separated list from configuration. Blank entries are ignored; an invalid entry throws. */
export function parseTrustedProxies(raw: string | undefined): readonly string[] {
  if (raw === undefined) return [];
  return raw
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry !== "")
    .map((entry) => {
      parseCidr(entry);
      return entry;
    });
}

/** Node reports an IPv4 peer on a dual-stack socket as ::ffff:a.b.c.d. */
function unmapped(address: string): string {
  const lower = address.toLowerCase();
  return lower.startsWith("::ffff:") && isIP(address.slice(7)) === 4 ? address.slice(7) : address;
}

export function createProxyTrust(entries: readonly string[]): ProxyTrust {
  if (entries.length === 0) return NO_PROXY_TRUST;
  const list = new BlockList();
  for (const entry of entries) {
    const cidr = parseCidr(entry);
    list.addSubnet(cidr.address, cidr.prefix, cidr.family);
  }
  return {
    isTrusted: (address) => {
      const normalized = unmapped(address);
      const version = isIP(normalized);
      if (version === 0) return false;
      return list.check(normalized, version === 4 ? "ipv4" : "ipv6");
    },
  };
}
