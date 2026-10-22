// @vitest-environment jsdom
import type { ExternalSlot } from "@aporia/scene-runtime";
import { describe, expect, it, vi } from "vitest";
import { translator } from "../../shared/i18n.js";
import { mountExternals, placeSlot, sandboxReadouts, type ExternalsOptions } from "./externals.js";

const SANDBOX: ExternalSlot = {
  id: "sim",
  type: "sandbox",
  box: { x: 40, y: 20, width: 200, height: 100 },
  props: {
    code: "export default () => {}",
    libs: ["three", "x"],
    fallback: "A ball falls.",
    readouts: [{ key: "v", label: "Speed", unit: "m/s" }, { label: "no key" }],
  },
  scope: { g: 9.8 },
};

const SPACE: ExternalSlot = {
  id: "knee",
  type: "space3d",
  box: { x: 0, y: 0, width: 400, height: 200 },
  props: { objects: [{ id: "femur", shape: "cylinder", label: "femur" }] },
  scope: {},
};

function options(over: Partial<ExternalsOptions> = {}): ExternalsOptions {
  return {
    layer: document.createElement("div"),
    assets: {},
    localization: { locale: "en" },
    t: translator(),
    reducedMotion: true,
    revealed: false,
    theme: () => ({ mode: "light", tokens: {} }),
    onReadout: vi.fn(),
    onSelect: vi.fn(),
    onDegrade: vi.fn(),
    ...over,
  };
}

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe("external slots", () => {
  it("places a slot by its box in percent of the figure", () => {
    const el = document.createElement("div");
    placeSlot(el, SANDBOX, 400, 200);
    expect([el.style.left, el.style.top, el.style.width, el.style.height]).toEqual([
      "10%",
      "10%",
      "50%",
      "50%",
    ]);
  });

  it("reads the readouts a sandbox declares", () => {
    expect(sandboxReadouts(SANDBOX.props)).toEqual([{ key: "v", label: "Speed", unit: "m/s" }]);
    expect(sandboxReadouts({})).toEqual([]);
  });

  it("shows the fallback sentence when a sandbox cannot run", async () => {
    const o = options();
    const ext = mountExternals([SANDBOX], 400, 200, o);
    await settle();
    expect(o.layer.querySelector("[data-external='sim']")?.textContent).toBe("A ball falls.");
    expect(o.onDegrade).toHaveBeenCalledWith(expect.stringContaining("could not run"));
    ext.dispose();
    expect(o.layer.childElementCount).toBe(0);
  });

  it("falls back to a table of objects when the 3D engine cannot load", async () => {
    const o = options();
    const ext = mountExternals([SPACE], 400, 200, o);
    await settle();
    await settle();
    expect(o.layer.querySelector("table")?.textContent).toContain("femur");
    expect(o.onDegrade).toHaveBeenCalledWith("3D engine not available");
    ext.update([{ ...SPACE, scope: { t: 1 } }]);
    ext.layout([SPACE], 200, 100);
    ext.dispose();
  });
});
