import { beforeEach, describe, expect, it } from "vitest";

import { readOAuthReturn, rememberOAuthStart, withoutOAuthParams } from "./oauthReturn";

const SETTINGS = "https://app.aporia.example/settings";
const PENDING_KEY = "aporia.oauth.pending";

describe("OAuth return", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  it("pairs the returned code with the provider and state this tab kept, once", () => {
    rememberOAuthStart("openrouter", "state-1", window.sessionStorage);
    expect(readOAuthReturn(`${SETTINGS}?code=c1`, window.sessionStorage)).toEqual({
      kind: "callback",
      provider: "openrouter",
      code: "c1",
      state: "state-1",
    });
    expect(readOAuthReturn(`${SETTINGS}?code=c1`, window.sessionStorage)).toEqual({
      kind: "stale",
    });
  });

  it("accepts an echoed state only when it matches", () => {
    rememberOAuthStart("openrouter", "state-1", window.sessionStorage);
    expect(readOAuthReturn(`${SETTINGS}?code=c1&state=other`, window.sessionStorage)).toEqual({
      kind: "stale",
    });
    rememberOAuthStart("openrouter", "state-2", window.sessionStorage);
    expect(
      readOAuthReturn(`${SETTINGS}?code=c2&state=state-2`, window.sessionStorage),
    ).toMatchObject({ kind: "callback", state: "state-2" });
  });

  it("treats a kept start for a provider without OAuth sign-in, or a garbled one, as stale", () => {
    rememberOAuthStart("anthropic", "state-1", window.sessionStorage);
    expect(readOAuthReturn(`${SETTINGS}?code=c1`, window.sessionStorage)).toEqual({
      kind: "stale",
    });
    window.sessionStorage.setItem(PENDING_KEY, "{not json");
    expect(readOAuthReturn(`${SETTINGS}?code=c1`, window.sessionStorage)).toEqual({
      kind: "stale",
    });
    expect(window.sessionStorage.getItem(PENDING_KEY)).toBeNull();
  });

  it("ignores an address without a code and keeps the stored start", () => {
    rememberOAuthStart("openrouter", "state-1", window.sessionStorage);
    expect(readOAuthReturn(SETTINGS, window.sessionStorage)).toEqual({ kind: "none" });
    expect(window.sessionStorage.length).toBe(1);
  });

  it("drops the OAuth parameters and keeps the rest of the address", () => {
    expect(withoutOAuthParams(`${SETTINGS}?code=c1&state=s&tab=models#models`)).toBe(
      "/settings?tab=models#models",
    );
  });
});
