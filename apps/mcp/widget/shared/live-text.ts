import { textFor, localizationOf, type Text, type MissingTranslation } from "./i18n.js";
import type { Localization } from "../../src/shared/types.js";
export interface LiveText extends Text {
  readonly key: string;
  matches(localization: Localization | undefined, host?: string): boolean;
  set(localization: Localization | undefined, host?: string): boolean;
}
/** Views retain this facade while a language update replaces only its catalog data. */
export function liveText(localization: Localization, missing?: MissingTranslation): LiveText {
  let text = textFor(localization, missing);
  let key = JSON.stringify(localization);
  return {
    get key() {
      return key;
    },
    get locale() {
      return text.locale;
    },
    t: (key, vars) => text.t(key, vars),
    num: (value, digits) => text.num(value, digits),
    date: (iso) => text.date(iso),
    matches: (next, host) => JSON.stringify(localizationOf(next, host)) === key,
    set: (next, host) => {
      const data = localizationOf(next, host),
        id = JSON.stringify(data);
      if (id === key) return false;
      key = id;
      text = textFor(data, missing);
      return true;
    },
  };
}
