import type { Argon2Params } from "./auth-store.js";

// Password hashing port (ADR-037 section 5). Adapters own the algorithm and its parameters.
export interface PasswordHasher {
  hash(password: string): Promise<{ readonly params: Argon2Params; readonly hash: string }>;
  /** Verifies with the parameters stored inside the hash, so older hashes keep working. */
  verify(hash: string, password: string): Promise<boolean>;
  /** True when a stored hash was produced with parameters below the current policy. */
  needsRehash(params: Argon2Params): boolean;
}
