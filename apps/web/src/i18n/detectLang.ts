import type { Locale } from "./t";

// Frequent function words that only one of the two languages uses. Short replies ("2", "ok", "x²")
// carry no signal, so the caller falls back to what the learner wrote before.
const ES_WORDS: ReadonlySet<string> = new Set(
  (
    "de la que el los las del un una unos por con para es son al lo como pero sus ya este esta esto " +
    "eso porque entre cuando muy sin sobre hasta hay donde quien desde todo nos ni yo mi me tengo " +
    "quiero puedes puede hola gracias entiendo entender explica sería creo hace pasa cual cuanto " +
    "tiene qué cómo cuál cuánto dónde por qué sí también más está están"
  ).split(" "),
);

const EN_WORDS: ReadonlySet<string> = new Set(
  (
    "the of and to is you that it was for are with they this have from or but not what all were we " +
    "when your can there an which do does how their if will about would like into has more my than " +
    "been who its did get why where i i'm don't want understand explain hello thanks think means mean " +
    "happens just should"
  ).split(" "),
);

/** Characters only Spanish uses among the two. */
const ES_MARKS = /[¿¡ñ]/u;
const ES_ACCENTS = /[áéíóú]/u;

/** The language a text is written in, or null when it gives no clear signal. */
export function detectLang(text: string): Locale | null {
  const lower = text.toLowerCase();
  let es = ES_MARKS.test(lower) ? 2 : ES_ACCENTS.test(lower) ? 1 : 0;
  let en = 0;
  for (const word of lower.split(/[^\p{L}']+/u)) {
    if (ES_WORDS.has(word)) {
      es += 1;
    } else if (EN_WORDS.has(word)) {
      en += 1;
    }
  }
  if (es === en) {
    return null;
  }
  return es > en ? "es" : "en";
}

/** The language of the newest text that has a clear one, else the fallback. Texts are oldest first. */
export function learnerLang(texts: readonly string[], fallback: Locale): Locale {
  for (let index = texts.length - 1; index >= 0; index -= 1) {
    const lang = detectLang(texts[index] ?? "");
    if (lang !== null) {
      return lang;
    }
  }
  return fallback;
}
