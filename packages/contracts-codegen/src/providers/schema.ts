import { z } from "zod";

/** Vocabularies the registry may use. `IMPLEMENTED_*` are what the runtime can actually run today. */
export const PROVIDER_GROUPS = [
  "subscription",
  "api_key",
  "local",
  "compatible",
  "voice",
  "agent",
] as const;
export const ADAPTERS = [
  "anthropic",
  "openai",
  "openai-responses",
  "google",
  "openai-compatible",
] as const;
export const IMPLEMENTED_ADAPTERS = ["anthropic", "openai", "google", "openai-compatible"] as const;
export const AUTH_METHODS = ["api_key", "oauth_pkce", "device_code", "none"] as const;
export const IMPLEMENTED_AUTH_METHODS = ["api_key", "oauth_pkce", "none"] as const;
export const TOKEN_KINDS = ["minted_key", "bearer"] as const;
export const BASE_URL_MODES = ["none", "fixed", "preset-editable", "required"] as const;
export const CAPABILITIES = ["text", "stt", "tts"] as const;
export const DISCOVERY_KINDS = ["catalog", "models_endpoint", "free_text"] as const;
export const RUNTIMES = ["server", "desktop"] as const;

const Oauth = z.strictObject({
  authorizeUrl: z.url(),
  tokenUrl: z.url(),
  scopes: z.array(z.string().min(1)),
  tokenKind: z.enum(TOKEN_KINDS),
  refresh: z.boolean(),
  clientIdEnv: z.string().min(1).optional(),
});

const Auth = z.strictObject({
  method: z.enum(AUTH_METHODS),
  oauth: Oauth.optional(),
});

const BaseUrl = z.strictObject({
  mode: z.enum(BASE_URL_MODES),
  value: z.string().min(1).optional(),
});

const Label = z.strictObject({ en: z.string().min(1), es: z.string().min(1) });

export const ProviderSchema = z.strictObject({
  id: z.string().regex(/^[a-z][a-z0-9-]*$/u),
  label: Label,
  group: z.enum(PROVIDER_GROUPS),
  adapter: z.enum(ADAPTERS).optional(),
  catalogProvider: z.string().min(1).optional(),
  baseUrl: BaseUrl,
  auth: z.array(Auth).min(1),
  keyFormat: z.string().min(1).optional(),
  /** Absent for the generic endpoint, which has no single page to link. */
  docsUrl: z.url().optional(),
  capabilities: z.array(z.enum(CAPABILITIES)).min(1),
  discovery: z.enum(DISCOVERY_KINDS),
  plan: z.string().min(1).optional(),
  runtime: z.array(z.enum(RUNTIMES)).min(1),
  tosNote: z.string().min(1).optional(),
  enabled: z.boolean().default(true),
  experimental: z.boolean().default(false),
  order: z.number().int().nonnegative(),
  aliases: z.array(z.string().min(1)).optional(),
});

export const ProviderRegistrySchema = z.strictObject({
  version: z.literal(1),
  providers: z.array(ProviderSchema).min(1),
});

export type ProviderEntry = z.infer<typeof ProviderSchema>;
export type ProviderRegistry = z.infer<typeof ProviderRegistrySchema>;
