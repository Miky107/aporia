import { describe, expect, it } from "vitest";
import { sessionHash, sha256Hex, turnHash, turnTraceKey } from "./telemetry-keys.js";

const SESSION = "5f0c2a7e-1b7d-4c1e-9a55-2d9f8e7b6a10";
const TURN = "9b1e4d2c-7a3f-4e8b-8c21-0f6a5d4e3b29";

describe("telemetry keys", () => {
  it("hashes strings with SHA-256", () => {
    expect(sha256Hex("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });

  it("derives a 16-hex session hash that never equals the raw id", () => {
    const hash = sessionHash(SESSION);
    expect(hash).toMatch(/^[0-9a-f]{16}$/u);
    expect(hash).toBe(sha256Hex(SESSION).slice(0, 16));
    expect(SESSION).not.toContain(hash);
  });

  it("derives a 16-hex turn hash", () => {
    expect(turnHash(TURN)).toMatch(/^[0-9a-f]{16}$/u);
    expect(turnHash(TURN)).toBe(sha256Hex(TURN).slice(0, 16));
  });

  it("builds the turn trace key from session and turn ids", () => {
    expect(turnTraceKey(SESSION, TURN)).toBe(`${SESSION}:${TURN}`);
  });
});
