import type { FieldCipher } from "./field-cipher";

// Default adapter: stores plaintext. Fails loudly if it is ever asked to encrypt or decrypt, because that
// would mean sealed data reached a deployment without a real cipher.
export const noopCipher: FieldCipher = {
  passthrough: true,
  encrypt: () => Promise.reject(new Error("noopCipher cannot encrypt; configure a FieldCipher")),
  decrypt: () => Promise.reject(new Error("noopCipher cannot decrypt sealed data; configure a FieldCipher")),
  shred: () => Promise.resolve(),
};
