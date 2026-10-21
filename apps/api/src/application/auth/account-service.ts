// Account flows: signup, email verification, password login and password reset (ADR-037 sections 4 and 5).
// Responses never reveal whether an address exists: both paths hash the password and generate a one-time token before the
// store decides. Only a new account persists that token and sends the mail.
import type { PasswordRecord } from "../../ports/auth-store.js";
import type { EmailMessage } from "../../ports/email.js";
import type {
  AuthApi,
  AuthServiceDeps,
  LoginInput,
  LoginResult,
  ResetResult,
  SignupInput,
  SignupResult,
} from "./auth-api.js";
import { passwordIssues } from "./password-policy.js";
import {
  ONE_TIME_TOKEN_PATTERN,
  ONE_TIME_TTL_MS,
  lockRemainingMs,
  normalizeEmail,
  openSession,
  recordFailures,
} from "./shared.js";
import { hashToken, issueOneTimeSecret } from "./tokens.js";

type AccountOps = Pick<
  AuthApi,
  | "signup"
  | "verifyEmail"
  | "resendVerification"
  | "login"
  | "requestPasswordReset"
  | "resetPassword"
  | "me"
>;

async function passwordRecord(
  deps: AuthServiceDeps,
  userId: string,
  password: string,
): Promise<PasswordRecord> {
  const hashed = await deps.hasher.hash(password);
  return { userId, algorithm: "argon2id", params: hashed.params, hash: hashed.hash };
}

/** Email failures are swallowed so the HTTP response stays identical; the outbox adapter logs them. */
async function sendQuietly(deps: AuthServiceDeps, message: EmailMessage): Promise<void> {
  await deps.email.send(message).catch(() => undefined);
}

async function issueOneTime(
  deps: AuthServiceDeps,
  userId: string,
  purpose: "verify_email" | "reset_password",
  now: Date,
): Promise<string> {
  const issued = issueOneTimeSecret();
  await deps.store.issueOneTimeToken({
    id: deps.newId(),
    userId,
    purpose,
    tokenHash: issued.hash,
    now,
    expiresAt: new Date(now.getTime() + ONE_TIME_TTL_MS),
  });
  return issued.token;
}

async function sendVerification(
  deps: AuthServiceDeps,
  userId: string,
  email: string,
  now: Date,
): Promise<void> {
  const token = await issueOneTime(deps, userId, "verify_email", now);
  await sendQuietly(deps, {
    to: email,
    subject: "Confirm your Aporia email",
    text: `Confirm your email address to finish creating your Aporia account:\n\n${deps.webOrigin}/verify?token=${token}\n`,
  });
}

async function signup(deps: AuthServiceDeps, input: SignupInput): Promise<SignupResult> {
  const normalized = normalizeEmail(input.email);
  const issues = passwordIssues(input.password, normalized);
  if (issues.length > 0) return { kind: "weak-password", issues };
  const now = deps.clock();
  const id = deps.newId();
  const record = await passwordRecord(deps, id, input.password);
  const created = await deps.store.createAccount({
    id,
    email: normalized,
    displayName: input.displayName?.trim() || null,
    password: record,
    emailVerified: false,
    now,
  });
  if (created !== undefined) {
    await sendVerification(deps, created.id, created.email, now);
  } else {
    // Same randomness and token work as the new-account path; nothing is stored or sent.
    issueOneTimeSecret();
  }
  return { kind: "accepted" };
}

async function verifyEmail(deps: AuthServiceDeps, token: string): Promise<boolean> {
  if (!ONE_TIME_TOKEN_PATTERN.test(token)) return false;
  const now = deps.clock();
  const userId = await deps.store.consumeOneTimeToken(hashToken(token), "verify_email", now);
  if (userId === undefined) return false;
  await deps.store.markEmailVerified(userId, now);
  return true;
}

/** A fresh link for an unverified account. Unknown and already-verified addresses do the same token work and send nothing. */
async function resendVerification(deps: AuthServiceDeps, email: string): Promise<void> {
  const account = await deps.store.findAccountByEmail(normalizeEmail(email));
  if (account === undefined || account.emailVerified) {
    issueOneTimeSecret();
    return;
  }
  await sendVerification(deps, account.id, account.email, deps.clock());
}

async function rehashIfNeeded(
  deps: AuthServiceDeps,
  record: PasswordRecord,
  password: string,
  now: Date,
): Promise<void> {
  if (!deps.hasher.needsRehash(record.params)) return;
  await deps.store.setPassword(
    record.userId,
    await passwordRecord(deps, record.userId, password),
    now,
  );
}

/** Verifies against the stored hash, or against a dummy hash so unknown accounts take the same time. */
async function checkPassword(
  deps: AuthServiceDeps,
  dummy: () => Promise<string>,
  hash: string | undefined,
  password: string,
): Promise<boolean> {
  return deps.hasher.verify(hash ?? (await dummy()), password);
}

async function login(
  deps: AuthServiceDeps,
  dummy: () => Promise<string>,
  input: LoginInput,
): Promise<LoginResult> {
  const now = deps.clock();
  const nowMs = now.getTime();
  const email = normalizeEmail(input.email);
  const accountKey = `account:${email}`;
  const keys = [accountKey, `ip:${input.ip ?? "unknown"}`];
  const locked = lockRemainingMs(deps.lockout, keys, nowMs);
  if (locked !== undefined)
    return { kind: "locked", retryAfterSeconds: Math.max(1, Math.ceil(locked / 1000)) };

  const account = await deps.store.findAccountByEmail(email);
  const record = account === undefined ? undefined : await deps.store.findPassword(account.id);
  const matches = await checkPassword(deps, dummy, record?.hash, input.password);
  if (account === undefined || record === undefined || !matches) {
    recordFailures(deps.lockout, keys, nowMs);
    return { kind: "invalid" };
  }
  if (!account.emailVerified) return { kind: "unverified" };

  deps.lockout.reset(accountKey);
  await rehashIfNeeded(deps, record, input.password, now);
  const session = await openSession(deps, account.id, input, now);
  return {
    kind: "ok",
    account,
    sessionToken: session.token,
    sessionExpiresAt: session.absoluteExpiresAt,
  };
}

async function requestReset(deps: AuthServiceDeps, email: string): Promise<void> {
  const account = await deps.store.findAccountByEmail(normalizeEmail(email));
  const now = deps.clock();
  if (account === undefined) {
    // Same randomness and token work as the existing-account path.
    issueOneTimeSecret();
    return;
  }
  const token = await issueOneTime(deps, account.id, "reset_password", now);
  await sendQuietly(deps, {
    to: account.email,
    subject: "Reset your Aporia password",
    text: `Use this link to choose a new password:\n\n${deps.webOrigin}/reset?token=${token}\n`,
  });
}

/** A reset proves control of the mailbox, so it also marks the address as verified. */
async function resetPassword(
  deps: AuthServiceDeps,
  token: string,
  password: string,
): Promise<ResetResult> {
  if (!ONE_TIME_TOKEN_PATTERN.test(token)) return { kind: "invalid-token" };
  const issues = passwordIssues(password, "");
  if (issues.length > 0) return { kind: "weak-password", issues };
  const now = deps.clock();
  const userId = await deps.store.consumeOneTimeToken(hashToken(token), "reset_password", now);
  if (userId === undefined) return { kind: "invalid-token" };
  await deps.store.setPassword(userId, await passwordRecord(deps, userId, password), now);
  await deps.store.markEmailVerified(userId, now);
  await deps.store.revokeSessions(userId, now);
  await deps.store.revokePersonalTokens(userId, now);
  return { kind: "ok" };
}

export function accountOps(deps: AuthServiceDeps): AccountOps {
  let dummyHash: Promise<string> | undefined;
  const dummy = (): Promise<string> => {
    dummyHash ??= deps.hasher.hash("dummy-password-for-timing").then((hashed) => hashed.hash);
    return dummyHash;
  };
  return {
    signup: (input) => signup(deps, input),
    verifyEmail: (token) => verifyEmail(deps, token),
    resendVerification: (email) => resendVerification(deps, email),
    login: (input) => login(deps, dummy, input),
    requestPasswordReset: (email) => requestReset(deps, email),
    resetPassword: (token, password) => resetPassword(deps, token, password),
    me: (principal) => deps.store.findAccountById(principal.userId),
  };
}
