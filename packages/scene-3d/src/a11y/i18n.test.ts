import { expect, test } from "vitest";
import { translator } from "./i18n.js";

const en = translator({ locale: "en" });

test("the English catalog is the default", () => {
  expect(en.t("space.name")).toBe("3D scene");
});

test("placeholders are filled from the params", () => {
  expect(en.t("describe.item", { name: "Femur", shape: "cylinder", material: "bone" })).toBe(
    "Femur: cylinder, bone.",
  );
});

test("a placeholder without a param stays visible", () => {
  expect(en.t("focus.announce")).toBe("Focused {name}.");
});

test("host messages override the catalog, and unknown keys come back as they are", () => {
  const host = translator({ locale: "es", messages: { "space.name": "Escena 3D" } });
  expect(host.t("space.name")).toBe("Escena 3D");
  expect(host.t("clear.announce")).toBe("Selection cleared.");
  expect(host.t("no.such.key")).toBe("no.such.key");
});

test("plural forms choose by the locale's category", () => {
  expect(en.plural("unit.object", 1)).toBe("1 object");
  expect(en.plural("unit.object", 3)).toBe("3 objects");
});

test("a missing plural form falls back to the other form", () => {
  const host = translator({ locale: "en", messages: { "unit.thing.other": "{count} things" } });
  expect(host.plural("unit.thing", 1)).toBe("1 things");
});

test("numbers and lists follow the locale", () => {
  expect(translator({ locale: "de" }).number(1234.5)).toBe("1.234,5");
  expect(en.number(1234.5)).toBe("1,234.5");
  expect(en.list(["a", "b", "c"])).toBe("a, b, and c");
});

test("an invalid locale falls back to English", () => {
  expect(translator({ locale: "not a locale!!" }).t("space.name")).toBe("3D scene");
});
