// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { SelectionFlow } from "./selection.js";
import { liveView } from "./view/live.js";
import type { ShellHost } from "./shell-host.js";
it("removes a replaced object's stale screen-reader announcement", () => {
  const live = liveView();
  const host = {
    layout: () => ({ live, stage: { markSelected: vi.fn() } }),
    session: () => undefined,
    text: () => ({ t: () => "Selected object" }),
  } as unknown as ShellHost;
  const selection = new SelectionFlow(host, { allowed: () => true, changed: vi.fn() });
  selection.select("object", "Object");
  expect(live.el.textContent).toContain("Selected object");
  selection.clear();
  expect(selection.current).toBeUndefined();
  expect(live.el.textContent).toBe("");
  live.announce("An unrelated status");
  selection.clear();
  expect(live.el.textContent).toBe("An unrelated status");
});
