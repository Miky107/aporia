// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { applyHostContext, canDisplay, insetVars, installThemeCss, resourceText } from "./host.js";

describe("host helpers", () => {
  it("knows which display modes the host offers", () => {
    expect(canDisplay({ availableDisplayModes: ["inline", "fullscreen"] }, "fullscreen")).toBe(
      true,
    );
    expect(canDisplay({ availableDisplayModes: ["inline"] }, "pip")).toBe(false);
    expect(canDisplay(undefined, "fullscreen")).toBe(false);
  });

  it("reads the text of a resource read", () => {
    expect(resourceText({ contents: [{ uri: "ui://a", text: "x()" }] })).toBe("x()");
    expect(resourceText({ contents: [{ uri: "ui://a", blob: "eA==" }] })).toBeUndefined();
    expect(resourceText(undefined)).toBeUndefined();
  });

  it("turns safe-area insets into CSS variables", () => {
    expect(
      insetVars({ safeAreaInsets: { top: 4, right: 0, bottom: 20, left: 0 } })["--inset-bottom"],
    ).toBe("20px");
    expect(insetVars(undefined)["--inset-top"]).toBe("0px");
  });

  it("applies theme, variables and display mode", () => {
    installThemeCss(document);
    installThemeCss(document);
    expect(document.querySelectorAll("#aporia-theme")).toHaveLength(1);
    applyHostContext(document, {
      theme: "dark",
      locale: "en-GB",
      displayMode: "fullscreen",
      styles: { variables: { "--color-background-primary": "#111" } as never },
    });
    const root = document.documentElement;
    expect(root.dataset["theme"]).toBe("dark");
    expect(root.dataset["display"]).toBe("fullscreen");
    expect(root.style.getPropertyValue("--color-background-primary")).toBe("#111");
  });
});
