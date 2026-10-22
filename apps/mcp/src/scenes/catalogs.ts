// The one place the server collects the UI catalogs: scene-runtime's runtime messages, scene-3d's (a mirror in
// shared/scene-3d-messages.ts, since the engine's root barrel loads three.js) and the widgets' own strings, in English, and
// the static Spanish catalog the server ships (catalog-es.ts). The project's locale selects one; every other language
// falls back to English. Nothing is translated by the model.
import { MESSAGES as RUNTIME_MESSAGES } from "@aporia/scene-runtime";
import { MESSAGES as APP_MESSAGES } from "../shared/messages.js";
import { SCENE_3D_MESSAGES } from "../shared/scene-3d-messages.js";
import { SPANISH_CATALOG } from "./catalog-es.js";

/** English templates by key. Keys do not collide across catalogs, except that a key two catalogs share has one text; a test checks both. */
export const ENGLISH_CATALOG: Readonly<Record<string, string>> = Object.freeze({
  ...RUNTIME_MESSAGES,
  ...SCENE_3D_MESSAGES,
  ...APP_MESSAGES,
});

/** The catalogs shipped besides English, by primary language subtag. */
const CATALOGS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  es: SPANISH_CATALOG,
};

/** The primary language of a tag (`es` for `es-MX`), or undefined for a malformed tag. */
const languageOf = (locale: string): string | undefined => {
  try {
    return new Intl.Locale(locale).language;
  } catch {
    return undefined;
  }
};

/** The shipped catalog for a locale, or undefined when the view should write English. O(1). */
export const catalogFor = (locale: string): Readonly<Record<string, string>> | undefined => {
  const language = languageOf(locale);
  return language === undefined ? undefined : CATALOGS[language];
};
