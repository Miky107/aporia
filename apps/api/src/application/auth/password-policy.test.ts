import { describe, expect, it } from "vitest";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, passwordIssues } from "./password-policy.js";

const EMAIL = "ana.perez@example.com";
const VALID_PASSPHRASE = "wind over the lake, quietly";

describe("passwordIssues", () => {
  it("flags a password of 11 characters as too short", () => {
    expect(passwordIssues("a".repeat(11), EMAIL)).toEqual(["too-short"]);
  });

  it("accepts a password of exactly 12 characters at the boundary", () => {
    expect(passwordIssues("x7#Kp2!mQz9w", EMAIL)).toEqual([]);
    expect(PASSWORD_MIN_LENGTH).toBe(12);
  });

  it("flags a password of 257 characters as too long", () => {
    expect(passwordIssues("a".repeat(PASSWORD_MAX_LENGTH + 1), EMAIL)).toEqual(["too-long"]);
  });

  it("flags a well-known common password", () => {
    expect(passwordIssues("password1234", EMAIL)).toEqual(["common"]);
  });

  it("matches the common list case-insensitively", () => {
    expect(passwordIssues("PassWord1234", EMAIL)).toEqual(["common"]);
  });

  it("flags a password that contains the email local part", () => {
    expect(passwordIssues("Ana.Perez-2026!", EMAIL)).toEqual(["contains-email"]);
  });

  it("does not flag a short email local part", () => {
    expect(passwordIssues("xxabcxxabcxx!", "abc@example.com")).toEqual([]);
  });

  it("accepts a valid long passphrase", () => {
    expect(passwordIssues(VALID_PASSPHRASE, EMAIL)).toEqual([]);
  });

  it("returns every issue found", () => {
    expect(passwordIssues("password", "password@example.com")).toEqual([
      "too-short",
      "common",
      "contains-email",
    ]);
  });

  it("counts code points, so 12 emoji are accepted and 11 are too short", () => {
    expect(passwordIssues("\u{1F511}".repeat(12), EMAIL)).toEqual([]);
    expect(passwordIssues("\u{1F511}".repeat(11), EMAIL)).toEqual(["too-short"]);
  });
});
