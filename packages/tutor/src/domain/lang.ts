/** Product languages: English is the default, Spanish the supported alternative. */
export const LANGS = ["en", "es"] as const;
export type Lang = (typeof LANGS)[number];

/** Used only when a request carries no language tag at all, or an unsupported one. */
export const DEFAULT_LANG: Lang = "en";

/** Primary subtag of a BCP-47 tag, lowercased (`es-MX` becomes `es`); empty when absent. */
export function baseLang(tag: string | undefined): string {
  return tag?.split("-")[0]?.toLowerCase() ?? "";
}

/** The supported language a tag resolves to; absent or unsupported tags resolve to the default. */
export function resolveLang(tag: string | undefined): Lang {
  const base = baseLang(tag);
  return (LANGS as readonly string[]).includes(base) ? (base as Lang) : DEFAULT_LANG;
}
