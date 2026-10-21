import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { manualClock } from "../../test-support/byok-kit.js";
import { createProviderOAuthFlow, type OAuthBinding, type OAuthSubject } from "./oauth-flow.js";
import { byokProvider } from "./providers.js";

const CALLBACK = "http://localhost:5173/settings";
const SESSION: OAuthBinding = { userId: "learner-1", sessionId: "session-1" };

/** The OAuth block the registry declares for a provider, so the tests follow contracts/providers.yaml. */
function subjectOf(id: string): OAuthSubject {
  const provider = byokProvider(id);
  const oauth = provider?.auth.find((a) => a.method === "oauth_pkce")?.oauth;
  if (provider === undefined || oauth === undefined) throw new Error(`${id} has no oauth block`);
  return { providerId: provider.id, oauth };
}

const OPENROUTER = subjectOf("openrouter");
const OTHER_PROVIDER: OAuthSubject = {
  providerId: "acme",
  oauth: {
    ...OPENROUTER.oauth,
    authorizeUrl: "https://acme.test/auth",
    tokenUrl: "https://acme.test/token",
  },
};

interface Exchange {
  readonly url: string;
  readonly body: Record<string, unknown>;
}

const urlOf = (input: string | URL | Request): string =>
  typeof input === "string" ? input : input instanceof URL ? input.href : input.url;

const bodyOf = (init: RequestInit | undefined): Record<string, unknown> =>
  typeof init?.body === "string" ? (JSON.parse(init.body) as Record<string, unknown>) : {};

function fakeFetch(respond: () => Response | Promise<Response>): {
  fetch: typeof fetch;
  calls: Exchange[];
} {
  const calls: Exchange[] = [];
  const fetchFn: typeof fetch = (input, init) => {
    calls.push({ url: urlOf(input), body: bodyOf(init) });
    return Promise.resolve(respond());
  };
  return { fetch: fetchFn, calls };
}

const issued = (): Response => Response.json({ key: "sk-or-v1-issued-0001", user_id: "or-user" });

function flowWith(respond: () => Response | Promise<Response> = issued) {
  const clock = manualClock();
  const network = fakeFetch(respond);
  return {
    clock,
    calls: network.calls,
    flow: createProviderOAuthFlow({ callbackUrl: CALLBACK, fetch: network.fetch, clock }),
  };
}

describe("provider OAuth start", () => {
  it("sends the learner to the registry's authorize URL with the callback and an S256 challenge", () => {
    const { flow, clock } = flowWith();
    const authorization = flow.start(SESSION, OPENROUTER);
    const url = new URL(authorization.authorizeUrl);
    expect(url.origin + url.pathname).toBe("https://openrouter.ai/auth");
    expect(url.searchParams.get("callback_url")).toBe(CALLBACK);
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("code_challenge")).toMatch(/^[\w-]{43}$/);
    expect(url.searchParams.get("state")).toBe(authorization.state);
    expect(url.searchParams.has("scope")).toBe(false);
    expect(authorization.expiresAt.getTime() - clock.now().getTime()).toBe(10 * 60 * 1000);
  });

  it("requests the provider's scopes when it declares any", () => {
    const { flow } = flowWith();
    const scoped: OAuthSubject = {
      providerId: "acme",
      oauth: { ...OTHER_PROVIDER.oauth, scopes: ["openid", "email"] },
    };
    const url = new URL(flow.start(SESSION, scoped).authorizeUrl);
    expect(url.origin + url.pathname).toBe("https://acme.test/auth");
    expect(url.searchParams.get("scope")).toBe("openid email");
  });
});

describe("provider OAuth exchange", () => {
  it("exchanges the code with the verifier behind the challenge, at the registry's token URL", async () => {
    const { flow, calls } = flowWith();
    const authorization = flow.start(SESSION, OPENROUTER);
    expect(await flow.exchange(SESSION, "openrouter", "code-1", authorization.state)).toEqual({
      ok: true,
      key: "sk-or-v1-issued-0001",
    });
    const [call] = calls;
    expect(call?.url).toBe(OPENROUTER.oauth.tokenUrl);
    expect(call?.body).toMatchObject({ code: "code-1", code_challenge_method: "S256" });
    const challenge = createHash("sha256")
      .update(String(call?.body["code_verifier"]))
      .digest("base64url");
    expect(new URL(authorization.authorizeUrl).searchParams.get("code_challenge")).toBe(challenge);
  });

  it("exchanges at the token URL of the provider the state was issued for", async () => {
    const { flow, calls } = flowWith();
    const state = flow.start(SESSION, OTHER_PROVIDER).state;
    await flow.exchange(SESSION, "acme", "code", state);
    expect(calls.map((call) => call.url)).toEqual([OTHER_PROVIDER.oauth.tokenUrl]);
  });
});

describe("provider OAuth state binding", () => {
  it("accepts a state once, only from the session and provider that started it, and only before it expires", async () => {
    const { flow, calls, clock } = flowWith();
    const used = flow.start(SESSION, OPENROUTER).state;
    await flow.exchange(SESSION, "openrouter", "code", used);
    expect(await flow.exchange(SESSION, "openrouter", "code", used)).toEqual({
      ok: false,
      reason: "invalid_state",
    });
    const stolen = flow.start(SESSION, OPENROUTER).state;
    expect(
      await flow.exchange({ ...SESSION, sessionId: "other" }, "openrouter", "code", stolen),
    ).toEqual({
      ok: false,
      reason: "invalid_state",
    });
    expect(await flow.exchange(SESSION, "openrouter", "code", stolen)).toEqual({
      ok: false,
      reason: "invalid_state",
    });
    const late = flow.start(SESSION, OPENROUTER).state;
    clock.advance(10 * 60 * 1000);
    expect(await flow.exchange(SESSION, "openrouter", "code", late)).toEqual({
      ok: false,
      reason: "invalid_state",
    });
    expect(await flow.exchange(SESSION, "openrouter", "code", "never-issued")).toEqual({
      ok: false,
      reason: "invalid_state",
    });
    expect(calls).toHaveLength(1);
  });

  it("refuses a state presented for another provider, and that attempt uses the state up", async () => {
    const { flow, calls } = flowWith();
    const state = flow.start(SESSION, OPENROUTER).state;
    expect(await flow.exchange(SESSION, "acme", "code", state)).toEqual({
      ok: false,
      reason: "invalid_state",
    });
    expect(await flow.exchange(SESSION, "openrouter", "code", state)).toEqual({
      ok: false,
      reason: "invalid_state",
    });
    expect(calls).toHaveLength(0);
  });
});

describe("provider OAuth exchange failures", () => {
  it("fails the exchange when the provider refuses, answers without a key or is unreachable", async () => {
    const responses: (() => Response | Promise<Response>)[] = [
      () => Response.json({ error: "invalid code" }, { status: 400 }),
      () => Response.json({ user_id: "or-user" }),
      () => new Response("not json"),
      () => Promise.reject(new TypeError("fetch failed")),
    ];
    for (const respond of responses) {
      const { flow } = flowWith(respond);
      expect(
        await flow.exchange(SESSION, "openrouter", "code", flow.start(SESSION, OPENROUTER).state),
      ).toEqual({
        ok: false,
        reason: "exchange_failed",
      });
    }
  });
});
