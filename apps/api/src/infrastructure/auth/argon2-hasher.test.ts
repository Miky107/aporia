import { beforeAll, describe, expect, it } from "vitest";
import { createArgon2Hasher, OWASP_ARGON2_PARAMS } from "./argon2-hasher.js";

const PASSWORD = "correct horse battery staple";
const hasher = createArgon2Hasher();

describe("createArgon2Hasher", () => {
  let encoded = "";

  beforeAll(async () => {
    encoded = (await hasher.hash(PASSWORD)).hash;
  });

  it("produces an argon2id PHC string with the OWASP parameters", () => {
    expect(encoded.startsWith("$argon2id$v=19$")).toBe(true);
    expect(encoded).toContain("m=19456,t=2,p=1");
  });

  it("verifies the right password and rejects a wrong one", async () => {
    await expect(hasher.verify(encoded, PASSWORD)).resolves.toBe(true);
    await expect(hasher.verify(encoded, "wrong horse battery staple")).resolves.toBe(false);
  });

  it("verifies a hash made with older parameters using the parameters stored in it", async () => {
    const older = createArgon2Hasher({ m: 8192, t: 1, p: 1 });
    const { hash } = await older.hash(PASSWORD);
    expect(hash).toContain("m=8192,t=1,p=1");
    await expect(hasher.verify(hash, PASSWORD)).resolves.toBe(true);
  });

  it("does not need a rehash for the OWASP parameters", () => {
    expect(hasher.needsRehash(OWASP_ARGON2_PARAMS)).toBe(false);
  });

  it("needs a rehash when the time cost differs", () => {
    expect(hasher.needsRehash({ m: 19456, t: 3, p: 1 })).toBe(true);
  });
});
