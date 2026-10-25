// Locale and model-authored UI translations are project data. English fallback catalogs remain in code.
import type { ProjectLocalization } from "./types.js";
export class LocalizationError extends Error {}
export interface LocalizationChange {
  readonly locale?: string | undefined;
  readonly messages?: Readonly<Record<string, string>> | undefined;
}
/** Reuse translations only within the same locale; a language switch starts a fresh catalog. */
export function localize(
  current: ProjectLocalization,
  change: LocalizationChange,
): ProjectLocalization {
  const locale = change.locale ?? current.locale;
  if (locale === current.locale && change.messages === undefined) return current;
  const messages = { ...(locale === current.locale ? current.messages : {}), ...change.messages };
  if (Object.keys(messages).length > 200)
    throw new LocalizationError("UI message catalog exceeds 200 entries");
  if (locale === current.locale && sameMessages(current.messages ?? {}, messages)) return current;
  return { locale, ...(Object.keys(messages).length ? { messages } : {}) };
}
function sameMessages(
  a: Readonly<Record<string, string>>,
  b: Readonly<Record<string, string>>,
): boolean {
  return (
    Object.keys(a).length === Object.keys(b).length &&
    Object.entries(a).every(([key, value]) => b[key] === value)
  );
}

/** True for a well-formed BCP-47 tag (Intl refuses anything else). */
export function isLocaleTag(tag: string): boolean {
  try {
    return new Intl.Locale(tag).language.length > 0;
  } catch {
    return false;
  }
}
