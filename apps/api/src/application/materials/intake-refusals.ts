import type { UrlPolicy } from "../../ports/url-policy.js";
import { MaterialRejected } from "./errors.js";

const REF_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,199}$/u;

export function tooLarge(message: string): MaterialRejected {
  return new MaterialRejected("too-large", message);
}

function gitNotAllowed(
  message = "Only https repositories without credentials can be imported.",
): MaterialRejected {
  return new MaterialRejected("git-url-not-allowed", message);
}

export function parseGitUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw gitNotAllowed();
  }
  if (url.protocol !== "https:" || url.username !== "" || url.password !== "")
    throw gitNotAllowed();
  return url;
}

export function checkRef(ref: string | undefined): string | undefined {
  const trimmed = ref?.trim();
  if (trimmed === undefined || trimmed === "") return undefined;
  if (!REF_PATTERN.test(trimmed) || trimmed.includes("..")) {
    throw gitNotAllowed("The branch or tag name is not valid.");
  }
  return trimmed;
}

export async function refuseBlocked(url: URL, policy: UrlPolicy): Promise<void> {
  const violations = await policy.violations(url.href);
  if (violations.length > 0) {
    throw new MaterialRejected("url-blocked", "This address is not allowed.", violations);
  }
}
