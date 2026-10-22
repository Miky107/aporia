// @vitest-environment jsdom
import { expect, test, vi } from "vitest";
import type { Space3dEngine } from "@aporia/scene-3d";
import { translator } from "../../shared/i18n.js";
import { mountExternals } from "./externals.js";
import { loadSpace3d } from "./chunks.js";
import { mountSpace3dSlot } from "./space3d.js";

vi.mock("./chunks.js", () => ({
  loadSpace3d: vi.fn(),
  isSandboxLib: () => false,
  sandboxScripts: () => ({}),
}));
vi.mock("./space3d.js", () => ({ mountSpace3dSlot: vi.fn() }));

test("keeps focus/sizing while the 3D engine loads, namespaces selections and repaints a changed theme", async () => {
  let loaded: ((engine: Space3dEngine | undefined) => void) | undefined;
  vi.mocked(loadSpace3d).mockReturnValue(
    new Promise((resolve) => {
      loaded = resolve;
    }),
  );
  const slot = {
    rung: "webgl" as const,
    update: vi.fn(),
    focus: vi.fn(),
    resize: vi.fn(),
    describe: () => "",
    dispose: vi.fn(),
  };
  vi.mocked(mountSpace3dSlot).mockReturnValue(slot);
  const onSelect = vi.fn();
  const input = {
    id: "knee",
    type: "space3d" as const,
    box: { x: 0, y: 0, width: 400, height: 200 },
    props: {},
    scope: {},
  };
  const ext = mountExternals([input], 400, 200, {
    layer: document.createElement("div"),
    assets: {},
    localization: { locale: "en" },
    t: translator(),
    reducedMotion: true,
    revealed: true,
    theme: () => ({ mode: "light", tokens: {} }),
    onReadout: vi.fn(),
    onSelect,
    onDegrade: vi.fn(),
  });
  ext.focus(["knee.femur"]);
  ext.update([{ ...input, scope: { angle: 30 } }]);
  loaded?.(undefined);
  await Promise.resolve();
  expect(slot.focus).toHaveBeenLastCalledWith(["femur"]);
  const opts = vi.mocked(mountSpace3dSlot).mock.calls[0]?.[3];
  expect(opts?.scope).toEqual({ angle: 30 });
  opts?.onSelect?.("femur");
  expect(onSelect).toHaveBeenCalledWith("knee.femur");
  ext.retheme();
  expect(slot.dispose).toHaveBeenCalledTimes(1);
  expect(mountSpace3dSlot).toHaveBeenCalledTimes(2);
  expect(slot.focus).toHaveBeenLastCalledWith(["femur"]);
  ext.dispose();
});

test("retains camera cues and selection received before the engine is ready", async () => {
  let resolve: ((engine: Space3dEngine | undefined) => void) | undefined;
  vi.mocked(loadSpace3d).mockReturnValue(
    new Promise((done) => {
      resolve = done;
    }),
  );
  const slot = {
    rung: "webgl" as const,
    update: vi.fn(),
    focus: vi.fn(),
    resize: vi.fn(),
    describe: () => "",
    dispose: vi.fn(),
    frame: vi.fn(),
    select: vi.fn(),
  };
  vi.mocked(mountSpace3dSlot).mockReturnValue(slot);
  const input = {
    id: "assembly",
    type: "space3d" as const,
    box: { x: 0, y: 0, width: 400, height: 200 },
    props: {},
    scope: {},
  };
  const ext = mountExternals([input], 400, 200, {
    layer: document.createElement("div"),
    assets: {},
    localization: { locale: "en" },
    t: translator(),
    reducedMotion: true,
    revealed: true,
    theme: () => ({ mode: "light", tokens: {} }),
    onReadout: vi.fn(),
    onSelect: vi.fn(),
    onDegrade: vi.fn(),
  });
  ext.present("detail", { assembly: { objects: ["part"], padding: 1.5 } }, true);
  ext.restore({ selection: ["assembly.part"] });
  resolve?.(undefined);
  await Promise.resolve();
  expect(slot.frame).toHaveBeenLastCalledWith({ objects: ["part"], padding: 1.5 }, false);
  expect(slot.select).toHaveBeenLastCalledWith(["part"]);
  ext.dispose();
});
