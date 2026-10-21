import { describe, expect, it } from "vitest";
import {
  ABSOLUTE_TTL_MS,
  IDLE_TTL_MS,
  TOUCH_INTERVAL_MS,
  isPersonalTokenUsable,
  isSessionLive,
  needsTouch,
  sessionWindow,
  slideIdleExpiry,
} from "./session-policy.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const T0 = new Date("2026-10-20T12:00:00.000Z");
const at = (ms: number): Date => new Date(T0.getTime() + ms);

describe("sessionWindow", () => {
  it("sets the idle and absolute expiries from the creation time", () => {
    const expiries = sessionWindow(T0);
    expect(expiries.idleExpiresAt.getTime() - T0.getTime()).toBe(14 * DAY_MS);
    expect(expiries.absoluteExpiresAt.getTime() - T0.getTime()).toBe(60 * DAY_MS);
  });
});

describe("slideIdleExpiry", () => {
  it("extends the idle expiry to now plus the idle TTL when that is before the absolute expiry", () => {
    const absolute = at(ABSOLUTE_TTL_MS);
    expect(slideIdleExpiry(at(DAY_MS), absolute)).toEqual(at(DAY_MS + IDLE_TTL_MS));
  });

  it("never exceeds the absolute expiry", () => {
    const absolute = at(20 * DAY_MS);
    expect(slideIdleExpiry(at(10 * DAY_MS), absolute)).toEqual(absolute);
  });
});

describe("isSessionLive", () => {
  const session = { revokedAt: null, ...sessionWindow(T0) };

  it("is true before both expiries when not revoked", () => {
    expect(isSessionLive(session, at(DAY_MS))).toBe(true);
  });

  it("is false when revoked", () => {
    expect(isSessionLive({ ...session, revokedAt: at(1000) }, at(DAY_MS))).toBe(false);
  });

  it("is false after the idle expiry", () => {
    expect(isSessionLive(session, at(IDLE_TTL_MS + 1))).toBe(false);
  });

  it("is false after the absolute expiry", () => {
    const longIdle = {
      revokedAt: null,
      idleExpiresAt: at(100 * DAY_MS),
      absoluteExpiresAt: at(60 * DAY_MS),
    };
    expect(isSessionLive(longIdle, at(60 * DAY_MS + 1))).toBe(false);
  });

  it("is false exactly at an expiry", () => {
    expect(isSessionLive(session, session.idleExpiresAt)).toBe(false);
  });
});

describe("needsTouch", () => {
  it("is false just before the touch interval", () => {
    expect(needsTouch(T0, at(TOUCH_INTERVAL_MS - 1))).toBe(false);
  });

  it("is true at exactly the touch interval", () => {
    expect(needsTouch(T0, at(5 * 60 * 1000))).toBe(true);
  });
});

describe("isPersonalTokenUsable", () => {
  const token = { revokedAt: null, expiresAt: at(90 * DAY_MS) };

  it("is true when not revoked and before expiry", () => {
    expect(isPersonalTokenUsable(token, at(DAY_MS))).toBe(true);
  });

  it("is false when revoked", () => {
    expect(isPersonalTokenUsable({ ...token, revokedAt: at(1000) }, at(DAY_MS))).toBe(false);
  });

  it("is false at or after expiry", () => {
    expect(isPersonalTokenUsable(token, token.expiresAt)).toBe(false);
    expect(isPersonalTokenUsable(token, at(91 * DAY_MS))).toBe(false);
  });
});
