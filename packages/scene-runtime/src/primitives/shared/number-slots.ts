import { formatNumber } from "../../format/number.js";
import type { Locale } from "../../i18n/locale.js";

const SLOT = /\{([a-z]+)\}/g;

/**
 * O(|text|) A label with `{name}` slots filled by the given numbers in the axes' number format (same locale, same
 * decimals as the ticks), so a label never prints `0.50` beside an axis that reads `0,5`. Unknown slots stay as written.
 */
export function fillNumbers(
  text: string,
  values: Readonly<Record<string, number>>,
  locale: Locale,
): string {
  return text.replace(SLOT, (slot, name: string) => {
    const value = values[name];
    return value === undefined ? slot : formatNumber(value, locale);
  });
}
