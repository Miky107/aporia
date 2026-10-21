import type { FieldCipher } from "@aporia/db";
import { openEnvelope, sealEnvelope } from "./envelope.js";
import type { Keyring } from "./keyring.js";

/** Version of the sealed-field format stored in `SealedField.keyVersion`. The envelope itself names the vault key. */
export const FIELD_FORMAT_VERSION = 1;

const aadFor = (learnerId: string): Buffer => Buffer.from(`aporia.field.v1:${learnerId}`, "utf8");

/**
 * The cipher behind every sealed column in db mode (event payloads, moment specs, graph bodies, notebook and review text):
 * AES-256-GCM under the vault's active key, with the learner id as associated data so a value sealed for one learner
 * does not open for another. Keys rotate through the keyring: the active key seals and every key in the ring opens.
 *
 * `shred` is a no-op. The vault keys are shared by every learner, so one learner's data cannot be made unreadable by
 * destroying a key; erasure deletes the rows instead (ADR-041, "Pendiente de decisión").
 */
export function createVaultFieldCipher(keyring: Keyring): FieldCipher {
  return {
    passthrough: false,
    encrypt: (learnerId, plaintext) =>
      Promise.resolve().then(() => ({
        keyVersion: FIELD_FORMAT_VERSION,
        ciphertext: sealEnvelope(keyring, aadFor(learnerId), Buffer.from(plaintext, "utf8")),
      })),
    decrypt: (learnerId, field) =>
      Promise.resolve().then(() =>
        openEnvelope(keyring, aadFor(learnerId), field.ciphertext).toString("utf8"),
      ),
    shred: () => Promise.resolve(),
  };
}
