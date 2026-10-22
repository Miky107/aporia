import type { Text } from "../api.js";
import { MESSAGES } from "./messages.js";

export type Params = Readonly<Record<string, string | number>>;

export interface Translator {
  /** The message for `key` with `{name}` placeholders filled from `params`; numbers are formatted for the locale. */
  t(key: string, params?: Params): string;
  /** The message for `key` chosen by the plural category of `count` (`key.one`, `key.other`, ...). */
  plural(key: string, count: number, params?: Params): string;
  /** `value` formatted for the locale. */
  number(value: number): string;
  /** `items` joined as a locale-aware list ("a, b and c"). */
  list(items: readonly string[]): string;
}

interface Formats {
  readonly number: Intl.NumberFormat;
  readonly plural: Intl.PluralRules;
  readonly list: Intl.ListFormat;
}

const FALLBACK_LOCALE = "en";
const PLACEHOLDER = /\{(\w+)\}/g;
const formats = new Map<string, Formats>();

/** O(1) The locale's canonical tag when it is valid and supported, otherwise "en". */
function resolvedLocale(locale: string): string {
  try {
    const [tag] = Intl.getCanonicalLocales(locale);
    return tag !== undefined && Intl.NumberFormat.supportedLocalesOf(tag).length > 0
      ? tag
      : FALLBACK_LOCALE;
  } catch {
    return FALLBACK_LOCALE;
  }
}

/** O(1) Formatters for a locale, created once per resolved tag and reused by every translator. */
function formatsFor(locale: string): Formats {
  const tag = resolvedLocale(locale);
  const cached = formats.get(tag);
  if (cached !== undefined) return cached;
  const made: Formats = {
    number: new Intl.NumberFormat(tag),
    plural: new Intl.PluralRules(tag),
    list: new Intl.ListFormat(tag, { style: "long", type: "conjunction" }),
  };
  formats.set(tag, made);
  return made;
}

/** O(1) The host's override for `key`, else the English catalog's, else undefined. */
function lookup(text: Text, key: string): string | undefined {
  const override = text.messages;
  if (override !== undefined && Object.hasOwn(override, key)) return override[key];
  return Object.hasOwn(MESSAGES, key) ? MESSAGES[key] : undefined;
}

/** O(template) Replaces each `{name}` that has a param; unknown placeholders stay visible. */
function fill(template: string, params: Params, format: (value: number) => string): string {
  return template.replace(PLACEHOLDER, (whole: string, name: string) => {
    if (!Object.hasOwn(params, name)) return whole;
    const value = params[name];
    return typeof value === "number" ? format(value) : String(value);
  });
}

/**
 * O(1) A translator for `text`. Lookup checks the host's messages first, then the English catalog; a key found in
 * neither is returned as it is so the gap is visible. Complexity note: formatters are cached per locale.
 */
export function translator(text: Text): Translator {
  const { number, plural, list } = formatsFor(text.locale);
  const format = (value: number): string => number.format(value);
  const t = (key: string, params: Params = {}): string => {
    const template = lookup(text, key);
    return template === undefined ? key : fill(template, params, format);
  };
  return {
    t,
    plural: (key, count, params = {}) => {
      const category = plural.select(count);
      const found =
        lookup(text, `${key}.${category}`) === undefined ? `${key}.other` : `${key}.${category}`;
      return t(found, { ...params, count });
    },
    number: format,
    list: (items) => list.format(items),
  };
}
