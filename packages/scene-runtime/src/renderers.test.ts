import { afterEach, describe, expect, it, vi } from "vitest";

import { riemannSpec, sineSpec } from "./test-fixtures.js";

// Cold-runtime tests import a fresh copy of the modules, so the cache starts empty. The setup file loads everything
// for the other tests in this package.
const CHUNKS = [
  "./primitives/area/index.js",
  "./primitives/curve/index.js",
  "./primitives/table/index.js",
];

afterEach(() => {
  for (const chunk of CHUNKS) vi.doUnmock(chunk);
});

describe("lazy renderers", () => {
  it("keeps every renderer out of the module until it is requested", async () => {
    vi.resetModules();
    const { PRIMITIVE_RENDERERS } = await import("./registry.js");
    const { loadedRenderers } = await import("./renderers.js");

    const loaders = Object.values(PRIMITIVE_RENDERERS);
    expect(loaders.length).toBeGreaterThan(20);
    expect(loaders.every((load) => typeof load === "function")).toBe(true);
    expect(loadedRenderers()).toEqual({});

    const area = await PRIMITIVE_RENDERERS["area"]?.();
    expect(typeof area?.render).toBe("function");
  });

  it("draws nothing from a renderer until it is preloaded, then renders as authored", async () => {
    vi.resetModules();
    const { renderScene, renderSceneAsync } = await import("./render.js");

    expect(renderScene(riemannSpec(), { params: { n: 4 } }).degradation.rung).toBe("text");

    const result = await renderSceneAsync(riemannSpec(), { params: { n: 4 } });
    expect(result.degradation).toEqual({ rung: "none", reasons: [], replaced: [] });
    expect(renderScene(riemannSpec(), { params: { n: 4 } }).degradation.rung).toBe("none");
  });

  it("degrades when a renderer chunk fails to load, without showing the error to the learner", async () => {
    vi.resetModules();
    vi.doMock("./primitives/area/index.js", () => {
      throw new Error("chunk 404");
    });
    const { renderSceneAsync } = await import("./render.js");
    const { loadedRenderers } = await import("./renderers.js");

    const result = await renderSceneAsync(riemannSpec(), { params: { n: 4 } });

    expect(loadedRenderers()).not.toHaveProperty("area");
    // The area's derived value is lost with its renderer, so the readout that depends on it fails and the table takes over.
    expect(result.degradation.rung).toBe("table");
    expect(result.degradation.reasons.join(" ")).toContain("no derived value");
    expect(result.a11yText).not.toContain("chunk 404");
  });

  it("walks to the text rung when the chunks of the figure and of its table both fail", async () => {
    vi.resetModules();
    vi.doMock("./primitives/curve/index.js", () => {
      throw new Error("chunk 404");
    });
    vi.doMock("./primitives/table/index.js", () => {
      throw new Error("chunk 404");
    });
    const { renderSceneAsync } = await import("./render.js");

    const result = await renderSceneAsync(sineSpec(), { params: { x0: 1 } });

    expect(result.degradation.rung).toBe("text");
    expect(result.a11yText).toContain("The figure could not be drawn");
    expect(result.a11yText).not.toContain("chunk 404");
  });

  it("retries a chunk that failed earlier", async () => {
    vi.resetModules();
    vi.doMock("./primitives/area/index.js", () => {
      throw new Error("chunk 404");
    });
    const { preloadRenderers, loadedRenderers } = await import("./renderers.js");
    await preloadRenderers(["area"]);
    expect(loadedRenderers()).not.toHaveProperty("area");

    vi.doUnmock("./primitives/area/index.js");
    await preloadRenderers(["area"]);
    expect(loadedRenderers()).toHaveProperty("area");
  });
});
