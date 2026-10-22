import { beforeAll, describe, expect, it } from "vitest";
import { renderScene } from "../../render.js";
import { loadAllRenderers } from "../../renderers.js";
import { sineSpec, withPrimitives } from "../../test-fixtures.js";
import { toSvgString } from "../../vdom/index.js";
import { toneColor } from "../shared/tones.js";

beforeAll(async () => {
  await loadAllRenderers();
});

const spec = withPrimitives(sineSpec(), {
  type: "curve",
  id: "window",
  of: "x",
  on: "ax",
  domain: ["$x0", "$x0 + 1"],
  toneWhen: { when: "$x0 > 2", then: "tension" },
});

describe("curve domain from the params", () => {
  it("follows the param it reads", () => {
    const at = (x0: number) => renderScene(spec, { params: { x0 } }).derived["window"];
    expect(at(1)).toMatchObject({ min: 1, max: 2 });
    expect(at(3)).toMatchObject({ min: 3, max: 4 });
  });

  it("takes its tone from toneWhen each frame", () => {
    const tension = toneColor("tension", ["tension"], "tension");
    const svg = (x0: number) => toSvgString(renderScene(spec, { params: { x0 } }).tree);
    expect(svg(1)).not.toContain(`stroke="${tension}"`);
    expect(svg(3)).toContain(`stroke="${tension}"`);
  });
});
