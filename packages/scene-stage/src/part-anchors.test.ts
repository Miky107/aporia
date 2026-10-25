import { expect, it } from "vitest";
import { compileStage, renderStage, resolveStage, type StageContext } from "./index.js";
import { prepareStage } from "./prepare.js";
const context: StageContext = {
  width: 640,
  height: 400,
  params: {},
  locale: "en",
  theme: {
    ink: "#111111",
    muted: "#888888",
    accent: "#3388bb",
    tension: "#cc7755",
    background: "#ffffff",
  },
};
it("keeps anchors and relations linked to moved formula terms and matrix cells", async () => {
  const stage = compileStage({
      nodes: [
        {
          id: "formula",
          kind: "math",
          tex: "{{a}} + {{b}}",
          parts: { a: "2", b: "3" },
          x: 40,
          y: 30,
          fontSize: 20,
        },
        {
          id: "matrix",
          kind: "matrix",
          values: [
            [1, 2],
            [3, 4],
          ],
          x: 180,
          y: 30,
          fontSize: 20,
        },
        {
          id: "link",
          kind: "arrow",
          from: { target: "formula.a", at: "bottom" },
          to: { target: "matrix.cell_0_1", at: "top" },
        },
        { id: "emphasis", kind: "outline", source: "formula.a" },
      ],
    }),
    prepared = await prepareStage(stage);
  const first = resolveStage(stage, { ...context, prepared }),
    moved = resolveStage(stage, { ...context, prepared, pose: { "formula.a": { x: 50 } } });
  const from = first.find((n) => n.source.id === "link")?.points[0],
    to = moved.find((n) => n.source.id === "link")?.points[0];
  expect(Number(to?.x) - Number(from?.x)).toBeCloseTo(50);
  expect(to?.y).toBeCloseTo(Number(from?.y));
  expect(
    Number(moved.find((n) => n.source.id === "emphasis")?.bounds.x) -
      Number(first.find((n) => n.source.id === "emphasis")?.bounds.x),
  ).toBeCloseTo(50);
  expect(() => renderStage(stage, { ...context, prepared })).not.toThrow();
});
it("includes SVG letterboxing and transformed groups when anchoring to an imported part", async () => {
  const source = '<svg viewBox="0 0 100 100"><circle id="dot" cx="30" cy="40" r="10"/></svg>',
    assets = { art: `data:image/svg+xml;base64,${btoa(source)}` };
  const stage = compileStage({
      nodes: [
        { id: "group", kind: "group", x: 10, y: 20, scaleX: 2, scaleY: 2 },
        {
          id: "art",
          parent: "group",
          kind: "svg",
          asset: "art",
          assetParts: ["dot"],
          width: 200,
          height: 100,
        },
        { id: "endpoint", kind: "rect", x: 300, y: 100 },
        {
          id: "link",
          kind: "line",
          from: { target: "art.dot", at: "right" },
          to: { target: "endpoint" },
        },
        {
          id: "label",
          kind: "text",
          text: "Part",
          place: { target: "art.dot", side: "right", gap: 8 },
        },
      ],
    }),
    prepared = await prepareStage(stage, assets);
  const resolved = resolveStage(stage, { ...context, prepared, assets });
  expect(resolved.find((n) => n.source.id === "link")?.points[0]).toEqual({ x: 190, y: 100 });
  expect(resolved.find((n) => n.source.id === "label")?.bounds.x).toBeCloseTo(198);
});
it("rejects undeclared parts and deep dependencies regardless of input order", () => {
  expect(() =>
    compileStage({
      nodes: [
        { id: "formula", kind: "math", tex: "x" },
        { id: "arrow", kind: "arrow", from: { target: "formula.missing" } },
      ],
    }),
  ).toThrow("unknown stage reference");
  const chain = Array.from({ length: 16 }, (_, i) => ({
    id: `n${String(i)}`,
    kind: "rect",
    ...(i ? { parent: `n${String(i - 1)}` } : {}),
  }));
  for (const nodes of [chain, [...chain].reverse()])
    expect(() => compileStage({ nodes })).toThrow("deep stage");
});
