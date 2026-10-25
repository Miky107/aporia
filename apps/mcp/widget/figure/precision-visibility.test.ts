// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import * as stage from "@aporia/scene-stage";
import type { FigureStateResult } from "../../src/shared/types.js";
import { FigureShell } from "./shell.js";
import { loadStage } from "./engines/chunks.js";
vi.mock("./engines/chunks.js", () => ({ loadStage: vi.fn() }));
function state(presentation: string): FigureStateResult {
  return {
    project: "generic-gesture-visibility",
    figure: 1,
    version: 1,
    title: "A moving mark",
    state: "exploring",
    trail: [],
    added: [],
    display: "inline",
    localization: { locale: "en" },
    presentation,
    spec: {
      version: "2",
      model: { kind: "custom", params: { p: { init: 10, range: [0, 100], step: 1 } }, checks: [] },
      primitives: [
        {
          id: "s",
          type: "stage",
          composition: {
            nodes: [
              { id: "mark", kind: "circle", x: "$p", y: 50, drag: { x: "p" }, label: "Position" },
            ],
          },
        },
      ],
      presentation: {
        initial: "hidden",
        states: {
          hidden: { objects: { "s.mark": { visible: 0 } } },
          visible: { objects: { "s.mark": { visible: 1 } } },
        },
      },
    },
  };
}
it("follows native gesture visibility when the same open figure changes presentation", async () => {
  vi.mocked(loadStage).mockResolvedValue({ stage });
  const diag = vi.fn(),
    view = new FigureShell({
      doc: document,
      reducedMotion: true,
      diag,
      port: {
        context: () => undefined,
        callTool: () => Promise.resolve({}),
        updateContext: () => Promise.resolve(),
        readResource: () => Promise.resolve(undefined),
        requestDisplay: (mode) => Promise.resolve(mode),
      },
    });
  try {
    view.result({ structuredContent: state("hidden") });
    await vi.waitFor(() => {
      expect(diag).toHaveBeenCalledWith("render-ok", "generic-gesture-visibility:1:1");
    });
    const controls = document.querySelector<HTMLElement>(".controls-wrap");
    expect(controls?.hidden).toBe(true);
    view.result({ structuredContent: state("visible") });
    await vi.waitFor(() => {
      expect(controls?.hidden).toBe(false);
    });
    view.result({ structuredContent: state("hidden") });
    await vi.waitFor(() => {
      expect(controls?.hidden).toBe(true);
    });
  } finally {
    view.teardown();
  }
});
