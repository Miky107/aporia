// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { textFor } from "../shared/i18n.js";
import { PANEL_ID, tabList, tabTarget } from "./tabs.js";
import { VIEWS } from "./views.js";

describe("project tabs", () => {
  it("moves with the arrows, wraps at the ends and jumps with Home and End", () => {
    const first = VIEWS[0] ?? "map";
    const last = VIEWS.at(-1) ?? "map";
    expect(tabTarget("ArrowRight", first)).toBe(VIEWS[1]);
    expect(tabTarget("ArrowLeft", first)).toBe(last);
    expect(tabTarget("ArrowRight", last)).toBe(first);
    expect(tabTarget("End", first)).toBe(last);
    expect(tabTarget("Home", last)).toBe(first);
    expect(tabTarget("Enter", first)).toBeUndefined();
  });

  it("keeps one tab stop on the selected view and selects on click and keys", () => {
    const onSelect = vi.fn();
    const current = VIEWS[1] ?? "map";
    const list = tabList(current, textFor({ locale: "en-US" }), onSelect);
    const tabs = Array.from(list.querySelectorAll<HTMLButtonElement>("[role=tab]"));
    expect(tabs).toHaveLength(VIEWS.length);
    expect(
      tabs.filter((b) => b.tabIndex === 0).map((b) => b.getAttribute("aria-selected")),
    ).toEqual(["true"]);
    expect(tabs.every((b) => b.getAttribute("aria-controls") === PANEL_ID)).toBe(true);
    tabs[0]?.click();
    expect(onSelect).toHaveBeenLastCalledWith(VIEWS[0]);
    list.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    expect(onSelect).toHaveBeenLastCalledWith(VIEWS[2]);
  });
});
