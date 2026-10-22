// @vitest-environment jsdom
import { h, patch, type VNode } from "@aporia/scene-runtime";
import { describe, expect, it } from "vitest";
import { applyDomPatch, domChildKeys, toDom } from "./svg-dom.js";

/** Paints `before`, applies `patch(before, after)` and checks the DOM equals a fresh paint of `after`. */
function roundTrip(before: VNode, after: VNode): Node {
  const host = document.createElement("div");
  host.append(toDom(before, document));
  const root = host.firstChild;
  if (!root) throw new Error("no root");
  const next = applyDomPatch(root, patch(before, after));
  expect(next.isEqualNode(toDom(after, document))).toBe(true);
  expect(host.firstChild).toBe(next);
  return next;
}

const dot = (id: string, cx: number): VNode => h("circle", { "data-id": id, cx, r: 2 });

describe("svg dom painter", () => {
  it("builds SVG-namespace elements with text nodes and xlink attributes", () => {
    const node = toDom(
      h("svg", { viewBox: "0 0 10 10" }, [h("use", { "xlink:href": "#a" }), h("text", {}, ["hi"])]),
      document,
    );
    expect(node.namespaceURI).toBe("http://www.w3.org/2000/svg");
    expect(node.querySelector("use")?.getAttributeNS("http://www.w3.org/1999/xlink", "href")).toBe(
      "#a",
    );
    expect(node.textContent).toBe("hi");
  });

  it("sets, unsets and replaces text", () => {
    roundTrip(
      h("g", { a: 1, b: 2 }, [h("text", {}, ["one"])]),
      h("g", { a: 3 }, [h("text", {}, ["two"])]),
    );
  });

  it("reorders, inserts and removes keyed children", () => {
    const before = h("g", {}, [dot("a", 1), dot("b", 2), dot("c", 3), h("path", { d: "M0 0" })]);
    const after = h("g", {}, [dot("c", 3), dot("d", 4), dot("a", 9), h("path", { d: "M1 1" })]);
    roundTrip(before, after);
  });

  it("grows and shrinks unkeyed runs", () => {
    const run = (n: number): VNode =>
      h(
        "g",
        {},
        Array.from({ length: n }, (_, i) => h("line", { x1: i })),
      );
    roundTrip(run(2), run(5));
    roundTrip(run(5), run(1));
  });

  it("replaces the root when its tag changes", () => {
    const next = roundTrip(h("g", {}, []), h("rect", { width: 4 }));
    expect((next as Element).tagName).toBe("rect");
  });

  it("keys DOM children like the runtime keys virtual ones", () => {
    const node = toDom(
      h("g", {}, [dot("a", 1), h("line", {}), h("line", {}), "t", h("g", { "data-layer": "x" })]),
      document,
    );
    expect(domChildKeys(node)).toEqual(["a", "~line", "~line#1", "~text", "x"]);
  });
});
