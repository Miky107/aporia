import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { loadConfig } from "./config.js";

const MEMORY = { APORIA_PERSISTENCE: "memory" };
const PRODUCTION = {
  ...MEMORY,
  NODE_ENV: "production",
  APORIA_AUTH_SECRET: "p".repeat(40),
  APORIA_SMTP_HOST: "smtp.example",
  APORIA_RATE_LIMIT_KEY_SECRET: "r".repeat(40),
};

describe("loadConfig", () => {
  it("applies defaults for an in-memory environment", () => {
    const config = loadConfig(MEMORY);
    expect(config).toMatchObject({
      PORT: 8787,
      METRICS_HOST: "127.0.0.1",
      METRICS_PORT: 9464,
      OTEL_ENABLED: false,
      LOG_LEVEL: "info",
      APORIA_PROFILE: "default",
      APORIA_GUARDRAILS_MODE: "enforce",
      APORIA_STREAM_HEARTBEAT_MS: 15_000,
      APORIA_SMTP_PORT: 1025,
      webOrigin: "http://localhost:5173",
      apiBase: "http://localhost:8787",
      allowedOrigins: ["http://localhost:5173"],
      smtp: undefined,
      oauth: { google: undefined, github: undefined },
    });
  });

  it("generates a random auth secret outside production", () => {
    const first = loadConfig(MEMORY).authSecret;
    expect(first.length).toBeGreaterThanOrEqual(32);
    expect(loadConfig(MEMORY).authSecret).not.toBe(first);
  });

  it("derives the rate-limit key secret from the auth secret outside production", () => {
    const authSecret = "a".repeat(40);
    const config = loadConfig({ ...MEMORY, APORIA_AUTH_SECRET: authSecret });
    const derived = createHmac("sha256", authSecret)
      .update("aporia.rate-limit-key.v1")
      .digest("hex");
    expect(config.rateLimitKeySecret).toBe(derived);
    expect(config.rateLimitKeySecret).not.toBe(authSecret);
    const other = loadConfig({ ...MEMORY, APORIA_AUTH_SECRET: "b".repeat(40) });
    expect(other.rateLimitKeySecret).not.toBe(config.rateLimitKeySecret);
  });

  it("uses an explicit APORIA_RATE_LIMIT_KEY_SECRET and rejects one shorter than 32 characters", () => {
    expect(
      loadConfig({ ...MEMORY, APORIA_RATE_LIMIT_KEY_SECRET: "k".repeat(32) }).rateLimitKeySecret,
    ).toBe("k".repeat(32));
    expect(() => loadConfig({ ...MEMORY, APORIA_RATE_LIMIT_KEY_SECRET: "short" })).toThrow(
      /APORIA_RATE_LIMIT_KEY_SECRET/u,
    );
  });

  it("requires APORIA_RATE_LIMIT_KEY_SECRET in production", () => {
    expect(() => loadConfig({ ...PRODUCTION, APORIA_RATE_LIMIT_KEY_SECRET: undefined })).toThrow(
      /APORIA_RATE_LIMIT_KEY_SECRET/u,
    );
    expect(loadConfig(PRODUCTION).rateLimitKeySecret).toBe("r".repeat(40));
  });
});

describe("loadConfig proxies", () => {
  it("trusts no proxy by default and validates APORIA_TRUSTED_PROXIES entries", () => {
    expect(loadConfig(MEMORY).trustedProxies).toEqual([]);
    expect(
      loadConfig({ ...MEMORY, APORIA_TRUSTED_PROXIES: " 10.0.0.0/8, ::1 ,," }).trustedProxies,
    ).toEqual(["10.0.0.0/8", "::1"]);
    expect(() => loadConfig({ ...MEMORY, APORIA_TRUSTED_PROXIES: "not-an-address" })).toThrow(
      /APORIA_TRUSTED_PROXIES/u,
    );
    expect(() => loadConfig({ ...MEMORY, APORIA_TRUSTED_PROXIES: "10.0.0.0/33" })).toThrow(
      /APORIA_TRUSTED_PROXIES/u,
    );
  });

  it("reads each setting from the environment", () => {
    const config = loadConfig({
      ...MEMORY,
      PORT: "8080",
      OTEL_ENABLED: "true",
      LOG_LEVEL: "debug",
      APORIA_PROFILE: "local",
      APORIA_GUARDRAILS_MODE: "shadow",
      APORIA_OPENAI_COMPATIBLE_BASE_URL: "http://localhost:1234/v1",
      APORIA_AUTH_SECRET: "x".repeat(40),
    });
    expect(config).toMatchObject({
      PORT: 8080,
      OTEL_ENABLED: true,
      LOG_LEVEL: "debug",
      APORIA_PROFILE: "local",
      authSecret: "x".repeat(40),
    });
  });

  it("normalizes origins and adds extra allowed origins", () => {
    const config = loadConfig({
      ...MEMORY,
      APORIA_WEB_ORIGIN: "https://app.example/some/path",
      APORIA_API_PUBLIC_URL: "https://api.example/",
      APORIA_ALLOWED_ORIGINS: "https://admin.example, https://app.example",
    });
    expect(config.webOrigin).toBe("https://app.example");
    expect(config.apiBase).toBe("https://api.example");
    expect(config.allowedOrigins).toEqual(["https://app.example", "https://admin.example"]);
  });
});

describe("loadConfig requirements and exporters", () => {
  it("reads the Langfuse exporter settings and treats blank ones as unset", () => {
    const config = loadConfig({
      ...MEMORY,
      LANGFUSE_BASE_URL: "https://cloud.langfuse.com",
      LANGFUSE_PUBLIC_KEY: "pk-lf-1",
      LANGFUSE_SECRET_KEY: "",
    });
    expect(config).toMatchObject({
      LANGFUSE_BASE_URL: "https://cloud.langfuse.com",
      LANGFUSE_PUBLIC_KEY: "pk-lf-1",
    });
    expect(config.LANGFUSE_SECRET_KEY).toBeUndefined();
  });

  it("rejects a Langfuse base URL that is not absolute", () => {
    expect(() => loadConfig({ ...MEMORY, LANGFUSE_BASE_URL: "cloud.langfuse.com" })).toThrow();
  });

  it("treats blank values as unset", () => {
    expect(loadConfig({ ...MEMORY, APORIA_SMTP_HOST: "", PORT: " " })).toMatchObject({
      PORT: 8787,
      smtp: undefined,
    });
  });

  it("requires DATABASE_URL for the db backend", () => {
    expect(() => loadConfig({})).toThrow(/DATABASE_URL/u);
    expect(loadConfig({ DATABASE_URL: "postgres://x" }).APORIA_PERSISTENCE).toBe("db");
  });

  it("requires the auth secret and SMTP in production", () => {
    expect(() => loadConfig({ ...PRODUCTION, APORIA_AUTH_SECRET: undefined })).toThrow(
      /APORIA_AUTH_SECRET/u,
    );
    expect(() => loadConfig({ ...PRODUCTION, APORIA_SMTP_HOST: undefined })).toThrow(
      /APORIA_SMTP_HOST/u,
    );
    expect(loadConfig(PRODUCTION)).toMatchObject({
      authSecret: "p".repeat(40),
      smtp: { host: "smtp.example", port: 1025 },
    });
  });

  it("enables an OAuth provider only with both credentials", () => {
    expect(() => loadConfig({ ...MEMORY, APORIA_GITHUB_CLIENT_ID: "id" })).toThrow(/GitHub OAuth/u);
    const config = loadConfig({
      ...MEMORY,
      APORIA_GOOGLE_CLIENT_ID: "gid",
      APORIA_GOOGLE_CLIENT_SECRET: "gsecret",
    });
    expect(config.oauth.google).toEqual({ clientId: "gid", clientSecret: "gsecret" });
    expect(config.oauth.github).toBeUndefined();
  });
});

describe("loadConfig erasure grace period", () => {
  it("defaults to 30 days and accepts a whole number of days from 1 to 365", () => {
    expect(loadConfig(MEMORY).ERASURE_GRACE_DAYS).toBe(30);
    expect(loadConfig({ ...MEMORY, ERASURE_GRACE_DAYS: "1" }).ERASURE_GRACE_DAYS).toBe(1);
    expect(loadConfig({ ...MEMORY, ERASURE_GRACE_DAYS: "365" }).ERASURE_GRACE_DAYS).toBe(365);
  });

  it.each([
    { ERASURE_GRACE_DAYS: "0" },
    { ERASURE_GRACE_DAYS: "366" },
    { ERASURE_GRACE_DAYS: "2.5" },
  ])("rejects %o", (env) => {
    expect(() => loadConfig({ ...MEMORY, ...env })).toThrow();
  });
});

describe("loadConfig invalid values", () => {
  it.each([
    { PORT: "70000" },
    { PORT: "abc" },
    { LOG_LEVEL: "trace" },
    { APORIA_PROFILE: "x" },
    { APORIA_AUTH_SECRET: "short" },
    { APORIA_WEB_ORIGIN: "not a url" },
  ])("rejects %o", (env) => {
    expect(() => loadConfig({ ...MEMORY, ...env })).toThrow();
  });
});

describe("loadConfig provider OAuth callback", () => {
  const ALLOWED = { ...MEMORY, APORIA_ALLOWED_ORIGINS: "https://app.aporia.example" };
  const URL_ON_ALLOWED = "https://app.aporia.example/settings";

  it("defaults to the web settings page", () => {
    expect(loadConfig(MEMORY).providerOAuthCallbackUrl).toBe("http://localhost:5173/settings");
  });

  it("accepts a callback on an allowed origin and refuses one elsewhere", () => {
    expect(
      loadConfig({ ...ALLOWED, APORIA_PROVIDER_OAUTH_CALLBACK_URL: URL_ON_ALLOWED })
        .providerOAuthCallbackUrl,
    ).toBe(URL_ON_ALLOWED);
    expect(() =>
      loadConfig({
        ...MEMORY,
        APORIA_PROVIDER_OAUTH_CALLBACK_URL: "https://evil.example/settings",
      }),
    ).toThrow("APORIA_PROVIDER_OAUTH_CALLBACK_URL");
  });

  it("reads the legacy OpenRouter variable when the generic one is unset", () => {
    expect(
      loadConfig({ ...ALLOWED, APORIA_OPENROUTER_CALLBACK_URL: URL_ON_ALLOWED })
        .providerOAuthCallbackUrl,
    ).toBe(URL_ON_ALLOWED);
  });

  it("prefers the generic variable to the legacy one", () => {
    const generic = "https://app.aporia.example/callback";
    expect(
      loadConfig({
        ...ALLOWED,
        APORIA_PROVIDER_OAUTH_CALLBACK_URL: generic,
        APORIA_OPENROUTER_CALLBACK_URL: URL_ON_ALLOWED,
      }).providerOAuthCallbackUrl,
    ).toBe(generic);
  });
});

// The desktop profile (ADR-046): PGlite under a data dir, and the per-launch loopback token.
const TOKEN = "t".repeat(32);
const DESKTOP_ENV = {
  APORIA_PERSISTENCE: "pglite",
  APORIA_DATA_DIR: "/var/aporia",
  APORIA_LOOPBACK_TOKEN: TOKEN,
};

describe("loadConfig desktop flag", () => {
  it("is off by default and reads APORIA_DESKTOP", () => {
    expect(loadConfig(MEMORY).APORIA_DESKTOP).toBe(false);
    expect(loadConfig({ ...DESKTOP_ENV, APORIA_DESKTOP: "true" }).APORIA_DESKTOP).toBe(true);
  });
});

describe("loadConfig runtime profile", () => {
  it("defaults to hosted, on the PORT port and all interfaces", () => {
    const config = loadConfig(MEMORY);
    expect(config).toMatchObject({ runtime: "hosted", port: 8787, listenHost: undefined });
  });

  it("prefers APORIA_PORT over PORT and falls back to PORT", () => {
    expect(loadConfig({ ...MEMORY, PORT: "9000", APORIA_PORT: "9100" }).port).toBe(9100);
    expect(loadConfig({ ...MEMORY, PORT: "9000" }).port).toBe(9000);
  });

  it("rejects a port outside 1-65535", () => {
    expect(() => loadConfig({ ...MEMORY, APORIA_PORT: "70000" })).toThrow();
  });

  it("lets hosted bind APORIA_HOST", () => {
    expect(loadConfig({ ...MEMORY, APORIA_HOST: "0.0.0.0" }).listenHost).toBe("0.0.0.0");
  });
});

describe("loadConfig desktop runtime", () => {
  it("selects the desktop runtime from APORIA_RUNTIME or APORIA_DESKTOP and binds 127.0.0.1", () => {
    expect(loadConfig({ ...DESKTOP_ENV, APORIA_RUNTIME: "desktop" })).toMatchObject({
      runtime: "desktop",
      listenHost: "127.0.0.1",
    });
    expect(loadConfig({ ...DESKTOP_ENV, APORIA_DESKTOP: "true" }).runtime).toBe("desktop");
  });

  it("accepts APORIA_HOST=127.0.0.1 on desktop and uses APORIA_PORT there too", () => {
    const config = loadConfig({
      ...DESKTOP_ENV,
      APORIA_RUNTIME: "desktop",
      APORIA_HOST: "127.0.0.1",
      APORIA_PORT: "45123",
    });
    expect(config).toMatchObject({ listenHost: "127.0.0.1", port: 45123 });
  });

  it("refuses the desktop runtime without the loopback token", () => {
    const env = { ...DESKTOP_ENV, APORIA_RUNTIME: "desktop", APORIA_LOOPBACK_TOKEN: undefined };
    expect(() => loadConfig(env)).toThrow("APORIA_LOOPBACK_TOKEN is required");
  });

  it("refuses a loopback token shorter than 32 characters", () => {
    const env = { ...DESKTOP_ENV, APORIA_RUNTIME: "desktop", APORIA_LOOPBACK_TOKEN: "short" };
    expect(() => loadConfig(env)).toThrow(/APORIA_LOOPBACK_TOKEN/u);
  });

  it("refuses a non-loopback APORIA_HOST on desktop", () => {
    const env = { ...DESKTOP_ENV, APORIA_RUNTIME: "desktop", APORIA_HOST: "0.0.0.0" };
    expect(() => loadConfig(env)).toThrow("APORIA_HOST must be 127.0.0.1");
  });

  it("refuses desktop on memory or db persistence, so no learner data is kept outside PGlite", () => {
    const desktop = { ...DESKTOP_ENV, APORIA_RUNTIME: "desktop" };
    expect(() => loadConfig({ ...desktop, APORIA_PERSISTENCE: "memory" })).toThrow(
      "APORIA_PERSISTENCE must be pglite",
    );
    expect(() =>
      loadConfig({
        ...desktop,
        APORIA_PERSISTENCE: "db",
        DATABASE_URL: "postgres://localhost/aporia",
      }),
    ).toThrow("APORIA_PERSISTENCE must be pglite");
  });

  it("requires APORIA_DATA_DIR for pglite, on desktop and hosted alike", () => {
    expect(() => loadConfig({ ...DESKTOP_ENV, APORIA_DATA_DIR: undefined })).toThrow(
      "APORIA_DATA_DIR is required when APORIA_PERSISTENCE=pglite",
    );
  });

  it("refuses APORIA_DESKTOP=true together with APORIA_RUNTIME=hosted", () => {
    const env = { ...DESKTOP_ENV, APORIA_DESKTOP: "true", APORIA_RUNTIME: "hosted" };
    expect(() => loadConfig(env)).toThrow("conflicts with APORIA_RUNTIME=hosted");
  });

  it("keeps hosted when APORIA_RUNTIME says so, even with a loopback token set", () => {
    expect(loadConfig({ ...DESKTOP_ENV, APORIA_RUNTIME: "hosted" }).runtime).toBe("hosted");
  });
});
