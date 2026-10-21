import { describe, expect, it } from "vitest";
import { DomainError } from "../domain/errors.js";
import { createMemoryRateLimitStore } from "../infrastructure/rate-limit/memory-store.js";
import type { CredentialVault } from "../ports/credential-vault.js";
import { byokSource, manualClock, memoryVault } from "../test-support/byok-kit.js";
import type { ConnectionProber, ConnectionTestResult } from "./byok/connection-test.js";
import { createProviderOAuthFlow, type OAuthBinding } from "./byok/oauth-flow.js";
import { createSettingsService, type SettingsDeps } from "./settings-service.js";

const OWNER = "learner-1";
const SESSION: OAuthBinding = { userId: OWNER, sessionId: "session-1" };
const OPENAI = { provider: "openai", apiKey: "sk-openai-test-0001" };
const CALLBACK = "http://localhost:5173/settings";
const LOOPBACK = "http://localhost:11434/v1";

interface Options {
  readonly verdict?: ConnectionTestResult | undefined;
  /** What the provider's token endpoint answers; by default it issues a key. */
  readonly tokenResponse?: () => Response;
  /** What the SSRF policy says about every endpoint it is asked about. */
  readonly refused?: readonly string[];
  readonly desktop?: boolean;
}

const issuedKey = (): Response => Response.json({ key: "sk-or-v1-issued-0001" });

function serviceWith(options: Options = {}) {
  const clock = manualClock();
  const vault: CredentialVault = memoryVault(clock);
  const changed: string[] = [];
  const probed: string[] = [];
  const checked: string[] = [];
  const prober: ConnectionProber = {
    probe: (credential) => {
      probed.push(credential.provider);
      return Promise.resolve(
        "verdict" in options ? options.verdict : { status: "ok", model: "gpt-5" },
      );
    },
  };
  const tokenEndpoint: typeof fetch = () => Promise.resolve((options.tokenResponse ?? issuedKey)());
  const deps: SettingsDeps = {
    vault,
    urls: {
      violations: (url) => {
        checked.push(url);
        return Promise.resolve(options.refused ?? []);
      },
    },
    source: byokSource(),
    prober,
    limiter: createMemoryRateLimitStore(),
    limits: { testPerMinute: 3, testPerHour: 20 },
    clock,
    oauth: createProviderOAuthFlow({ callbackUrl: CALLBACK, fetch: tokenEndpoint, clock }),
    desktop: options.desktop ?? false,
    changed: (ownerId) => changed.push(ownerId),
  };
  return { settings: createSettingsService(deps), vault, clock, changed, probed, checked };
}

/** The `kind: message` of the domain error a call raises, sync or async; "resolved" when it raises none. */
async function failure(run: () => unknown): Promise<string> {
  try {
    await run();
  } catch (error) {
    if (error instanceof DomainError) return `${error.kind}: ${error.message}`;
  }
  return "resolved";
}

describe("settings service store and list", () => {
  it("lists connections without the key and invalidates the learner's runtime", async () => {
    const { settings, changed } = serviceWith();
    await settings.storeProviderCredential(OWNER, OPENAI);
    const [view] = await settings.listProviderConnections(OWNER);
    expect(view).toMatchObject({
      provider: "openai",
      auth: { method: "api_key" },
      baseUrl: null,
      last4: "0001",
      status: "untested",
      routable: true,
    });
    expect(JSON.stringify(view)).not.toContain(OPENAI.apiKey);
    expect(view?.tiers.economy).toMatchObject({ selected: null, default: "gpt-5-mini" });
    expect(changed).toEqual([OWNER]);
  });

  it("refuses unknown providers, a missing base URL and one the SSRF policy rejects", async () => {
    const { settings } = serviceWith();
    expect(
      await failure(() => settings.storeProviderCredential(OWNER, { ...OPENAI, provider: "acme" })),
    ).toBe("invalid: unknown provider acme");
    expect(
      await failure(() =>
        settings.storeProviderCredential(OWNER, { ...OPENAI, provider: "openai-compatible" }),
      ),
    ).toBe("invalid: openai-compatible needs a baseUrl");
    const refused = serviceWith({ refused: ["private address"] }).settings;
    const custom = { provider: "custom", apiKey: "k", baseUrl: "https://10.0.0.1/v1" };
    expect(await failure(() => refused.storeProviderCredential(OWNER, custom))).toBe(
      "invalid: baseUrl refused: private address",
    );
  });

  it("stores a legacy custom connection as openai-compatible and replaces the old row", async () => {
    const { settings, vault } = serviceWith();
    await vault.put(OWNER, {
      provider: "custom",
      apiKey: "old-key-0001",
      baseUrl: "https://llm.example.com/v1",
    });
    await settings.storeProviderCredential(OWNER, {
      provider: "custom",
      apiKey: "new-key-0002",
      baseUrl: "https://llm.example.com/v1",
    });
    expect((await vault.list(OWNER)).map((row) => [row.provider, row.apiKey])).toEqual([
      ["openai-compatible", "new-key-0002"],
    ]);
  });
});

describe("settings service base URL modes", () => {
  it("applies the provider's baseUrl mode: none and fixed refuse a different endpoint", async () => {
    const { settings } = serviceWith();
    expect(
      await failure(() =>
        settings.storeProviderCredential(OWNER, {
          ...OPENAI,
          baseUrl: "https://proxy.example.com",
        }),
      ),
    ).toBe("invalid: openai takes no baseUrl");
    expect(
      await failure(() =>
        settings.storeProviderCredential(OWNER, {
          provider: "mistral",
          apiKey: "ms-key-0001",
          baseUrl: "https://proxy.example.com/v1",
        }),
      ),
    ).toBe("invalid: mistral has a fixed baseUrl");
  });

  it("stores a fixed endpoint only as the registry value, and keeps a preset-editable one the learner sets", async () => {
    const { settings, vault } = serviceWith();
    await settings.storeProviderCredential(OWNER, {
      provider: "mistral",
      apiKey: "ms-key-0001",
      baseUrl: "https://api.mistral.ai/v1",
    });
    await settings.storeProviderCredential(OWNER, {
      provider: "openrouter",
      apiKey: "sk-or-key-0001",
      baseUrl: "https://gateway.example.com/api/v1",
    });
    const rows = new Map((await vault.list(OWNER)).map((row) => [row.provider, row]));
    expect(rows.get("mistral")?.baseUrl).toBeUndefined();
    expect(rows.get("openrouter")?.baseUrl).toBe("https://gateway.example.com/api/v1");
    const views = new Map(
      (await settings.listProviderConnections(OWNER)).map((view) => [view.provider, view]),
    );
    expect(views.get("mistral")?.baseUrl).toBe("https://api.mistral.ai/v1");
    expect(views.get("openrouter")?.baseUrl).toBe("https://gateway.example.com/api/v1");
  });

  it("falls back to the registry endpoint when a preset-editable provider gets none", async () => {
    const { settings, vault } = serviceWith();
    await settings.storeProviderCredential(OWNER, {
      provider: "openrouter",
      apiKey: "sk-or-key-0001",
    });
    expect((await vault.list(OWNER))[0]?.baseUrl).toBeUndefined();
    expect((await settings.listProviderConnections(OWNER))[0]?.baseUrl).toBe(
      "https://openrouter.ai/api/v1",
    );
  });
});

describe("settings service keyless and desktop-only providers", () => {
  it("stores a keyless provider with auth none and no key, and refuses a key it does not take", async () => {
    const { settings, vault } = serviceWith({ desktop: true });
    await settings.storeProviderCredential(OWNER, { provider: "ollama-local" });
    const [view] = await settings.listProviderConnections(OWNER);
    expect(view).toMatchObject({ provider: "ollama-local", auth: { method: "none" }, last4: "" });
    expect((await vault.list(OWNER))[0]).toMatchObject({ auth: "none", apiKey: "" });
    expect(
      await failure(() =>
        settings.storeProviderCredential(OWNER, {
          provider: "ollama-local",
          apiKey: "k-0001-long",
        }),
      ),
    ).toBe("invalid: ollama-local does not take a pasted key");
  });

  it("refuses a key-taking provider saved without a key", async () => {
    const { settings } = serviceWith();
    expect(
      await failure(() => settings.storeProviderCredential(OWNER, { provider: "openai" })),
    ).toBe("invalid: openai needs an apiKey");
    expect(
      await failure(() =>
        settings.storeProviderCredential(OWNER, { provider: "openai", apiKey: "" }),
      ),
    ).toBe("invalid: openai needs an apiKey");
  });

  it("refuses a desktop-only provider on the hosted deployment and accepts it on the desktop", async () => {
    const hosted = serviceWith().settings;
    expect(
      await failure(() => hosted.storeProviderCredential(OWNER, { provider: "ollama-local" })),
    ).toBe("invalid: ollama-local is not available on this deployment");
    const desktop = serviceWith({ desktop: true }).settings;
    expect(
      await failure(() => desktop.storeProviderCredential(OWNER, { provider: "ollama-local" })),
    ).toBe("resolved");
  });
});

describe("settings service loopback endpoints", () => {
  it("lets a desktop learner reach a loopback endpoint the SSRF policy would refuse", async () => {
    const { settings, vault, checked } = serviceWith({
      desktop: true,
      refused: ["private address"],
    });
    await settings.storeProviderCredential(OWNER, { provider: "ollama-local", baseUrl: LOOPBACK });
    await settings.storeProviderCredential(OWNER, {
      provider: "openai-compatible",
      apiKey: "lm-key-0001",
      baseUrl: "http://127.0.0.1:8080/v1",
    });
    expect(checked).toEqual([]);
    expect((await vault.list(OWNER)).map((row) => row.baseUrl).sort()).toEqual([
      "http://127.0.0.1:8080/v1",
      LOOPBACK,
    ]);
  });
});

describe("settings service loopback endpoints on the hosted deployment", () => {
  it("judges loopback endpoints like any other on the hosted deployment", async () => {
    const { settings, checked } = serviceWith({ refused: ["private address"] });
    expect(
      await failure(() =>
        settings.storeProviderCredential(OWNER, {
          provider: "openai-compatible",
          apiKey: "lm-key-0001",
          baseUrl: "http://localhost:8080/v1",
        }),
      ),
    ).toBe("invalid: baseUrl refused: private address");
    expect(checked).toEqual(["http://localhost:8080/v1"]);
  });

  it("keeps the policy for plain http to another host, credentials in the URL, and https to localhost", async () => {
    const { settings } = serviceWith({ desktop: true, refused: ["private address"] });
    const refused = (baseUrl: string) =>
      failure(() =>
        settings.storeProviderCredential(OWNER, {
          provider: "openai-compatible",
          apiKey: "lm-key-0001",
          baseUrl,
        }),
      );
    expect(await refused("http://10.0.0.5:8080/v1")).toBe(
      "invalid: baseUrl refused: private address",
    );
    expect(await refused("http://user:pass@localhost:8080/v1")).toBe(
      "invalid: baseUrl refused: private address",
    );
    expect(await refused("https://localhost:8443/v1")).toBe(
      "invalid: baseUrl refused: private address",
    );
  });

  it("connects the desktop-only local provider at its default loopback endpoint without a key", async () => {
    const { settings, vault, checked } = serviceWith({
      desktop: true,
      refused: ["private address"],
    });
    await settings.storeProviderCredential(OWNER, { provider: "lmstudio" });
    expect(checked).toEqual([]);
    expect(await vault.list(OWNER)).toMatchObject([{ provider: "lmstudio", auth: "none" }]);
    expect((await settings.listProviderConnections(OWNER))[0]?.baseUrl).toBe(
      "http://localhost:1234/v1",
    );
  });
});

describe("settings service delete and models", () => {
  it("deletes a connection and its legacy alias, and 404s when there is none", async () => {
    const { settings, vault } = serviceWith();
    await vault.put(OWNER, {
      provider: "custom",
      apiKey: "old-key-0001",
      baseUrl: "https://llm.example.com/v1",
    });
    await settings.deleteProviderConnection(OWNER, "openai-compatible");
    expect(await vault.list(OWNER)).toEqual([]);
    expect(await failure(() => settings.deleteProviderConnection(OWNER, "openai"))).toBe(
      "not_found: provider connection not found",
    );
    expect(await failure(() => settings.deleteProviderConnection(OWNER, "acme"))).toBe(
      "not_found: provider connection not found",
    );
  });

  it("stores offered picks, clears with null and refuses models outside the tier", async () => {
    const { settings } = serviceWith();
    await settings.storeProviderCredential(OWNER, OPENAI);
    const picked = await settings.setProviderModels(OWNER, "openai", { advanced: "gpt-5" });
    expect(picked.tiers.advanced.selected).toBe("gpt-5");
    const cleared = await settings.setProviderModels(OWNER, "openai", { advanced: null });
    expect(cleared.tiers.advanced.selected).toBeNull();
    expect(
      await failure(() => settings.setProviderModels(OWNER, "openai", { economy: "gpt-5" })),
    ).toBe("invalid: economy: gpt-5 is not offered for this tier");
    expect(await failure(() => settings.setProviderModels(OWNER, "anthropic", {}))).toBe(
      "not_found: provider connection not found",
    );
  });
});

describe("settings service connection test", () => {
  it("records the verdict on the connection", async () => {
    const { settings, clock } = serviceWith({
      verdict: { status: "auth_error", model: "gpt-5-mini" },
    });
    await settings.storeProviderCredential(OWNER, OPENAI);
    const outcome = await settings.testProviderConnection(OWNER, "openai");
    expect(outcome).toEqual({
      kind: "done",
      result: {
        provider: "openai",
        status: "auth_error",
        model: "gpt-5-mini",
        validatedAt: clock.now().toISOString(),
      },
    });
    expect((await settings.listProviderConnections(OWNER))[0]).toMatchObject({
      status: "auth_error",
    });
  });

  it("allows three tests a minute per learner and says when to retry", async () => {
    const { settings, probed, clock } = serviceWith();
    await settings.storeProviderCredential(OWNER, OPENAI);
    const outcomes = [];
    for (let i = 0; i < 4; i += 1)
      outcomes.push(await settings.testProviderConnection(OWNER, "openai"));
    expect(outcomes.map((outcome) => outcome.kind)).toEqual([
      "done",
      "done",
      "done",
      "rate_limited",
    ]);
    const limited = outcomes[3];
    expect(limited?.kind === "rate_limited" ? limited.retryAfterMs : 0).toBeGreaterThan(0);
    expect(probed).toHaveLength(3);
    clock.advance(20_000);
    expect((await settings.testProviderConnection(OWNER, "openai")).kind).toBe("done");
  });

  it("refuses speech providers, missing connections and connections without a model", async () => {
    const { settings, vault } = serviceWith({ verdict: undefined });
    await vault.put(OWNER, { provider: "deepgram", apiKey: "dg-key-0001", baseUrl: undefined });
    expect(await failure(() => settings.testProviderConnection(OWNER, "deepgram"))).toBe(
      "invalid: deepgram has no text models to test",
    );
    expect(await failure(() => settings.testProviderConnection(OWNER, "openai"))).toBe(
      "not_found: provider connection not found",
    );
    await settings.storeProviderCredential(OWNER, {
      provider: "openrouter",
      apiKey: "sk-or-0001",
    });
    expect(await failure(() => settings.testProviderConnection(OWNER, "openrouter"))).toBe(
      "invalid: openrouter has no model to test; choose one per tier first",
    );
  });
});

describe("settings service provider sign-in", () => {
  it("starts a sign-in with the registry's authorize URL and stores the issued key as oauth_pkce", async () => {
    const { settings, vault } = serviceWith();
    const started = settings.startProviderOAuth(SESSION, "openrouter");
    expect(new URL(started.authorizeUrl).searchParams.get("callback_url")).toBe(CALLBACK);
    const outcome = await settings.completeProviderOAuth(
      SESSION,
      "openrouter",
      "code",
      started.state,
    );
    expect(outcome).toMatchObject({
      kind: "connected",
      connection: { provider: "openrouter", auth: { method: "oauth_pkce" }, last4: "0001" },
    });
    expect((await vault.list(OWNER))[0]).toMatchObject({
      provider: "openrouter",
      auth: "oauth_pkce",
      apiKey: "sk-or-v1-issued-0001",
      baseUrl: undefined,
    });
  });

  it("passes a refused state through and stores nothing", async () => {
    const { settings, vault } = serviceWith();
    settings.startProviderOAuth(SESSION, "openrouter");
    expect(
      await settings.completeProviderOAuth(SESSION, "openrouter", "code", "never-issued"),
    ).toEqual({
      kind: "invalid_state",
    });
    expect(await vault.list(OWNER)).toEqual([]);
  });

  it("passes a failed exchange through and stores nothing", async () => {
    const { settings, vault } = serviceWith({
      tokenResponse: () => Response.json({ error: "invalid code" }, { status: 400 }),
    });
    const started = settings.startProviderOAuth(SESSION, "openrouter");
    expect(
      await settings.completeProviderOAuth(SESSION, "openrouter", "code", started.state),
    ).toEqual({
      kind: "exchange_failed",
    });
    expect(await vault.list(OWNER)).toEqual([]);
  });

  it("refuses a sign-in for a provider without one, an unknown provider, and one this deployment does not run", async () => {
    const { settings } = serviceWith();
    expect(await failure(() => settings.startProviderOAuth(SESSION, "openai"))).toBe(
      "invalid: openai has no sign-in",
    );
    expect(await failure(() => settings.startProviderOAuth(SESSION, "acme"))).toBe(
      "invalid: unknown provider acme",
    );
    expect(await failure(() => settings.startProviderOAuth(SESSION, "ollama-local"))).toBe(
      "invalid: ollama-local is not available on this deployment",
    );
    expect(
      await failure(() => settings.completeProviderOAuth(SESSION, "openai", "code", "state-1")),
    ).toBe("invalid: openai has no sign-in");
  });
});
