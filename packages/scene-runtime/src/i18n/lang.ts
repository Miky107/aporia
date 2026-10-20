/** Languages the scene runtime writes its own text in. Unknown tags resolve to the default. */
export const LANGS = ["en", "es"] as const;
export type Lang = (typeof LANGS)[number];
export const DEFAULT_LANG: Lang = "en";

const LOCALES: Readonly<Record<Lang, string>> = { en: "en-US", es: "es" };

/** Base-language resolution: `es-MX` and `es_ES` are `es`, anything unsupported is the default. O(1). */
export function resolveLang(tag: string | undefined): Lang {
  const base = (tag ?? "").split(/[-_]/)[0]?.toLowerCase() ?? "";
  return (LANGS as readonly string[]).includes(base) ? (base as Lang) : DEFAULT_LANG;
}

/** Intl locale used for number formatting in a language. */
export const localeOf = (lang: Lang): string => LOCALES[lang];
