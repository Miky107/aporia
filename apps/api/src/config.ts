import { z } from "zod";

const LOG_LEVELS = ["debug", "info", "warn", "error"] as const;

/** Development-only HS256 secret. `loadConfig` refuses to fall back to it when NODE_ENV is production. */
export const DEV_JWT_SECRET = "aporia-dev-secret-change-me-0123456789";

const optionalText = z.string().trim().min(1).optional();

const configSchema = z.object({
  NODE_ENV: z.string().default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  OTEL_ENABLED: z.stringbool().default(false),
  LOG_LEVEL: z.enum(LOG_LEVELS).default("info"),

  APORIA_PROFILE: z.enum(["local", "default", "cloud"]).default("default"),
  APORIA_PERSISTENCE: z.enum(["memory", "db"]).default("db"),
  APORIA_GUARDRAILS_MODE: z.enum(["off", "shadow", "enforce"]).default("enforce"),
  APORIA_OPENAI_COMPATIBLE_BASE_URL: z.url().optional(),
  DATABASE_URL: optionalText,

  APORIA_JWKS_URL: z.url().optional(),
  APORIA_JWT_SECRET: z.string().min(32).optional(),
  APORIA_JWT_AUDIENCE: z.string().min(1).default("aporia-api"),
  APORIA_JWT_ISSUER: z.string().min(1).default("aporia"),
  APORIA_JWT_TENANT_CLAIM: z.string().min(1).default("tenant"),

  APORIA_STREAM_HEARTBEAT_MS: z.coerce.number().int().min(100).default(15_000),
});

type Parsed = z.output<typeof configSchema>;

export type AppConfig = Parsed & {
  /** Resolved: the dev secret fills in only outside production and only when no JWKS is configured. */
  readonly jwtSecret: string | undefined;
};

export type EnvSource = Readonly<Record<string, string | undefined>>;

/** Treats empty strings as unset so `FOO=` in an env file behaves like a missing variable. */
function withoutBlanks(env: EnvSource): Record<string, string> {
  return Object.fromEntries(Object.entries(env).filter((entry): entry is [string, string] => (entry[1] ?? "").trim() !== ""));
}

function resolveSecret(parsed: Parsed): string | undefined {
  if (parsed.APORIA_JWKS_URL !== undefined) return parsed.APORIA_JWT_SECRET;
  if (parsed.APORIA_JWT_SECRET !== undefined) return parsed.APORIA_JWT_SECRET;
  if (parsed.NODE_ENV === "production") throw new Error("APORIA_JWT_SECRET or APORIA_JWKS_URL is required in production");
  return DEV_JWT_SECRET;
}

function requireDatabase(parsed: Parsed): void {
  if (parsed.APORIA_PERSISTENCE === "db" && parsed.DATABASE_URL === undefined) {
    throw new Error("DATABASE_URL is required when APORIA_PERSISTENCE=db");
  }
}

/** Reads runtime settings from the environment. Invalid values fail fast at startup. */
export function loadConfig(env: EnvSource): AppConfig {
  const parsed = configSchema.parse(withoutBlanks(env));
  requireDatabase(parsed);
  return { ...parsed, jwtSecret: resolveSecret(parsed) };
}
