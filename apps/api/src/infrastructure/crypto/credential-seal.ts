import { AUTH_METHODS, type ProviderAuthMethod } from "@aporia/core/generated";
import { z } from "zod";
import {
  CREDENTIAL_STATUSES,
  type CredentialStatus,
  type ProviderCredential,
  type TierModels,
} from "../../ports/credential-vault.js";
import { openEnvelope, sealEnvelope } from "./envelope.js";
import type { Keyring } from "./keyring.js";

const AAD_SCOPE = "aporia.provider-credential.v1";
const tierModel = z.string().min(1).optional();
const isAuthMethod = (value: unknown): value is ProviderAuthMethod =>
  typeof value === "string" && (AUTH_METHODS as readonly string[]).includes(value);
/** The connection kinds sealed before `auth` existed, and the auth method each one means. */
const LEGACY_CONNECTIONS: Readonly<Record<"api_key" | "oauth_openrouter", ProviderAuthMethod>> = {
  api_key: "api_key",
  oauth_openrouter: "oauth_pkce",
};
/* auth, connection, status and models were added after the first envelopes were written; old envelopes parse with defaults. */
const payloadSchema = z.object({
  apiKey: z.string(),
  baseUrl: z.string().nullable(),
  auth: z.object({ method: z.custom<ProviderAuthMethod>(isAuthMethod) }).optional(),
  connection: z.enum(["api_key", "oauth_openrouter"]).optional(),
  status: z.enum(CREDENTIAL_STATUSES).optional(),
  models: z.object({ economy: tierModel, intermediate: tierModel, advanced: tierModel }).optional(),
});
type SealedPayload = z.infer<typeof payloadSchema>;

/** Settings sealed with the key. The status and the model picks are user data, so they share the envelope. */
export interface CredentialMeta {
  readonly status: CredentialStatus;
  readonly models: TierModels;
}

export interface OpenedCredential {
  readonly credential: ProviderCredential & { readonly auth: ProviderAuthMethod };
  readonly meta: CredentialMeta;
}

const FRESH_META: CredentialMeta = { status: "untested", models: {} };

/** AAD that binds a sealed credential to its owner and provider. A JSON array keeps the pair unambiguous. */
export function credentialAad(ownerId: string, provider: string): Buffer {
  return Buffer.from(JSON.stringify([AAD_SCOPE, ownerId, provider]), "utf8");
}

/** Seals the API key, the base URL and the settings together. The plaintext payload exists only inside this call. */
export function sealCredential(
  keyring: Keyring,
  ownerId: string,
  credential: ProviderCredential,
  meta: CredentialMeta = FRESH_META,
): string {
  const payload = JSON.stringify({
    apiKey: credential.apiKey,
    baseUrl: credential.baseUrl ?? null,
    auth: { method: credential.auth ?? "api_key" },
    status: meta.status,
    models: meta.models,
  });
  return sealEnvelope(
    keyring,
    credentialAad(ownerId, credential.provider),
    Buffer.from(payload, "utf8"),
  );
}

function parsePayload(bytes: Buffer): unknown {
  try {
    return JSON.parse(bytes.toString("utf8")) as unknown;
  } catch {
    return undefined;
  }
}

function openPayload(
  keyring: Keyring,
  ownerId: string,
  provider: string,
  envelope: string,
): SealedPayload {
  const plaintext = openEnvelope(keyring, credentialAad(ownerId, provider), envelope);
  const parsed = payloadSchema.safeParse(parsePayload(plaintext));
  if (!parsed.success) throw new Error("sealed credential payload has an unexpected shape");
  return parsed.data;
}

/** The auth method of a payload: `auth` when present, else the legacy connection kind, else a pasted key. */
function authOf(data: SealedPayload): ProviderAuthMethod {
  if (data.auth !== undefined) return data.auth.method;
  return data.connection === undefined ? "api_key" : LEGACY_CONNECTIONS[data.connection];
}

/** Opens a credential sealed for this owner and provider. Other owners or providers fail authentication. */
export function openCredentialEnvelope(
  keyring: Keyring,
  ownerId: string,
  provider: string,
  envelope: string,
): ProviderCredential {
  const data = openPayload(keyring, ownerId, provider, envelope);
  return { provider, apiKey: data.apiKey, baseUrl: data.baseUrl ?? undefined, auth: authOf(data) };
}

/**
 * Opens the credential with its auth method and settings. Envelopes from before the settings get the defaults; a
 * legacy `connection` reads as its `auth` equivalent and is rewritten as `auth` on the next seal.
 */
export function openCredentialRecord(
  keyring: Keyring,
  ownerId: string,
  provider: string,
  envelope: string,
): OpenedCredential {
  const data = openPayload(keyring, ownerId, provider, envelope);
  const models = Object.fromEntries(
    Object.entries(data.models ?? {}).filter((entry) => entry[1] !== undefined),
  ) as TierModels;
  return {
    credential: {
      provider,
      apiKey: data.apiKey,
      baseUrl: data.baseUrl ?? undefined,
      auth: authOf(data),
    },
    meta: { status: data.status ?? "untested", models },
  };
}
