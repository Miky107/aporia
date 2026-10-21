import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import type { FieldCipher } from "../crypto/field-cipher";

const IV_BYTES = 12;
const TAG_BYTES = 16;

// A real AES-256-GCM cipher with a random key per instance, bound to the learner id as associated data. Tests pass it
// to createRepositories so sealed columns hold ciphertext, exactly as production does with the vault-keyed cipher.
export function createTestCipher(): FieldCipher {
  const key = randomBytes(32);
  return {
    passthrough: false,
    encrypt: (learnerId, plaintext) => {
      const iv = randomBytes(IV_BYTES);
      const cipher = createCipheriv("aes-256-gcm", key, iv);
      cipher.setAAD(Buffer.from(learnerId, "utf8"));
      const body = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
      const sealed = Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
      return Promise.resolve({ keyVersion: 1, ciphertext: sealed });
    },
    decrypt: (learnerId, field) => {
      const bytes = Buffer.from(field.ciphertext, "base64");
      const decipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, IV_BYTES));
      decipher.setAAD(Buffer.from(learnerId, "utf8"));
      decipher.setAuthTag(bytes.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
      const body = bytes.subarray(IV_BYTES + TAG_BYTES);
      return Promise.resolve(
        Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8"),
      );
    },
    shred: () => Promise.resolve(),
  };
}
