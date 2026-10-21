import { hash as argon2Hash, verify as argon2Verify, type Algorithm } from "@node-rs/argon2";
import type { Argon2Params } from "../../ports/auth-store.js";
import type { PasswordHasher } from "../../ports/password-hasher.js";

/** OWASP minimum for argon2id. Memory cost `m` is in KiB. */
export const OWASP_ARGON2_PARAMS: Argon2Params = { m: 19456, t: 2, p: 1 };

// Value of Algorithm.Argon2id in @node-rs/argon2. The ambient const enum cannot be referenced under
// verbatimModuleSyntax; the hash tests check the `$argon2id$` prefix, so a wrong value fails there.
// eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- see the comment above
const ARGON2ID = 2 as Algorithm;

function sameParams(a: Argon2Params, b: Argon2Params): boolean {
  return a.m === b.m && a.t === b.t && a.p === b.p;
}

export function createArgon2Hasher(params: Argon2Params = OWASP_ARGON2_PARAMS): PasswordHasher {
  return {
    async hash(password) {
      const encoded = await argon2Hash(password, {
        algorithm: ARGON2ID,
        memoryCost: params.m,
        timeCost: params.t,
        parallelism: params.p,
      });
      return { params: { ...params }, hash: encoded };
    },
    verify(encoded, password) {
      return argon2Verify(encoded, password);
    },
    needsRehash(candidate) {
      return !sameParams(candidate, OWASP_ARGON2_PARAMS);
    },
  };
}
