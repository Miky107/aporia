// In-process AuthStore for APORIA_PERSISTENCE=memory and for tests. Mirrors the Postgres adapter's rules: revoked rows
// are skipped by listings, one-time tokens are single-use, and personal token listings include revoked tokens.
// Nothing here survives a restart, and nothing here is multi-process safe.
import type {
  AccountRecord,
  AuthStore,
  NewPersonalToken,
  NewSession,
  OAuthProviderName,
  OneTimePurpose,
  PasswordRecord,
  PersonalTokenRecord,
  SessionRecord,
} from "../../ports/auth-store.js";

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

interface Account {
  readonly record: Mutable<AccountRecord>;
  password: PasswordRecord | undefined;
}

interface Session {
  readonly tokenKey: string;
  readonly record: Mutable<SessionRecord>;
}

interface PersonalToken {
  readonly tokenKey: string;
  readonly record: Mutable<PersonalTokenRecord>;
}

interface OneTime {
  readonly tokenKey: string;
  readonly userId: string;
  readonly purpose: OneTimePurpose;
  readonly expiresAt: Date;
  consumed: boolean;
}

interface State {
  readonly tenantId: string;
  readonly accounts: Map<string, Account>;
  readonly identities: Map<string, string>;
  readonly sessions: Map<string, Session>;
  readonly tokens: Map<string, PersonalToken>;
  readonly oneTime: OneTime[];
}

/** Lookup key for a token hash. Base64url keeps the Map key a string without exposing the hash. */
function keyOf(hash: Uint8Array): string {
  return Buffer.from(hash).toString("base64url");
}

function identityKey(provider: OAuthProviderName, subject: string): string {
  return `${provider}:${subject}`;
}

function ownedBy<T extends { readonly record: { readonly userId: string } }>(
  rows: Iterable<T>,
  userId: string,
): T[] {
  return [...rows].filter((row) => row.record.userId === userId);
}

function accountOf(state: State, userId: string): Account | undefined {
  return state.accounts.get(userId);
}

function findByKey<T extends { readonly tokenKey: string }>(
  rows: Map<string, T>,
  hash: Uint8Array,
): T | undefined {
  const key = keyOf(hash);
  return [...rows.values()].find((row) => row.tokenKey === key);
}

function accountByEmail(state: State, email: string): Account | undefined {
  return [...state.accounts.values()].find((account) => account.record.email === email);
}

function createAccount(
  state: State,
  input: Parameters<AuthStore["createAccount"]>[0],
): AccountRecord | undefined {
  if (accountByEmail(state, input.email) !== undefined) return undefined;
  const record: Mutable<AccountRecord> = {
    id: input.id,
    email: input.email,
    emailVerified: input.emailVerified,
    displayName: input.displayName,
    tenantId: state.tenantId,
    createdAt: input.now,
  };
  state.accounts.set(input.id, { record, password: input.password ?? undefined });
  return { ...record };
}

function revokeSessions(
  state: State,
  userId: string,
  now: Date,
  keepSessionId: string | undefined,
): void {
  for (const session of ownedBy([...state.sessions.values()], userId)) {
    if (session.record.revokedAt === null && session.record.id !== keepSessionId)
      session.record.revokedAt = now;
  }
}

function issueOneTime(state: State, input: Parameters<AuthStore["issueOneTimeToken"]>[0]): void {
  for (const entry of state.oneTime) {
    if (entry.userId === input.userId && entry.purpose === input.purpose) entry.consumed = true;
  }
  state.oneTime.push({
    tokenKey: keyOf(input.tokenHash),
    userId: input.userId,
    purpose: input.purpose,
    expiresAt: input.expiresAt,
    consumed: false,
  });
}

function consumeOneTime(
  state: State,
  hash: Uint8Array,
  purpose: OneTimePurpose,
  now: Date,
): string | undefined {
  const key = keyOf(hash);
  const entry = state.oneTime.find((row) => row.tokenKey === key && row.purpose === purpose);
  if (entry === undefined || entry.consumed || now.getTime() >= entry.expiresAt.getTime())
    return undefined;
  entry.consumed = true;
  return entry.userId;
}

function createSession(state: State, session: NewSession): void {
  state.sessions.set(session.id, {
    tokenKey: keyOf(session.tokenHash),
    record: {
      id: session.id,
      userId: session.userId,
      createdAt: session.now,
      lastSeenAt: session.now,
      idleExpiresAt: session.idleExpiresAt,
      absoluteExpiresAt: session.absoluteExpiresAt,
      revokedAt: null,
    },
  });
}

function createPersonalToken(state: State, token: NewPersonalToken): PersonalTokenRecord {
  const record: Mutable<PersonalTokenRecord> = {
    id: token.id,
    userId: token.userId,
    name: token.name,
    scopes: [...token.scopes],
    createdAt: token.now,
    lastUsedAt: null,
    expiresAt: token.expiresAt,
    revokedAt: null,
  };
  state.tokens.set(token.id, { tokenKey: keyOf(token.tokenHash), record });
  return { ...record, scopes: [...record.scopes] };
}

function touchSessions(state: State, touches: Parameters<AuthStore["touchSessions"]>[0]): void {
  for (const touch of touches) {
    const session = state.sessions.get(touch.sessionId);
    if (session === undefined || session.record.revokedAt !== null) continue;
    session.record.lastSeenAt = touch.lastSeenAt;
    session.record.idleExpiresAt = touch.idleExpiresAt;
  }
}

function listSessions(state: State, userId: string, now: Date): SessionRecord[] {
  const at = now.getTime();
  return ownedBy([...state.sessions.values()], userId)
    .map((session) => session.record)
    .filter(
      (record) =>
        record.revokedAt === null &&
        at < record.idleExpiresAt.getTime() &&
        at < record.absoluteExpiresAt.getTime(),
    )
    .sort((a, b) => b.lastSeenAt.getTime() - a.lastSeenAt.getTime())
    .map((record) => ({ ...record }));
}

function revokePersonalToken(state: State, userId: string, tokenId: string, now: Date): boolean {
  const token = state.tokens.get(tokenId);
  if (token === undefined || token.record.userId !== userId || token.record.revokedAt !== null)
    return false;
  token.record.revokedAt = now;
  return true;
}

function eraseAccount(state: State, userId: string): void {
  state.accounts.delete(userId);
  for (const [key, owner] of state.identities) {
    if (owner === userId) state.identities.delete(key);
  }
  for (const [id, session] of state.sessions) {
    if (session.record.userId === userId) state.sessions.delete(id);
  }
  for (const [id, token] of state.tokens) {
    if (token.record.userId === userId) state.tokens.delete(id);
  }
  const remaining = state.oneTime.filter((entry) => entry.userId !== userId);
  state.oneTime.splice(0, state.oneTime.length, ...remaining);
}

export interface MemoryAuthStoreOptions {
  readonly tenantId: string;
}

type AccountOps = Pick<
  AuthStore,
  | "findAccountByEmail"
  | "findAccountByOAuthSubject"
  | "findAccountById"
  | "createAccount"
  | "markEmailVerified"
  | "findPassword"
  | "setPassword"
  | "linkOAuthIdentity"
  | "eraseAccount"
>;
type SessionOps = Pick<
  AuthStore,
  | "resolveSession"
  | "createSession"
  | "listSessions"
  | "touchSessions"
  | "revokeSession"
  | "revokeSessions"
>;
type CredentialOps = Pick<
  AuthStore,
  | "resolvePersonalToken"
  | "createPersonalToken"
  | "listPersonalTokens"
  | "touchPersonalToken"
  | "revokePersonalToken"
  | "revokePersonalTokens"
  | "consumeOneTimeToken"
  | "issueOneTimeToken"
>;

export function createMemoryAuthStore(options: MemoryAuthStoreOptions): AuthStore {
  const state: State = {
    tenantId: options.tenantId,
    accounts: new Map(),
    identities: new Map(),
    sessions: new Map(),
    tokens: new Map(),
    oneTime: [],
  };
  return { ...accountOps(state), ...sessionOps(state), ...credentialOps(state) };
}

// Each method answers with a settled promise: the store is synchronous in memory, and the port is asynchronous.
function accountOps(state: State): AccountOps {
  return {
    findAccountByEmail: (email) => {
      const account = accountByEmail(state, email);
      return Promise.resolve(account === undefined ? undefined : { ...account.record });
    },
    findAccountByOAuthSubject: (provider, subject) => {
      const userId = state.identities.get(identityKey(provider, subject));
      const account = userId === undefined ? undefined : accountOf(state, userId);
      return Promise.resolve(account === undefined ? undefined : { ...account.record });
    },
    findAccountById: (userId) => {
      const account = accountOf(state, userId);
      return Promise.resolve(account === undefined ? undefined : { ...account.record });
    },
    createAccount: (input) => Promise.resolve(createAccount(state, input)),
    markEmailVerified: (userId) => {
      const account = accountOf(state, userId);
      if (account !== undefined) account.record.emailVerified = true;
      return Promise.resolve();
    },
    findPassword: (userId) => Promise.resolve(accountOf(state, userId)?.password),
    setPassword: (userId, password) => {
      const account = accountOf(state, userId);
      if (account !== undefined) account.password = password;
      return Promise.resolve();
    },
    linkOAuthIdentity: ({ userId, provider, subject }) => {
      const key = identityKey(provider, subject);
      if (!state.identities.has(key)) state.identities.set(key, userId);
      return Promise.resolve();
    },
    eraseAccount: (userId) => {
      eraseAccount(state, userId);
      return Promise.resolve();
    },
  };
}

function sessionOps(state: State): SessionOps {
  return {
    resolveSession: (tokenHash) => {
      const session = findByKey(state.sessions, tokenHash);
      return Promise.resolve(session === undefined ? undefined : { ...session.record });
    },
    createSession: (session) => {
      createSession(state, session);
      return Promise.resolve();
    },
    listSessions: (userId, now) => Promise.resolve(listSessions(state, userId, now)),
    touchSessions: (touches) => {
      touchSessions(state, touches);
      return Promise.resolve();
    },
    revokeSession: (userId, sessionId, now) => {
      const session = state.sessions.get(sessionId);
      if (
        session !== undefined &&
        session.record.userId === userId &&
        session.record.revokedAt === null
      ) {
        session.record.revokedAt = now;
      }
      return Promise.resolve();
    },
    revokeSessions: (userId, now, keepSessionId) => {
      revokeSessions(state, userId, now, keepSessionId);
      return Promise.resolve();
    },
  };
}

function credentialOps(state: State): CredentialOps {
  return {
    resolvePersonalToken: (tokenHash) => {
      const token = findByKey(state.tokens, tokenHash);
      return Promise.resolve(
        token === undefined ? undefined : { ...token.record, scopes: [...token.record.scopes] },
      );
    },
    createPersonalToken: (token) => Promise.resolve(createPersonalToken(state, token)),
    listPersonalTokens: (userId) =>
      Promise.resolve(
        ownedBy([...state.tokens.values()], userId)
          .map((token) => ({ ...token.record, scopes: [...token.record.scopes] }))
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
      ),
    touchPersonalToken: (tokenId, usedAt) => {
      const token = state.tokens.get(tokenId);
      if (token !== undefined) token.record.lastUsedAt = usedAt;
      return Promise.resolve();
    },
    revokePersonalToken: (userId, tokenId, now) =>
      Promise.resolve(revokePersonalToken(state, userId, tokenId, now)),
    revokePersonalTokens: (userId, now) => {
      for (const token of ownedBy([...state.tokens.values()], userId)) {
        if (token.record.revokedAt === null) token.record.revokedAt = now;
      }
      return Promise.resolve();
    },
    consumeOneTimeToken: (tokenHash, purpose, now) =>
      Promise.resolve(consumeOneTime(state, tokenHash, purpose, now)),
    issueOneTimeToken: (input) => {
      issueOneTime(state, input);
      return Promise.resolve();
    },
  };
}
