// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import * as stage from "@aporia/scene-stage";
import { mountExternals, type ExternalsOptions } from "./externals.js";
import { loadStage } from "./chunks.js";
import { translator } from "../../shared/i18n.js";
vi.mock("./chunks.js", () => ({ loadStage: vi.fn() }));
it("prepares all native views before changing any, and accepts a corrected direct state", async () => {
  vi.mocked(loadStage).mockResolvedValue({ stage });
  const composition = { nodes: [{ id: "dot", kind: "circle", x: 0, y: 40 }] },
    layer = document.createElement("div");
  const spec = {
    presentation: {
      initial: "a",
      states: { a: {}, b: { objects: { "left.dot": { x: 10 }, "right.dot": { x: 20 } } } },
      transitions: [
        {
          from: "a",
          to: "b",
          clips: {
            kind: "parallel",
            clips: [
              { kind: "tween", target: "left.dot", property: "x", to: 10, duration: 600 },
              { kind: "tween", target: "right.dot", property: "x", to: 19, duration: 600 },
            ],
          },
        },
      ],
    },
  };
  const options = viewOptions(spec, layer);
  const externals = mountExternals(
    ["left", "right"].map((id) => ({
      id,
      type: "stage" as const,
      props: { composition },
      box: { x: 0, y: 0, width: 300, height: 200 },
      scope: {},
    })),
    600,
    400,
    options,
  );
  await externals.ready;
  const left = layer.querySelector('[data-external="left"] [data-stage-node="dot"]');
  const before = left?.getAttribute("transform");
  expect(() => externals.preparePresentation?.("b", {}, true)).toThrow("absolute state");
  expect(left?.getAttribute("transform")).toBe(before);
  externals.present("b", {}, false);
  expect(left?.getAttribute("transform")).toContain("10 40");
  expect(
    layer
      .querySelector('[data-external="right"] [data-stage-node="dot"]')
      ?.getAttribute("transform"),
  ).toContain("20 40");
  externals.dispose();
});

function viewOptions(spec: unknown, layer: HTMLElement): ExternalsOptions {
  return {
    spec,
    presentation: "a",
    layer,
    assets: {},
    localization: { locale: "en" },
    t: translator(),
    reducedMotion: false,
    revealed: true,
    theme: () => ({ mode: "light", tokens: {} }),
    onReadout: vi.fn(),
    onSelect: vi.fn(),
    onDegrade: vi.fn(),
  };
}
it("reapplies a returned native state after its identifier repeats across a skipped polling cycle", async () => {
  vi.mocked(loadStage).mockResolvedValue({ stage });
  const layer = document.createElement("div"),
    composition = {
      nodes: [{ id: "point", kind: "circle", x: "p", label: "Position", drag: { x: "p" } }],
    };
  const spec = {
    model: { kind: "custom", params: { p: { init: 10, range: [0, 200], step: 1 } } },
    primitives: [{ id: "scene", type: "stage", composition }],
    presentation: { initial: "a", states: { a: { objects: { "scene.point": { x: 100 } } } } },
  };
  const slot = {
    id: "scene",
    type: "stage" as const,
    props: { composition },
    box: { x: 0, y: 0, width: 300, height: 200 },
    scope: { p: 10 },
  };
  const external = mountExternals([slot], 390, 260, viewOptions(spec, layer));
  await external.ready;
  const mark = layer.querySelector('[data-stage-node="point"]');
  external.update([{ ...slot, scope: { p: 20 } }], "reader", ["p"]);
  expect(mark?.getAttribute("transform")).toContain("20 0");
  external.preparePresentation?.("a", {}, false)();
  expect(mark?.getAttribute("transform")).toContain("100 0");
  external.dispose();
});
