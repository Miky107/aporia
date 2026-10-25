// @vitest-environment jsdom
import { expect, it } from "vitest";
import { mountStage } from "./mount.js";
import type { StageContext } from "../types.js";
const context: StageContext = {
  width: 390,
  height: 300,
  locale: "en",
  params: { p: 10 },
  theme: {
    ink: "#111111",
    muted: "#888888",
    accent: "#118899",
    tension: "#aa5533",
    background: "#ffffff",
  },
};
const input = {
  nodes: [{ id: "mark", kind: "circle", x: "$p", radius: 12, label: "Position", selectable: true }],
};
it("keeps the old figure usable when replacement resources are missing", () => {
  const host = document.createElement("div"),
    handle = mountStage(host, input, { context });
  const before = host.innerHTML;
  expect(() => {
    handle.replace({ nodes: [{ id: "formula", kind: "math", tex: "x" }] }, { context });
  }).toThrow("prepared");
  expect(host.innerHTML).toBe(before);
  handle.update({ params: { p: 20 } });
  expect(host.querySelector('[data-stage-node="mark"]')?.getAttribute("transform")).toContain("20");
  handle.dispose();
});
it("retains keyed focused objects and current scope after a complete replacement", () => {
  const host = document.createElement("div");
  document.body.append(host);
  const options = {
      context,
      clock: { now: () => 0, request: () => 1, cancel: () => {} },
      presentation: { initial: "a", states: { a: {}, b: { mark: { y: 100 } } } },
    },
    handle = mountStage(host, input, options),
    original = host.querySelector<SVGElement>('[data-stage-node="mark"]');
  original?.focus();
  handle.replace(input, options);
  expect(host.querySelector('[data-stage-node="mark"]')).toBe(original);
  expect(document.activeElement).toBe(original);
  handle.update({ params: { p: 25 } });
  handle.present("b", true);
  handle.seek(0.5);
  expect(original?.getAttribute("transform")).toContain("25");
  handle.seek(1);
  expect(original?.getAttribute("transform")).toContain("100");
  handle.dispose();
  host.remove();
});
it("preserves the original figure when a replacement GPU view cannot initialize", () => {
  const host = document.createElement("div"),
    handle = mountStage(host, input, { context });
  const before = host.innerHTML;
  expect(() => {
    handle.replace(
      {
        nodes: [
          { id: "space", kind: "space3d", scene: { objects: [{ id: "part", shape: "box" }] } },
        ],
      },
      {
        context,
        spatial: () => {
          throw new Error("GPU unavailable");
        },
      },
    );
  }).toThrow("GPU unavailable");
  expect(host.innerHTML).toBe(before);
  handle.update({ params: { p: 30 } });
  expect(host.querySelector('[data-stage-node="mark"]')?.getAttribute("transform")).toContain("30");
  handle.dispose();
});
it("validates an animated handoff before changing the visible content or disposing the old player", () => {
  const host = document.createElement("div"),
    clock = { now: () => 0, request: () => 1, cancel: () => {} },
    handle = mountStage(
      host,
      { nodes: [{ id: "text", kind: "text", text: "Before" }] },
      { context, clock, presentation: { initial: "a", states: { a: {} } } },
    );
  const before = host.innerHTML;
  expect(() => {
    handle.replace(
      { nodes: [{ id: "text", kind: "text", text: "After" }] },
      {
        context,
        clock,
        presentation: {
          initial: "b",
          states: { a: {}, b: { text: { x: 100 } } },
          transitions: [
            {
              from: "a",
              to: "b",
              clips: { kind: "tween", target: "text", property: "x", to: 50, duration: 500 },
            },
          ],
        },
      },
      true,
    );
  }).toThrow("absolute state");
  expect(host.innerHTML).toBe(before);
  handle.present("a");
  expect(host.textContent).toBe("Before");
  handle.dispose();
});
it("keeps semantic focus when an existing object moves into a different group", () => {
  const host = document.createElement("div");
  document.body.append(host);
  const handle = mountStage(host, input, { context });
  host.querySelector<SVGElement>('[data-stage-node="mark"]')?.focus();
  handle.replace(
    {
      nodes: [
        { id: "group", kind: "group", x: 20 },
        { ...input.nodes[0], parent: "group" },
      ],
    },
    { context },
  );
  expect(document.activeElement?.getAttribute("data-stage-node")).toBe("mark");
  handle.dispose();
  host.remove();
});
it("rejects an invalid native hierarchy before calling a spatial resource factory", () => {
  let object: Record<string, unknown> = { id: "last", shape: "box" };
  for (let i = 0; i < 14; i++)
    object = { id: `group${String(i)}`, shape: "group", children: [object] };
  let allocated = 0;
  expect(() =>
    mountStage(
      document.createElement("div"),
      { nodes: [{ id: "world", kind: "space3d", scene: { objects: [object] } }] },
      {
        context,
        spatial: () => {
          allocated += 1;
          throw new Error("unexpected allocation");
        },
      },
    ),
  ).toThrow("depth budget");
  expect(allocated).toBe(0);
});
