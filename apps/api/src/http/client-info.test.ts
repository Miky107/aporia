import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import {
  createProxyTrust,
  NO_PROXY_TRUST,
  type ProxyTrust,
} from "../infrastructure/net/proxy-trust.js";
import { clientInfo, proxyTrustContext } from "./client-info.js";
import type { AppEnv } from "./env.js";

const PROXY_RANGE = createProxyTrust(["10.0.0.0/8"]);

/** A probe app that reports clientInfo for one request. The socket peer is passed as the runtime environment, as Node does. */
async function observe(
  trust: ProxyTrust,
  peer: string | undefined,
  headers: Record<string, string> = {},
): Promise<{ readonly ip?: string; readonly userAgent?: string }> {
  const app = new Hono<AppEnv>();
  app.use("*", proxyTrustContext(trust));
  app.get("/ip", (c) => c.json(clientInfo(c)));
  const env = peer === undefined ? undefined : { incoming: { socket: { remoteAddress: peer } } };
  const res = await app.request("/ip", { headers }, env);
  return (await res.json()) as { readonly ip?: string; readonly userAgent?: string };
}

describe("clientInfo", () => {
  it("uses the socket peer and ignores X-Forwarded-For when no proxy is trusted", async () => {
    const body = await observe(NO_PROXY_TRUST, "203.0.113.9", {
      "x-forwarded-for": "198.51.100.7",
    });
    expect(body.ip).toBe("203.0.113.9");
  });

  it("ignores X-Forwarded-For from a peer outside the trusted list", async () => {
    const body = await observe(PROXY_RANGE, "203.0.113.9", { "x-forwarded-for": "198.51.100.7" });
    expect(body.ip).toBe("203.0.113.9");
  });

  it("honours X-Forwarded-For from a trusted peer", async () => {
    const body = await observe(PROXY_RANGE, "10.0.0.5", { "x-forwarded-for": "198.51.100.7" });
    expect(body.ip).toBe("198.51.100.7");
  });

  it("walks X-Forwarded-For from the right, skipping trusted hops and ignoring a spoofed left entry", async () => {
    const body = await observe(PROXY_RANGE, "10.0.0.5", {
      "x-forwarded-for": "192.0.2.66, 198.51.100.7, 10.0.0.9",
    });
    expect(body.ip).toBe("198.51.100.7");
  });

  it("falls back to X-Real-IP and then to the peer when X-Forwarded-For has no usable address", async () => {
    expect((await observe(PROXY_RANGE, "10.0.0.5", { "x-real-ip": "198.51.100.8" })).ip).toBe(
      "198.51.100.8",
    );
    expect((await observe(PROXY_RANGE, "10.0.0.5", { "x-forwarded-for": "unknown" })).ip).toBe(
      "10.0.0.5",
    );
  });

  it("has no address when the socket is unavailable, even with a trusted header", async () => {
    const body = await observe(PROXY_RANGE, undefined, { "x-forwarded-for": "198.51.100.7" });
    expect(body.ip).toBeUndefined();
  });

  it("reports the user agent header", async () => {
    const body = await observe(NO_PROXY_TRUST, "203.0.113.9", { "user-agent": "vitest" });
    expect(body.userAgent).toBe("vitest");
  });
});
