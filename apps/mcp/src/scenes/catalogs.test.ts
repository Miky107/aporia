import { MESSAGES as RUNTIME_MESSAGES } from "@aporia/scene-runtime";
import { describe, expect, it } from "vitest";
import { MESSAGES as APP_MESSAGES } from "../shared/messages.js";
import { SCENE_3D_MESSAGES } from "../shared/scene-3d-messages.js";
import { catalogProblems } from "../domain/localization.js";
import { SPANISH_CATALOG } from "./catalog-es.js";
import { ENGLISH_CATALOG, catalogFor } from "./catalogs.js";

// Latin letters with diacritics (U+00C0 to U+024F). Punctuation such as the em dash is not matched.
const ACCENTED = /[À-ɏ]/;

describe("English catalog", () => {
  it("keeps the widget keys apart from the runtime's and scene-3d's", () => {
    const taken = Object.keys(APP_MESSAGES).filter(
      (key) => Object.hasOwn(RUNTIME_MESSAGES, key) || Object.hasOwn(SCENE_3D_MESSAGES, key),
    );
    expect(taken).toEqual([]);
  });

  it("gives a key that the runtime and scene-3d both define the same English text", () => {
    const shared = Object.keys(SCENE_3D_MESSAGES).filter((key) =>
      Object.hasOwn(RUNTIME_MESSAGES, key),
    );
    expect(shared.filter((key) => RUNTIME_MESSAGES[key] !== SCENE_3D_MESSAGES[key])).toEqual([]);
  });

  it("holds every key of every catalog, and no more than their union", () => {
    expect(Object.keys(APP_MESSAGES).every((key) => Object.hasOwn(ENGLISH_CATALOG, key))).toBe(
      true,
    );
    expect(Object.keys(SCENE_3D_MESSAGES).every((key) => Object.hasOwn(ENGLISH_CATALOG, key))).toBe(
      true,
    );
    const union = new Set([
      ...Object.keys(RUNTIME_MESSAGES),
      ...Object.keys(SCENE_3D_MESSAGES),
      ...Object.keys(APP_MESSAGES),
    ]);
    expect(Object.keys(ENGLISH_CATALOG).length).toBe(union.size);
  });

  it("is frozen, so no caller can change the English text", () => {
    expect(Object.isFrozen(ENGLISH_CATALOG)).toBe(true);
  });

  it("has no accented letters in its English values", () => {
    const offenders = Object.entries(ENGLISH_CATALOG).filter(([, value]) => ACCENTED.test(value));
    expect(offenders).toEqual([]);
  });
});

describe("shipped catalogs", () => {
  it("keeps the Spanish catalog on the English keys and placeholders", () => {
    expect(catalogProblems(SPANISH_CATALOG, ENGLISH_CATALOG)).toEqual([]);
  });

  it("translates every string the view writes itself", () => {
    const missing = Object.keys(APP_MESSAGES).filter((key) => !Object.hasOwn(SPANISH_CATALOG, key));
    expect(missing).toEqual([]);
  });

  it("covers the whole English catalog", () => {
    const missing = Object.keys(ENGLISH_CATALOG).filter(
      (key) => !Object.hasOwn(SPANISH_CATALOG, key),
    );
    expect(missing).toEqual([]);
  });

  it("selects Spanish for any Spanish locale and nothing for the others", () => {
    expect(catalogFor("es")).toBe(SPANISH_CATALOG);
    expect(catalogFor("es-MX")).toBe(SPANISH_CATALOG);
    expect(catalogFor("en-US")).toBeUndefined();
    expect(catalogFor("ja")).toBeUndefined();
    expect(catalogFor("not a tag")).toBeUndefined();
  });
});
