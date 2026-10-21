// Maps auth records to the strict contract shapes. Only fields the schemas declare leave the server: never hashes,
// tenant ids, token hashes or fingerprints.
import type { CreatedPersonalToken, SessionListing } from "../application/auth/auth-api.js";
import type { AccountRecord, PersonalTokenRecord } from "../ports/auth-store.js";

const iso = (value: Date): string => value.toISOString();

export function accountView(account: AccountRecord): Record<string, unknown> {
  return {
    id: account.id,
    email: account.email,
    emailVerified: account.emailVerified,
    displayName: account.displayName,
    createdAt: iso(account.createdAt),
  };
}

export function sessionView(listing: SessionListing): Record<string, unknown> {
  const { session, current } = listing;
  const expiresAt = Math.min(session.idleExpiresAt.getTime(), session.absoluteExpiresAt.getTime());
  return {
    id: session.id,
    createdAt: iso(session.createdAt),
    lastSeenAt: iso(session.lastSeenAt),
    expiresAt: iso(new Date(expiresAt)),
    current,
  };
}

export function tokenView(record: PersonalTokenRecord): Record<string, unknown> {
  return {
    id: record.id,
    name: record.name,
    scopes: [...record.scopes],
    createdAt: iso(record.createdAt),
    expiresAt: iso(record.expiresAt),
    lastUsedAt: record.lastUsedAt === null ? null : iso(record.lastUsedAt),
    revokedAt: record.revokedAt === null ? null : iso(record.revokedAt),
  };
}

export function createdTokenView(created: CreatedPersonalToken): Record<string, unknown> {
  return { record: tokenView(created.record), token: created.token };
}
