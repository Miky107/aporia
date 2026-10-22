// @vitest-environment jsdom
import type { Space3dEngine } from "@aporia/scene-3d";
import { describe, expect, it, vi } from "vitest";
import { translator } from "../../shared/i18n.js";
import { chooseRung, isSpace3dEngine, mountSpace3dSlot, objectsTable } from "./space3d.js";

const t = translator();
const opts = {
  scope: { t: 1 },
  reducedMotion: false,
  localization: { locale: "en" },
  t,
  width: 320,
  height: 200,
};
const props = { objects: [{ id: "tibia", shape: "cylinder", label: "tibia" }, 4] };

function fakeEngine(over: Partial<Space3dEngine> = {}): Space3dEngine {
  return {
    supported: () => true,
    mount: () => ({
      update: vi.fn(),
      focus: vi.fn(),
      resize: vi.fn(),
      describe: () => "a tibia",
      dispose: vi.fn(),
    }),
    toIsoSvg: () => "<svg></svg>",
    toTable: () => ({ columns: ["h"], rows: [["r"]] }),
    ...over,
  };
}

describe("space3d ladder choice", () => {
  it("recognises the scene-3d engine", () => {
    expect(isSpace3dEngine(fakeEngine())).toBe(true);
    expect(isSpace3dEngine({ mount: () => undefined })).toBe(false);
  });

  it("chooses WebGL, then iso without WebGL, then table without the engine", () => {
    expect(chooseRung(fakeEngine())).toEqual({ rung: "webgl" });
    expect(chooseRung(fakeEngine({ supported: () => false }))).toEqual({
      rung: "iso",
      reason: "widget.3d.noWebgl",
    });
    expect(
      chooseRung(
        fakeEngine({
          supported: () => {
            throw new Error("x");
          },
        }),
      ).rung,
    ).toBe("iso");
    expect(chooseRung(undefined).rung).toBe("table");
  });
});

describe("space3d slot", () => {
  it("mounts WebGL and describes the view", () => {
    const slot = mountSpace3dSlot(document.createElement("div"), fakeEngine(), props, opts);
    expect(slot.rung).toBe("webgl");
    expect(slot.describe()).toBe("a tibia");
  });

  it("falls to iso when the mount throws, and to the engine table when iso is empty", () => {
    const el = document.createElement("div");
    const broken = fakeEngine({
      mount: () => {
        throw new Error("context lost");
      },
    });
    expect(mountSpace3dSlot(el, broken, props, opts)).toMatchObject({
      rung: "iso",
      reason: "The 3D engine failed: context lost",
    });
    expect(el.innerHTML).toBe("<svg></svg>");
    const empty = fakeEngine({ supported: () => false, toIsoSvg: () => "" });
    const el2 = document.createElement("div");
    expect(mountSpace3dSlot(el2, empty, props, opts).rung).toBe("table");
    expect(el2.querySelector("td")?.textContent).toBe("r");
  });

  it("redraws iso on update and resize", () => {
    const iso = vi.fn(() => "<svg></svg>");
    const slot = mountSpace3dSlot(
      document.createElement("div"),
      fakeEngine({ supported: () => false, toIsoSvg: iso }),
      props,
      opts,
    );
    slot.update({ t: 2 });
    slot.resize(100, 50);
    expect(iso).toHaveBeenLastCalledWith(props, { t: 2 }, 100, 50);
  });

  it("lists authored objects when the engine never loaded", () => {
    const el = document.createElement("div");
    expect(mountSpace3dSlot(el, undefined, props, opts).rung).toBe("table");
    expect(objectsTable(props, t).columns).toEqual(["object", "shape", "label"]);
    expect(objectsTable(props, t).rows).toEqual([["tibia", "cylinder", "tibia"]]);
    expect(el.querySelectorAll("tbody tr")).toHaveLength(1);
  });
});
