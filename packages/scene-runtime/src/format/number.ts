import { cached, templateOf, type Locale } from "../i18n/locale.js";

const formatters = new Map<string, Intl.NumberFormat>();

const clampDigits = (precision: number, max: number): number =>
  Math.min(Math.max(Math.trunc(precision), 0), max);

/** Locale-formatted number; non-finite values read as words, not "NaN". O(1) after the first call per locale and precision. */
export function formatNumber(value: number, locale: Locale, precision = 3): string {
  if (Number.isNaN(value)) return templateOf(locale, "number.nan");
  if (!Number.isFinite(value))
    return templateOf(locale, value > 0 ? "number.infinity" : "number.negativeInfinity");
  const digits = clampDigits(precision, 10);
  const format = cached(
    formatters,
    `${locale.tag}|${String(digits)}`,
    () => new Intl.NumberFormat(locale.tag, { maximumFractionDigits: digits }),
  );
  const text = format.format(value);
  return text === "-0" ? "0" : text;
}

const fixedFormatters = new Map<string, Intl.NumberFormat>();

/**
 * O(1) after the first call per locale and precision. A live readout: whole numbers as they are, others with exactly
 * `precision` decimals, so the text keeps its width while a control moves (`0.50`, `0.75`, not `0.5`, `0.75`).
 */
export function formatReadout(value: number, locale: Locale, precision = 2): string {
  if (!Number.isFinite(value) || Number.isInteger(value)) return formatNumber(value, locale, 0);
  const digits = clampDigits(precision, 6);
  const format = cached(
    fixedFormatters,
    `${locale.tag}|${String(digits)}`,
    () =>
      new Intl.NumberFormat(locale.tag, {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      }),
  );
  const text = format.format(value);
  return /^-0([.,]0*)?$/.test(text) ? text.slice(1) : text;
}
