// Shared fixtures for the BYOK unit tests: the models.yaml catalog, a sealed memory vault, a hand-driven clock and
// stored credentials.
import { randomBytes } from "node:crypto";
import { MODELS, PROFILES, PROVIDERS } from "@aporia/core/generated";
import { catalogFromGenerated } from "@aporia/model-runtime";
import type { TierSource } from "../application/byok/tier-options.js";
import type { Keyring } from "../infrastructure/crypto/keyring.js";
import {
  createMemoryCredentialVault,
  type MemoryCredentialVault,
} from "../infrastructure/memory/credential-vault.js";
import type { StoredCredential } from "../ports/credential-vault.js";
import type { Clock } from "../ports/runtime.js";

export function byokSource(profile = "default"): TierSource {
  return {
    catalog: catalogFromGenerated(
      { models: MODELS, providers: PROVIDERS, profiles: PROFILES },
      { profile },
    ),
    profile,
  };
}

export interface ManualClock extends Clock {
  advance(ms: number): void;
}

export function manualClock(start = new Date("2026-10-21T10:00:00.000Z")): ManualClock {
  let nowMs = start.getTime();
  return {
    now: () => new Date(nowMs),
    advance: (ms) => {
      nowMs += ms;
    },
  };
}

export function memoryVault(clock: Clock = manualClock()): MemoryCredentialVault {
  const keyring: Keyring = { activeKeyId: "k1", keys: new Map([["k1", randomBytes(32)]]) };
  return createMemoryCredentialVault(keyring, () => clock.now());
}

/** A stored credential with test defaults: an untested `api_key` connection and no model picks. */
export function storedCredential(
  provider: string,
  overrides: Partial<StoredCredential> = {},
): StoredCredential {
  return {
    provider,
    apiKey: `sk-${provider}-test-key-0001`,
    baseUrl: undefined,
    auth: "api_key",
    status: "untested",
    models: {},
    createdAt: new Date("2026-10-01T00:00:00.000Z"),
    validatedAt: undefined,
    ...overrides,
  };
}
