// Language detection by stopword ratio (es vs en), one pass over the text, O(n).
import { normalizeForMatch } from "./normalize.js";

const ES = "de la que el en los se del las un por con una su para es al lo como mas pero sus le ya este si porque esta entre cuando muy sin sobre tambien me hasta hay donde quien desde todo nos durante todos uno les ni contra otros ese eso ante ellos esto mi antes algunos unos yo otro otras otra tanto esa estos mucho nada muchos cual poco ella estar estas algo nosotros dime puedes quiero hola gracias crees entiendo ahora respuesta".split(" ");
const EN = "the of and to in is you that it he was for on are as with his they at be this have from or one had by word but not what all were we when your can said there use an each which she do how their if will up other about out many then them these so some her would make like him into time has look two more write go see number no way could people my than first water been call who oil its now find long down day did get come made may part please english answer don get dont i am can't".split(" ");

const ES_SET: ReadonlySet<string> = new Set(ES);
const EN_SET: ReadonlySet<string> = new Set(EN.filter((w) => !ES_SET.has(w)));

export type DetectedLang = "es" | "en" | "unknown";

export interface LangResult {
  readonly lang: DetectedLang;
  readonly esHits: number;
  readonly enHits: number;
  readonly words: number;
}

/** Looks at the first `limit` characters only (bounded work for long inputs). */
export function detectLang(text: string, limit = 4000): LangResult {
  const framed = normalizeForMatch(text.length > limit ? text.slice(0, limit) : text).text;
  let es = 0;
  let en = 0;
  let words = 0;
  let from = 1;
  while (from < framed.length) {
    const to = framed.indexOf(" ", from);
    if (to < 0) break;
    const w = framed.slice(from, to);
    words++;
    if (ES_SET.has(w)) es++;
    else if (EN_SET.has(w)) en++;
    from = to + 1;
  }
  return { lang: classify(es, en), esHits: es, enHits: en, words };
}

function classify(es: number, en: number): DetectedLang {
  if (en >= 2 && en > es) return "en";
  if (es >= 1 && es >= en) return "es";
  return "unknown";
}
