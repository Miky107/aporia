// Principal resolution and the session and personal-token management surface (ADR-037 sections 2 and 3).
// Session-only operations reject personal access tokens so a leaked token cannot mint or revoke credentials.
import type { Principal } from "../../ports/auth.js";
import type { AuthApi, AuthServiceDeps, CreateTokenInput } from "./auth-api.js";
import {
  PERSONAL_TOKEN_TTL_MS,
  TOUCH_INTERVAL_MS,
  isPersonalTokenUsable,
  isSessionLive,
  needsTouch,
  slideIdleExpiry,
} from "./session-policy.js";
import { requireSession } from "./shared.js";
import {
  PERSONAL_TOKEN_PREFIX,
  SESSION_TOKEN_PREFIX,
  hashToken,
  issueToken,
  readPrefixedToken,
} from "./tokens.js";

type PrincipalOps = Pick<
  AuthApi,
  | "resolvePrincipal"
  | "logout"
  | "logoutAll"
  | "listSessions"
  | "revokeOtherSessions"
  | "listTokens"
  | "createToken"
  | "revokeToken"
>;

async function sessionPrincipal(
  deps: AuthServiceDeps,
  raw: string,
  now: Date,
): Promise<Principal | undefined> {
  const session = await deps.store.resolveSession(hashToken(raw));
  if (session === undefined || !isSessionLive(session, now)) return undefined;
  if (needsTouch(session.lastSeenAt, now)) {
    await deps.store.touchSessions([
      {
        sessionId: session.id,
        lastSeenAt: now,
        idleExpiresAt: slideIdleExpiry(now, session.absoluteExpiresAt),
      },
    ]);
  }
  return {
    userId: session.userId,
    tenantId: deps.tenantId,
    credential: "session",
    credentialId: session.id,
    scopes: ["read", "write"],
  };
}

async function personalPrincipal(
  deps: AuthServiceDeps,
  raw: string,
  now: Date,
): Promise<Principal | undefined> {
  const token = await deps.store.resolvePersonalToken(hashToken(raw));
  if (token === undefined || !isPersonalTokenUsable(token, now)) return undefined;
  const stale =
    token.lastUsedAt === null || now.getTime() - token.lastUsedAt.getTime() >= TOUCH_INTERVAL_MS;
  if (stale) await deps.store.touchPersonalToken(token.id, now);
  return {
    userId: token.userId,
    tenantId: deps.tenantId,
    credential: "personal-token",
    credentialId: token.id,
    scopes: token.scopes,
  };
}

async function resolvePrincipal(
  deps: AuthServiceDeps,
  rawToken: string,
): Promise<Principal | undefined> {
  const now = deps.clock();
  const session = readPrefixedToken(rawToken, SESSION_TOKEN_PREFIX);
  if (session !== undefined) return sessionPrincipal(deps, session, now);
  const personal = readPrefixedToken(rawToken, PERSONAL_TOKEN_PREFIX);
  if (personal !== undefined) return personalPrincipal(deps, personal, now);
  return undefined;
}

function tokenLifetimeMs(expiresInDays: number | undefined): number {
  return expiresInDays === undefined ? PERSONAL_TOKEN_TTL_MS : expiresInDays * 24 * 60 * 60 * 1000;
}

async function createToken(
  deps: AuthServiceDeps,
  principal: Principal,
  input: CreateTokenInput,
): ReturnType<AuthApi["createToken"]> {
  requireSession(principal);
  const now = deps.clock();
  const issued = issueToken(PERSONAL_TOKEN_PREFIX);
  const record = await deps.store.createPersonalToken({
    id: deps.newId(),
    userId: principal.userId,
    name: input.name,
    scopes: input.scopes,
    tokenHash: issued.hash,
    now,
    expiresAt: new Date(now.getTime() + tokenLifetimeMs(input.expiresInDays)),
  });
  return { record, token: issued.token };
}

export function principalOps(deps: AuthServiceDeps): PrincipalOps {
  return {
    resolvePrincipal: (rawToken) => resolvePrincipal(deps, rawToken),
    logout: async (principal) => {
      requireSession(principal);
      await deps.store.revokeSession(principal.userId, principal.credentialId, deps.clock());
    },
    logoutAll: async (principal) => {
      requireSession(principal);
      await deps.store.revokeSessions(principal.userId, deps.clock());
    },
    listSessions: async (principal) => {
      requireSession(principal);
      const sessions = await deps.store.listSessions(principal.userId, deps.clock());
      return sessions.map((session) => ({
        session,
        current: session.id === principal.credentialId,
      }));
    },
    revokeOtherSessions: async (principal) => {
      requireSession(principal);
      await deps.store.revokeSessions(principal.userId, deps.clock(), principal.credentialId);
    },
    listTokens: (principal) => deps.store.listPersonalTokens(principal.userId),
    createToken: (principal, input) => createToken(deps, principal, input),
    revokeToken: async (principal, tokenId) => {
      requireSession(principal);
      return deps.store.revokePersonalToken(principal.userId, tokenId, deps.clock());
    },
  };
}
