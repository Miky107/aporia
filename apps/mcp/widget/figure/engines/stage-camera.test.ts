import * as spatialApi from "@aporia/scene-stage/spatial";
// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import * as stage from "@aporia/scene-stage";
import type { SpatialCallbacks, SpatialFactory } from "@aporia/scene-stage/spatial";
import { StageSlot } from "./stage.js";
import { loadStage } from "./chunks.js";
import { translator } from "../../shared/i18n.js";
import type { ExternalsOptions } from "./externals.js";
vi.mock("./chunks.js", () => ({ loadStage: vi.fn() }));
const pose = {
  position: [0, 0, 7],
  target: [0, 0, 0],
  quaternion: [0, 0, 1, 0],
  distance: 7,
} as const;
it("saves and restores complete native cameras without reporting events after disposal", async () => {
  let callbacks: SpatialCallbacks | undefined, last: stage.StageContext | undefined;
  const spatial: SpatialFactory = (_host, _stage, _context, port) => {
    callbacks = port;
    return {
      baseline: () => ({}),
      update: (context) => {
        last = context;
      },
      visibility: () => {},
      project: () => undefined,
      frame: () => undefined,
      dispose: () => {},
    };
  };
  vi.mocked(loadStage).mockResolvedValue({
    stage,
    spatial: { ...spatialApi, mountStageSpatial: spatial },
  });
  const composition = {
      nodes: [{ id: "world", kind: "space3d", scene: { objects: [{ id: "part", shape: "box" }] } }],
    },
    onView = vi.fn();
  const mounted = new StageSlot(
    document.createElement("div"),
    {
      id: "s",
      type: "stage",
      props: { composition },
      box: { x: 0, y: 0, width: 390, height: 260 },
      scope: {},
    },
    options({ primitives: [{ id: "s", type: "stage", composition }] }, onView),
  );
  await mounted.prepared;
  callbacks?.camera("main", pose);
  expect(onView).toHaveBeenCalledWith("s._camera.main", pose);
  mounted.restore({ cameras: { "s._camera.main": pose } });
  expect(last?.pose?.["_camera.main"]).toEqual(pose);
  mounted.dispose();
  callbacks?.camera("main", pose);
  expect(onView).toHaveBeenCalledOnce();
});
function options(spec: unknown, onView: NonNullable<ExternalsOptions["onView"]>): ExternalsOptions {
  return {
    spec,
    onView,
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
  };
}
