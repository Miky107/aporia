// Helpers shared by the auth service modules. Pure except for the injected store, hasher and clock.
import type { Principal } from "../../ports/auth.js";
import { AuthFailure, type AuthServiceDeps } from "./auth-api.js";
import type { FailureTracker } from "./lockout.js";
import { sessionWindow } from "./session-policy.js";
import { SESSION_TOKEN_PREFIX, fingerprint, issueToken } from "./tokens.js";

export const ONE_TIME_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/u;
export const ONE_TIME_TTL_MS = 24 * 60 * 60 * 1000;
/** Default tenant seeded by the auth schema migration. Single-tenant until multi-tenancy lands. */
export const DEFAULT_TENANT_ID = "00000000-0000-4000-8000-000000000001";

/** Request metadata kept as keyed fingerprints on sessions (never the raw values). */
export interface RequestMeta {
  readonly ip: string | undefined;
  readonly userAgent: string | undefined;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function requireSession(principal: Principal): void {
  if (principal.credential !== "session") throw new AuthFailure("session-required");
}

/** The longest remaining lock across the keys, or undefined when every key may proceed. */
export function lockRemainingMs(
  tracker: FailureTracker,
  keys: readonly string[],
  nowMs: number,
): number | undefined {
  const locks = keys
    .map((key) => tracker.check(key, nowMs))
    .filter((ms): ms is number => ms !== undefined);
  return locks.length === 0 ? undefined : Math.max(...locks);
}

export function recordFailures(
  tracker: FailureTracker,
  keys: readonly string[],
  nowMs: number,
): void {
  for (const key of keys) tracker.recordFailure(key, nowMs);
}

/** Creates a browser session with a freshly issued token. Every login rotates the token and the session id. */
export async function openSession(
  deps: AuthServiceDeps,
  userId: string,
  meta: RequestMeta,
  now: Date,
): Promise<{ readonly token: string; readonly absoluteExpiresAt: Date }> {
  const issued = issueToken(SESSION_TOKEN_PREFIX);
  const windows = sessionWindow(now);
  await deps.store.createSession({
    id: deps.newId(),
    userId,
    tokenHash: issued.hash,
    userAgentHash:
      meta.userAgent === undefined ? null : fingerprint(deps.fingerprintKey, meta.userAgent),
    ipHash: meta.ip === undefined ? null : fingerprint(deps.fingerprintKey, meta.ip),
    now,
    idleExpiresAt: windows.idleExpiresAt,
    absoluteExpiresAt: windows.absoluteExpiresAt,
  });
  return { token: issued.token, absoluteExpiresAt: windows.absoluteExpiresAt };
}
