// Lifetimes and sliding rules for browser sessions and personal access tokens (ADR-037 section 2).

export const IDLE_TTL_MS = 14 * 24 * 60 * 60 * 1000;
export const ABSOLUTE_TTL_MS = 60 * 24 * 60 * 60 * 1000;
export const TOUCH_INTERVAL_MS = 5 * 60 * 1000;
export const PERSONAL_TOKEN_TTL_MS = 90 * 24 * 60 * 60 * 1000;

export function sessionWindow(createdAt: Date): {
  readonly idleExpiresAt: Date;
  readonly absoluteExpiresAt: Date;
} {
  const start = createdAt.getTime();
  return {
    idleExpiresAt: new Date(start + IDLE_TTL_MS),
    absoluteExpiresAt: new Date(start + ABSOLUTE_TTL_MS),
  };
}

/** The idle expiry slides with activity but never passes the absolute expiry. */
export function slideIdleExpiry(now: Date, absoluteExpiresAt: Date): Date {
  return new Date(Math.min(now.getTime() + IDLE_TTL_MS, absoluteExpiresAt.getTime()));
}

export function isSessionLive(
  session: {
    readonly revokedAt: Date | null;
    readonly idleExpiresAt: Date;
    readonly absoluteExpiresAt: Date;
  },
  now: Date,
): boolean {
  const at = now.getTime();
  return (
    session.revokedAt === null &&
    at < session.idleExpiresAt.getTime() &&
    at < session.absoluteExpiresAt.getTime()
  );
}

/** Batched last_seen writes: a session is touched at most once per interval. */
export function needsTouch(lastSeenAt: Date, now: Date): boolean {
  return now.getTime() - lastSeenAt.getTime() >= TOUCH_INTERVAL_MS;
}

export function isPersonalTokenUsable(
  token: { readonly revokedAt: Date | null; readonly expiresAt: Date },
  now: Date,
): boolean {
  return token.revokedAt === null && now.getTime() < token.expiresAt.getTime();
}
