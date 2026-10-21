import { randomBytes } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import type { Logger } from "../../ports/observability.js";

/*
 * Keyring of the BYOK credential vault: 32-byte keys identified by keyId. One key is active and seals new values;
 * every key in the ring opens. Settings (see docs/engineering/credential-vault.md):
 *   APORIA_VAULT_KEYS            keyId:base64key entries, separated by commas or whitespace
 *   APORIA_VAULT_KEY_FILE        a file with the same entries; use it instead of APORIA_VAULT_KEYS, not both
 *   APORIA_VAULT_ACTIVE_KEY_ID   the keyId that seals; optional when the ring holds exactly one key
 * Key material is never logged and never echoed in an error message.
 */

export const KEY_BYTES = 32;
const KEY_ID = /^[A-Za-z0-9_-]{1,64}$/u;
const BASE64 = /^[A-Za-z0-9+/_-]+={0,2}$/u;
const GROUP_OR_OTHER_BITS = 0o077;
const EPHEMERAL_KEY_ID = "ephemeral";

export interface Keyring {
  readonly activeKeyId: string;
  readonly keys: ReadonlyMap<string, Buffer>;
}

export interface VaultKeySettings {
  readonly APORIA_VAULT_KEYS?: string | undefined;
  readonly APORIA_VAULT_KEY_FILE?: string | undefined;
  readonly APORIA_VAULT_ACTIVE_KEY_ID?: string | undefined;
}

function parseKeyEntry(entry: string, label: string): [string, Buffer] {
  const separator = entry.indexOf(":");
  if (separator <= 0) throw new Error(`${label} must have the form keyId:base64key`);
  const keyId = entry.slice(0, separator);
  const encoded = entry.slice(separator + 1);
  if (!KEY_ID.test(keyId))
    throw new Error(`${label} has an invalid key id; use 1 to 64 letters, digits, "_" or "-"`);
  const material = Buffer.from(encoded, "base64");
  if (!BASE64.test(encoded) || material.length !== KEY_BYTES) {
    throw new Error(`${label} must hold a ${String(KEY_BYTES)}-byte key in base64`);
  }
  return [keyId, material];
}

/** Parses "keyId:base64key" entries. Errors name an entry by position, so key text never reaches a message. */
export function parseKeyList(raw: string, source: string): Map<string, Buffer> {
  const keys = new Map<string, Buffer>();
  const entries = raw.split(/[\s,]+/u).filter((entry) => entry !== "");
  entries.forEach((entry, index) => {
    const label = `${source} entry ${String(index + 1)}`;
    const [keyId, material] = parseKeyEntry(entry, label);
    if (keys.has(keyId)) throw new Error(`${label} repeats the key id of an earlier entry`);
    keys.set(keyId, material);
  });
  return keys;
}

/** Validates the ring and picks the active key. With exactly one key the active id may be omitted. */
export function buildKeyring(
  keys: ReadonlyMap<string, Buffer>,
  activeKeyId: string | undefined,
): Keyring {
  const ids = [...keys.keys()];
  if (ids.length === 0) throw new Error("the credential vault keyring is empty");
  if ([...keys.values()].some((key) => key.length !== KEY_BYTES))
    throw new Error(`every vault key must be ${String(KEY_BYTES)} bytes`);
  const active = activeKeyId ?? (ids.length === 1 ? ids[0] : undefined);
  if (active === undefined)
    throw new Error(
      "APORIA_VAULT_ACTIVE_KEY_ID is required when the keyring holds more than one key",
    );
  if (!keys.has(active))
    throw new Error("APORIA_VAULT_ACTIVE_KEY_ID does not match a configured key id");
  return { activeKeyId: active, keys };
}

/** Reads a key file. Warns when group or other users can read it; the content is returned, never logged. */
export function readKeyFile(path: string, logger: Logger): string {
  const mode = statSync(path).mode;
  if ((mode & GROUP_OR_OTHER_BITS) !== 0) {
    logger.warn(
      { path, mode: (mode & 0o777).toString(8) },
      "vault key file is readable by group or other users; restrict it with chmod 600",
    );
  }
  return readFileSync(path, "utf8");
}

function configuredKeyring(settings: VaultKeySettings, logger: Logger): Keyring | undefined {
  const {
    APORIA_VAULT_KEYS: inline,
    APORIA_VAULT_KEY_FILE: file,
    APORIA_VAULT_ACTIVE_KEY_ID: activeKeyId,
  } = settings;
  if (inline !== undefined && file !== undefined)
    throw new Error("set APORIA_VAULT_KEYS or APORIA_VAULT_KEY_FILE, not both");
  if (inline !== undefined)
    return buildKeyring(parseKeyList(inline, "APORIA_VAULT_KEYS"), activeKeyId);
  if (file !== undefined)
    return buildKeyring(
      parseKeyList(readKeyFile(file, logger), "APORIA_VAULT_KEY_FILE"),
      activeKeyId,
    );
  return undefined;
}

/** Memory persistence: the configured keys, or a random key that lasts for this process only. */
export function resolveMemoryKeyring(settings: VaultKeySettings, logger: Logger): Keyring {
  const configured = configuredKeyring(settings, logger);
  if (configured !== undefined) return configured;
  logger.warn(
    {},
    "credential vault has no keys; using an ephemeral key, so stored provider keys vanish on restart",
  );
  return {
    activeKeyId: EPHEMERAL_KEY_ID,
    keys: new Map([[EPHEMERAL_KEY_ID, randomBytes(KEY_BYTES)]]),
  };
}

/** Database persistence: the configured keys, or undefined, in which case the vault refuses to store credentials. */
export function resolveDbKeyring(settings: VaultKeySettings, logger: Logger): Keyring | undefined {
  const configured = configuredKeyring(settings, logger);
  if (configured === undefined) {
    logger.warn(
      {},
      "credential vault has no keys; provider keys cannot be stored until APORIA_VAULT_KEYS or APORIA_VAULT_KEY_FILE is set",
    );
  }
  return configured;
}

/** The dev-only escape hatch for db mode without vault keys. Never honoured in production. */
export interface PlaintextFallbackSettings {
  readonly NODE_ENV: string;
  readonly APORIA_DEV_PLAINTEXT_FIELDS?: boolean | undefined;
}

export type DbCipherChoice =
  { readonly kind: "vault"; readonly keyring: Keyring } | { readonly kind: "plaintext-dev" };

/**
 * Db mode must have a vault key: it seals every learner content column, and the credential vault needs it too. Without
 * one startup fails, unless APORIA_DEV_PLAINTEXT_FIELDS=true outside production, which stores those columns in plaintext
 * and says so at error level. The decision is returned rather than applied, so the caller builds the cipher.
 */
export function resolveDbCipherChoice(
  settings: VaultKeySettings & PlaintextFallbackSettings,
  logger: Logger,
): DbCipherChoice {
  const configured = configuredKeyring(settings, logger);
  if (configured !== undefined) return { kind: "vault", keyring: configured };
  if (settings.APORIA_DEV_PLAINTEXT_FIELDS === true && settings.NODE_ENV !== "production") {
    logger.error(
      {},
      "SECURITY: no vault key is configured and APORIA_DEV_PLAINTEXT_FIELDS=true. Learner content is stored in PLAINTEXT. Local development only; never use this with real data",
    );
    return { kind: "plaintext-dev" };
  }
  throw new Error(
    "db persistence needs a vault key to seal learner content: set APORIA_VAULT_KEYS or APORIA_VAULT_KEY_FILE (see docs/engineering/credential-vault.md). For throwaway local development only, APORIA_DEV_PLAINTEXT_FIELDS=true stores the content in plaintext",
  );
}
