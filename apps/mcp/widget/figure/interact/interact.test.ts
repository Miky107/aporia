// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import type { ShellHost } from "../shell-host.js";
import type { FigureSession } from "../session.js";
import { InteractFlow } from "./flow.js";
import { keyMove, markDrags, nearestValue } from "./drag.js";
import { tipText, tipView } from "./tip.js";

const drag = { target: "p", param: "x", min: 0, max: 4, step: 0.5, label: "x" };

describe("drag", () => {
  it("finds the value whose sampled position is nearest the pointer, between samples", () => {
    const samples = [0, 1, 2, 3, 4].map((v) => ({ v, p: { x: v * 10, y: 0 } }));
    expect(nearestValue(samples, { x: 21, y: 5 })).toBeCloseTo(2.1);
    expect(nearestValue(samples, { x: -50, y: 0 })).toBe(0);
    expect(nearestValue([], { x: 0, y: 0 })).toBeUndefined();
  });

  it("moves by a step with the arrows and to the ends with Home and End", () => {
    expect(keyMove(drag, "ArrowRight", 1)).toBe(1.5);
    expect(keyMove(drag, "ArrowDown", 0)).toBe(0);
    expect(keyMove(drag, "End", 1)).toBe(4);
    expect(keyMove(drag, "Enter", 1)).toBeUndefined();
  });

  it("marks a draggable mark as a slider for the keyboard and screen readers, and unmarks it", () => {
    const host = document.createElement("div");
    host.innerHTML = '<svg><g data-id="p"><circle r="4"/></g></svg>';
    const h = { value: () => 2, say: () => "x = 2" };
    markDrags(host, [drag], h);
    const mark = host.querySelector('[data-id="p"]');
    expect(mark?.getAttribute("role")).toBe("slider");
    expect(mark?.getAttribute("aria-valuetext")).toBe("x = 2");
    markDrags(host, [], h);
    expect(mark?.hasAttribute("data-draggable")).toBe(false);
  });
});

describe("tooltip", () => {
  it("names a part by its label, its readout or its drawn lines", () => {
    const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
    g.innerHTML = "<text>Dialecto</text><text>torch</text>";
    expect(tipText(g)).toBe("Dialecto torch");
    g.setAttribute("data-readout", "area = 4");
    expect(tipText(g)).toBe("area = 4");
  });

  it("does not concatenate an illustration or repeat its already visible text", () => {
    const root = document.createElementNS("http://www.w3.org/2000/svg", "g");
    root.innerHTML =
      '<g data-primitive="illustration" data-id="drawing"><text data-part="value">e</text><text>f</text></g>';
    expect(tipText(root)).toBe("");
    const primitive = root.querySelector("g");
    const value = root.querySelector("text");
    if (!primitive || !value) throw new Error("Missing illustration fixture");
    expect(tipText(primitive)).toBe("");
    expect(tipText(value)).toBe("");
    value.setAttribute("aria-label", "Matrix entry at row 2, column 1");
    expect(tipText(value)).toBe("Matrix entry at row 2, column 1");
  });

  it("keeps measured tooltips inside all edges and flips below the target", () => {
    const box = document.createElement("div");
    Object.defineProperties(box, { clientWidth: { value: 200 }, clientHeight: { value: 120 } });
    const tip = tipView(box);
    Object.defineProperties(tip.el, { offsetWidth: { value: 160 }, offsetHeight: { value: 40 } });
    tip.show("Long content", 195, 2, 20);
    expect(tip.el.style.left).toBe("32px");
    expect(tip.el.style.top).toBe("28px");
    tip.show("Long content", 0, 115, 120);
    expect(tip.el.style.left).toBe("8px");
    expect(tip.el.style.top).toBe("67px");
  });

  it("shows inside the stage and hides", () => {
    const box = document.createElement("div");
    const tip = tipView(box);
    tip.show("x = 2", 10, 5);
    expect(tip.el.hidden).toBe(false);
    expect(tip.el.style.left).toBe("10px");
    tip.show("", 10, 5);
    expect(tip.el.hidden).toBe(true);
  });
});

const SPEC = {
  primitives: [
    {
      type: "graph-nodes",
      id: "g",
      step: "$step",
      nodes: [
        { id: "a", stage: 0 },
        { id: "b", stage: 1 },
      ],
      edges: [{ from: "a", to: "b" }],
    },
  ],
};

function flowOn(allowed: boolean) {
  const box = document.createElement("div");
  const host = document.createElement("div");
  box.append(host);
  host.innerHTML =
    '<svg><g data-primitive="graph-nodes" data-id="g"><g data-key="node:a"><rect/><text>A</text></g>' +
    '<g data-key="node:b"><rect/><text>B</text></g></g>' +
    '<g data-callout="1" data-target="g.b"><circle/></g></svg>';
  const shell = {
    layout: () => ({ stage: { host } }),
    model: () => ({ meta: { spec: SPEC } }),
    text: () => ({ num: (v: number) => String(v) }),
  } as unknown as ShellHost;
  const input = vi.fn();
  const settle = vi.fn();
  const flow = new InteractFlow(shell, { allowed: () => allowed, input, settle });
  const session = {
    controls: [],
    scene: { instance: { params: { step: 0 } } },
    focus: vi.fn(),
  } as unknown as FigureSession;
  flow.mount(session, SPEC);
  return { flow, host, input, settle };
}

describe("tapping a graph", () => {
  it("lights the node's neighbours and callout and steps the staged graph to it", () => {
    const { flow, host, input, settle } = flowOn(true);
    const b = host.querySelector('[data-key="node:b"]');
    if (!b) throw new Error("no node");
    flow.tapped(b);
    expect(host.querySelector('[data-key="node:a"]')?.classList.contains("is-near")).toBe(true);
    expect(host.querySelector("[data-callout]")?.classList.contains("is-selected")).toBe(true);
    expect(input).toHaveBeenCalledWith({ step: 1 });
    expect(settle).toHaveBeenCalledWith("step", 1);
    flow.dispose();
  });

  it("does nothing while the figure is a question", () => {
    const { flow, host, input } = flowOn(false);
    const b = host.querySelector('[data-key="node:b"]');
    if (b) flow.tapped(b);
    expect(input).not.toHaveBeenCalled();
    flow.dispose();
  });
});
