import { createHmac, randomBytes } from "node:crypto";
import { z } from "zod";
import { parseTrustedProxies } from "./infrastructure/net/proxy-trust.js";

const LOG_LEVELS = ["debug", "info", "warn", "error"] as const;

const optionalText = z.string().trim().min(1).optional();

const configSchema = z.object({
  NODE_ENV: z.string().default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(8787),
  METRICS_HOST: z.string().trim().min(1).default("127.0.0.1"),
  METRICS_PORT: z.coerce.number().int().min(1).max(65535).default(9464),
  OTEL_ENABLED: z.stringbool().default(false),
  OTEL_EXPORTER_OTLP_ENDPOINT: optionalText,
  /** The Langfuse exporter is selected only when all three values are set. */
  LANGFUSE_BASE_URL: z.url().optional(),
  LANGFUSE_PUBLIC_KEY: optionalText,
  LANGFUSE_SECRET_KEY: optionalText,
  LOG_LEVEL: z.enum(LOG_LEVELS).default("info"),

  APORIA_PROFILE: z.enum(["local", "default", "cloud"]).default("default"),
  /** Where this process runs. Unset follows APORIA_DESKTOP: desktop when it is true, hosted otherwise. */
  APORIA_RUNTIME: z.enum(["desktop", "hosted"]).optional(),
  /** The learner's own machine (desktop shell): desktop providers run, and loopback endpoints are allowed for them. */
  APORIA_DESKTOP: z.stringbool().default(false),
  /** Listen port. Falls back to PORT. */
  APORIA_PORT: z.coerce.number().int().min(1).max(65535).optional(),
  /** Listen address. The desktop runtime always binds 127.0.0.1; unset binds all interfaces. */
  APORIA_HOST: optionalText,
  /** Local state directory: the PGlite database lives in its db/ subdirectory. Required for pglite persistence. */
  APORIA_DATA_DIR: optionalText,
  /** Per-launch bearer token from the desktop shell. Required by the desktop runtime; never persisted. */
  APORIA_LOOPBACK_TOKEN: z.string().min(32).optional(),
  /** Debug desktop builds only: the dev server origin the webview loads from, admitted by the loopback CORS. */
  APORIA_DESKTOP_DEV_ORIGIN: z.url().optional(),
  APORIA_PERSISTENCE: z.enum(["memory", "db", "pglite"]).default("db"),
  APORIA_GUARDRAILS_MODE: z.enum(["off", "shadow", "enforce"]).default("enforce"),
  APORIA_OPENAI_COMPATIBLE_BASE_URL: z.url().optional(),
  /** Where a provider sends the learner back after sign-in ("Connect with OpenRouter"). Its origin must be an allowed origin. */
  APORIA_PROVIDER_OAUTH_CALLBACK_URL: z.url().optional(),
  /** Legacy name of APORIA_PROVIDER_OAUTH_CALLBACK_URL; read only when the new one is unset. */
  APORIA_OPENROUTER_CALLBACK_URL: z.url().optional(),
  /** Embedding model served at the same base URL. Its output must have EMBEDDING_DIMENSIONS entries (ADR-042). */
  APORIA_EMBEDDING_MODEL: z.string().min(1).max(200).default("bge-m3"),
  /** Development only: use the deterministic fake embedder when no backend is configured, even with db persistence. Ignored in production. */
  APORIA_DEV_FAKE_EMBEDDING: z.stringbool().default(false),
  DATABASE_URL: optionalText,
  /** BYOK vault keys: `keyId:base64key` entries, or a file with the same entries. See docs/engineering/credential-vault.md. */
  APORIA_VAULT_KEYS: optionalText,
  APORIA_VAULT_KEY_FILE: optionalText,
  APORIA_VAULT_ACTIVE_KEY_ID: optionalText,
  /**
   * Development only. Db persistence refuses to start without a vault key, because the key seals learner content. Setting
   * this to true lets it start without one and store that content in plaintext, logging a security error. Ignored in production.
   */
  APORIA_DEV_PLAINTEXT_FIELDS: z.stringbool().default(false),

  /** Public origin of the web app: CSRF allowlist and post-login redirects. */
  APORIA_WEB_ORIGIN: z.url().default("http://localhost:5173"),
  /** Public base URL of this API: OAuth redirect URIs are built from it. */
  APORIA_API_PUBLIC_URL: z.url().default("http://localhost:8787"),
  /** Extra comma-separated origins allowed to make cookie-authenticated writes. */
  APORIA_ALLOWED_ORIGINS: optionalText,
  /** Keys the fingerprints and sealed OAuth transactions (at least 32 characters). Required in production. */
  APORIA_AUTH_SECRET: z.string().min(32).optional(),
  /** HMAC key for rate-limit bucket keys (ADR-041 decision a), so the store never holds account ids or addresses. At least 32 characters. Required in production. */
  APORIA_RATE_LIMIT_KEY_SECRET: z.string().min(32).optional(),
  /** Comma-separated IP addresses or CIDR ranges of reverse proxies whose X-Forwarded-For is honoured (ADR-041 decision b). Unset trusts none. */
  APORIA_TRUSTED_PROXIES: optionalText,

  APORIA_SMTP_HOST: optionalText,
  APORIA_SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(1025),
  APORIA_SMTP_SECURE: z.stringbool().default(false),
  APORIA_SMTP_USER: optionalText,
  APORIA_SMTP_PASSWORD: optionalText,
  APORIA_SMTP_FROM: z.string().trim().min(1).default("Aporia <no-reply@aporia.local>"),

  APORIA_GOOGLE_CLIENT_ID: optionalText,
  APORIA_GOOGLE_CLIENT_SECRET: optionalText,
  APORIA_GITHUB_CLIENT_ID: optionalText,
  APORIA_GITHUB_CLIENT_SECRET: optionalText,

  APORIA_STREAM_HEARTBEAT_MS: z.coerce.number().int().min(100).default(15_000),

  /** Speech engines (SPEC-16). Unset engines answer "speech-unavailable" per request; the API still starts. */
  APORIA_STT_BASE_URL: z.url().optional(),
  APORIA_STT_MODEL: z.string().trim().min(1).default("whisper-1"),
  /** Comma-separated lang=url pairs, one Piper HTTP server per language, for example en=http://piper-en:5000,es=http://piper-es:5000. */
  APORIA_TTS_ENDPOINTS: optionalText,
  APORIA_SPEECH_TIMEOUT_MS: z.coerce.number().int().min(500).default(8_000),

  /** Export bundles (aporia-export/v1). Local disk holds them under APORIA_EXPORT_DIR; memory persistence keeps them in process. */
  APORIA_EXPORT_DIR: z.string().trim().min(1).default(".local/exports"),
  APORIA_EXPORT_TTL_DAYS: z.coerce.number().int().min(1).max(30).default(7),

  /** Days between an erasure request and the purge. Sessions are revoked at request time; cancel is allowed until then. */
  ERASURE_GRACE_DAYS: z.coerce.number().int().min(1).max(365).default(30),
});

type Parsed = z.output<typeof configSchema>;

export interface SmtpSettings {
  readonly host: string;
  readonly port: number;
  readonly secure: boolean;
  readonly user: string | undefined;
  readonly password: string | undefined;
  readonly from: string;
}

export interface OAuthClientSettings {
  readonly clientId: string;
  readonly clientSecret: string;
}

export type Runtime = "desktop" | "hosted";

export type AppConfig = Parsed & {
  /** Resolved runtime. In the desktop runtime APORIA_DESKTOP is also true. */
  readonly runtime: Runtime;
  /** APORIA_PORT, falling back to PORT. */
  readonly port: number;
  /** Address to bind: 127.0.0.1 for the desktop runtime, APORIA_HOST otherwise. Undefined binds all interfaces. */
  readonly listenHost: string | undefined;
  /** Resolved: explicit APORIA_AUTH_SECRET, or a random per-process key outside production. */
  readonly authSecret: string;
  /** Resolved: explicit APORIA_RATE_LIMIT_KEY_SECRET, or a key derived from the auth secret outside production. */
  readonly rateLimitKeySecret: string;
  /** Validated APORIA_TRUSTED_PROXIES entries. Empty means the socket address is the client address. */
  readonly trustedProxies: readonly string[];
  /** Parsed APORIA_TTS_ENDPOINTS: language tag to Piper server URL. */
  readonly ttsEndpoints: Readonly<Record<string, string>>;
  /** Normalized web origin (no path, no trailing slash). */
  readonly webOrigin: string;
  /** API base URL without trailing slashes. */
  readonly apiBase: string;
  /** Exact origins accepted by the CSRF guard: the web origin plus APORIA_ALLOWED_ORIGINS. */
  readonly allowedOrigins: readonly string[];
  /** Provider sign-in callback: APORIA_PROVIDER_OAUTH_CALLBACK_URL, or the web settings page. Always on an allowed origin. */
  readonly providerOAuthCallbackUrl: string;
  /** SMTP settings; undefined outside production when APORIA_SMTP_HOST is unset. */
  readonly smtp: SmtpSettings | undefined;
  /** A provider is enabled only when both its client id and secret are set. */
  readonly oauth: {
    readonly google: OAuthClientSettings | undefined;
    readonly github: OAuthClientSettings | undefined;
  };
};

export type EnvSource = Readonly<Record<string, string | undefined>>;

/** Treats empty strings as unset so `FOO=` in an env file behaves like a missing variable. */
function withoutBlanks(env: EnvSource): Record<string, string> {
  return Object.fromEntries(
    Object.entries(env).filter(
      (entry): entry is [string, string] => (entry[1] ?? "").trim() !== "",
    ),
  );
}

/** The desktop runtime has no sessions or cookies, so a per-launch secret is enough there. */
function resolveAuthSecret(parsed: Parsed, runtime: Runtime): string {
  if (parsed.APORIA_AUTH_SECRET !== undefined) return parsed.APORIA_AUTH_SECRET;
  if (parsed.NODE_ENV === "production" && runtime !== "desktop")
    throw new Error("APORIA_AUTH_SECRET is required in production");
  return randomBytes(32).toString("base64url");
}

/**
 * Outside production the rate-limit key is derived from the auth secret with its own label, so it never equals the
 * fingerprint or sealing keys. Without an auth secret the derivation changes per process and the buckets reset on restart.
 */
function resolveRateLimitKeySecret(parsed: Parsed, authSecret: string, runtime: Runtime): string {
  if (parsed.APORIA_RATE_LIMIT_KEY_SECRET !== undefined) return parsed.APORIA_RATE_LIMIT_KEY_SECRET;
  if (parsed.NODE_ENV === "production" && runtime !== "desktop")
    throw new Error("APORIA_RATE_LIMIT_KEY_SECRET is required in production");
  return createHmac("sha256", authSecret).update("aporia.rate-limit-key.v1").digest("hex");
}

function requireDatabase(parsed: Parsed): void {
  if (parsed.APORIA_PERSISTENCE === "db" && parsed.DATABASE_URL === undefined) {
    throw new Error("DATABASE_URL is required when APORIA_PERSISTENCE=db");
  }
  if (parsed.APORIA_PERSISTENCE === "pglite" && parsed.APORIA_DATA_DIR === undefined) {
    throw new Error("APORIA_DATA_DIR is required when APORIA_PERSISTENCE=pglite");
  }
}

function resolveRuntime(parsed: Parsed): Runtime {
  if (parsed.APORIA_RUNTIME === undefined) return parsed.APORIA_DESKTOP ? "desktop" : "hosted";
  if (parsed.APORIA_DESKTOP && parsed.APORIA_RUNTIME !== "desktop") {
    throw new Error("APORIA_DESKTOP=true conflicts with APORIA_RUNTIME=hosted");
  }
  return parsed.APORIA_RUNTIME;
}

/** The desktop runtime serves one local learner on loopback, so it needs the per-launch token and refuses other addresses. */
function requireDesktop(parsed: Parsed, runtime: Runtime): void {
  if (runtime !== "desktop") return;
  if (parsed.APORIA_LOOPBACK_TOKEN === undefined) {
    throw new Error("APORIA_LOOPBACK_TOKEN is required when APORIA_RUNTIME=desktop");
  }
  if (parsed.APORIA_HOST !== undefined && parsed.APORIA_HOST !== "127.0.0.1") {
    throw new Error("APORIA_HOST must be 127.0.0.1 when APORIA_RUNTIME=desktop");
  }
  if (parsed.APORIA_PERSISTENCE !== "pglite") {
    throw new Error("APORIA_PERSISTENCE must be pglite when APORIA_RUNTIME=desktop");
  }
  const devOrigin = parsed.APORIA_DESKTOP_DEV_ORIGIN;
  if (
    devOrigin !== undefined &&
    !/^http:\/\/(?:localhost|127\.0\.0\.1):\d{1,5}$/u.test(devOrigin)
  ) {
    throw new Error("APORIA_DESKTOP_DEV_ORIGIN must be an http loopback origin");
  }
}

function listenHostOf(parsed: Parsed, runtime: Runtime): string | undefined {
  return runtime === "desktop" ? "127.0.0.1" : parsed.APORIA_HOST;
}

function resolveSmtp(parsed: Parsed, runtime: Runtime): SmtpSettings | undefined {
  if (parsed.APORIA_SMTP_HOST === undefined) {
    if (parsed.NODE_ENV === "production" && runtime !== "desktop")
      throw new Error("APORIA_SMTP_HOST is required in production");
    return undefined;
  }
  return {
    host: parsed.APORIA_SMTP_HOST,
    port: parsed.APORIA_SMTP_PORT,
    secure: parsed.APORIA_SMTP_SECURE,
    user: parsed.APORIA_SMTP_USER,
    password: parsed.APORIA_SMTP_PASSWORD,
    from: parsed.APORIA_SMTP_FROM,
  };
}

function oauthClient(
  id: string | undefined,
  secret: string | undefined,
  name: string,
): OAuthClientSettings | undefined {
  if (id === undefined && secret === undefined) return undefined;
  if (id === undefined || secret === undefined)
    throw new Error(`${name} needs both the client id and the client secret`);
  return { clientId: id, clientSecret: secret };
}

/** Origin of a URL setting: scheme, host and port only. */
function originOf(value: string, name: string): string {
  try {
    return new URL(value).origin;
  } catch {
    throw new Error(`${name} must be an absolute URL`);
  }
}

function allowedOriginsOf(webOrigin: string, raw: string | undefined): readonly string[] {
  const extra = (raw ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry !== "")
    .map((entry) => originOf(entry, "APORIA_ALLOWED_ORIGINS"));
  return [...new Set([webOrigin, ...extra])];
}

/** The OAuth callback must land on the web app, so a forged start cannot send the code elsewhere. */
function providerOAuthCallbackOf(
  raw: string | undefined,
  webOrigin: string,
  allowed: readonly string[],
): string {
  const url = raw ?? `${webOrigin}/settings`;
  if (!allowed.includes(originOf(url, "APORIA_PROVIDER_OAUTH_CALLBACK_URL"))) {
    throw new Error(
      "APORIA_PROVIDER_OAUTH_CALLBACK_URL (or APORIA_OPENROUTER_CALLBACK_URL) must be on the web origin or an allowed origin",
    );
  }
  return url;
}

/** "en=http://piper-en:5000,es=http://piper-es:5000". A malformed entry fails fast at startup. */
function parseTtsEndpoints(raw: string | undefined): Readonly<Record<string, string>> {
  if (raw === undefined) return {};
  const endpoints: Record<string, string> = {};
  for (const entry of raw.split(",")) {
    const trimmed = entry.trim();
    if (trimmed === "") continue;
    const separator = trimmed.indexOf("=");
    const lang = separator > 0 ? trimmed.slice(0, separator).trim().toLowerCase() : "";
    const url = separator > 0 ? trimmed.slice(separator + 1).trim() : "";
    if (lang === "" || !z.url().safeParse(url).success) {
      throw new Error(`APORIA_TTS_ENDPOINTS entry "${trimmed}" must be lang=http(s)://host[:port]`);
    }
    endpoints[lang] = url;
  }
  return endpoints;
}

/** Reads runtime settings from the environment. Invalid values fail fast at startup. */
export function loadConfig(env: EnvSource): AppConfig {
  const parsed = configSchema.parse(withoutBlanks(env));
  requireDatabase(parsed);
  const runtime = resolveRuntime(parsed);
  requireDesktop(parsed, runtime);
  const webOrigin = originOf(parsed.APORIA_WEB_ORIGIN, "APORIA_WEB_ORIGIN");
  const authSecret = resolveAuthSecret(parsed, runtime);
  const allowedOrigins = allowedOriginsOf(webOrigin, parsed.APORIA_ALLOWED_ORIGINS);
  return {
    ...parsed,
    APORIA_DESKTOP: runtime === "desktop",
    runtime,
    port: parsed.APORIA_PORT ?? parsed.PORT,
    listenHost: listenHostOf(parsed, runtime),
    authSecret,
    rateLimitKeySecret: resolveRateLimitKeySecret(parsed, authSecret, runtime),
    trustedProxies: parseTrustedProxies(parsed.APORIA_TRUSTED_PROXIES),
    ttsEndpoints: parseTtsEndpoints(parsed.APORIA_TTS_ENDPOINTS),
    webOrigin,
    apiBase: parsed.APORIA_API_PUBLIC_URL.replace(/\/+$/u, ""),
    allowedOrigins,
    providerOAuthCallbackUrl: providerOAuthCallbackOf(
      parsed.APORIA_PROVIDER_OAUTH_CALLBACK_URL ?? parsed.APORIA_OPENROUTER_CALLBACK_URL,
      webOrigin,
      allowedOrigins,
    ),
    smtp: resolveSmtp(parsed, runtime),
    oauth: {
      google: oauthClient(
        parsed.APORIA_GOOGLE_CLIENT_ID,
        parsed.APORIA_GOOGLE_CLIENT_SECRET,
        "Google OAuth",
      ),
      github: oauthClient(
        parsed.APORIA_GITHUB_CLIENT_ID,
        parsed.APORIA_GITHUB_CLIENT_SECRET,
        "GitHub OAuth",
      ),
    },
  };
}
