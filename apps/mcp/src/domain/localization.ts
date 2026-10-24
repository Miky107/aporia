// Localization rules. The person's language is a BCP-47 tag stored on the project; it drives Intl formatting in the
// view, whose own strings stay English. Everything the person reads is authored by the model in that language, so the
// server ships and validates no translation.

/** True for a well-formed BCP-47 tag (Intl refuses anything else). */
export function isLocaleTag(tag: string): boolean {
  try {
    return new Intl.Locale(tag).language.length > 0;
  } catch {
    return false;
  }
}
