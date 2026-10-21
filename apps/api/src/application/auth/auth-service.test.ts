// Account, session and personal-token rules on the real service with the memory store and the Argon2id hasher.
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createArgon2Hasher } from "../../infrastructure/auth/argon2-hasher.js";
import {
  createRecordingEmailSender,
  type RecordingEmailSender,
} from "../../infrastructure/email/recording-sender.js";
import { createMemoryAuthStore } from "../../infrastructure/memory/auth-store.js";
import { type AuthApi, AuthFailure, type SignupResult } from "./auth-api.js";
import { createAuthService } from "./auth-service.js";
import { createFailureTracker } from "./lockout.js";
import { DEFAULT_TENANT_ID } from "./shared.js";
import type { Principal } from "../../ports/auth.js";
import type { PasswordHasher } from "../../ports/password-hasher.js";

const WEB_ORIGIN = "http://localhost:5173";
const EMAIL = "learner@example.test";
const PASSWORD = "correct-horse-battery-staple";
const NEXT_PASSWORD = "a-brand-new-passphrase";
const LOCK_MS = 30_000;

interface Harness {
  readonly auth: AuthApi;
  readonly email: RecordingEmailSender;
  advance(ms: number): void;
}

function harness(hasher: PasswordHasher = createArgon2Hasher()): Harness {
  let nowMs = Date.parse("2026-10-20T12:00:00Z");
  const email = createRecordingEmailSender();
  const auth = createAuthService({
    store: createMemoryAuthStore({ tenantId: DEFAULT_TENANT_ID }),
    hasher,
    email,
    lockout: createFailureTracker(),
    oauth: {},
    webOrigin: WEB_ORIGIN,
    apiBase: "http://localhost:8787/v1",
    fingerprintKey: "f".repeat(64),
    oauthSealKey: "s".repeat(64),
    tenantId: DEFAULT_TENANT_ID,
    clock: () => new Date(nowMs),
    newId: () => randomUUID(),
  });
  return {
    auth,
    email,
    advance: (ms: number) => {
      nowMs += ms;
    },
  };
}

/** The token from the most recent link mailed to `to`. */
function linkToken(email: RecordingEmailSender, to: string): string {
  const token = /token=([\w-]+)/u.exec(email.lastTo(to)?.text ?? "")?.[1];
  if (token === undefined) throw new Error(`no link mailed to ${to}`);
  return token;
}

async function principalOf(auth: AuthApi, rawToken: string): Promise<Principal> {
  const principal = await auth.resolvePrincipal(rawToken);
  if (principal === undefined) throw new Error("token did not resolve to a principal");
  return principal;
}

/** Signs up, verifies through the mailed link, and signs in. Returns the raw session token. */
async function verifiedSession(h: Harness): Promise<string> {
  await h.auth.signup({ email: EMAIL, password: PASSWORD });
  await h.auth.verifyEmail(linkToken(h.email, EMAIL));
  const login = await h.auth.login({
    email: EMAIL,
    password: PASSWORD,
    ip: undefined,
    userAgent: undefined,
  });
  if (login.kind !== "ok") throw new Error(`login returned ${login.kind}`);
  return login.sessionToken;
}

function correctLogin(auth: AuthApi) {
  return auth.login({ email: EMAIL, password: PASSWORD, ip: undefined, userAgent: undefined });
}

function issuesOf(result: SignupResult): readonly string[] {
  return result.kind === "weak-password" ? result.issues : [];
}

describe("account lifecycle", () => {
  it("accepts a signup and mails a verification link", async () => {
    const h = harness();
    expect(await h.auth.signup({ email: EMAIL, password: PASSWORD })).toEqual({ kind: "accepted" });
    expect(h.email.lastTo(EMAIL)?.text).toContain(`${WEB_ORIGIN}/verify?token=`);
  });

  it("rejects a weak password and names each issue", async () => {
    const h = harness();
    const shortOne = await h.auth.signup({ email: EMAIL, password: "short" });
    expect(shortOne.kind).toBe("weak-password");
    expect(issuesOf(shortOne)).toContain("too-short");
    const containsLocal = await h.auth.signup({ email: EMAIL, password: "learner-password-1" });
    expect(issuesOf(containsLocal)).toContain("contains-email");
  });

  it("answers a repeated signup the same way and sends no second mail", async () => {
    const h = harness();
    expect(await h.auth.signup({ email: EMAIL, password: PASSWORD })).toEqual({ kind: "accepted" });
    expect(await h.auth.signup({ email: EMAIL, password: PASSWORD })).toEqual({ kind: "accepted" });
    expect(h.email.sent.filter((message) => message.to === EMAIL)).toHaveLength(1);
  });

  it("refuses sign-in until the address is verified", async () => {
    const h = harness();
    await h.auth.signup({ email: EMAIL, password: PASSWORD });
    expect((await correctLogin(h.auth)).kind).toBe("unverified");
    expect(await h.auth.verifyEmail("not-a-real-token")).toBe(false);
    expect(await h.auth.verifyEmail(linkToken(h.email, EMAIL))).toBe(true);
    expect((await correctLogin(h.auth)).kind).toBe("ok");
  });

  it("ends only the session that logs out", async () => {
    const h = harness();
    const first = await verifiedSession(h);
    const second = await correctLogin(h.auth);
    if (second.kind !== "ok") throw new Error(`second login returned ${second.kind}`);
    await h.auth.logout(await principalOf(h.auth, first));
    expect(await h.auth.resolvePrincipal(first)).toBeUndefined();
    expect(await h.auth.resolvePrincipal(second.sessionToken)).toMatchObject({
      credential: "session",
    });
  });

  it("revokes sessions and personal tokens on password reset and rejects a reused link", async () => {
    const h = harness();
    const session = await verifiedSession(h);
    const created = await h.auth.createToken(await principalOf(h.auth, session), {
      name: "cli",
      scopes: ["read"],
    });
    await h.auth.requestPasswordReset(EMAIL);
    const link = linkToken(h.email, EMAIL);
    expect(await h.auth.resetPassword(link, NEXT_PASSWORD)).toEqual({ kind: "ok" });
    expect(await h.auth.resolvePrincipal(session)).toBeUndefined();
    expect(await h.auth.resolvePrincipal(created.token)).toBeUndefined();
    expect(await h.auth.resetPassword(link, NEXT_PASSWORD)).toEqual({ kind: "invalid-token" });
  });
});

/** The Argon2id hasher with a count of hash calls, so a test can see which signup paths hash. */
function countingHasher(): { readonly hasher: PasswordHasher; hashes(): number } {
  const inner = createArgon2Hasher();
  let count = 0;
  const hasher: PasswordHasher = {
    ...inner,
    hash: (password) => {
      count += 1;
      return inner.hash(password);
    },
  };
  return { hasher, hashes: () => count };
}

describe("verification resend", () => {
  it("mails a fresh link to an unverified account and the new link verifies it", async () => {
    const h = harness();
    await h.auth.signup({ email: EMAIL, password: PASSWORD });
    const first = linkToken(h.email, EMAIL);
    await h.auth.resendVerification(EMAIL.toUpperCase());
    const second = linkToken(h.email, EMAIL);
    expect(second).not.toBe(first);
    expect(await h.auth.verifyEmail(second)).toBe(true);
    expect((await correctLogin(h.auth)).kind).toBe("ok");
  });

  it("sends nothing for an unknown or already verified address", async () => {
    const h = harness();
    await verifiedSession(h);
    const before = h.email.sent.length;
    await h.auth.resendVerification(EMAIL);
    await h.auth.resendVerification("nobody@example.test");
    expect(h.email.sent.length).toBe(before);
  });
});

describe("signup parity", () => {
  it("hashes the password on the new-account path and on the existing-account path", async () => {
    const counted = countingHasher();
    const h = harness(counted.hasher);
    await h.auth.signup({ email: EMAIL, password: PASSWORD });
    expect(counted.hashes()).toBe(1);
    await h.auth.signup({ email: EMAIL, password: PASSWORD });
    expect(counted.hashes()).toBe(2);
  });

  it("returns the same accepted result for a new address and for an existing one", async () => {
    const h = harness();
    const fresh = await h.auth.signup({ email: EMAIL, password: PASSWORD });
    const repeated = await h.auth.signup({ email: EMAIL, password: PASSWORD });
    expect(fresh).toStrictEqual({ kind: "accepted" });
    expect(repeated).toStrictEqual(fresh);
  });
});

describe("sign-in lockout", () => {
  it("locks the account after five failures and lifts the lock after its window", async () => {
    const h = harness();
    await verifiedSession(h);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      expect(
        await h.auth.login({
          email: EMAIL,
          password: "wrong-password-value",
          ip: undefined,
          userAgent: undefined,
        }),
      ).toEqual({
        kind: "invalid",
      });
    }
    const locked = await correctLogin(h.auth);
    expect(locked).toMatchObject({ kind: "locked" });
    expect(locked.kind === "locked" ? locked.retryAfterSeconds : 0).toBeGreaterThan(0);
    expect(locked.kind === "locked" ? locked.retryAfterSeconds : 0).toBeLessThanOrEqual(
      LOCK_MS / 1000,
    );
    h.advance(LOCK_MS + 1000);
    expect((await correctLogin(h.auth)).kind).toBe("ok");
  });
});

describe("personal access tokens", () => {
  it("resolves a personal token with its scopes and refuses it for session-only operations", async () => {
    const h = harness();
    const created = await h.auth.createToken(await principalOf(h.auth, await verifiedSession(h)), {
      name: "scripts",
      scopes: ["read"],
    });
    const tokenPrincipal = await principalOf(h.auth, created.token);
    expect(tokenPrincipal).toMatchObject({ credential: "personal-token", scopes: ["read"] });
    await expect(
      h.auth.createToken(tokenPrincipal, { name: "more", scopes: ["read"] }),
    ).rejects.toBeInstanceOf(AuthFailure);
    await expect(h.auth.logout(tokenPrincipal)).rejects.toBeInstanceOf(AuthFailure);
    await expect(h.auth.revokeToken(tokenPrincipal, created.record.id)).rejects.toBeInstanceOf(
      AuthFailure,
    );
  });

  it("stops resolving a personal token once it is revoked", async () => {
    const h = harness();
    const principal = await principalOf(h.auth, await verifiedSession(h));
    const created = await h.auth.createToken(principal, { name: "ci", scopes: ["read", "write"] });
    expect(await h.auth.resolvePrincipal(created.token)).toBeDefined();
    expect(await h.auth.revokeToken(principal, created.record.id)).toBe(true);
    expect(await h.auth.resolvePrincipal(created.token)).toBeUndefined();
  });
});

describe("OAuth wiring", () => {
  it("returns no redirect for a provider that is not configured", async () => {
    const h = harness();
    expect(await h.auth.startOAuth("google", "/scenes")).toBeUndefined();
  });
});
