// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import * as engine from "@aporia/scene-stage";
import * as motionAPI from "@aporia/scene-runtime/motion";
import { sandboxStage } from "./stage.js";
import type { SandboxCtx } from "./runtime.js";
type ParamListener = Parameters<SandboxCtx["onParams"]>[0];
function fixture() {
  const disposals: (() => void)[] = [],
    params: ParamListener[] = [],
    themes: (() => void)[] = [];
  const setParam = vi.fn();
  const ctx: SandboxCtx = {
    assets: {},
    root: document.createElement("div"),
    locale: "es",
    params: { p: 10 },
    selection: [],
    size: { width: 390, height: 260 },
    theme: { mode: "light", tokens: {} },
    presentation: undefined,
    camera: undefined,
    revealed: true,
    visible: true,
    reducedMotion: true,
    lib: {},
    motion: Object.assign(
      motionAPI.createMotion({ now: () => 0, request: () => 0, cancel: () => {} }),
      motionAPI,
    ),
    onDispose: (cb) => {
      disposals.push(cb);
      return () => {
        const i = disposals.indexOf(cb);
        if (i >= 0) disposals.splice(i, 1);
      };
    },
    onParams: (cb) => {
      params.push(cb);
      return () => {
        const i = params.indexOf(cb);
        if (i >= 0) params.splice(i, 1);
      };
    },
    onTheme: (cb) => {
      themes.push(() => {
        cb(ctx.theme);
      });
      return () => {};
    },
    onSelection: () => () => {},
    onFocus: () => () => {},
    onCamera: () => () => {},
    onPresentation: () => () => {},
    onVisibility: () => () => {},
    onReveal: () => () => {},
    onResize: () => () => {},
    setParam,
    select: vi.fn(),
    setReadout: vi.fn(),
    setCamera: vi.fn(),
  };
  return { ctx, disposals, params, themes, setParam };
}
it("uses authoritative parameter grids in programmatic stages, including continuous ranges", async () => {
  const { ctx, setParam } = fixture();
  const ranged = { ...ctx, parameterRanges: { p: { min: 1, max: 11, step: 0.25 } } };
  const handle = await sandboxStage(ranged, engine, undefined, vi.fn()).mount({
    nodes: [{ id: "p", kind: "circle", x: "$p", label: "Position", drag: { x: "p", step: 0 } }],
  });
  ctx.root
    .querySelector("[data-stage-node]")
    ?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
  expect(setParam).toHaveBeenLastCalledWith("p", 10.25, true);
  handle.dispose();
});
it("restores saved reader ownership when a programmatic stage mounts asynchronously", async () => {
  const { ctx, setParam } = fixture();
  const handle = await sandboxStage(
    { ...ctx, readerParameters: ["p"] },
    engine,
    undefined,
    vi.fn(),
  ).mount(
    { nodes: [{ id: "p", kind: "circle", x: "p", label: "Position", drag: { x: "p" } }] },
    { presentation: { initial: "b", states: { b: { p: { x: 90 } } } } },
  );
  expect(ctx.root.querySelector('[data-stage-node="p"]')?.getAttribute("transform")).toBe(
    "matrix(1 0 0 1 10 0)",
  );
  expect(setParam).not.toHaveBeenCalled();
  handle.dispose();
});
it("yields only explicitly edited quantities even when a same-value reader input carries the full scope", async () => {
  const { ctx, params } = fixture();
  ctx.params = { p: 10, q: 20 };
  const handle = await sandboxStage(
    { ...ctx, reducedMotion: false },
    engine,
    undefined,
    vi.fn(),
  ).mount(
    {
      nodes: ["p", "q"].map((id) => ({
        id,
        kind: "circle",
        x: id,
        label: id,
        drag: { x: id },
      })),
    },
    {
      clock: { now: () => 0, request: () => 1, cancel: () => {} },
      presentation: { initial: "a", states: { a: {}, b: { p: { x: 100 }, q: { x: 200 } } } },
    },
  );
  handle.present("b", true);
  handle.seek(0.5);
  params.forEach((cb) => {
    cb({ p: 10, q: 20 }, "reader", ["p"]);
  });
  expect(ctx.root.querySelector('[data-stage-node="q"]')?.getAttribute("transform")).toBe(
    "matrix(1 0 0 1 110 0)",
  );
  handle.seek(1);
  expect(ctx.root.querySelector('[data-stage-node="p"]')?.getAttribute("transform")).toBe(
    "matrix(1 0 0 1 10 0)",
  );
  expect(ctx.root.querySelector('[data-stage-node="q"]')?.getAttribute("transform")).toBe(
    "matrix(1 0 0 1 200 0)",
  );
  handle.dispose();
});
it("keeps a programmatic stage reactive without rebuilding its DOM", async () => {
  const { ctx, disposals, params, themes, setParam } = fixture(),
    facade = sandboxStage(ctx, engine, undefined, vi.fn());
  const handle = await facade.mount({
    nodes: [
      { id: "p", kind: "circle", x: "p", label: "Punto", selectable: true, drag: { x: "p" } },
    ],
  });
  const mark = ctx.root.querySelector("[data-stage-node]");
  if (!mark) throw new Error("missing point");
  mark.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
  expect(setParam).toHaveBeenCalledWith("p", 11, true);
  expect(ctx.params["p"]).toBe(11);
  mark.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  expect(ctx.selection).toEqual(["p"]);
  ctx.params = { p: 20 };
  params.forEach((cb) => {
    cb(ctx.params);
  });
  ctx.theme = { mode: "dark", tokens: { "--scene-ink": "#eeeeee" } };
  themes.forEach((cb) => {
    cb();
  });
  expect(ctx.root.querySelector("[data-stage-node]")).toBe(mark);
  expect(mark.getAttribute("transform")).toContain("20");
  expect(mark.getAttribute("data-selected")).toBe("true");
  [...disposals].forEach((cb) => {
    cb();
  });
  handle.dispose();
  expect(ctx.root.children).toHaveLength(0);
});
it("cancels a pending programmatic mount before allocating DOM", async () => {
  const { ctx, disposals } = fixture(),
    facade = sandboxStage(ctx, engine, undefined, vi.fn());
  const pending = facade.mount({ nodes: [{ id: "p", kind: "circle" }] });
  [...disposals].forEach((cb) => {
    cb();
  });
  await expect(pending).rejects.toThrow("disposed");
  expect(ctx.root.children).toHaveLength(0);
});

it("retains visibility received during preparation and releases subscriptions", async () => {
  const { ctx, params, disposals } = fixture();
  Object.defineProperty(ctx, "reducedMotion", { value: false });
  let visibility: ((visible: boolean) => void) | undefined;
  ctx.onVisibility = (cb) => {
    visibility = cb;
    return () => {
      visibility = undefined;
    };
  };
  let done: ((v: engine.StagePrepared) => void) | undefined;
  const preparing = new Promise<engine.StagePrepared>((resolve) => {
    done = resolve;
  });
  const library = { ...engine, prepareWith: () => preparing };
  const callbacks = new Map<number, (t: number) => void>();
  let ticket = 0;
  const clock = {
    now: () => 0,
    request: (cb: (t: number) => void) => {
      callbacks.set(++ticket, cb);
      return ticket;
    },
    cancel: (id: unknown) => {
      callbacks.delete(Number(id));
    },
  };
  const pending = sandboxStage(ctx, library, undefined, vi.fn()).mount(
    { nodes: [{ id: "p", kind: "circle" }] },
    { clock, presentation: { initial: "a", states: { a: { p: { x: 0 } }, b: { p: { x: 100 } } } } },
  );
  visibility?.(false);
  done?.({ math: {}, primitives: {} });
  const handle = await pending;
  handle.present("b", true);
  expect(callbacks.size).toBe(0);
  handle.dispose();
  expect(visibility).toBeUndefined();
  expect(params).toHaveLength(0);
  expect(disposals).toHaveLength(0);
});

it("releases early subscriptions when compilation or mounting fails", async () => {
  const { ctx, disposals } = fixture();
  let stopped = 0;
  ctx.onVisibility = () => () => {
    stopped++;
  };
  const facade = sandboxStage(ctx, engine, undefined, vi.fn());
  await expect(facade.mount({ nodes: [{ id: "invalid", kind: "unknown" }] })).rejects.toThrow();
  expect(disposals).toHaveLength(0);
  expect(stopped).toBe(1);
  const failing = {
    ...engine,
    mountStage: () => {
      throw new Error("mount rejected");
    },
  };
  await expect(
    sandboxStage(ctx, failing, undefined, vi.fn()).mount({ nodes: [{ id: "p", kind: "circle" }] }),
  ).rejects.toThrow("mount rejected");
  expect(disposals).toHaveLength(0);
  expect(stopped).toBe(2);
});
