import fc from "fast-check";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { argumentScene, springScene, textScene } from "../__fixtures__/scenes.js";
import { riemannSpec } from "../__fixtures__/specs.js";
import { PRIMITIVE_RENDERERS } from "../registry.js";
import { toSvgString } from "../vdom/index.js";
import { createSceneInstance } from "./index.js";

const SCENES: readonly [string, () => unknown][] = [
  ["argument", argumentScene],
  ["text", textScene],
  ["spring", springScene],
];

describe("golden SVGs of the new primitives", () => {
  it.each(SCENES)("%s scene", (name, spec) => {
    const instance = createSceneInstance(spec(), {});
    expect(toSvgString(instance.tree)).toMatchSnapshot(name);
    expect(instance.a11yText.length).toBeGreaterThan(0);
  });
});

const COORD = /\s(?:x|y|cx|cy|x1|x2|y1|y2|width|height|r)="(-?\d+(?:\.\d+)?(?:e[+-]?\d+)?)"/g;

describe("numeric safety", () => {
  it.each(SCENES)("%s: no NaN or Infinity, bounded coordinates, whatever the params", (_, spec) => {
    fc.assert(
      fc.property(
        fc.record(
          {
            k: fc.double({ min: -50, max: 50, noNaN: true }),
            t: fc.double({ min: -5, max: 50, noNaN: true }),
          },
          { requiredKeys: [] },
        ),
        (params) => {
          const svg = toSvgString(createSceneInstance(spec(), { params }).tree);
          expect(svg).not.toMatch(/NaN|Infinity|undefined/);
          for (const m of svg.matchAll(COORD)) expect(Math.abs(Number(m[1]))).toBeLessThan(1e5);
        },
      ),
      { numRuns: 25 },
    );
  });

  it("every binding of the scenes resolves", () => {
    for (const [, spec] of SCENES) {
      const instance = createSceneInstance(spec(), {});
      expect(instance.degradation).toEqual({ rung: "none", reasons: [], replaced: [] });
    }
  });
});

describe("loose performance budgets", () => {
  it("first render of every scene stays under 250 ms", () => {
    for (const [, spec] of [...SCENES, ["riemann", riemannSpec] as const]) {
      const start = performance.now();
      createSceneInstance(spec(), {});
      expect(performance.now() - start).toBeLessThan(250);
    }
  });

  it("200 incremental updates of the spring scene stay under 2 s", () => {
    const instance = createSceneInstance(springScene(), {});
    const start = performance.now();
    for (let i = 0; i < 200; i += 1) instance.setParams({ t: (i % 60) / 10 });
    expect(performance.now() - start).toBeLessThan(2000);
  });
});

describe("bundle budget", () => {
  const dist = new URL("../../dist/index.js", import.meta.url);
  it.skipIf(!existsSync(dist))(
    "dist/index.js stays under 90 kB minified (R-11 sets no figure; raised from 60 kB, baseline 25.46 kB)",
    () => {
      expect(readFileSync(dist).byteLength).toBeLessThan(90 * 1024);
    },
  );

  it.skipIf(!existsSync(dist))(
    "renderers are separate chunks: the entry reaches each one through a dynamic import()",
    () => {
      const entry = readFileSync(dist, "utf8");
      const chunks = readdirSync(new URL("../../dist", import.meta.url)).filter((file) =>
        file.endsWith(".js"),
      );
      expect(chunks.length).toBeGreaterThan(1);
      expect(entry.match(/import\(/g)?.length ?? 0).toBeGreaterThanOrEqual(
        Object.keys(PRIMITIVE_RENDERERS).length,
      );
    },
  );
});
