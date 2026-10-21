import { z } from "zod";
import type { ProviderCredential } from "../../ports/credential-vault.js";
import { openEnvelope, sealEnvelope } from "./envelope.js";
import type { Keyring } from "./keyring.js";

const AAD_SCOPE = "aporia.provider-credential.v1";
const payloadSchema = z.object({ apiKey: z.string(), baseUrl: z.string().nullable() });

/** AAD that binds a sealed credential to its owner and provider. A JSON array keeps the pair unambiguous. */
export function credentialAad(ownerId: string, provider: string): Buffer {
  return Buffer.from(JSON.stringify([AAD_SCOPE, ownerId, provider]), "utf8");
}

/** Seals the API key and the base URL together. The plaintext payload exists only inside this call. */
export function sealCredential(
  keyring: Keyring,
  ownerId: string,
  credential: ProviderCredential,
): string {
  const payload = JSON.stringify({
    apiKey: credential.apiKey,
    baseUrl: credential.baseUrl ?? null,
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

/** Opens a credential sealed for this owner and provider. Other owners or providers fail authentication. */
export function openCredentialEnvelope(
  keyring: Keyring,
  ownerId: string,
  provider: string,
  envelope: string,
): ProviderCredential {
  const plaintext = openEnvelope(keyring, credentialAad(ownerId, provider), envelope);
  const parsed = payloadSchema.safeParse(parsePayload(plaintext));
  if (!parsed.success) throw new Error("sealed credential payload has an unexpected shape");
  return { provider, apiKey: parsed.data.apiKey, baseUrl: parsed.data.baseUrl ?? undefined };
}
