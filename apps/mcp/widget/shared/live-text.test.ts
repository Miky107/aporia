import { expect, it } from "vitest";
import { liveText } from "./live-text.js";
it("updates translators already retained by views without replacing those views", () => {
  const text = liveText({ locale: "en" }),
    retained = text.t;
  expect(retained("widget.resetView")).toBe("Reset view");
  expect(text.set({ locale: "es", messages: { "widget.resetView": "Restablecer vista" } })).toBe(
    true,
  );
  expect(retained("widget.resetView")).toBe("Restablecer vista");
  expect(text.num(1.5)).toBe("1,5");
  expect(
    text.matches({ locale: "es", messages: { "widget.resetView": "Restablecer vista" } }),
  ).toBe(true);
  expect(text.set({ locale: "es", messages: { "widget.resetView": "Restablecer vista" } })).toBe(
    false,
  );
});
