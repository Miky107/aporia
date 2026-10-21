import { COMMON_PASSWORDS } from "./common-passwords.js";

// Local password rules (ADR-037 section 5). No network calls: the common list is bundled.
export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 256;

const EMAIL_LOCAL_PART_MIN_LENGTH = 4;

export type PasswordIssue = "too-short" | "too-long" | "common" | "contains-email";

/** Length is counted in code points (Array.from iterates code points), so an emoji counts as one character. */
function lengthIssue(password: string): PasswordIssue | undefined {
  const length = Array.from(password).length;
  if (length < PASSWORD_MIN_LENGTH) return "too-short";
  if (length > PASSWORD_MAX_LENGTH) return "too-long";
  return undefined;
}

function containsEmailLocalPart(lowerPassword: string, email: string): boolean {
  const localPart = (email.split("@")[0] ?? "").toLowerCase();
  return localPart.length >= EMAIL_LOCAL_PART_MIN_LENGTH && lowerPassword.includes(localPart);
}

/** Returns every issue found; an empty array means the password is acceptable. */
export function passwordIssues(password: string, email: string): readonly PasswordIssue[] {
  const lower = password.toLowerCase();
  const candidates: readonly (PasswordIssue | undefined)[] = [
    lengthIssue(password),
    COMMON_PASSWORDS.has(lower) ? "common" : undefined,
    containsEmailLocalPart(lower, email) ? "contains-email" : undefined,
  ];
  return candidates.filter((issue): issue is PasswordIssue => issue !== undefined);
}
