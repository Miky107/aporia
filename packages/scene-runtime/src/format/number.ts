import { localeOf, type Lang } from "../i18n/lang.js";
import { messagesOf } from "../i18n/messages.js";

const formatters = new Map<string, Intl.NumberFormat>();

function formatterFor(lang: Lang, precision: number): Intl.NumberFormat {
  const key = `${localeOf(lang)}|${String(precision)}`;
  const cached = formatters.get(key);
  if (cached) return cached;
  const created = new Intl.NumberFormat(localeOf(lang), { maximumFractionDigits: precision });
  formatters.set(key, created);
  return created;
}

/** Locale-formatted number in the given language; non-finite values read as words, not "NaN". O(1) after the first call per locale and precision. */
export function formatNumber(value: number, lang: Lang, precision = 3): string {
  const words = messagesOf(lang);
  if (Number.isNaN(value)) return words.notANumber;
  if (!Number.isFinite(value)) return value > 0 ? words.infinity : words.negativeInfinity;
  const text = formatterFor(lang, Math.min(Math.max(Math.trunc(precision), 0), 10)).format(value);
  return text === "-0" ? "0" : text;
}

const fixedFormatters = new Map<string, Intl.NumberFormat>();

/**
 * O(1) after the first call per locale and precision. A live readout: whole numbers as they are, others with exactly
 * `precision` decimals, so the text keeps its width while a control moves (`0.50`, `0.75`, not `0.5`, `0.75`).
 */
export function formatReadout(value: number, lang: Lang, precision = 2): string {
  if (!Number.isFinite(value) || Number.isInteger(value)) return formatNumber(value, lang, 0);
  const digits = Math.min(Math.max(Math.trunc(precision), 0), 6);
  const key = `${localeOf(lang)}|${String(digits)}`;
  const format =
    fixedFormatters.get(key) ??
    new Intl.NumberFormat(localeOf(lang), {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
  fixedFormatters.set(key, format);
  const text = format.format(value);
  return /^-0([.,]0*)?$/.test(text) ? text.slice(1) : text;
}
