import { describe, expect, it } from "vitest";
import { RenderError, type Props } from "../../props/read.js";
import type { VNode } from "../../vdom/index.js";
import { sharedArea, textBoxes } from "../../scene/text-boxes.js";
import { contextFor, draw, outOfBounds } from "../text-structure.harness.js";
import { tableFallback } from "./degrade.js";
import { partsMap } from "./index.js";
import { parsePartsMap } from "./model.js";

const SIZE = { width: 640, height: 400 };

const heart: Props = {
  type: "parts-map",
  id: "heart",
  regions: [
    {
      id: "ra",
      label: "Right atrium",
      points: [
        [10, 20],
        [45, 20],
        [45, 48],
        [10, 48],
      ],
      smooth: true,
      stage: 0,
    },
    {
      id: "rv",
      label: "Right ventricle",
      points: [
        [12, 54],
        [46, 54],
        [40, 92],
        [16, 80],
      ],
      smooth: true,
      stage: 1,
    },
    {
      id: "la",
      label: "Left atrium",
      points: [
        [55, 20],
        [90, 20],
        [90, 48],
        [55, 48],
      ],
      stage: 2,
    },
    {
      id: "lv",
      label: "Left ventricle",
      kind: "ellipse",
      center: [72, 72],
      radii: [18, 18],
      stage: 3,
    },
  ],
  flows: [
    { from: "ra", to: "rv", stage: 1 },
    { from: "rv", to: "la", label: "via the lungs", stage: 2 },
    { from: "la", to: "lv", stage: 3 },
  ],
  step: 1,
};

/** O(nodes) Every keyed group in the tree with its state. */
function states(node: VNode, out: Record<string, string> = {}): Record<string, string> {
  const key = node.attrs["data-key"];
  const state = node.attrs["data-state"];
  if (typeof key === "string" && typeof state === "string") out[key] = state;
  for (const c of node.children) if (typeof c !== "string") states(c, out);
  return out;
}

const drawn = (props: Props): VNode => {
  const [root] = draw(partsMap, [props], 0, SIZE).nodes;
  if (!root) throw new Error("nothing drawn");
  return root;
};

const unstaged = (list: unknown): Props[] =>
  (list as Props[]).map((item) =>
    Object.fromEntries(Object.entries(item).filter(([key]) => key !== "stage")),
  );

describe("parts-map step-through", () => {
  it("accents the part and the flow of the current stage and dims the ones still to come", () => {
    const s = states(drawn(heart));
    expect(s["part:ra"]).toBe("plain");
    expect(s["part:rv"]).toBe("selected");
    expect(s["flow:ra>rv"]).toBe("selected");
    expect(s["part:la"]).toBe("pending");
    expect(s["flow:la>lv"]).toBe("pending");
  });

  it("moves the highlight with the step", () => {
    const s = states(drawn({ ...heart, step: 3 }));
    expect(s["part:lv"]).toBe("selected");
    expect(s["part:rv"]).toBe("plain");
  });

  it("follows the flows when a step-through gives no stages", () => {
    const bare = {
      ...heart,
      regions: unstaged(heart["regions"]),
      flows: unstaged(heart["flows"]),
      step: 0,
    };
    expect(states(drawn(bare))["part:ra"]).toBe("selected");
    const next = states(drawn({ ...bare, step: 1 }));
    expect(next["part:rv"]).toBe("selected");
    expect(next["flow:ra>rv"]).toBe("selected");
  });
});

describe("parts-map layout", () => {
  it("labels every part inside the canvas without text over text", () => {
    const root = drawn(heart);
    const boxes = textBoxes(root);
    expect(boxes.map((b) => b.text)).toEqual(
      expect.arrayContaining(["Right atrium", "Right ventricle", "Left atrium", "Left ventricle"]),
    );
    for (const [i, a] of boxes.entries())
      for (const b of boxes.slice(i + 1)) expect(sharedArea(a, b)).toBe(0);
    expect(outOfBounds(root, SIZE.width, SIZE.height)).toEqual([]);
  });

  it("keeps labels of parts drawn at the same spot apart", () => {
    const crowded = {
      type: "parts-map",
      id: "c",
      regions: [
        { id: "a", label: "Outer", kind: "ellipse", center: [50, 50], radii: [40, 40] },
        { id: "b", label: "Inner", kind: "ellipse", center: [50, 50], radii: [10, 10] },
      ],
    };
    const [outer, inner, ...rest] = textBoxes(drawn(crowded));
    expect(rest).toEqual([]);
    expect(outer && inner ? sharedArea(outer, inner) : -1).toBe(0);
  });

  it("rounds a smooth outline and keeps a plain one straight", () => {
    const box = { x: 0, y: 0, w: 100, h: 100 };
    const [ra, , la] = parsePartsMap({ ...heart, aspect: 1 }, box).parts;
    expect(ra && "d" in ra.shape ? ra.shape.d : "").toContain("C");
    expect(la && "d" in la.shape ? la.shape.d : "").not.toContain("C");
  });

  it("refuses a flow to a part that does not exist", () => {
    const broken = { ...heart, flows: [{ from: "ra", to: "aorta" }] };
    expect(() => partsMap.render(broken, contextFor([broken], SIZE.width, SIZE.height))).toThrow(
      RenderError,
    );
  });

  it("degrades to a table of parts and where each one flows", () => {
    const table = tableFallback(heart, contextFor([heart], SIZE.width, SIZE.height));
    expect(table["rows"]).toContainEqual({ id: "rv", part: "Right ventricle", to: "Left atrium" });
  });
});
