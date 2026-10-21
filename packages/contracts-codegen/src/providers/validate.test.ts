import { describe, expect, it } from "vitest";
import { ContractError } from "../schema/types.js";
import { parseProviderRegistry } from "./validate.js";

const CATALOG = ["anthropic", "openai"];
const OAUTH = {
  authorizeUrl: "https://acme.test/auth",
  tokenUrl: "https://acme.test/token",
  scopes: [],
  tokenKind: "minted_key",
  refresh: false,
};

/** A valid text provider on a fixed https endpoint; each test overrides the field it exercises. */
const entry = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: "acme",
  label: { en: "Acme", es: "Acme" },
  group: "api_key",
  adapter: "openai-compatible",
  baseUrl: { mode: "fixed", value: "https://api.acme.test/v1" },
  auth: [{ method: "api_key" }],
  docsUrl: "https://acme.test/keys",
  capabilities: ["text"],
  discovery: "free_text",
  runtime: ["server"],
  order: 10,
  ...overrides,
});

const registry = (...providers: Record<string, unknown>[]): unknown => ({ version: 1, providers });

function rejects(raw: unknown, fragment: string): void {
  expect(() => parseProviderRegistry(raw, CATALOG)).toThrow(ContractError);
  expect(() => parseProviderRegistry(raw, CATALOG)).toThrow(fragment);
}

describe("providers registry: shape", () => {
  it("accepts a valid registry and applies the enabled and experimental defaults", () => {
    const parsed = parseProviderRegistry(registry(entry()), CATALOG);
    expect(parsed.providers[0]).toMatchObject({ enabled: true, experimental: false });
  });

  it("rejects unknown keys", () => {
    rejects(registry(entry({ surprise: true })), "Unrecognized key");
  });

  it("rejects a provider without a registry-shaped auth list", () => {
    rejects(registry(entry({ auth: [] })), "auth");
  });
});

describe("providers registry: identity", () => {
  it("rejects duplicate ids and duplicate routing orders", () => {
    rejects(registry(entry(), entry()), "duplicate ids: acme");
    rejects(registry(entry(), entry({ id: "other" })), "order values must be unique");
  });

  it("rejects an alias that is also an id", () => {
    rejects(
      registry(entry({ aliases: ["other"] }), entry({ id: "other", order: 20 })),
      "aliases collide with ids: other",
    );
  });

  it("rejects an alias claimed by two providers", () => {
    rejects(
      registry(
        entry({ aliases: ["custom"] }),
        entry({ id: "other", order: 20, aliases: ["custom"] }),
      ),
      "aliases repeated: custom",
    );
  });
});

describe("providers registry: baseUrl", () => {
  it("requires a value for fixed and preset-editable modes", () => {
    rejects(registry(entry({ baseUrl: { mode: "fixed" } })), "baseUrl mode fixed needs a value");
  });

  it("forbids a value for none and required modes", () => {
    rejects(
      registry(entry({ baseUrl: { mode: "none", value: "https://api.acme.test" } })),
      "baseUrl mode none takes no value",
    );
  });

  it("refuses plain http on a server-only provider, even on loopback", () => {
    rejects(
      registry(entry({ baseUrl: { mode: "fixed", value: "http://localhost:1234/v1" } })),
      "does not run on desktop",
    );
  });

  it("accepts loopback http for a provider that runs on desktop", () => {
    const local = entry({
      runtime: ["server", "desktop"],
      baseUrl: { mode: "fixed", value: "http://127.0.0.1:1234/v1" },
    });
    expect(() => parseProviderRegistry(registry(local), CATALOG)).not.toThrow();
  });

  it("refuses plain http on a remote host, even on desktop", () => {
    rejects(
      registry(
        entry({
          runtime: ["desktop"],
          baseUrl: { mode: "fixed", value: "http://example.test/v1" },
        }),
      ),
      "must be https",
    );
  });

  it("rejects a value that is not a URL", () => {
    rejects(registry(entry({ baseUrl: { mode: "fixed", value: "not a url" } })), "is not a URL");
  });
});

describe("providers registry: auth", () => {
  it("requires an oauth block for oauth_pkce, and forbids one elsewhere", () => {
    rejects(
      registry(entry({ auth: [{ method: "oauth_pkce" }] })),
      "oauth_pkce needs an oauth block",
    );
    rejects(
      registry(entry({ auth: [{ method: "api_key", oauth: OAUTH }] })),
      "only oauth_pkce takes an oauth block",
    );
  });

  it("accepts an oauth_pkce provider with its block", () => {
    const signIn = entry({ auth: [{ method: "api_key" }, { method: "oauth_pkce", oauth: OAUTH }] });
    expect(() => parseProviderRegistry(registry(signIn), CATALOG)).not.toThrow();
  });

  it("keeps none on its own and rejects a repeated method", () => {
    rejects(
      registry(entry({ auth: [{ method: "none" }, { method: "api_key" }] })),
      "none cannot be combined",
    );
    rejects(
      registry(entry({ auth: [{ method: "api_key" }, { method: "api_key" }] })),
      "repeats an auth method",
    );
  });

  it("refuses an enabled bearer-token sign-in, which has no exchange yet", () => {
    const bearer = { ...OAUTH, tokenKind: "bearer" };
    rejects(
      registry(entry({ auth: [{ method: "oauth_pkce", oauth: bearer }] })),
      "token kind bearer is not implemented",
    );
    const disabled = entry({ auth: [{ method: "oauth_pkce", oauth: bearer }], enabled: false });
    expect(() => parseProviderRegistry(registry(disabled), CATALOG)).not.toThrow();
  });

  it("refuses an enabled provider that uses an auth method the runtime cannot run", () => {
    rejects(
      registry(entry({ auth: [{ method: "device_code" }] })),
      "unimplemented auth device_code",
    );
    const disabled = entry({ auth: [{ method: "device_code" }], enabled: false });
    expect(() => parseProviderRegistry(registry(disabled), CATALOG)).not.toThrow();
  });
});

describe("providers registry: adapter and capability", () => {
  it("refuses an enabled provider on an adapter the runtime does not have", () => {
    rejects(
      registry(entry({ adapter: "openai-responses" })),
      "adapter openai-responses is not implemented",
    );
  });

  it("allows the same provider while it is disabled", () => {
    const disabled = entry({ adapter: "openai-responses", enabled: false });
    expect(() => parseProviderRegistry(registry(disabled), CATALOG)).not.toThrow();
  });

  it("ties the text capability to an adapter", () => {
    rejects(registry(entry({ adapter: undefined })), "has text capability but no adapter");
    rejects(
      registry(
        entry({
          group: "voice",
          capabilities: ["stt"],
          adapter: "openai",
          baseUrl: { mode: "none" },
        }),
      ),
      "has an adapter but no text capability",
    );
  });

  it("requires a baseUrl mode on an openai-compatible endpoint", () => {
    rejects(
      registry(entry({ baseUrl: { mode: "none" } })),
      "openai-compatible needs a baseUrl mode",
    );
  });
});

describe("providers registry: discovery", () => {
  it("ties catalog discovery to a models.yaml provider that exists", () => {
    rejects(
      registry(entry({ discovery: "catalog", catalogProvider: "nope" })),
      "catalogProvider nope is not in models.yaml",
    );
    rejects(registry(entry({ discovery: "catalog" })), "catalog discovery needs catalogProvider");
    rejects(
      registry(entry({ catalogProvider: "openai" })),
      "free_text discovery takes no catalogProvider",
    );
  });
});

describe("providers registry: groups", () => {
  it("makes subscriptions sign in and local providers run on desktop only", () => {
    rejects(
      registry(
        entry({
          group: "subscription",
          adapter: "openai-responses",
          enabled: false,
          baseUrl: { mode: "none" },
        }),
      ),
      "subscription providers sign in with oauth_pkce",
    );
    rejects(
      registry(
        entry({
          group: "local",
          auth: [{ method: "none" }],
          runtime: ["server", "desktop"],
          baseUrl: { mode: "preset-editable", value: "http://localhost:11434/v1" },
        }),
      ),
      "local providers run on desktop only",
    );
  });

  it("limits plan to subscription providers", () => {
    rejects(registry(entry({ plan: "Pro" })), "plan is for subscription providers");
  });
});
