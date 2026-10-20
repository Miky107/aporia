import { describe, expect, it } from "vitest";

import { MAX_RECONNECT_ATTEMPTS, reconnectDelayMs } from "./backoff";

describe("reconnectDelayMs", () => {
  it("doubles from 500 ms", () => {
    expect([1, 2, 3, 4].map(reconnectDelayMs)).toEqual([500, 1000, 2000, 4000]);
  });

  it("caps the delay at 8 s", () => {
    expect(reconnectDelayMs(6)).toBe(8000);
    expect(reconnectDelayMs(20)).toBe(8000);
  });

  it("treats attempt 0 like the first attempt", () => {
    expect(reconnectDelayMs(0)).toBe(500);
  });

  it("allows five retries", () => {
    expect(MAX_RECONNECT_ATTEMPTS).toBe(5);
  });
});
