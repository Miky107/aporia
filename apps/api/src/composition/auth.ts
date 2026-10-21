// Wires the auth service from configuration: Argon2id hashing, SMTP (or the recording double outside production), the
// lockout tracker and the OAuth clients. Both HMAC keys are derived from the one auth secret, one purpose each.
import { createHmac } from "node:crypto";
import { createAuthService } from "../application/auth/auth-service.js";
import type { AuthApi } from "../application/auth/auth-api.js";
import { createFailureTracker } from "../application/auth/lockout.js";
import { DEFAULT_TENANT_ID } from "../application/auth/shared.js";
import type { AppConfig } from "../config.js";
import { API_BASE_PATH } from "../http/route.js";
import { createArgon2Hasher } from "../infrastructure/auth/argon2-hasher.js";
import { createRecordingEmailSender } from "../infrastructure/email/recording-sender.js";
import { createNodemailerSender, createSmtpTransport } from "../infrastructure/email/smtp.js";
import { createGithubClient } from "../infrastructure/oauth/github.js";
import { createGoogleClient } from "../infrastructure/oauth/google.js";
import type { AuthStore, OAuthProviderName } from "../ports/auth-store.js";
import type { EmailSender } from "../ports/email.js";
import type { OAuthProviderClient } from "../ports/oauth.js";
import type { Clock, IdGenerator } from "../ports/runtime.js";

export interface AuthCompositionDeps {
  readonly store: AuthStore;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  /** Replaces the configured sender in tests. */
  readonly email?: EmailSender | undefined;
  /** Replaces the network for OAuth token and profile calls in tests. */
  readonly fetch?: typeof fetch | undefined;
}

/** Derives one purpose-bound key from the auth secret, so the fingerprint and sealing keys never coincide. */
function deriveKey(secret: string, purpose: string): string {
  return createHmac("sha256", secret).update(purpose).digest("hex");
}

function emailSender(config: AppConfig): EmailSender {
  if (config.smtp === undefined) return createRecordingEmailSender();
  return createNodemailerSender(createSmtpTransport(config.smtp), config.smtp.from);
}

function oauthClients(
  config: AppConfig,
  fetchImpl: typeof fetch | undefined,
): Partial<Record<OAuthProviderName, OAuthProviderClient>> {
  const { google, github } = config.oauth;
  return {
    ...(google === undefined ? {} : { google: createGoogleClient(google, fetchImpl) }),
    ...(github === undefined ? {} : { github: createGithubClient(github, fetchImpl) }),
  };
}

/** The OAuth callback base is the public API base plus `/v1`, so redirect URIs match the provider configuration. */
export function composeAuth(config: AppConfig, deps: AuthCompositionDeps): AuthApi {
  return createAuthService({
    store: deps.store,
    hasher: createArgon2Hasher(),
    email: deps.email ?? emailSender(config),
    lockout: createFailureTracker(),
    oauth: oauthClients(config, deps.fetch),
    webOrigin: config.webOrigin,
    apiBase: `${config.apiBase}${API_BASE_PATH}`,
    fingerprintKey: deriveKey(config.authSecret, "fingerprint"),
    oauthSealKey: deriveKey(config.authSecret, "oauth-transaction"),
    tenantId: DEFAULT_TENANT_ID,
    clock: () => deps.clock.now(),
    newId: () => deps.ids.next(),
  });
}
