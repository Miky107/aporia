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

export const t: Translator = createTranslator();
