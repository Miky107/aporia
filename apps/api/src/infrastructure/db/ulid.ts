import { randomBytes } from "node:crypto";
import type { Clock, IdGenerator } from "../../ports/runtime.js";

const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const ULID_LENGTH = 26;
const RANDOM_BITS = 80n;
const RANDOM_BYTES = 10;
const CHAR_BITS = 5n;
const CHAR_MASK = 31n;

function encode(value: bigint): string {
  let rest = value;
  let out = "";
  for (let index = 0; index < ULID_LENGTH; index += 1) {
    out = ALPHABET.charAt(Number(rest & CHAR_MASK)) + out;
    rest >>= CHAR_BITS;
  }
  return out;
}

function randomPart(): bigint {
  return BigInt(`0x${randomBytes(RANDOM_BYTES).toString("hex")}`);
}

/**
 * Crockford base32 ULID: 48-bit millisecond time + 80 random bits. Strictly increasing within one generator,
 * also inside the same millisecond (the previous value is incremented) and when the clock steps backwards.
 */
export function createUlidGenerator(clock: Clock): IdGenerator {
  let last = -1n;
  return {
    next: () => {
      const candidate = (BigInt(clock.now().getTime()) << RANDOM_BITS) | randomPart();
      last = candidate > last ? candidate : last + 1n;
      return encode(last);
    },
  };
}
