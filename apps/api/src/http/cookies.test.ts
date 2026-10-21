import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { OAUTH_TRANSACTION_TTL_MS } from "../application/auth/oauth-flow.js";
import {
  clearCookie,
  OAUTH_COOKIE,
  oauthCookie,
  readCookie,
  SESSION_COOKIE,
  sessionCookie,
} from "./cookies.js";

const NOW = new Date("2026-10-20T12:00:00Z");

describe("session cookie", () => {
  it("uses the __Host- name and the hardened attributes with no Domain", () => {
    const line = sessionCookie("aps_example", new Date(NOW.getTime() + 3_600_000), NOW);
    expect(line).toBe(
      `${SESSION_COOKIE}=aps_example; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=3600`,
    );
    expect(SESSION_COOKIE).toBe("__Host-aporia_session");
    expect(line).not.toContain("Domain");
  });

  it("floors the Max-Age at zero for an expiry in the past and truncates partial seconds", () => {
    expect(sessionCookie("aps_example", new Date(NOW.getTime() - 5_000), NOW)).toContain(
      "Max-Age=0",
    );
    expect(sessionCookie("aps_example", new Date(NOW.getTime() + 1_500), NOW)).toContain(
      "Max-Age=1",
    );
  });

  it("clears the cookie with the same attributes and Max-Age=0", () => {
    expect(clearCookie(SESSION_COOKIE)).toBe(
      `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`,
    );
  });
});

describe("OAuth transaction cookie", () => {
  it("lives for the transaction window with the same attributes", () => {
    const line = oauthCookie("v1.payload.mac");
    expect(OAUTH_COOKIE).toBe("__Host-aporia_oauth");
    expect(line).toBe(
      `${OAUTH_COOKIE}=v1.payload.mac; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${String(Math.floor(OAUTH_TRANSACTION_TTL_MS / 1000))}`,
    );
  });
});

describe("readCookie", () => {
  function reader(): Hono {
    const app = new Hono();
    app.get("/", (c) => c.json({ session: readCookie(c, SESSION_COOKIE) ?? null }));
    return app;
  }

  it("reads a named cookie from the request", async () => {
    const res = await reader().request("/", {
      headers: { cookie: `theme=dark; ${SESSION_COOKIE}=aps_example` },
    });
    expect(await res.json()).toEqual({ session: "aps_example" });
  });

  it("is undefined when the cookie is absent", async () => {
    const res = await reader().request("/", { headers: { cookie: "theme=dark" } });
    expect(await res.json()).toEqual({ session: null });
  });
});
