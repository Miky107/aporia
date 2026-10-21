import { describe, expect, it } from "vitest";
import {
  OAUTH_TRANSACTION_TTL_MS,
  openTransaction,
  pkceChallenge,
  pkceVerifier,
  randomState,
  sanitizeNext,
  sealTransaction,
  startTransaction,
  type OAuthTransaction,
} from "./oauth-flow.js";

const SECRET = "test-oauth-transaction-secret-0123456789";
const NOW = Date.UTC(2026, 9, 20, 12, 0, 0);

const transaction: OAuthTransaction = {
  provider: "google",
  state: "state-value",
  nonce: "nonce-value",
  codeVerifier: "verifier-value",
  next: "/threads/1",
  expiresAtMs: NOW + OAUTH_TRANSACTION_TTL_MS,
};

/** Re-encodes the JSON payload of a sealed transaction while keeping the original MAC. */
function withPayload(sealed: string, change: Record<string, unknown>): string {
  const [version = "", payload = "", mac = ""] = sealed.split(".");
  const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Record<
    string,
    unknown
  >;
  const forged = Buffer.from(JSON.stringify({ ...decoded, ...change }), "utf8").toString(
    "base64url",
  );
  return `${version}.${forged}.${mac}`;
}

describe("PKCE", () => {
  it("matches the RFC 7636 appendix B vector", () => {
    const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
    expect(pkceChallenge(verifier)).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
  });

  it("generates 43-character base64url verifiers that differ on each call", () => {
    const first = pkceVerifier();
    expect(first).toMatch(/^[A-Za-z0-9_-]{43}$/u);
    expect(pkceVerifier()).not.toBe(first);
  });

  it("generates 43-character base64url states", () => {
    expect(randomState()).toMatch(/^[A-Za-z0-9_-]{43}$/u);
  });
});

describe("sealTransaction and openTransaction", () => {
  it("round-trips a transaction before it expires", () => {
    const sealed = sealTransaction(transaction, SECRET);
    expect(sealed.startsWith("v1.")).toBe(true);
    expect(openTransaction(sealed, SECRET, NOW)).toEqual(transaction);
  });

  it("rejects a tampered payload", () => {
    const sealed = sealTransaction(transaction, SECRET);
    expect(
      openTransaction(withPayload(sealed, { provider: "github" }), SECRET, NOW),
    ).toBeUndefined();
  });

  it("rejects a seal made with another secret", () => {
    const sealed = sealTransaction(transaction, "another-secret-another-secret-123456");
    expect(openTransaction(sealed, SECRET, NOW)).toBeUndefined();
  });

  it("rejects an expired transaction and accepts one just before expiry", () => {
    const sealed = sealTransaction(transaction, SECRET);
    expect(openTransaction(sealed, SECRET, transaction.expiresAtMs)).toBeUndefined();
    expect(openTransaction(sealed, SECRET, transaction.expiresAtMs - 1)).toEqual(transaction);
  });

  it.each([
    ["a missing cookie", undefined],
    ["an empty string", ""],
    ["a value without segments", "garbage"],
    ["an unknown version", `v2.${sealTransaction(transaction, SECRET).slice(3)}`],
    ["an extra segment", `${sealTransaction(transaction, SECRET)}.extra`],
  ])("returns undefined for %s", (_label, sealed) => {
    expect(openTransaction(sealed, SECRET, NOW)).toBeUndefined();
  });

  it("rejects a validly signed payload that does not match the transaction shape", () => {
    const sealed = sealTransaction({ ...transaction, provider: "facebook" as "google" }, SECRET);
    expect(openTransaction(sealed, SECRET, NOW)).toBeUndefined();
  });
});

describe("sanitizeNext", () => {
  it.each([
    ["/threads/1", "/threads/1"],
    ["/", "/"],
    ["//evil.com", "/"],
    ["https://evil.com", "/"],
    ["/\\evil", "/"],
    [undefined, "/"],
    ["/a\nb", "/"],
    ["/a\u0000b", "/"],
    ["relative/path", "/"],
  ])("sanitizes %j to %j", (input, expected) => {
    expect(sanitizeNext(input)).toBe(expected);
  });
});

describe("startTransaction", () => {
  it("sets the TTL, sanitizes next and derives the challenge from the verifier", () => {
    const started = startTransaction("github", "https://evil.com", NOW);
    expect(started.transaction.provider).toBe("github");
    expect(started.transaction.next).toBe("/");
    expect(started.transaction.expiresAtMs).toBe(NOW + OAUTH_TRANSACTION_TTL_MS);
    expect(started.codeChallenge).toBe(pkceChallenge(started.transaction.codeVerifier));
  });

  it("generates distinct state and nonce values", () => {
    const { transaction: tx } = startTransaction("google", "/threads/1", NOW);
    expect(tx.state).toHaveLength(43);
    expect(tx.nonce).toHaveLength(43);
    expect(tx.state).not.toBe(tx.nonce);
    expect(tx.next).toBe("/threads/1");
  });

  it("opens again after sealing with the generated transaction", () => {
    const { transaction: tx } = startTransaction("google", undefined, NOW);
    expect(openTransaction(sealTransaction(tx, SECRET), SECRET, NOW)).toEqual(tx);
  });
});
