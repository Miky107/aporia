import { describe, expect, it } from "vitest";
import {
  PERSONAL_TOKEN_PREFIX,
  SESSION_TOKEN_PREFIX,
  fingerprint,
  hashToken,
  issueOneTimeSecret,
  issueToken,
  readPrefixedToken,
  safeEqual,
} from "./tokens.js";

const BODY_PATTERN = /^[A-Za-z0-9_-]{43}$/u;
const BODY_42 = "a".repeat(42);

describe("issueToken", () => {
  it("issues an aps_ session token with a 43-character base64url body", () => {
    const { token } = issueToken(SESSION_TOKEN_PREFIX);
    expect(token.startsWith("aps_")).toBe(true);
    expect(token).toHaveLength("aps_".length + 43);
    expect(BODY_PATTERN.test(token.slice(4))).toBe(true);
  });

  it("issues an apt_ personal token with a 43-character base64url body", () => {
    const { token } = issueToken(PERSONAL_TOKEN_PREFIX);
    expect(token.startsWith("apt_")).toBe(true);
    expect(token).toHaveLength("apt_".length + 43);
    expect(BODY_PATTERN.test(token.slice(4))).toBe(true);
  });

  it("hashes the full prefixed token to 32 bytes", () => {
    const { token, hash } = issueToken(SESSION_TOKEN_PREFIX);
    expect(hash).toHaveLength(32);
    expect(hash).toEqual(hashToken(token));
  });

  it("issues different tokens on each call", () => {
    expect(issueToken(SESSION_TOKEN_PREFIX).token).not.toBe(issueToken(SESSION_TOKEN_PREFIX).token);
  });
});

describe("issueOneTimeSecret", () => {
  it("issues an unprefixed 43-character secret whose hash matches", () => {
    const { token, hash } = issueOneTimeSecret();
    expect(token).toHaveLength(43);
    expect(BODY_PATTERN.test(token)).toBe(true);
    expect(hash).toHaveLength(32);
    expect(hash).toEqual(hashToken(token));
  });
});

describe("hashToken", () => {
  it("computes SHA-256 of the UTF-8 string", () => {
    expect(Buffer.from(hashToken("abc")).toString("hex")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });
});

describe("readPrefixedToken", () => {
  it("accepts a well-formed token with the expected prefix", () => {
    const { token } = issueToken(SESSION_TOKEN_PREFIX);
    expect(readPrefixedToken(token, SESSION_TOKEN_PREFIX)).toBe(token);
  });

  it("rejects a token with the wrong prefix", () => {
    const { token } = issueToken(SESSION_TOKEN_PREFIX);
    expect(readPrefixedToken(token, PERSONAL_TOKEN_PREFIX)).toBeUndefined();
  });

  it("rejects a body of 42 characters", () => {
    expect(readPrefixedToken(`aps_${BODY_42}`, SESSION_TOKEN_PREFIX)).toBeUndefined();
  });

  it("rejects a body containing + or /", () => {
    expect(readPrefixedToken(`aps_${BODY_42}+`, SESSION_TOKEN_PREFIX)).toBeUndefined();
    expect(readPrefixedToken(`aps_${BODY_42}/`, SESSION_TOKEN_PREFIX)).toBeUndefined();
  });

  it("rejects undefined", () => {
    expect(readPrefixedToken(undefined, SESSION_TOKEN_PREFIX)).toBeUndefined();
  });
});

describe("safeEqual", () => {
  it("is true for equal values", () => {
    expect(safeEqual("aps_same", "aps_same")).toBe(true);
  });

  it("is false for different values of the same length", () => {
    expect(safeEqual("aps_aaaa", "aps_bbbb")).toBe(false);
  });

  it("is false for different lengths", () => {
    expect(safeEqual("abc", "abcd")).toBe(false);
    expect(safeEqual("abcd", "abc")).toBe(false);
  });
});

describe("fingerprint", () => {
  it("is deterministic for the same key and value", () => {
    expect(fingerprint("key-one", "203.0.113.7")).toEqual(fingerprint("key-one", "203.0.113.7"));
  });

  it("differs across keys", () => {
    expect(fingerprint("key-one", "203.0.113.7")).not.toEqual(
      fingerprint("key-two", "203.0.113.7"),
    );
  });

  it("is 32 bytes and differs from the raw value", () => {
    const digest = fingerprint("key-one", "203.0.113.7");
    expect(digest).toHaveLength(32);
    expect(digest).not.toEqual(hashToken("203.0.113.7"));
  });
});
