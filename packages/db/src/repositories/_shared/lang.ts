// BCP-47 language tags for threads, summaries and review prompts. Validated here, not by a check constraint.
const LANG_PATTERN = /^[a-z]{2,3}(-[A-Za-z0-9]{1,8})*$/;
const LANG_MAX_LENGTH = 35;

export function isLangTag(value: string): boolean {
  return value.length <= LANG_MAX_LENGTH && LANG_PATTERN.test(value);
}

export function assertLangTag(value: string): string {
  if (!isLangTag(value)) {
    throw new RangeError("lang must be a BCP-47 tag such as en or es-MX");
  }
  return value;
}
