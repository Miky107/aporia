// Localization rules. The person's language is a BCP-47 tag stored on the project; it selects the catalog the server
// ships for the view's own strings (scenes/catalogs.ts) and drives Intl formatting. The model translates nothing.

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

/** The {placeholder} slots a template uses (`{n}`, `{nodes.length}`, `{range[0]}`), unique and sorted. */
export function placeholdersOf(template: string): string[] {
  const names = [...template.matchAll(/\{([\w.[\]]+)\}/g)].flatMap((m) =>
    m[1] === undefined ? [] : [m[1]],
  );
  return [...new Set(names)].sort();
}

const problemOf = (
  key: string,
  value: unknown,
  catalog: Readonly<Record<string, string>>,
): string[] => {
  if (!Object.hasOwn(catalog, key)) return [`"${key}" is not a key of the English catalog`];
  if (typeof value !== "string" || value.trim() === "")
    return [`"${key}" must be a non-empty string`];
  const wanted = placeholdersOf(catalog[key] ?? "");
  const got = placeholdersOf(value);
  return [
    ...wanted.filter((name) => !got.includes(name)).map((name) => `"${key}" lost {${name}}`),
    ...got
      .filter((name) => !wanted.includes(name))
      .map((name) => `"${key}" adds {${name}}, which the English text does not have`),
  ];
};

/** Every way a translated catalog strays from the English one: unknown keys, empty values, changed placeholders. */
export function catalogProblems(
  messages: Readonly<Record<string, unknown>>,
  catalog: Readonly<Record<string, string>>,
): string[] {
  return Object.entries(messages).flatMap(([key, value]) => problemOf(key, value, catalog));
}
