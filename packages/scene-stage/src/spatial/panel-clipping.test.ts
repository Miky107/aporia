// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import type * as Kernel from "@aporia/scene-3d/kernel";
import { mountStage, type StageContext } from "../index.js";
import { mountStageSpatial } from "./index.js";
vi.mock("@aporia/scene-3d/kernel", async (original) => ({
  ...(await original<typeof Kernel>()),
  createWebGLRenderer: () => ({ setSize: vi.fn(), draw: vi.fn(), dispose: vi.fn() }),
}));
it("removes viewport-clipped projected marks from drawing and focus until their source returns", () => {
  const context: StageContext = {
    width: 600,
    height: 300,
    locale: "en",
    params: {},
    theme: {
      ink: "#111111",
      accent: "#3388bb",
      muted: "#888888",
      tension: "#cc7755",
      background: "#ffffff",
    },
  };
  const host = document.createElement("div"),
    definition = {
      responsive: false,
      viewports: [
        {
          id: "space",
          mode: "3d",
          projection: "perspective",
          box: [100, 50, 400, 200],
          camera: { position: [0, 0, 10], target: [0, 0, 0] },
        },
      ],
      nodes: [
        {
          id: "world",
          kind: "space3d",
          x: 300,
          label: "Assembly",
          scene: { objects: [{ id: "part", shape: "box" }] },
        },
        {
          id: "label",
          kind: "text",
          text: "Part",
          selectable: true,
          label: "Part",
          project: { space: "world", object: "part" },
        },
      ],
    };
  const handle = mountStage(host, definition, { context, spatial: mountStageSpatial });
  expect(handle.project("world", "part")).toBeUndefined();
  const label = () => host.querySelector('[data-stage-node="label"]');
  expect(label()?.getAttribute("display")).toBe("none");
  expect(label()?.hasAttribute("tabindex")).toBe(false);
  handle.update({ pose: { world: { x: 0 } } });
  expect(handle.project("world", "part")).toMatchObject({ x: 300, y: 150 });
  expect(label()?.getAttribute("display")).toBe("inline");
  expect(label()?.getAttribute("tabindex")).toBe("0");
  handle.dispose();
});
