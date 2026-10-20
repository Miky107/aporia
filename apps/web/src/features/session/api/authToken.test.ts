import { describe, expect, it } from "vitest";

import { authHeaders, resolveApiToken, withAccessToken } from "./authToken";

describe("resolveApiToken", () => {
  it("returns the trimmed token", () => {
    expect(resolveApiToken("  abc.def  ")).toBe("abc.def");
  });

  it.each([undefined, "", "   "])("treats %j as no token", (raw) => {
    expect(resolveApiToken(raw)).toBeUndefined();
  });
});

describe("authHeaders", () => {
  it("returns a bearer authorization header for a token", () => {
    expect(authHeaders("tok")).toEqual({ authorization: "Bearer tok" });
  });

  it("returns no headers without a token", () => {
    expect(authHeaders(undefined)).toEqual({});
  });
});

describe("withAccessToken", () => {
  it("appends access_token to a root-relative path", () => {
    expect(withAccessToken("/api/v1/sessions/s-1/stream", "tok")).toBe("/api/v1/sessions/s-1/stream?access_token=tok");
  });

  it("preserves existing query parameters", () => {
    expect(withAccessToken("/api/v1/x?lastSeq=4", "tok")).toBe("/api/v1/x?lastSeq=4&access_token=tok");
  });

  it("keeps the fragment after the query", () => {
    expect(withAccessToken("/api/v1/x?a=1#top", "tok")).toBe("/api/v1/x?a=1&access_token=tok#top");
  });

  it("appends to an absolute URL and keeps it absolute", () => {
    expect(withAccessToken("http://localhost:8787/v1/s", "tok")).toBe("http://localhost:8787/v1/s?access_token=tok");
  });

  it("replaces an existing access_token instead of duplicating it", () => {
    expect(withAccessToken("/api/v1/x?access_token=old&a=1", "new")).toBe("/api/v1/x?access_token=new&a=1");
  });

  it("encodes the token value", () => {
    expect(withAccessToken("/x", "a b&c")).toBe("/x?access_token=a+b%26c");
  });

  it("returns the URL unchanged without a token", () => {
    expect(withAccessToken("/api/v1/x?a=1", undefined)).toBe("/api/v1/x?a=1");
  });
});
