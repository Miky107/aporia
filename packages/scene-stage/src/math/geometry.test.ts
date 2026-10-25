import { expect, it } from "vitest";
import { importSvg } from "../assets/svg.js";
import { graphicBounds } from "./graphic-bounds.js";

it("measures circles, affine ellipses, lines and polygons without counting hidden definitions", () => {
  const g = importSvg(
    '<svg viewBox="0 0 100 100"><defs><rect id="unused" width="99999" height="99999"/></defs><circle id="dot" cx="30" cy="40" r="10"/><ellipse id="oval" rx="20" ry="5" transform="rotate(90)"/><line id="line" x1="-10" y1="-20" x2="10" y2="5"/><polygon id="triangle" points="0,0 8,0 4,6"/></svg>',
  );
  expect(g.partBounds["dot"]).toEqual({ x: 20, y: 30, width: 20, height: 20 });
  expect(g.partBounds["oval"]?.width).toBeCloseTo(10);
  expect(g.partBounds["oval"]?.height).toBeCloseTo(40);
  expect(g.partBounds["line"]).toEqual({ x: -10, y: -20, width: 20, height: 25 });
  expect(g.partBounds["triangle"]).toEqual({ x: 0, y: 0, width: 8, height: 6 });
  expect(g.partBounds["unused"]).toBeUndefined();
  expect(graphicBounds(g, { id: "art", size: 1, pose: {} }).width).toBeLessThan(100);
});
it("measures visible reuse, symbol viewBoxes, nested viewports and percentage geometry", () => {
  const g = importSvg(
    '<svg viewBox="0 0 200 100"><defs><g id="motif"><rect x="2" y="3" width="8" height="6"/></g><symbol id="symbol" viewBox="10 20 20 10"><rect x="10" y="20" width="20" height="10"/></symbol></defs><use id="copy" href="#motif" x="20" y="30"/><use id="fitted" href="#symbol" width="80" height="80" x="5" y="7"/><svg x="50" y="20" width="100" height="50" viewBox="0 0 20 10"><circle id="nested" cx="50%" cy="50%" r="2"/></svg></svg>',
  );
  expect(g.partBounds["copy"]).toEqual({ x: 22, y: 33, width: 8, height: 6 });
  expect(g.partBounds["fitted"]).toEqual({ x: 5, y: 27, width: 80, height: 40 });
  expect(g.partBounds["nested"]).toEqual({ x: 90, y: 35, width: 20, height: 20 });
});
it("composes nested part motion and measures the current ink rather than a ghost of its old location", () => {
  const g = importSvg(
    '<svg viewBox="0 0 100 100"><g id="outer"><rect id="inner" x="10" y="20" width="20" height="10"/></g></svg>',
  );
  const pose = { "art.outer": { x: 20 }, "art.inner": { x: 5, growth: 2 } };
  const options = { id: "art", size: 1, pose };
  expect(graphicBounds(g, options, "inner")).toEqual({ x: 25, y: 15, width: 40, height: 20 });
  expect(graphicBounds(g, options)).toEqual({ x: 25, y: 15, width: 40, height: 20 });
});
it("refuses unknown units and malformed polygon geometry rather than returning misleading bounds", () => {
  for (const shape of [
    '<circle cx="3em" r="1"/>',
    '<circle r="-1"/>',
    '<polygon points="0,0 1"/>',
    '<path d="M0 0 Lbroken"/>',
    '<path d="M0 0 L1e309 1"/>',
  ])
    expect(() => importSvg(`<svg viewBox="0 0 10 10">${shape}</svg>`)).toThrow();
});
it("measures a parent part after descendant motion and keeps rotated curved anchors tight", () => {
  const g = importSvg(
    '<svg viewBox="0 0 100 100"><g id="outer"><rect id="inner" x="10" y="20" width="20" height="10"/></g></svg>',
  );
  expect(
    graphicBounds(g, { id: "art", size: 1, pose: { "art.inner": { x: 100 } } }, "outer").x,
  ).toBe(110);
  const circle = importSvg(
    '<svg viewBox="0 0 100 100"><circle id="dot" cx="50" cy="50" r="10"/></svg>',
  );
  const rotated = graphicBounds(
    circle,
    { id: "art", size: 1, pose: { "art.dot": { rotate: 45 } } },
    "dot",
  );
  expect(rotated.x).toBeCloseTo(40);
  expect(rotated.width).toBeCloseTo(20);
  const c = Math.SQRT1_2;
  expect(
    graphicBounds(circle, { id: "art", size: 1, pose: {}, matrix: [c, c, -c, c, 0, 0] }, "dot")
      .width,
  ).toBeCloseTo(20);
});
it("adds the use translation to a referenced SVG viewport's own offset", () => {
  const g = importSvg(
    '<svg viewBox="0 0 200 200"><defs><svg id="nested" x="10" y="20" width="20" height="20" viewBox="0 0 20 20"><rect width="20" height="20"/></svg></defs><use id="copy" href="#nested" x="50" y="60"/></svg>',
  );
  expect(g.partBounds["copy"]).toEqual({ x: 60, y: 80, width: 20, height: 20 });
});
it("preserves transform order for referenced and animated nested SVG viewports", () => {
  const reused = importSvg(
    '<svg viewBox="0 0 200 200"><defs><svg id="panel" transform="translate(10 0)" width="20" height="20" viewBox="0 0 10 10"><rect width="10" height="10"/></svg></defs><use id="copy" href="#panel" x="50"/></svg>',
  );
  expect(reused.partBounds["copy"]?.x).toBe(60);
  const nested = importSvg(
    '<svg viewBox="0 0 200 200"><svg id="panel" x="10" width="20" height="20" viewBox="0 0 10 10"><rect width="10" height="10"/></svg></svg>',
  );
  expect(
    graphicBounds(nested, { id: "art", size: 1, pose: { "art.panel": { x: 10 } } }, "panel").x,
  ).toBe(20);
});
it("keeps root transforms outside the viewport and makes a root identity movable as artwork", () => {
  const g = importSvg(
    '<svg id="artwork" viewBox="10 20 100 50" transform="translate(10 5)"><rect id="shape" x="10" y="20" width="20" height="10"/></svg>',
  );
  expect(g.partBounds["shape"]).toEqual({ x: 10, y: 5, width: 20, height: 10 });
  const options = { id: "art", size: 2, pose: {}, viewport: { width: 240, height: 100 } };
  expect(graphicBounds(g, options, "shape")).toEqual({ x: 30, y: 5, width: 40, height: 20 });
  expect(
    graphicBounds(g, { ...options, pose: { "art.artwork": { x: 10 } } }, "shape").x,
  ).toBeCloseTo(40);
  expect(
    graphicBounds(g, { ...options, pose: { "art.shape": { rotate: 90 } } }, "shape").width,
  ).toBeCloseTo(20);
});
it("normalizes numeric pixel dimensions so assets without a viewBox scale and manipulate consistently", () => {
  const g = importSvg(
    '<svg width="100px" height="50px"><rect id="part" x="10" y="10" width="20" height="10"/></svg>',
  );
  expect(g.tree.attrs["viewBox"]).toBe("0 0 100 50");
  expect(graphicBounds(g, { id: "art", size: 2, pose: { "art.part": { x: 10 } } }, "part")).toEqual(
    { x: 30, y: 20, width: 40, height: 20 },
  );
});
it("uses the same intrinsic-aspect policy for imported root measurement and rendering", () => {
  const g = importSvg(
    '<svg viewBox="0 0 100 100" preserveAspectRatio="none"><rect id="part" width="100" height="100"/></svg>',
  );
  expect(g.tree.attrs["preserveAspectRatio"]).toBe("xMidYMid meet");
  expect(
    graphicBounds(
      g,
      { id: "art", size: 1, pose: {}, viewport: { width: 200, height: 100 } },
      "part",
    ),
  ).toEqual({ x: 50, y: 0, width: 100, height: 100 });
});
