import { en, type MessageKey } from "./en";
import { es } from "./es";

export type Locale = "en" | "es";
export type MessageParams = Readonly<Record<string, string | number>>;
export type Translator = (key: MessageKey, params?: MessageParams) => string;

export const DEFAULT_LOCALE: Locale = "en";

const CATALOGS: Readonly<Record<Locale, Readonly<Record<MessageKey, string>>>> = { es, en };

const PLACEHOLDER = /\{(\w+)\}/g;

/** Replaces `{name}` tokens; unknown tokens are kept so missing params are visible. */
export function interpolate(template: string, params: MessageParams = {}): string {
  return template.replace(PLACEHOLDER, (token: string, name: string) =>
    name in params ? String(params[name]) : token,
  );
}

export function createTranslator(locale: Locale = DEFAULT_LOCALE): Translator {
  const catalog = CATALOGS[locale];
  return (key, params) => interpolate(catalog[key], params);
}

/** The first preferred language that has a catalog, else the default. */
export function detectUiLocale(languages: readonly string[]): Locale {
  for (const tag of languages) {
    const primary = tag.toLowerCase().split("-")[0];
    if (isLocale(primary)) {
      return primary;
    }
  }
  return DEFAULT_LOCALE;
}

function isLocale(value: string | undefined): value is Locale {
  return value !== undefined && Object.hasOwn(CATALOGS, value);
}

function browserLanguages(): readonly string[] {
  if (typeof navigator === "undefined") {
    return [];
  }
  return navigator.languages.length > 0 ? navigator.languages : [navigator.language];
}

/** The interface language, from the browser's preferences. The tutor's language follows what the learner writes. */
export const UI_LOCALE: Locale = detectUiLocale(browserLanguages());

export const t: Translator = createTranslator(UI_LOCALE);
