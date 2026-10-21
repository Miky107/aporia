import { learnerLang } from "../../i18n/detectLang";
import { UI_LOCALE } from "../../i18n/t";
import type { Locale } from "../../i18n/t";
import type { ThreadItem } from "./threadTypes";

/** The language the learner writes in: their newest message with a clear signal, else the interface language. */
export function threadLang(items: readonly ThreadItem[]): Locale {
  const texts = items.flatMap((item) => (item.kind === "learner" ? [item.text] : []));
  return learnerLang(texts, UI_LOCALE);
}
