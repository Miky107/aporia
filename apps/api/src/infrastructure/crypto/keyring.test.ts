import { randomBytes } from "node:crypto";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { LogFields, Logger } from "../../ports/observability.js";
import {
  buildKeyring,
  parseKeyList,
  resolveDbCipherChoice,
  resolveDbKeyring,
  resolveMemoryKeyring,
} from "./keyring.js";

interface Recorded {
  readonly fields: LogFields;
  readonly message: string;
}

interface RecordingLogger extends Logger {
  readonly warnings: Recorded[];
  readonly errors: Recorded[];
}

function recordingLogger(): RecordingLogger {
  const warnings: Recorded[] = [];
  const errors: Recorded[] = [];
  return {
    debug: () => undefined,
    info: () => undefined,
    error: (fields, message) => {
      errors.push({ fields, message });
    },
    warn: (fields, message) => {
      warnings.push({ fields, message });
    },
    warnings,
    errors,
  };
}

function encodedKey(): string {
  return randomBytes(32).toString("base64");
}

function entry(keyId: string): string {
  return `${keyId}:${encodedKey()}`;
}

function messageOf(action: () => unknown): string {
  try {
    action();
    return "";
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

describe("parseKeyList", () => {
  it("accepts entries separated by commas or whitespace", () => {
    const raw = `${entry("k1")},${entry("k2")}\n${entry("k3")}  ${entry("k4")}`;
    const keys = parseKeyList(raw, "APORIA_VAULT_KEYS");
    expect([...keys.keys()]).toEqual(["k1", "k2", "k3", "k4"]);
    for (const material of keys.values()) expect(material).toHaveLength(32);
  });

  it("rejects a key that is not 32 bytes", () => {
    const short = randomBytes(16).toString("base64");
    expect(() => parseKeyList(`k1:${short}`, "APORIA_VAULT_KEYS")).toThrow(
      /must hold a 32-byte key in base64/,
    );
  });

  it("rejects an entry without a key id separator", () => {
    expect(() => parseKeyList(encodedKey(), "APORIA_VAULT_KEYS")).toThrow(
      /must have the form keyId:base64key/,
    );
  });

  it("rejects an invalid key id", () => {
    expect(() => parseKeyList(entry("bad.id"), "APORIA_VAULT_KEYS")).toThrow(/invalid key id/);
  });

  it("rejects a repeated key id", () => {
    expect(() => parseKeyList(`${entry("k1")} ${entry("k1")}`, "APORIA_VAULT_KEYS")).toThrow(
      /repeats the key id/,
    );
  });

  it("never echoes key text in an error", () => {
    const secret = randomBytes(16).toString("base64");
    const message = messageOf(() => parseKeyList(`k1:${secret}`, "APORIA_VAULT_KEYS"));
    expect(message).toMatch(/APORIA_VAULT_KEYS entry 1/);
    expect(message).not.toContain(secret);
  });
});

describe("buildKeyring", () => {
  it("lets a single key omit the active key id", () => {
    const keys = parseKeyList(entry("k1"), "APORIA_VAULT_KEYS");
    expect(buildKeyring(keys, undefined).activeKeyId).toBe("k1");
  });

  it("requires the active key id when several keys are configured", () => {
    const keys = parseKeyList(`${entry("k1")},${entry("k2")}`, "APORIA_VAULT_KEYS");
    expect(() => buildKeyring(keys, undefined)).toThrow(/APORIA_VAULT_ACTIVE_KEY_ID is required/);
  });

  it("requires the active key id to name a configured key", () => {
    const keys = parseKeyList(entry("k1"), "APORIA_VAULT_KEYS");
    expect(() => buildKeyring(keys, "k9")).toThrow(/does not match a configured key id/);
  });

  it("rejects an empty ring", () => {
    expect(() => buildKeyring(new Map(), undefined)).toThrow(/keyring is empty/);
  });
});

describe("resolveMemoryKeyring", () => {
  it("uses the configured keys without a warning", () => {
    const logger = recordingLogger();
    const ring = resolveMemoryKeyring({ APORIA_VAULT_KEYS: entry("k1") }, logger);
    expect(ring.activeKeyId).toBe("k1");
    expect(logger.warnings).toHaveLength(0);
  });

  it("falls back to an ephemeral key and warns that stored keys vanish on restart", () => {
    const logger = recordingLogger();
    const ring = resolveMemoryKeyring({}, logger);
    expect(ring.keys.size).toBe(1);
    expect(logger.warnings).toHaveLength(1);
    expect(logger.warnings[0]?.message).toMatch(/vanish on restart/);
  });
});

describe("resolveDbKeyring", () => {
  it("returns undefined and warns when no keys are configured", () => {
    const logger = recordingLogger();
    expect(resolveDbKeyring({}, logger)).toBeUndefined();
    expect(logger.warnings).toHaveLength(1);
  });

  it("returns the configured ring", () => {
    const ring = resolveDbKeyring({ APORIA_VAULT_KEYS: entry("k1") }, recordingLogger());
    expect(ring?.activeKeyId).toBe("k1");
  });

  it("rejects inline keys and a key file set together", () => {
    const settings = { APORIA_VAULT_KEYS: entry("k1"), APORIA_VAULT_KEY_FILE: "/unused" };
    expect(() => resolveDbKeyring(settings, recordingLogger())).toThrow(/not both/);
  });
});

describe("key file", () => {
  let dir = "";

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "aporia-vault-keys-"));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  function keyFile(mode: number): string {
    const path = join(dir, "vault.keys");
    writeFileSync(path, `k1:${encodedKey()}\n`);
    chmodSync(path, mode);
    return path;
  }

  it("reads keys from an owner-only file without a warning", () => {
    const logger = recordingLogger();
    const ring = resolveDbKeyring({ APORIA_VAULT_KEY_FILE: keyFile(0o600) }, logger);
    expect(ring?.activeKeyId).toBe("k1");
    expect(logger.warnings).toHaveLength(0);
  });

  it("warns, without key material, when group or other users can read the file", () => {
    const logger = recordingLogger();
    const path = keyFile(0o644);
    const ring = resolveDbKeyring({ APORIA_VAULT_KEY_FILE: path }, logger);
    expect(ring?.activeKeyId).toBe("k1");
    expect(logger.warnings).toHaveLength(1);
    expect(logger.warnings[0]?.message).toMatch(/chmod 600/);
    expect(logger.warnings[0]?.fields).toMatchObject({ path, mode: "644" });
    const secret = readFileSync(path, "utf8").trim().slice("k1:".length);
    expect(JSON.stringify(logger.warnings)).not.toContain(secret);
  });
});

describe("resolveDbCipherChoice", () => {
  const key = `k1:${randomBytes(32).toString("base64")}`;

  it("fails fast without a vault key", () => {
    expect(() => resolveDbCipherChoice({ NODE_ENV: "development" }, recordingLogger())).toThrow(
      /vault key/,
    );
  });

  it("ignores the plaintext flag in production", () => {
    expect(() =>
      resolveDbCipherChoice(
        { NODE_ENV: "production", APORIA_DEV_PLAINTEXT_FIELDS: true },
        recordingLogger(),
      ),
    ).toThrow(/vault key/);
  });

  it("allows plaintext only through the explicit dev flag, and says so", () => {
    const logger = recordingLogger();
    expect(
      resolveDbCipherChoice({ NODE_ENV: "development", APORIA_DEV_PLAINTEXT_FIELDS: true }, logger),
    ).toEqual({ kind: "plaintext-dev" });
    expect(logger.errors).toHaveLength(1);
  });

  it("uses the vault whenever a key is configured", () => {
    expect(
      resolveDbCipherChoice({ NODE_ENV: "production", APORIA_VAULT_KEYS: key }, recordingLogger())
        .kind,
    ).toBe("vault");
  });
});
