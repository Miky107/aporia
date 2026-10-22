import { describe, expect, it } from "vitest";
import { MESSAGES } from "../../src/shared/messages.js";
import {
  fill,
  localizationOf,
  safeLocale,
  sealLabel,
  statusLabel,
  textFor,
  translator,
} from "./i18n.js";

describe("i18n", () => {
  it("prefers the server localization and falls back to the host locale, then English", () => {
    expect(localizationOf({ locale: "pt-BR" }, "fr")).toEqual({ locale: "pt-BR" });
    expect(localizationOf(undefined, "fr-FR")).toEqual({ locale: "fr-FR" });
    expect(localizationOf(undefined, undefined)).toEqual({ locale: "en" });
  });

  it("looks keys up in the translated messages, then in the English catalog", () => {
    const t = translator({ "widget.commit": "[Commit]", "widget.expand": "" });
    expect(t("widget.commit")).toBe("[Commit]");
    expect(t("widget.expand")).toBe(MESSAGES["widget.expand"]);
    expect(translator()("widget.stepOf", { n: 2, total: 5 })).toBe("Step 2 of 5");
  });

  it("keeps unknown placeholders", () => {
    expect(fill("{a} and {b}", { a: 1 })).toBe("1 and {b}");
  });

  it("formats numbers and dates in the locale and survives invalid tags", () => {
    expect(textFor({ locale: "de" }).num(1234.567, 1)).toBe("1.234,6");
    expect(textFor({ locale: "en" }).date("2026-03-04")).toBe("Mar 4");
    expect(textFor({ locale: "en" }).date("soon")).toBe("soon");
    expect(safeLocale("not a locale!")).toBe("en");
  });

  it("writes seals and statuses through the catalog", () => {
    const t = translator({ "widget.provenance.measured": "[measured]" });
    expect(sealLabel(t, "measured")).toBe("[measured]");
    expect(sealLabel(t, "code")).toBe("computed by the figure's code");
    expect(statusLabel(t, "explained")).toBe("you explain it");
  });
});
