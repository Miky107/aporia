// Localization rules. The person's language is a BCP-47 tag stored on the project; the model translates the English
// catalog once per project and the server checks that every {placeholder} survives. Only Intl formatting depends on the
// locale: nothing in this file branches on a particular language.

const ENGLISH = "en";

/** True for a well-formed BCP-47 tag (Intl refuses anything else). */
export function isLocaleTag(tag: string): boolean {
  try {
    return new Intl.Locale(tag).language.length > 0;
  } catch {
    return false;
  }
}

/** The primary language subtag of a tag: `es` for `es-MX`. */
export const baseLanguage = (locale: string): string => new Intl.Locale(locale).language;

/** Whether the person's language needs a translated catalog. English never does, whatever the region. */
export const needsTranslation = (locale: string): boolean => baseLanguage(locale) !== ENGLISH;

/** The {placeholder} names a template uses, unique and sorted. */
export function placeholdersOf(template: string): string[] {
  const names = [...template.matchAll(/\{(\w+)\}/g)].flatMap((m) =>
    m[1] === undefined ? [] : [m[1]],
  );
  return [...new Set(names)].sort();
}

/** What the model receives with aporia_begin when the project's language needs a translation. */
export interface TranslateRequest {
  readonly locale: string;
  readonly instructions: string;
  readonly catalog: Readonly<Record<string, string>>;
}

/** The request that asks for every translation in one call to aporia_project. */
export const translateRequest = (
  locale: string,
  catalog: Readonly<Record<string, string>>,
): TranslateRequest => ({
  locale,
  instructions: `Translate each value of catalog into ${locale}. Keep every {placeholder} exactly as written, and keep the keys. Then call aporia_project once with messages set to the translated object. Keys you leave out keep the English text.`,
  catalog,
});

const problemOf = (
  key: string,
  value: unknown,
  catalog: Readonly<Record<string, string>>,
): string[] => {
  if (!Object.hasOwn(catalog, key))
    return [`"${key}" is not a message key; use the keys of the catalog`];
  if (typeof value !== "string" || value.trim() === "")
    return [`"${key}" must be a non-empty string`];
  const wanted = placeholdersOf(catalog[key] ?? "");
  const got = placeholdersOf(value);
  return [
    ...wanted
      .filter((name) => !got.includes(name))
      .map((name) => `"${key}" lost {${name}}; keep every placeholder as written`),
    ...got
      .filter((name) => !wanted.includes(name))
      .map((name) => `"${key}" adds {${name}}, which the English text does not have`),
  ];
};

/** Every reason the translations cannot be stored, one line each. Unknown keys and changed placeholders are refused. */
export function translationProblems(
  messages: Readonly<Record<string, unknown>>,
  catalog: Readonly<Record<string, string>>,
): string[] {
  return Object.entries(messages).flatMap(([key, value]) => problemOf(key, value, catalog));
}
