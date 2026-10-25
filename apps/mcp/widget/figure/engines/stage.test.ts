// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import * as stage from "@aporia/scene-stage";
import { translator } from "../../shared/i18n.js";
import { StageSlot } from "./stage.js";
import { loadStage } from "./chunks.js";
import type { ExternalsOptions } from "./externals.js";
import { createSceneInstance, preloadRenderers } from "@aporia/scene-runtime";
vi.mock("./chunks.js", () => ({ loadStage: vi.fn() }));
const spec = {
  version: "2",
  model: { kind: "custom", params: { p: { init: 10, range: [0, 100], step: 0.5 } }, checks: [] },
  primitives: [
    {
      type: "stage",
      id: "scene",
      composition: {
        nodes: [
          {
            id: "p",
            kind: "circle",
            x: "$p",
            y: 50,
            label: "Punto",
            selectable: true,
            drag: { x: "p" },
          },
        ],
      },
    },
  ],
  presentation: {
    initial: "a",
    states: {
      a: { objects: { "scene.p": { y: 50 } } },
      b: { objects: { "scene.p": { y: 100 } } },
    },
  },
};
function options(): ExternalsOptions {
  return {
    spec,
    layer: document.createElement("div"),
    assets: {},
    localization: { locale: "es" },
    t: translator(),
    reducedMotion: true,
    revealed: true,
    theme: () => ({ mode: "light", tokens: {} }),
    onReadout: vi.fn(),
    onSelect: vi.fn(),
    onDegrade: vi.fn(),
    onParamInput: vi.fn(),
    onParamSettle: vi.fn(),
  };
}
await preloadRenderers(["stage"]);
const runtime = createSceneInstance(spec, { width: 390, height: 260 });
const slot = runtime.externals[0];
if (!slot) throw new Error(JSON.stringify(runtime.degradation));
it("mounts the native kernel, updates it in place and keeps selection across themes", async () => {
  vi.mocked(loadStage).mockResolvedValue({ stage });
  const el = document.createElement("div"),
    o = options();
  const mounted = new StageSlot(el, slot, o);
  await mounted.prepared;
  const mark = el.querySelector("[data-stage-node='p']");
  if (!mark) throw new Error("missing point");
  mark.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  expect(o.onSelect).toHaveBeenCalledWith("scene.p");
  mounted.present("b", true);
  mounted.update({ p: 20 });
  mounted.retheme();
  expect(el.querySelector("[data-stage-node='p']")).toBe(mark);
  expect(mark.getAttribute("data-selected")).toBe("true");
  expect(mark.getAttribute("transform")).toContain("20 100");
  mark.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "ArrowRight" }));
  expect(o.onParamSettle).toHaveBeenLastCalledWith("p", 20.5);
  mounted.focus(["scene.p"]);
  mounted.resize(600, 300);
  mounted.visibility(false);
  mounted.visibility(true);
  mounted.dispose();
  expect(el.children).toHaveLength(0);
});
it("does not mount a disposed slot after its resources finish preparing", async () => {
  let finish: ((value: { stage: typeof stage }) => void) | undefined;
  vi.mocked(loadStage).mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const el = document.createElement("div"),
    mounted = new StageSlot(el, slot, options());
  mounted.dispose();
  finish?.({ stage });
  await mounted.prepared;
  expect(el.children).toHaveLength(0);
});
it("restores edited bound quantities over an absolute saved pose without replay or new input evidence", async () => {
  vi.mocked(loadStage).mockResolvedValue({ stage });
  const el = document.createElement("div"),
    o = {
      ...options(),
      presentation: "b",
      view: { parameters: ["p"] },
      spec: {
        ...spec,
        presentation: {
          ...spec.presentation,
          states: {
            ...spec.presentation.states,
            b: { objects: { "scene.p": { x: 90, y: 100 } } },
          },
        },
      },
    };
  const mounted = new StageSlot(el, slot, o);
  await mounted.prepared;
  const mark = el.querySelector('[data-stage-node="p"]');
  expect(mark?.getAttribute("transform")).toContain("10 100");
  expect(o.onParamInput).not.toHaveBeenCalled();
  expect(o.onParamSettle).not.toHaveBeenCalled();
  mounted.present("a", false);
  mounted.present("b", false);
  expect(mark?.getAttribute("transform")).toContain("90 100");
  mounted.dispose();
});
it("reports a resource failure in the reader's authored language", async () => {
  vi.mocked(loadStage).mockRejectedValue(new Error("load failed"));
  const el = document.createElement("div"),
    o = options(),
    mounted = new StageSlot(
      el,
      { ...slot, props: { ...slot.props, fallback: "No se pudo mostrar la figura." } },
      o,
    );
  await mounted.prepared;
  expect(el.textContent).toBe("No se pudo mostrar la figura.");
  expect(o.onDegrade).toHaveBeenCalled();
  mounted.dispose();
});
