// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import * as stage from "@aporia/scene-stage";
import * as spatial from "@aporia/scene-stage/spatial";
import type * as Kernel from "@aporia/scene-3d/kernel";
import { FigureShell } from "./shell.js";
import { loadStage } from "./engines/chunks.js";
import type { FigureStateResult } from "../../src/shared/types.js";
vi.mock("./engines/chunks.js", () => ({ loadStage: vi.fn() }));
vi.mock("@aporia/scene-3d/kernel", async (original) => ({
  ...(await original<typeof Kernel>()),
  createWebGLRenderer: () => ({ setSize: vi.fn(), draw: vi.fn(), dispose: vi.fn() }),
}));
function state(presentation: string): FigureStateResult {
  return {
    project: "generic-camera-test",
    figure: 1,
    version: 1,
    title: "Moving assembly",
    state: "exploring",
    trail: [],
    added: [],
    display: "inline",
    localization: { locale: "en" },
    presentation,
    spec: {
      version: "2",
      model: { kind: "custom", params: {}, checks: [{ invariant: "1 == 1" }] },
      primitives: [
        {
          id: "s",
          type: "stage",
          composition: {
            nodes: [
              {
                id: "world",
                kind: "space3d",
                label: "Assembly",
                scene: { objects: [{ id: "part", shape: "box" }] },
              },
            ],
          },
        },
      ],
      presentation: {
        initial: "visible",
        states: { visible: {}, hidden: { objects: { "s.world": { visible: 0 } } } },
      },
    },
  };
}
it("updates the camera action with the native presentation and preserves a reachable focus", async () => {
  vi.mocked(loadStage).mockResolvedValue({ stage, spatial });
  const diag = vi.fn(),
    view = new FigureShell({
      doc: document,
      reducedMotion: true,
      diag,
      port: {
        callTool: () => Promise.resolve({}),
        context: () => undefined,
        updateContext: () => Promise.resolve(),
        readResource: () => Promise.resolve(undefined),
        requestDisplay: (mode) => Promise.resolve(mode),
      },
    });
  try {
    view.result({ structuredContent: state("visible") });
    await vi.waitFor(() => {
      expect(diag).toHaveBeenCalledWith("render-ok", "generic-camera-test:1:1");
    });
    const button = document.querySelector<HTMLButtonElement>(".scene-reset");
    if (!button) throw new Error("missing camera action");
    expect(button.hidden).toBe(false);
    button.focus();
    view.result({ structuredContent: state("hidden") });
    expect(button.hidden).toBe(true);
    expect(document.activeElement?.tagName).toBe("FIGURE");
    view.result({ structuredContent: state("visible") });
    expect(button.hidden).toBe(false);
  } finally {
    view.teardown();
  }
});
