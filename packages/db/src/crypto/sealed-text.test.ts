import { describe, expect, it } from "vitest";
import type { FieldCipher, SealedField } from "./field-cipher";
import { noopCipher } from "./noop-cipher";
import { openText, sealText } from "./sealed-text";

const LEARNER = "11111111-1111-4111-8111-111111111111";
const OTHER_LEARNER = "22222222-2222-4222-8222-222222222222";

// Reversible stand-in cipher: base64 of "<learnerId>:<plaintext>" under key version 2. Opening with another
// learner's id fails, as a real per-learner key would.
function fakeCipher(): FieldCipher {
  return {
    passthrough: false,
    encrypt: (learnerId: string, plaintext: string) =>
      Promise.resolve({
        keyVersion: 2,
        ciphertext: Buffer.from(`${learnerId}:${plaintext}`).toString("base64"),
      }),
    decrypt: (learnerId: string, field: SealedField) => {
      const decoded = Buffer.from(field.ciphertext, "base64").toString("utf8");
      const prefix = `${learnerId}:`;
      return decoded.startsWith(prefix)
        ? Promise.resolve(decoded.slice(prefix.length))
        : Promise.reject(new Error("key mismatch"));
    },
    shred: () => Promise.resolve(),
  };
}

describe("sealText and openText", () => {
  it("round-trips through the passthrough cipher as a readable JSON wrapper", async () => {
    const stored = await sealText(noopCipher, LEARNER, "Repasa la regla de la cadena");

    expect(JSON.parse(stored)).toEqual({ text: "Repasa la regla de la cadena" });
    await expect(openText(noopCipher, LEARNER, stored)).resolves.toBe(
      "Repasa la regla de la cadena",
    );
  });

  it("stores an envelope without the plaintext when a real cipher is configured", async () => {
    const stored = await sealText(fakeCipher(), LEARNER, "secreto ¿qué?");

    expect(stored).not.toContain("secreto");
    expect(JSON.parse(stored)).toMatchObject({ $enc: 1, k: 2 });
    await expect(openText(fakeCipher(), LEARNER, stored)).resolves.toBe("secreto ¿qué?");
  });

  it("refuses to open a value sealed for another learner", async () => {
    const stored = await sealText(fakeCipher(), LEARNER, "privado");

    await expect(openText(fakeCipher(), OTHER_LEARNER, stored)).rejects.toThrow("key mismatch");
  });

  it("rejects stored values that are not a JSON object with a string text field", async () => {
    await expect(openText(noopCipher, LEARNER, '"plain"')).rejects.toThrow(TypeError);
    await expect(openText(noopCipher, LEARNER, "[1]")).rejects.toThrow(TypeError);
    await expect(openText(noopCipher, LEARNER, '{"other":1}')).rejects.toThrow(TypeError);
  });
});
