// Crockford base32 (no I, L, O, U), 26 characters, first character limited to 0-7 (48-bit timestamp).
const ULID_PATTERN = /^[0-7][0-9A-HJKMNP-TV-Z]{25}$/;

export function isUlid(value: string): boolean {
  return ULID_PATTERN.test(value);
}

export function assertUlid(value: string): string {
  if (!isUlid(value)) {
    throw new RangeError(`Invalid ULID: "${value}"`);
  }
  return value;
}
