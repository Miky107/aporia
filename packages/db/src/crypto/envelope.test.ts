import { describe, expect, it } from "vitest";
import { isEnvelope, open, seal } from "./envelope";
import type { FieldCipher } from "./field-cipher";
import { noopCipher } from "./noop-cipher";

const reverseCipher: FieldCipher = {
  passthrough: false,
  encrypt: (_learner, plaintext) =>
    Promise.resolve({ keyVersion: 7, ciphertext: Buffer.from(plaintext).reverse().toString("base64") }),
  decrypt: (_learner, field) => Promise.resolve(Buffer.from(field.ciphertext, "base64").reverse().toString()),
  shred: () => Promise.resolve(),
};

describe("field envelope", () => {
  it("passes values through untouched with the no-op cipher", async () => {
    const value = { a: 1 };
    expect(await seal(noopCipher, "l", value)).toBe(value);
    expect(await open(noopCipher, "l", value)).toBe(value);
  });

  it("round-trips through a real cipher and keeps the key version", async () => {
    const sealed = await seal(reverseCipher, "l", { secret: "x" });
    expect(isEnvelope(sealed)).toBe(true);
    expect(sealed).toMatchObject({ $enc: 1, k: 7 });
    expect(JSON.stringify(sealed)).not.toContain("secret");
    expect(await open(reverseCipher, "l", sealed)).toEqual({ secret: "x" });
  });

  it("leaves legacy plaintext rows readable", async () => {
    expect(await open(reverseCipher, "l", { plain: true })).toEqual({ plain: true });
  });
});
