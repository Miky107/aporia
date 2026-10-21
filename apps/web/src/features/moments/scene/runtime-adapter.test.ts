import { describe, expect, it } from "vitest";

import { FUNCTION_CURVE_SPEC } from "./__fixtures__/functionCurve";
import { RIEMANN_SUM_SPEC } from "./__fixtures__/riemannSum";
import { advanceFrame, frameToSvg, renderFrame } from "./runtime-adapter";

const SETTINGS = { params: {}, width: 640, reducedMotion: false };

describe("runtime adapter", () => {
  it("renders a frame with tree, alt text and no degradation", async () => {
    const frame = await renderFrame(FUNCTION_CURVE_SPEC, SETTINGS);
    expect(frame.a11yText.length).toBeGreaterThan(0);
    expect(frame.degradation.rung).toBe("none");
    expect(frameToSvg(frame)).toMatch(/^<svg /);
  });

  it("walks the ladder instead of throwing on a garbage spec", async () => {
    expect((await renderFrame({ nope: true }, SETTINGS)).degradation.rung).not.toBe("none");
  });

  it("shares unchanged subtrees between consecutive frames", async () => {
    const before = await renderFrame(RIEMANN_SUM_SPEC, SETTINGS);
    const next = await renderFrame(RIEMANN_SUM_SPEC, { ...SETTINGS, params: { n: 16 } });
    const after = advanceFrame(before, next);

    expect(after.tree).toEqual(next.tree);
    const [titleBefore, , axes] = before.tree.children;
    expect(after.tree.children[0]).toBe(titleBefore);
    expect(after.tree.children[2]).toBe(axes);
  });

  it("returns the previous tree when nothing changed", async () => {
    const before = await renderFrame(RIEMANN_SUM_SPEC, SETTINGS);
    expect(advanceFrame(before, await renderFrame(RIEMANN_SUM_SPEC, SETTINGS)).tree).toBe(
      before.tree,
    );
  });
});
