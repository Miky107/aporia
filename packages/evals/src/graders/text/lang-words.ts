const words = (list: string): ReadonlySet<string> => new Set(list.split(/\s+/u).filter((word) => word.length > 0));

/** Normalized (accent-free) function words that are Spanish and not English. */
export const SPANISH_STOPWORDS = words(
  "el la los las un una unos unas de del al y o pero porque que como cuando donde cual quien con sin por para sobre entre " +
    "es son esta este esto estas estos eso esa ese ser estar hay muy mas menos tambien ya si se su sus mi mis tu tus te lo les " +
    "yo nosotros ellos ella usted ustedes crees cree piensa puedes puedo quieres que pasa cuanto vale",
);

/** Normalized function words that are English and not Spanish. */
export const ENGLISH_STOPWORDS = words(
  "the and is are was were of to in that this it for with on as at by an be have has had not but or from they you your " +
    "what which who when where why how can could would should will do does did i we he she them his her its our their " +
    "there here about into than then so if me my please",
);

/** Characters that only Spanish (of the two) uses regularly. */
export const SPANISH_SIGNALS = /[¿¡ñáéíóúü]/giu;
