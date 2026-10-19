import { z } from "zod";

const LOG_LEVELS = ["debug", "info", "warn", "error"] as const;

const configSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  OTEL_ENABLED: z.stringbool().default(false),
  LOG_LEVEL: z.enum(LOG_LEVELS).default("info"),
});

export type AppConfig = z.output<typeof configSchema>;

export type EnvSource = Readonly<Record<string, string | undefined>>;

/** Reads runtime settings from the environment. Invalid values fail fast at startup. */
export function loadConfig(env: EnvSource): AppConfig {
  return configSchema.parse(env);
}
