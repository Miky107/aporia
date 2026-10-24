import { describe, expect, it } from "vitest";
import { renderScene } from "../../render.js";
import { sineSpec, withPrimitives } from "../../test-fixtures.js";
import { toSvgString } from "../../vdom/index.js";
import { boxHitsStroke } from "../shared/hit.js";
import { labelBox, placePointLabel } from "./label.js";

const room = { width: 640, height: 400, obstacles: [] };
const dot = { x: 100, y: 100 };

const labelOf = (svg: string): RegExpExecArray | null =>
  /<g data-primitive="point"[^]*?<text[^>]* x="([\d.]+)" y="([\d.]+)" text-anchor="(\w+)">([^<]*)</.exec(
    svg,
  );

describe("point label placement", () => {
  it("puts the label on the side the anchor names, then nudges it by the offset", () => {
    expect(placePointLabel("P", dot, { anchor: "s" }, room)).toMatchObject({
      x: 100,
      anchor: "middle",
    });
    expect(placePointLabel("P", dot, { anchor: "s" }, room)?.y).toBeGreaterThan(dot.y);
    expect(placePointLabel("P", dot, { anchor: "w" }, room)).toMatchObject({
      x: 92,
      anchor: "end",
    });
    const moved = placePointLabel("P", dot, { anchor: "n", offset: { dx: 3, dy: -2 } }, room);
    expect(moved).toMatchObject({ x: 103, y: 90 });
  });

  it("keeps the default side when no line is in the way", () => {
    expect(placePointLabel("P", dot, {}, room)).toMatchObject({ x: 108, y: 92, anchor: "start" });
  });

  it("moves an automatic label off a line that runs through its default spot", () => {
    const cable = [dot, { x: 300, y: -100 }] as const;
    const placed = placePointLabel("falls here", dot, {}, { ...room, obstacles: [cable] });
    expect(placed).toBeDefined();
    if (!placed) return;
    expect(boxHitsStroke(labelBox(placed), cable)).toBe(false);
    expect(placed.anchor).not.toBe("start");
  });

  it("prints {x} and {y} in the axes' number format and accepts the muted tone", () => {
    const point = {
      type: "point",
      id: "p",
      at: { x: 1.5, y: 0.5 },
      label: "q = {y}",
      tone: "muted",
      on: "ax",
    };
    const svg = toSvgString(renderScene(withPrimitives(sineSpec(), point), { locale: "es" }).tree);
    expect(labelOf(svg)?.[4]).toBe("q = 0,5");
    expect(svg).toContain('fill="var(--scene-muted');
  });

  it("lifts the label off a dashed prediction line drawn through the point", () => {
    const point = { type: "point", id: "p", at: { x: 3, y: 0.5 }, label: "falls here", on: "ax" };
    const ghost = { type: "prediction-overlay", id: "po", on: "ax", kind: "value", value: 0.6 };
    const spec = withPrimitives(sineSpec(), point, ghost);
    const svg = toSvgString(renderScene(spec, { params: { x0: 1 } }).tree);
    const [, x, y, anchor, text] = labelOf(svg) ?? [];
    const label = { x: Number(x), y: Number(y), anchor: anchor as "start", text: text ?? "" };
    const line = /<path d="M([\d.]+) ([\d.]+)L([\d.]+) ([\d.]+)" stroke="var\(--scene-muted/.exec(
      svg,
    );
    const a = { x: Number(line?.[1]), y: Number(line?.[2]) };
    const b = { x: Number(line?.[3]), y: Number(line?.[4]) };
    expect(boxHitsStroke(labelBox(label), [a, b])).toBe(false);
  });
});
