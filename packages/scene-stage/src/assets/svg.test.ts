import { expect, it } from "vitest";
import { importSvg } from "./svg.js";
import { compileStage, renderStage } from "../index.js";
import { prepareWith } from "../preparation.js";
import { toSvgString } from "@aporia/scene-runtime";
import { resourceId } from "../render/ids.js";
import { mathParts } from "../render/math-parts.js";
const source =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50"><defs><clipPath id="crop"><rect width="100" height="40"/></clipPath></defs><g clip-path="url(#crop)"><path id="edge" d="M0 0L100 0L50 40Z"/></g></svg>';
it("preserves SVG identities and isolates each reused copy's fragments", async () => {
  const graphic = importSvg(source);
  expect(graphic.parts).toEqual(["crop", "edge"]);
  expect(graphic.partBounds["edge"]).toMatchObject({ width: 100, height: 40 });
  const stage = compileStage({
      nodes: [
        { id: "a", kind: "svg", asset: "art", assetParts: ["edge"], width: 200, height: 100 },
        { id: "b", copyOf: "a", x: 250 },
      ],
    }),
    assets = { art: `data:image/svg+xml;base64,${btoa(source)}` },
    prepared = await prepareWith(stage, undefined, undefined, assets);
  const tree = renderStage(stage, {
      width: 640,
      height: 300,
      params: {},
      locale: "en",
      theme: {
        ink: "#111111",
        accent: "#007788",
        muted: "#888888",
        tension: "#bb6644",
        background: "#ffffff",
      },
      assets,
      prepared,
      pose: { "a.edge": { opacity: 0.5 } },
    }),
    svg = toSvgString(tree);
  expect(svg).toContain('opacity="0.5"');
  expect(svg).toContain("-1-a-4-crop");
  expect(svg).toContain("-1-b-4-crop");
  expect(svg).not.toContain('id="crop"');
  await expect(
    prepareWith(
      compileStage({ nodes: [{ id: "a", kind: "svg", asset: "art", assetParts: ["missing"] }] }),
      undefined,
      undefined,
      assets,
    ),
  ).rejects.toThrow("declared SVG part");
});
it("preserves authored part transforms, opacity, whitespace and distinct fragment namespaces", () => {
  const graphic = importSvg(
    '<svg viewBox="0 0 100 100"><rect id="part" transform="translate(10 20)" opacity="0.4" width="30" height="10"/><text>A<tspan> </tspan>B</text></svg>',
  );
  const atRest = mathParts(graphic.tree, "art", { "art.part": { x: 0 } }, { graphic, size: 1 });
  const moved = mathParts(
    graphic.tree,
    "art",
    { "art.part": { x: 5, opacity: 0.5 } },
    { graphic, size: 1 },
  );
  expect(toSvgString(atRest)).toContain('transform="matrix(1 0 0 1 10 20)"');
  expect(toSvgString(atRest)).toContain('opacity="0.4"');
  expect(toSvgString(moved)).toContain('transform="matrix(1 0 0 1 15 20)"');
  expect(toSvgString(moved)).toContain('opacity="0.2"');
  expect(graphic.svg).toContain("A<tspan> </tspan>B");
  expect(resourceId({ namespace: "a-b" } as never, "c")).not.toBe(
    resourceId({ namespace: "a" } as never, "b-c"),
  );
});
it("isolates default SVG paint from the surrounding actor while preserving explicit source strokes", () => {
  const plain = importSvg('<svg viewBox="0 0 20 20"><text>A</text><path d="M0 0L10 10"/></svg>');
  expect(plain.tree.attrs).toMatchObject({
    fill: "currentColor",
    stroke: "none",
    "stroke-width": "1",
  });
  const authored = importSvg(
    '<svg viewBox="0 0 20 20" stroke="#3388aa" stroke-width="4"><path d="M0 0L10 10"/></svg>',
  );
  expect(authored.tree.attrs).toMatchObject({ stroke: "#3388aa", "stroke-width": "4" });
});
it("rejects malformed XML, network access, cycles, duplicates and oversized markup", () => {
  for (const text of [
    "<svg>",
    '<svg viewBox="0 0 1 1"><g onclick="x"/></svg>',
    '<svg viewBox="0 0 1 1"><use href="https://example.test"/></svg>',
    '<svg viewBox="0 0 1 1"><path fill="url(https://example.test)"/></svg>',
    '<svg viewBox="0 0 1 1"><g id="a"/><g id="a"/></svg>',
    '<svg viewBox="0 0 1 1"><use href="#absent"/></svg>',
    "<?external x?><svg/>",
    '<svg viewBox="0 0 -1 5"/>',
    '<svg viewBox="0 0 1 1"><g id="a"><use href="#a"/></g></svg>',
  ])
    expect(() => importSvg(text)).toThrow();
  expect(() => importSvg("x".repeat(1024 * 1024 + 1))).toThrow("budget");
});

it("bounds reused SVG geometry and rejects escaped URLs and normalization growth", () => {
  let definitions = '<g id="base"><rect width="1" height="1"/></g>',
    last = "base";
  for (let i = 0; i < 16; i++) {
    const id = `level${String(i)}`;
    definitions += `<g id="${id}"><use href="#${last}"/><use href="#${last}"/></g>`;
    last = id;
  }
  expect(() =>
    importSvg(`<svg viewBox="0 0 1 1"><defs>${definitions}</defs><use href="#${last}"/></svg>`),
  ).toThrow("expanded geometry budget");
  expect(() =>
    importSvg(
      '<svg viewBox="0 0 1 1"><path fill="u\\72l(https://example.invalid/ref)" d="M0 0L1 1"/></svg>',
    ),
  ).toThrow("CSS escapes");
  const repeated = Array.from({ length: 18 }, () => `<g font-family='${'"'.repeat(50000)}'/>`).join(
    "",
  );
  expect(() => importSvg(`<svg viewBox="0 0 1 1">${repeated}</svg>`)).toThrow("normalized SVG");
});
it("bounds reference depth independently of definition order", () => {
  const definitions = Array.from(
    { length: 32 },
    (_, i) =>
      `<g id="n${String(i)}">${i ? `<use href="#n${String(i - 1)}"/>` : '<rect width="1" height="1"/>'}</g>`,
  );
  for (const ordered of [definitions, [...definitions].reverse()])
    expect(() =>
      importSvg(`<svg viewBox="0 0 1 1"><defs>${ordered.join("")}</defs><use href="#n31"/></svg>`),
    ).toThrow("deep SVG");
});
