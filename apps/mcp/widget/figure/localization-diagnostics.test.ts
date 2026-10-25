// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { FigureShell } from "./shell.js";
import type { FigureStateResult } from "../../src/shared/types.js";

const state: FigureStateResult = {
  project: "localized-static-figure",
  figure: 1,
  version: 1,
  title: "Relación",
  state: "exploring",
  trail: [],
  added: [],
  display: "inline",
  localization: { locale: "es" },
  spec: {
    version: "2",
    model: { kind: "custom", params: {}, checks: [] },
    primitives: [{ id: "relation", type: "text-frame", text: "Relación" }],
  },
};
it("reports visible caption fallback without requiring dormant camera and error text", async () => {
  const diag = vi.fn(),
    view = new FigureShell({
      doc: document,
      reducedMotion: true,
      diag,
      port: {
        callTool: () => Promise.resolve({}),
        context: () => ({ locale: "es" }),
        updateContext: () => Promise.resolve(),
        readResource: () => Promise.resolve(undefined),
        requestDisplay: (mode) => Promise.resolve(mode),
      },
    });
  try {
    view.result({ structuredContent: state });
    await vi.waitFor(() => {
      expect(diag).toHaveBeenCalledWith("render-ok", "localized-static-figure:1:1");
    });
    expect(document.querySelector<HTMLButtonElement>(".scene-reset")?.hidden).toBe(true);
    expect(document.querySelector<HTMLElement>(".fig-error")?.hidden).toBe(true);
    expect(diag).toHaveBeenCalledWith("missing-translation", "es:widget.figure");
    expect(diag).not.toHaveBeenCalledWith("missing-translation", "es:widget.resetView");
    expect(diag).not.toHaveBeenCalledWith("missing-translation", "es:widget.error");
  } finally {
    view.teardown();
  }
});
