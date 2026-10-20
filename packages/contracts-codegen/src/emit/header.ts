import { sha256 } from "../io/hash.js";

/** Prepends the "GENERATED" banner with the sha256 of the body that follows it. */
export function withHeader(body: string): string {
  return [
    "// GENERATED — do not edit. Regenerate with `pnpm contracts:build`; source of truth is contracts/.",
    `// content-sha256: ${sha256(body)}`,
    "",
    body,
  ].join("\n");
}
