import { expect, it } from "vitest";
import { compileStage, renderStage } from "./index.js";
import { prepareStage } from "./prepare.js";
import { toSvgString } from "@aporia/scene-runtime";
import type { StageContext } from "./types.js";
import type { VNode } from "@aporia/scene-runtime/vdom";
const context: StageContext = {
  width: 640,
  height: 400,
  params: { k: 1.5 },
  locale: "en",
  theme: {
    ink: "#111111",
    muted: "#888888",
    accent: "#117788",
    tension: "#aa5533",
    background: "#ffffff",
  },
};
it("resolves native primitive parameters and locale on every update", async () => {
  const stage = compileStage({
    nodes: [
      {
        id: "value",
        kind: "primitive",
        width: "$w",
        primitive: {
          type: "label-readout",
          id: "readout",
          label: "k",
          value: "$k",
          corner: "top-left",
        },
      },
    ],
  });
  const prepared = await prepareStage(stage);
  const before = toSvgString(
    renderStage(stage, { ...context, params: { k: 1.5, w: 200 }, prepared }),
  );
  const after = toSvgString(
    renderStage(stage, { ...context, locale: "fr", params: { k: 2.5, w: 300 }, prepared }),
  );
  expect(before).toContain("1.5");
  expect(after).toContain("2,5");
  expect(after).not.toContain("k = 1.50");
  expect(before).toContain('width="200"');
  expect(after).toContain('width="300"');
});
it("refuses nested external primitives rather than silently freezing them", async () => {
  const stage = compileStage({
    nodes: [{ id: "bad", kind: "primitive", primitive: { type: "sandbox", id: "x" } }],
  });
  const prepared = await prepareStage(stage);
  expect(() => renderStage(stage, { ...context, prepared })).toThrow("native SVG renderer");
});
it("keeps adapted code glyphs and focus washes free of the actor's inherited contour", async () => {
  const stage = compileStage({
    nodes: [
      {
        id: "program",
        kind: "primitive",
        strokeWidth: 8,
        primitive: { id: "source", type: "code", lang: "python", text: "return 3", focus: [1] },
      },
    ],
  });
  const prepared = await prepareStage(stage),
    tree = renderStage(stage, { ...context, prepared });
  expect(textStrokes(tree)).not.toEqual([]);
  expect(new Set(textStrokes(tree))).toEqual(new Set(["none"]));
});
function textStrokes(tree: VNode, inherited = "none"): string[] {
  const stroke = String(tree.attrs["stroke"] ?? inherited);
  return [
    ...(["text", "tspan"].includes(tree.tag) ? [stroke] : []),
    ...tree.children.flatMap((child) =>
      typeof child === "object" ? textStrokes(child, stroke) : [],
    ),
  ];
}
