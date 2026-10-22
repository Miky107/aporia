// The words the widget writes itself: a lookup in the model-authored `Localization.messages`, falling back to the
// English catalog (src/shared/messages.ts), plus `Intl` formatting in the person's locale. The code holds no language
// other than English; translations arrive as data.
import { MESSAGES, type MessageKey } from "../../src/shared/messages.js";
import type { ConceptStatus, Localization, Provenance } from "../../src/shared/types.js";

export type { MessageKey };

export type Vars = Readonly<Record<string, string | number>>;
export type Translate = (key: MessageKey, vars?: Vars) => string;

/** A provenance seal kind: the contract's provenances plus `code`, for readouts a sandbox computed. */
export type SealKind = Provenance | "code";

/** How the widget writes text for one person. */
export interface Text {
  readonly locale: string;
  readonly t: Translate;
  /** A number with at most `digits` fraction digits, in the locale. */
  num(n: number, digits?: number): string;
  /** A calendar date (`2026-10-21` or a full ISO instant), in the locale. */
  date(iso: string): string;
}

const FALLBACK_LOCALE = "en";

/** The localization to use: the server's when present, else the host's locale with the English catalog. O(1). */
export function localizationOf(
  given: Localization | undefined,
  hostLocale: string | undefined,
): Localization {
  if (given && typeof given.locale === "string" && given.locale !== "") return given;
  return { locale: hostLocale && hostLocale !== "" ? hostLocale : FALLBACK_LOCALE };
}

/** `template` with `{name}` replaced by `vars[name]`; unknown placeholders stay as written. O(template length). */
export const fill = (template: string, vars: Vars = {}): string =>
  template.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in vars ? String(vars[name]) : whole,
  );

/** A translator over `messages` with the English catalog behind it. O(template length) per call. */
export function translator(messages: Readonly<Record<string, string>> = {}): Translate {
  return (key, vars) => {
    const given = messages[key];
    return fill(typeof given === "string" && given !== "" ? given : MESSAGES[key], vars);
  };
}

const numberFormats = new Map<string, Intl.NumberFormat>();
const dateFormats = new Map<string, Intl.DateTimeFormat>();

/** A locale `Intl` accepts: `locale` when valid, else English. O(1) after the first call per locale. */
export function safeLocale(locale: string): string {
  try {
    return Intl.getCanonicalLocales(locale)[0] ?? FALLBACK_LOCALE;
  } catch {
    return FALLBACK_LOCALE;
  }
}

function numberFormat(locale: string, digits: number): Intl.NumberFormat {
  const key = `${locale}|${String(digits)}`;
  let f = numberFormats.get(key);
  if (!f) {
    f = new Intl.NumberFormat(locale, { maximumFractionDigits: digits });
    numberFormats.set(key, f);
  }
  return f;
}

function dateFormat(locale: string): Intl.DateTimeFormat {
  let f = dateFormats.get(locale);
  if (!f) {
    f = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" });
    dateFormats.set(locale, f);
  }
  return f;
}

/** Text for one localization; formatters are cached per locale and shared across views. O(1). */
export function textFor(localization: Localization): Text {
  const locale = safeLocale(localization.locale);
  return {
    locale,
    t: translator(localization.messages),
    num: (n, digits = 2) =>
      Number.isFinite(n) ? numberFormat(locale, digits).format(n) : String(n),
    date: (iso) => {
      const at = new Date(iso);
      return Number.isNaN(at.getTime()) ? iso : dateFormat(locale).format(at);
    },
  };
}

/** Seal text for a provenance (docs/UX.md §7). */
export const sealLabel = (t: Translate, kind: SealKind): string => t(`widget.provenance.${kind}`);

/** The word for a concept status; statuses are words, never percentages. */
export const statusLabel = (t: Translate, status: ConceptStatus): string =>
  t(`widget.status.${status}`);

/** Marks the document with the person's language, for screen readers and hyphenation. O(1). */
export function applyLocale(doc: Document, locale: string): void {
  doc.documentElement.lang = locale;
}
