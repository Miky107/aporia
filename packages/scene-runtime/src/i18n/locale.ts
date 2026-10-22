import { MESSAGES, type MessageKey } from "./messages.js";

/** The language the runtime writes in: a canonical BCP-47 tag and the host's translations of `MESSAGES` by key. */
export interface Locale {
  readonly tag: string;
  readonly messages: Readonly<Record<string, string>>;
  /** Set while the figure must not tell the answer: a `{derived.*}` slot of a template is written as `describe.hidden`. */
  readonly hidesDerived?: boolean;
}

export const DEFAULT_TAG = "en";
/** Intl caches are keyed by tag; a host that cycles through more tags than this starts over. */
const CACHE_LIMIT = 64;

/** O(1) The cached value for a key, made once; the cache is emptied when it reaches its limit. */
export function cached<T>(cache: Map<string, T>, key: string, make: () => T): T {
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  if (cache.size >= CACHE_LIMIT) cache.clear();
  const made = make();
  cache.set(key, made);
  return made;
}

const tags = new Map<string, string>();

/** O(|tag|) The canonical form of a tag (`en-us` and `en_US` are `en-US`); a malformed tag is the default. */
function canonicalTag(tag: string | undefined): string {
  if (tag === undefined || tag.trim() === "") return DEFAULT_TAG;
  return cached(tags, tag, () => {
    try {
      return Intl.getCanonicalLocales(tag.trim().replaceAll("_", "-"))[0] ?? DEFAULT_TAG;
    } catch {
      return DEFAULT_TAG;
    }
  });
}

/** O(|tag|) A locale for a host's tag and translations; only string values are kept as translations. */
export function createLocale(
  tag?: string,
  messages: Readonly<Record<string, unknown>> = {},
): Locale {
  const own = Object.entries(messages).filter(
    (entry): entry is [string, string] => typeof entry[1] === "string",
  );
  return { tag: canonicalTag(tag), messages: own.length === 0 ? {} : Object.fromEntries(own) };
}

export const DEFAULT_LOCALE: Locale = createLocale();

/** O(1) The template for a key: the host's translation, else English, else the key itself. */
export function templateOf(locale: Locale, key: MessageKey): string {
  if (Object.hasOwn(locale.messages, key)) return locale.messages[key] ?? key;
  return Object.hasOwn(MESSAGES, key) ? (MESSAGES[key] ?? key) : key;
}

/** O(1) The same language, writing every `{derived.*}` slot as the hidden mark (`describe.hidden`). */
export const hidingDerived = (locale: Locale): Locale => ({ ...locale, hidesDerived: true });

/** O(1) The mark that stands for a value the person has not earned yet. */
export const hiddenOf = (locale: Locale): string => templateOf(locale, "describe.hidden");

const plurals = new Map<string, Intl.PluralRules>();

/** O(1) The key of a counted word for its plural category (`unit.lines.one`), falling back to `.other`. */
export function pluralKey(locale: Locale, key: string, count: number): MessageKey {
  const rules = cached(plurals, locale.tag, () => new Intl.PluralRules(locale.tag));
  const exact = `${key}.${rules.select(count)}`;
  const known = Object.hasOwn(locale.messages, exact) || Object.hasOwn(MESSAGES, exact);
  return (known ? exact : `${key}.other`) as MessageKey;
}

const lists = new Map<string, Intl.ListFormat>();

/** O(items) Items joined as the locale writes a short list of values (`a, b, c` in English). */
export function listOf(locale: Locale, items: readonly string[]): string {
  return cached(
    lists,
    locale.tag,
    () => new Intl.ListFormat(locale.tag, { type: "unit", style: "short" }),
  ).format(items);
}
