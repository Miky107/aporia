import { describe, expect, it } from "vitest";
import { createProxyTrust, NO_PROXY_TRUST, parseTrustedProxies } from "./proxy-trust.js";

describe("parseTrustedProxies", () => {
  it("returns an empty list when unset and ignores blank entries", () => {
    expect(parseTrustedProxies(undefined)).toEqual([]);
    expect(parseTrustedProxies(" , ,")).toEqual([]);
  });

  it("accepts IPv4 and IPv6 addresses and CIDR ranges", () => {
    expect(parseTrustedProxies("127.0.0.1, 10.0.0.0/8, fd00::/8, ::1")).toEqual([
      "127.0.0.1",
      "10.0.0.0/8",
      "fd00::/8",
      "::1",
    ]);
  });

  it.each([
    "example.com",
    "10.0.0.0/33",
    "fd00::/129",
    "10.0.0.0/8/8",
    "10.0.0.0/",
    "10.0.0.0/-1",
    "1.2.3/24",
  ])("rejects %s", (entry) => {
    expect(() => parseTrustedProxies(entry)).toThrow(/APORIA_TRUSTED_PROXIES/u);
  });
});

describe("createProxyTrust", () => {
  it("trusts no address when the list is empty", () => {
    expect(NO_PROXY_TRUST.isTrusted("127.0.0.1")).toBe(false);
    expect(createProxyTrust([]).isTrusted("10.0.0.1")).toBe(false);
  });

  it("matches IPv4 ranges and single addresses", () => {
    const range = createProxyTrust(["10.0.0.0/8"]);
    expect(range.isTrusted("10.1.2.3")).toBe(true);
    expect(range.isTrusted("11.0.0.1")).toBe(false);
    const single = createProxyTrust(["192.168.1.10"]);
    expect(single.isTrusted("192.168.1.10")).toBe(true);
    expect(single.isTrusted("192.168.1.11")).toBe(false);
  });

  it("matches IPv6 ranges and addresses", () => {
    const trust = createProxyTrust(["fd00::/8", "::1"]);
    expect(trust.isTrusted("fd12::1")).toBe(true);
    expect(trust.isTrusted("::1")).toBe(true);
    expect(trust.isTrusted("2001:db8::1")).toBe(false);
  });

  it("matches IPv4-mapped IPv6 peers against IPv4 entries", () => {
    const trust = createProxyTrust(["10.0.0.0/8"]);
    expect(trust.isTrusted("::ffff:10.2.3.4")).toBe(true);
    expect(trust.isTrusted("::ffff:11.0.0.1")).toBe(false);
  });

  it("treats anything that is not an IP address as untrusted", () => {
    expect(createProxyTrust(["10.0.0.0/8"]).isTrusted("unix")).toBe(false);
    expect(createProxyTrust(["10.0.0.0/8"]).isTrusted("")).toBe(false);
  });
});
