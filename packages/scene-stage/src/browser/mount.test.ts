// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { mountStage } from "./mount.js";
import { compileStage } from "../compile.js";
import { prepareWith } from "../preparation.js";
import type { StageContext } from "../types.js";
const context: StageContext = {
  width: 390,
  height: 300,
  locale: "es",
  params: { p: 10 },
  theme: {
    ink: "#111111",
    accent: "#3377aa",
    muted: "#888888",
    tension: "#cc7755",
    background: "#ffffff",
  },
};
it("animates and reconstructs imported part poses without a previously declared state", async () => {
  const host = document.createElement("div"),
    spec = {
      nodes: [
        { id: "art", kind: "svg", asset: "source", assetParts: ["part"], width: 100, height: 100 },
      ],
    },
    source =
      '<svg viewBox="0 0 100 100"><rect id="part" x="10" y="20" width="30" height="10"/></svg>',
    assets = { source: `data:image/svg+xml;base64,${btoa(source)}` },
    prepared = await prepareWith(compileStage(spec), undefined, undefined, assets),
    options = {
      context: { ...context, prepared, assets },
      clock: { now: () => 0, request: () => 1, cancel: () => {} },
      presentation: { initial: "a", states: { a: {}, b: { "art.part": { rotate: 90 } } } },
    },
    handle = mountStage(host, spec, options);
  const transform = () => host.querySelector('[data-math-part="part"]')?.getAttribute("transform");
  expect(() => {
    handle.present("b", true);
  }).not.toThrow();
  handle.seek(0.5);
  expect(transform()).toContain("0.707");
  handle.seek(1);
  const final = transform();
  expect(final).toContain("matrix(");
  handle.present("a", true);
  handle.seek(1);
  expect(transform()).toBeNull();
  handle.dispose();
  const reopened = mountStage(host, spec, {
    ...options,
    presentation: { ...options.presentation, initial: "b" },
  });
  expect(transform()).toBe(final);
  reopened.dispose();
});
it("retains focused DOM and selection during presentation, theme and parameter updates", () => {
  const host = document.createElement("div"),
    onSelect = vi.fn(),
    onParam = vi.fn(),
    onHeight = vi.fn();
  document.body.append(host);
  const handle = mountStage(
    host,
    {
      nodes: [
        {
          id: "point",
          kind: "circle",
          x: "p",
          y: 100,
          radius: 12,
          label: "Punto",
          selectable: true,
          drag: { x: "p", min: 0, max: 100, step: 2 },
        },
      ],
    },
    {
      context,
      onSelect,
      onParam,
      onHeight,
      presentation: { initial: "a", states: { a: {}, b: { point: { y: 150 } } } },
    },
  );
  const mark = host.querySelector<SVGElement>("[data-stage-node='point']");
  if (!mark) throw new Error("missing point");
  mark.focus();
  mark.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  expect(onSelect).toHaveBeenCalledWith("point");
  handle.present("b");
  handle.update({ theme: { ...context.theme, ink: "#eeeeee" } });
  expect(host.querySelector("[data-stage-node='point']")).toBe(mark);
  expect(document.activeElement).toBe(mark);
  expect(mark.getAttribute("data-selected")).toBe("true");
  mark.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "ArrowRight" }));
  expect(onParam).toHaveBeenLastCalledWith("p", 12, true);
  expect(mark.getAttribute("transform")).toContain("12");
  mark.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Enter" }));
  expect(onSelect).toHaveBeenCalledTimes(2);
  handle.visibility(false);
  handle.visibility(true);
  expect(onHeight).toHaveBeenCalledWith(300);
  handle.dispose();
  handle.dispose();
  handle.update({ params: { p: 99 } });
  handle.present("a");
  expect(host.children).toHaveLength(0);
  host.remove();
});
it("does not expose hidden representations to focus or add teaching controls", () => {
  const host = document.createElement("div");
  const h = mountStage(
    host,
    { nodes: [{ id: "p", kind: "rect", label: "Hidden", selectable: true, opacity: 0 }] },
    { context },
  );
  expect(host.querySelector("[tabindex]")).toBeNull();
  expect(host.querySelector("button")).toBeNull();
  h.update({ pose: { p: { opacity: 1 } } });
  expect(host.querySelector("[tabindex='0']")).not.toBeNull();
  expect(h.snapshot()).toEqual({ p: { opacity: 1 } });
  h.dispose();
});
it("applies direct manipulation through explicit parameter mappings without hover changes", () => {
  const host = document.createElement("div"),
    onParam = vi.fn();
  const h = mountStage(
    host,
    {
      nodes: [
        {
          id: "p",
          kind: "circle",
          x: "p",
          label: "Position",
          selectable: true,
          drag: { x: "p", min: 0, max: 20, step: 1 },
        },
      ],
    },
    { context, onParam },
  );
  const mark = host.querySelector("[data-stage-node]");
  if (!mark) throw new Error("missing point");
  const pointer = (type: string, x: number) => {
    const e = new MouseEvent(type, { bubbles: true, button: 0, clientX: x, clientY: 0 });
    Object.defineProperty(e, "pointerId", { value: 1 });
    mark.dispatchEvent(e);
  };
  const original = mark.outerHTML;
  mark.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
  expect(mark.outerHTML).toBe(original);
  pointer("pointerdown", 10);
  pointer("pointermove", 30);
  pointer("pointerup", 30);
  expect(onParam).toHaveBeenLastCalledWith("p", 20, true);
  h.dispose();
});
it("maps drag translations through the parent space, excluding own scale", () => {
  const host = document.createElement("div"),
    onParam = vi.fn();
  const h = mountStage(
    host,
    {
      nodes: [
        {
          id: "p",
          kind: "circle",
          x: "p",
          scaleX: 2,
          scaleY: 2,
          label: "Position",
          drag: { x: "p" },
        },
      ],
    },
    { context, onParam },
  );
  const mark = host.querySelector<SVGGraphicsElement>("[data-stage-node]");
  if (!mark) throw new Error("missing point");
  Object.defineProperty(mark, "getScreenCTM", {
    value: () => ({ a: 2, b: 0, c: 0, d: 2, e: 10, f: 0 }),
  });
  const pointer = (type: string, x: number) => {
    const e = new MouseEvent(type, { bubbles: true, button: 0, clientX: x });
    Object.defineProperty(e, "pointerId", { value: 1 });
    mark.dispatchEvent(e);
  };
  pointer("pointerdown", 0);
  pointer("pointermove", 20);
  pointer("pointerup", 20);
  expect(onParam).toHaveBeenLastCalledWith("p", 30, true);
  h.dispose();
});
it("applies group clipping to its visible descendants", () => {
  const host = document.createElement("div");
  const h = mountStage(
    host,
    {
      nodes: [
        { id: "clip", kind: "rect", width: 10, height: 10, definition: true },
        { id: "g", kind: "group", clip: "clip" },
        { id: "child", kind: "rect", parent: "g", width: 100, height: 100 },
      ],
    },
    { context },
  );
  const child = host.querySelector("[data-stage-node='child']");
  expect(child?.closest("[clip-path*='clip-clip']")).not.toBeNull();
  h.dispose();
});
it("hands an animated position to the gesture without exposing its original parameter", () => {
  const host = document.createElement("div"),
    onParam = vi.fn();
  const h = mountStage(
    host,
    { nodes: [{ id: "p", kind: "circle", x: "p", label: "Position", drag: { x: "p" } }] },
    { context, onParam, presentation: { initial: "a", states: { a: { p: { x: 50 } } } } },
  );
  const mark = host.querySelector("[data-stage-node]");
  if (!mark) throw new Error("missing point");
  const event = new MouseEvent("pointerdown", { bubbles: true, button: 0, clientX: 50 });
  Object.defineProperty(event, "pointerId", { value: 1 });
  mark.dispatchEvent(event);
  expect(onParam).not.toHaveBeenCalled();
  expect(mark.getAttribute("transform")).toContain("50");
  const move = new MouseEvent("pointermove", { bubbles: true, button: 0, clientX: 60 });
  Object.defineProperty(move, "pointerId", { value: 1 });
  mark.dispatchEvent(move);
  expect(onParam).toHaveBeenLastCalledWith("p", 60, false);
  expect(mark.getAttribute("transform")).toContain("60");
  h.dispose();
});
it("uses the parameter grid origin and authoritative model precision", () => {
  const host = document.createElement("div"),
    onParam = vi.fn();
  const h = mountStage(
    host,
    {
      nodes: [
        {
          id: "p",
          kind: "circle",
          x: "p",
          label: "Position",
          drag: { x: "p", min: 1, max: 11, step: 2 },
        },
      ],
    },
    {
      context: {
        ...context,
        params: { p: 3 },
        parameterRanges: { p: { min: 1, max: 11, step: 0.25 } },
      },
      onParam,
    },
  );
  const mark = host.querySelector("[data-stage-node]");
  if (!mark) throw new Error("missing point");
  mark.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "ArrowRight" }));
  expect(onParam).toHaveBeenLastCalledWith("p", 3.25, true);
  h.dispose();
});

it("reports height only when it changes, including a reentrant host resize", () => {
  const host = document.createElement("div");
  const holder: { mounted: ReturnType<typeof mountStage> | undefined } = { mounted: undefined };
  const onHeight = vi.fn(() => {
    holder.mounted?.update({ height: 300 });
  });
  const mounted = mountStage(
    host,
    { nodes: [{ id: "p", kind: "circle" }] },
    { context: { ...context, height: 300 }, onHeight },
  );
  holder.mounted = mounted;
  mounted.update({ width: 390 });
  mounted.update({ params: { p: 20 } });
  expect(onHeight).toHaveBeenCalledTimes(1);
  mounted.dispose();
});
it("reasserts the same required height when the host reallocates too little room", () => {
  const host = document.createElement("div"),
    holder: { mounted?: ReturnType<typeof mountStage> } = {},
    reports: number[] = [];
  const onHeight = (height: number) => {
    reports.push(height);
    holder.mounted?.update({ height });
  };
  const handle = mountStage(
    host,
    { nodes: [{ id: "point", kind: "circle", y: 450, radius: 20 }] },
    { context, onHeight },
  );
  holder.mounted = handle;
  const required = reports[0];
  if (required === undefined) throw new Error("Missing content height");
  handle.update({ height: required });
  handle.update({ height: 300 });
  expect(reports).toEqual([required, required]);
  expect(host.querySelector("svg")?.getAttribute("height")).toBe(String(required));
  handle.update({ theme: { ...context.theme, background: "#222222" } });
  expect(reports).toHaveLength(2);
  handle.dispose();
});
it("does not recursively notify or spam when a host constrains the requested height", () => {
  const host = document.createElement("div"),
    holder: { mounted?: ReturnType<typeof mountStage> } = {};
  const onHeight = vi.fn(() => {
    holder.mounted?.update({ height: 300 });
  });
  const handle = mountStage(
    host,
    { nodes: [{ id: "point", kind: "circle", y: 450, radius: 20 }] },
    { context, onHeight },
  );
  holder.mounted = handle;
  handle.update({ height: 500 });
  expect(() => {
    handle.update({ height: 300 });
  }).not.toThrow();
  const before = onHeight.mock.calls.length;
  handle.update({ params: { p: 11 } });
  expect(onHeight).toHaveBeenCalledTimes(before);
  handle.dispose();
});
