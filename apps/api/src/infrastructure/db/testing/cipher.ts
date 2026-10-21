import { randomBytes } from "node:crypto";
import type { FieldCipher } from "@aporia/db";
import { buildKeyring } from "../../crypto/keyring.js";
import { createVaultFieldCipher } from "../../crypto/field-cipher.js";

// The cipher db-mode tests pass explicitly: the same vault-keyed AES-GCM cipher production uses, with a random key.
export function createTestFieldCipher(): FieldCipher {
  return createVaultFieldCipher(buildKeyring(new Map([["test", randomBytes(32)]]), "test"));
}
