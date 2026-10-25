import type * as Kernel from "@aporia/scene-3d/kernel";
// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { Box3, Vector3, PerspectiveCamera, OrthographicCamera, Quaternion } from "three";
import {
  compileStage,
  mountStage,
  baseStageFrame,
  validatePose,
  type StageContext,
} from "../index.js";
import {
  createSpatialCamera,
  setSpatialCamera,
  projectPoint,
  fitSpatialCamera,
  cameraPose,
} from "./camera.js";
import { mountStageSpatial } from "./index.js";
import { createGraph } from "@aporia/scene-3d/kernel";
vi.mock("@aporia/scene-3d/kernel", async (original) => {
  const actual = await original<typeof Kernel>();
  return {
    ...actual,
    createGraph: vi.fn(actual.createGraph),
    createWebGLRenderer: () => ({ setSize: vi.fn(), draw: vi.fn(), dispose: vi.fn() }),
  };
});
const context: StageContext = {
  width: 640,
  height: 400,
  locale: "es",
  params: {},
  theme: {
    mode: "light",
    ink: "#111111",
    muted: "#888888",
    accent: "#3388bb",
    tension: "#cc7755",
    background: "#ffffff",
  },
};
const definition = {
  viewports: [
    {
      id: "space",
      mode: "3d",
      projection: "perspective",
      box: [0, 0, 600, 360],
      camera: { position: [0, 0, 10], target: [0, 0, 0] },
    },
  ],
  nodes: [
    {
      id: "world",
      kind: "space3d",
      label: "Conjunto",
      scene: { objects: [{ id: "part", shape: "box", label: "Pieza", position: [1, 0, 0] }] },
    },
    { id: "label", kind: "text", text: "Pieza", project: { space: "world", object: "part" } },
  ],
};
afterEach(() => {
  vi.unstubAllGlobals();
});
it("shares perspective and orthographic projection with screen labels", () => {
  const stage = compileStage(definition),
    view = stage.spec.viewports?.[0];
  if (!view) throw new Error("missing view");
  const camera = createSpatialCamera(view, 2),
    box = { x: 10, y: 20, width: 400, height: 200 };
  expect(projectPoint([0, 0, 0], camera, box)).toMatchObject({ x: 210, y: 120 });
  expect(projectPoint([0, 0, 20], camera, box)).toBeUndefined();
  const ortho = createSpatialCamera({ ...view, projection: "orthographic" }, 2);
  expect(ortho).toBeInstanceOf(OrthographicCamera);
  setSpatialCamera(
    ortho,
    { position: [0, 0, 10], target: [0, 0, 0], quaternion: [0, 0, 0, 1], distance: 5 },
    2,
  );
  expect(ortho.position.z).toBe(5);
  expect(() => {
    setSpatialCamera(camera, { position: [0, 0, 0], target: [0, 0, 0] }, 1);
  }).toThrow();
  expect(() => {
    setSpatialCamera(
      camera,
      { position: [0, 0, 5], target: [0, 0, 0], quaternion: [0, 0, 0, 0] },
      1,
    );
  }).toThrow();
  expect(() => {
    setSpatialCamera(camera, { position: [0, 0, 5], target: [0, 0, 0], distance: -1 }, 1);
  }).toThrow();
  expect(
    cameraPose(
      { position: [1, 2, 3], target: [0, 0, 0], quaternion: [0, 0, 0, 1], distance: 5 },
      { position: [0, 0, 1], target: [0, 0, 0] },
    ),
  ).toMatchObject({ distance: 5 });
});
it("fits translated geometry and narrow screens at any scale", () => {
  for (const scale of [1e-4, 1, 1e4]) {
    const camera = new PerspectiveCamera(45, 0.4, 0.001, 1e9);
    camera.position.set(0, 0, 10);
    camera.lookAt(0, 0, 0);
    const bounds = new Box3(
        new Vector3(9 * scale, -scale, -scale),
        new Vector3(11 * scale, scale, scale),
      ),
      pose = fitSpatialCamera(bounds, camera);
    if (!pose) throw new Error("fit failed");
    setSpatialCamera(camera, pose, 0.4);
    for (const point of boxCorners(bounds)) {
      const p = point.project(camera);
      expect(Math.abs(p.x)).toBeLessThan(1);
      expect(Math.abs(p.y)).toBeLessThan(1);
    }
  }
  expect(fitSpatialCamera(new Box3(), new OrthographicCamera())).toBeUndefined();
});
it("retains spatial geometry while moving objects, cameras and projected labels", () => {
  let ticket = 0;
  const jobs = new Map<number, FrameRequestCallback>();
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
    jobs.set(++ticket, cb);
    return ticket;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => jobs.delete(id));
  const host = document.createElement("div");
  document.body.append(host);
  const handle = mountStage(host, definition, {
    context,
    spatial: mountStageSpatial,
    presentation: {
      initial: "a",
      states: {
        a: {},
        b: {
          "world.part": { position: [3, 0, 0], opacity: 0.3 },
          "_camera.space": { position: [1, 0, 10], target: [1, 0, 0] },
        },
      },
    },
  });
  const graph = vi.mocked(createGraph).mock.results.at(-1)?.value as ReturnType<typeof createGraph>;
  const geometry = graph.byId.get("part")?.content;
  const before = handle.project("world", "part");
  handle.present("b");
  expect(typeof handle.project("world", "part")?.x).toBe("number");
  expect(before).toBeDefined();
  expect(graph.byId.get("part")?.content).toBe(geometry);
  expect(handle.frame("space", ["part"])).toHaveProperty("position");
  handle.update({ width: 390, height: 500, selection: ["world.part"] });
  expect(host.querySelector("[data-stage-space]")?.getAttribute("style")).toContain("390px");
  handle.visibility(false);
  handle.visibility(true);
  handle.present("a");
  expect(graph.byId.get("part")?.wrapper.matrix.elements[12]).toBe(1);
  const el = host.querySelector("[data-stage-space]");
  el?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
  for (const cb of jobs.values()) cb(1);
  handle.dispose();
  handle.dispose();
  expect(host.children).toHaveLength(0);
  expect(handle.project("world")).toBeUndefined();
  expect(handle.frame("space")).toBeUndefined();
  host.remove();
});
it("validates spatial definitions, cameras and structured endpoints", () => {
  const stage = compileStage(definition),
    base = baseStageFrame(stage, context);
  expect(base["world.part"]?.["position"]).toEqual([1, 0, 0]);
  for (const pose of [
    { position: [0, 0] },
    { quaternion: [0, 0, 0, 0] },
    { points: [[Infinity, 0]] },
    { distance: 0 },
  ])
    expect(() => {
      validatePose(pose);
    }).toThrow();
  expect(() =>
    compileStage({
      nodes: [{ id: "bad", kind: "space3d", scene: { objects: [{ shape: "oops" }] } }],
    }),
  ).toThrow();
  expect(() => mountStage(document.createElement("div"), definition, { context })).toThrow(
    "spatial library",
  );
  const q = new Quaternion(0, 0, Math.sin(Math.PI / 4), Math.cos(Math.PI / 4));
  expect(q.length()).toBeCloseTo(1);
});
it.each([false, true])(
  "restores the reader camera immediately without inheriting initial orientation (player=%s)",
  (player) => {
    const host = document.createElement("div"),
      view = {
        ...definition.viewports[0],
        camera: { position: [0, 0, 10], target: [0, 0, 0], quaternion: [0, 1, 0, 0], distance: 5 },
      },
      input = { ...definition, viewports: [view] },
      options = {
        context,
        spatial: mountStageSpatial,
        ...(player ? { presentation: { initial: "a", states: { a: {} } } } : {}),
      },
      handle = mountStage(host, input, options),
      before = handle.project("world", "part")?.x;
    handle.restoreCamera("space", { position: [0, 0, 20], target: [0, 0, 0] });
    const restored = handle.project("world", "part")?.x;
    expect(restored).toBeGreaterThan(Number(before));
    handle.update({});
    expect(handle.project("world", "part")?.x).toBe(restored);
    const saved = handle.snapshot()["_camera.space"];
    handle.dispose();
    const reopened = mountStage(host, input, options);
    reopened.restoreCamera("space", saved ?? {});
    expect(reopened.project("world", "part")?.x).toBe(restored);
    reopened.resetView();
    expect(reopened.project("world", "part")?.x).toBe(before);
    reopened.dispose();
  },
);

function boxCorners(bounds: Box3): Vector3[] {
  const points: Vector3[] = [];
  for (const x of [bounds.min.x, bounds.max.x])
    for (const y of [bounds.min.y, bounds.max.y])
      for (const z of [bounds.min.z, bounds.max.z]) points.push(new Vector3(x, y, z));
  return points;
}

it("hides authored spatial groups and their projected labels from drawing and focus", () => {
  vi.stubGlobal("requestAnimationFrame", () => 1);
  vi.stubGlobal("cancelAnimationFrame", () => {});
  const host = document.createElement("div"),
    nodes = [
      { id: "hidden", kind: "group", visible: 0 },
      ...definition.nodes.map((n) => (n.id === "world" ? { ...n, parent: "hidden" } : n)),
    ],
    handle = mountStage(host, { ...definition, nodes }, { context, spatial: mountStageSpatial });
  const space = host.querySelector<HTMLElement>("[data-stage-space]");
  expect(space?.hidden).toBe(true);
  expect(space?.inert).toBe(true);
  expect(handle.project("world", "part")).toBeUndefined();
  handle.update({ pose: { hidden: { visible: 1 } } });
  expect(space?.hidden).toBe(false);
  expect(handle.project("world", "part")).toBeDefined();
  handle.dispose();
});

it("animates back from a rolled camera to an implicit look-at baseline without jumping", () => {
  const host = document.createElement("div"),
    input = {
      ...definition,
      nodes: definition.nodes.map((n) =>
        n.id === "world"
          ? { ...n, scene: { objects: [{ id: "part", shape: "box", position: [1, 0, 0] }] } }
          : n,
      ),
    };
  const handle = mountStage(host, input, {
    context,
    spatial: mountStageSpatial,
    clock: { now: () => 0, request: () => 1, cancel: () => {} },
    presentation: {
      initial: "a",
      states: { a: { "_camera.space": { quaternion: [0, 0, 1, 0] } }, b: {} },
    },
  });
  const before = handle.project("world", "part");
  handle.present("b", true);
  expect(handle.project("world", "part")?.x).toBeCloseTo(Number(before?.x));
  handle.seek(0.5);
  const middle = handle.project("world", "part");
  expect(middle?.x).not.toBeCloseTo(Number(before?.x));
  handle.seek(0.999999);
  const justBefore = handle.project("world", "part");
  handle.seek(1);
  expect(handle.project("world", "part")?.x).toBeCloseTo(Number(justBefore?.x));
  handle.present("b");
  expect(handle.project("world", "part")?.x).toBeCloseTo(Number(justBefore?.x));
  handle.dispose();
});

it("reconstructs an implicit camera endpoint after a large seek or a direct cut", () => {
  const host = document.createElement("div"),
    states = { base: {}, moved: { "_camera.space": { position: [3, 2, 10], target: [2, 1, 0] } } };
  const handle = mountStage(host, definition, {
    context,
    spatial: mountStageSpatial,
    clock: { now: () => 0, request: () => 1, cancel: () => {} },
    presentation: { initial: "base", states },
  });
  const expected = handle.project("world", "part");
  handle.present("moved");
  expect(handle.project("world", "part")?.x).not.toBeCloseTo(Number(expected?.x));
  handle.present("base", true);
  handle.seek(0.1);
  handle.seek(1);
  expect(handle.project("world", "part")).toEqual(expected);
  handle.present("moved");
  handle.present("base");
  expect(handle.project("world", "part")).toEqual(expected);
  handle.dispose();
});

it.each(["perspective", "orthographic"] as const)(
  "keeps distance semantics consistent across implicit orientations (%s)",
  (projection) => {
    const host = document.createElement("div"),
      input = {
        ...definition,
        viewports: [
          {
            ...definition.viewports[0],
            projection,
            camera: { position: [0, 0, 10], target: [0, 0, 0], distance: 5 },
          },
        ],
      };
    const states = {
      a: { "_camera.space": { quaternion: [0, 0, 1, 0] } },
      b: { "_camera.space": { position: [4, 2, 8], target: [1, -1, 0] } },
    };
    const handle = mountStage(host, input, {
      context,
      spatial: mountStageSpatial,
      clock: { now: () => 0, request: () => 1, cancel: () => {} },
      presentation: { initial: "a", states },
    });
    handle.present("b", true);
    handle.seek(0.999999);
    const before = handle.project("world", "part");
    handle.seek(1);
    expect(handle.project("world", "part")?.y).toBeCloseTo(Number(before?.y));
    handle.present("b");
    expect(handle.project("world", "part")?.y).toBeCloseTo(Number(before?.y));
    handle.dispose();
  },
);

it("starts reader orbit from the displayed camera distance and roll", () => {
  let tick: FrameRequestCallback | undefined;
  vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) => {
    tick = fn;
    return 1;
  });
  vi.stubGlobal("cancelAnimationFrame", () => {});
  const host = document.createElement("div"),
    input = {
      ...definition,
      viewports: [
        {
          ...definition.viewports[0],
          camera: {
            position: [0, 0, 10],
            target: [0, 0, 0],
            distance: 5,
            quaternion: [0, 0, 1, 0],
          },
        },
      ],
    };
  const handle = mountStage(host, input, {
    context,
    spatial: mountStageSpatial,
    presentation: { initial: "a", states: { a: {} } },
  });
  const before = handle.project("world", "part");
  host
    .querySelector("[data-stage-space]")
    ?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
  tick?.(1);
  const after = handle.project("world", "part"),
    saved = handle.snapshot()["_camera.space"];
  expect(Math.abs(Number(after?.x) - Number(before?.x))).toBeLessThan(15);
  expect(saved?.["quaternion"]).toBeDefined();
  expect(Math.hypot(...(saved?.["position"] as number[]))).toBeCloseTo(5);
  handle.dispose();
});

it("lays out native panels with viewport-sized bounds and transforms projected labels with their panel", () => {
  const host = document.createElement("div"),
    input = {
      ...definition,
      nodes: [
        { id: "group", kind: "group", affine: [0.6, 0.3, -0.3, 0.6, 80, 20] },
        ...definition.nodes.map((node) =>
          node.id === "world" ? { ...node, parent: "group" } : node,
        ),
      ],
    };
  const plain = mountStage(document.createElement("div"), definition, {
      context,
      spatial: mountStageSpatial,
    }),
    before = plain.project("world", "part"),
    handle = mountStage(host, input, { context, spatial: mountStageSpatial });
  const after = handle.project("world", "part");
  expect(after?.x).toBeCloseTo(0.6 * Number(before?.x) - 0.3 * Number(before?.y) + 80);
  expect(after?.y).toBeCloseTo(0.3 * Number(before?.x) + 0.6 * Number(before?.y) + 20);
  expect(host.querySelector<HTMLElement>("[data-stage-space]")?.style.transform).toBe(
    "matrix(0.6,0.3,-0.3,0.6,80,20)",
  );
  handle.update({ pose: { group: { growth: 0 } } });
  expect(host.querySelector<HTMLElement>("[data-stage-space]")?.hidden).toBe(true);
  expect(handle.project("world", "part")).toBeUndefined();
  handle.dispose();
  plain.dispose();
});

function dragPanel(
  host: HTMLElement,
  values: { x: number; y: number; dx: number; dy: number; rect: DOMRect },
): void {
  const canvas = host.querySelector("canvas");
  if (!canvas) throw new Error("Missing canvas");
  canvas.getBoundingClientRect = () => values.rect;
  canvas.setPointerCapture = vi.fn();
  for (const [type, x, y] of [
    ["pointerdown", values.x, values.y],
    ["pointermove", values.x + values.dx, values.y + values.dy],
    ["pointerup", values.x + values.dx, values.y + values.dy],
  ] as const)
    canvas.dispatchEvent(
      Object.assign(new MouseEvent(type, { bubbles: true, clientX: x, clientY: y }), {
        pointerId: 1,
      }),
    );
}
it("maps background orbit drags through the panel transform at the same sensitivity", () => {
  const jobs: FrameRequestCallback[] = [];
  vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) => {
    jobs.push(fn);
    return jobs.length;
  });
  vi.stubGlobal("cancelAnimationFrame", () => {});
  const plainHost = document.createElement("div"),
    movedHost = document.createElement("div"),
    plain = mountStage(plainHost, definition, { context, spatial: mountStageSpatial }),
    moved = mountStage(
      movedHost,
      {
        ...definition,
        nodes: [
          { id: "g", kind: "group", affine: [0.6, 0.3, -0.3, 0.6, 80, 20] },
          ...definition.nodes.map((n) => (n.id === "world" ? { ...n, parent: "g" } : n)),
        ],
      },
      { context, spatial: mountStageSpatial },
    );
  dragPanel(plainHost, {
    x: 50,
    y: 50,
    dx: 20,
    dy: 10,
    rect: { left: 0, top: 0, width: 600, height: 360 } as DOMRect,
  });
  dragPanel(movedHost, {
    x: 95,
    y: 65,
    dx: 9,
    dy: 12,
    rect: { left: -28, top: 20, width: 468, height: 396 } as DOMRect,
  });
  jobs.forEach((fn) => {
    fn(1);
  });
  const a = plain.snapshot()["_camera.space"]?.["position"] as number[],
    b = moved.snapshot()["_camera.space"]?.["position"] as number[];
  a.forEach((value, i) => {
    expect(b[i]).toBeCloseTo(value);
  });
  plain.dispose();
  moved.dispose();
});
