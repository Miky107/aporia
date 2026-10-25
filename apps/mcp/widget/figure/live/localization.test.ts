import { expect, it, vi } from "vitest";
import { monitoredLiveText, monitoredText } from "./localization.js";
it("reports used fallback keys once per locale after real figure metadata arrives", () => {
  const diag = vi.fn();
  let ready = false;
  const text = monitoredLiveText({ locale: "es" }, diag, () => ready);
  expect(text.t("widget.play")).toBe("Play");
  expect(diag).not.toHaveBeenCalled();
  ready = true;
  text.t("widget.play");
  text.t("widget.play");
  expect(diag).toHaveBeenCalledOnce();
  expect(diag).toHaveBeenLastCalledWith("missing-translation", "es:widget.play");
  text.set({ locale: "fr" });
  text.t("widget.play");
  expect(diag).toHaveBeenCalledTimes(2);
});
it("keeps translated controls and English source text quiet", () => {
  const diag = vi.fn();
  expect(
    monitoredText({ locale: "es", messages: { "widget.play": "Reproducir" } }, diag).t(
      "widget.play",
    ),
  ).toBe("Reproducir");
  monitoredText({ locale: "en-US" }, diag).t("widget.pause");
  expect(diag).not.toHaveBeenCalled();
});
