import type { SceneSpec } from "@aporia/core";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createContext } from "../../context.js";
import { createLocale } from "../../i18n/locale.js";
import type { Props } from "../../props/read.js";
import { ExtensionsSchema, withDefaults } from "../../spec-extensions.js";
import { h, toSvgString } from "../../vdom/index.js";
import { tableFallback } from "./degrade.js";
import { argumentMap } from "./index.js";

const ext = withDefaults(
  ExtensionsSchema.parse({
    claims: [
      {
        id: "k1",
        text: "Only a good will is good",
        kind: "quote",
        grounding: { mode: "inferred" },
      },
    ],
  }),
);

const props: Props = {
  type: "argument-map",
  id: "am",
  claim: { id: "C", text: "Only a good will is good" },
  grounds: [
    { id: "G1", text: "Talents can be harmful" },
    { id: "G2", text: "Wealth breeds arrogance, and this is a deliberately long sentence" },
  ],
  warrants: [
    { id: "W", text: "Whatever is good without qualification always is", links: ["G1", "G2"] },
  ],
  rebuttals: [{ id: "R", text: "There are exceptions", against: "C" }],
  hidden: ["W"],
};

const ctxOf = (p: Props, width = 480, height = 300) =>
  createContext({
    model: { kind: "graph" } as unknown as SceneSpec["model"],
    props: [p],
    params: {},
    width,
    height,
    reducedMotion: false,
    ext,
  });

const svgOf = (p: Props, ctx = ctxOf(p)): string =>
  toSvgString(h("g", {}, argumentMap.render(p, ctx)));

describe("argument-map", () => {
  it("matches the golden", async () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="300">${svgOf(props)}</svg>`;
    await expect(svg).toMatchFileSnapshot("__golden__/argument-map.svg");
  });

  it("styles edges by kind with dash and text, keys nodes by id", () => {
    const svg = svgOf(props);
    expect(svg).toContain("rebuts");
    expect(svg).toContain("supports");
    expect(svg).toContain('stroke-dasharray="2 3"');
    expect(svg).toContain('data-key="node:G1"');
    expect(svg).toContain("to complete");
    expect(svg).toContain("Only a good will");
  });

  it("counts the grounds that no warrant links as unsupported", () => {
    const unlinked: Props = { ...props, warrants: [{ id: "W", text: "Warrant", links: ["G1"] }] };
    const ctx = ctxOf(unlinked);
    expect(argumentMap.derive(unlinked, ctx)).toMatchObject({ nodes: 5, unsupported: 1 });
    expect(argumentMap.describe(unlinked, argumentMap.derive(unlinked, ctx), ctx)).toBe(
      "Argument with 2 grounds and 1 rebuttals; 1 without warrant",
    );
  });

  it("does not hang on cycles", () => {
    const cyclic: Props = {
      type: "argument-map",
      id: "am",
      claim: { id: "C", text: "Claim" },
      warrants: [
        { id: "w1", text: "a", links: ["w2"] },
        { id: "w2", text: "b", links: ["w1"] },
      ],
    };
    const ctx = ctxOf(cyclic);
    expect(argumentMap.derive(cyclic, ctx)).toMatchObject({ nodes: 3 });
    expect(argumentMap.derive(cyclic, ctx)["broken"]).toBeGreaterThan(0);
    expect(svgOf(cyclic, ctx)).toContain('data-key="edge:w2&gt;w1"');
  });

  it("tableFallback lists claims with id, text, role and relation", () => {
    const table = tableFallback(props, ctxOf(props));
    expect(table).toMatchObject({
      type: "table",
      id: "am",
      columns: [{ key: "id" }, { key: "text" }, { key: "role" }, { key: "relation" }],
    });
    const rows = table["rows"] as Record<string, unknown>[];
    expect(rows).toHaveLength(5);
    expect(rows[4]).toMatchObject({ id: "R", role: "rebuttal", relation: "rebuts C" });
    expect(rows[3]).toMatchObject({ id: "W", text: "(hidden)" });
    const locale = createLocale("es", {
      "argument.rebuttal": "objeción",
      "argument.rebuts": "refuta",
    });
    const translated = tableFallback(props, { ...ctxOf(props), locale });
    expect((translated["rows"] as Record<string, unknown>[])[4]).toMatchObject({
      role: "objeción",
      relation: "refuta C",
    });
  });
});

describe("argument-map properties", () => {
  it("stays finite and inside the region for arbitrary graphs", () => {
    const warrantCount = 5;
    fc.assert(
      fc.property(
        fc.array(
          fc.tuple(
            fc.integer({ min: 0, max: warrantCount - 1 }),
            fc.integer({ min: 0, max: warrantCount - 1 }),
          ),
          { maxLength: 20 },
        ),
        fc.integer({ min: 20, max: 900 }),
        fc.integer({ min: 20, max: 700 }),
        (pairs, w, hgt) => {
          const p: Props = {
            type: "argument-map",
            id: "am",
            claim: { id: "C", text: "Claim" },
            grounds: [{ id: "g1", text: "g".repeat(40) }],
            warrants: Array.from({ length: warrantCount }, (_, k) => ({
              id: `w${String(k)}`,
              text: "w".repeat(40),
              links: pairs.filter(([a]) => a === k).map(([, b]) => `w${String(b)}`),
            })),
            rebuttals: pairs.map(([, b], i) => ({
              id: `r${String(i)}`,
              text: "rebuttal",
              against: `w${String(b)}`,
            })),
          };
          const svg = svgOf(p, ctxOf(p, w, hgt));
          expect(svg).not.toMatch(/NaN|Infinity/);
          const xs = [
            ...svg.matchAll(
              /<rect x="(-?[\d.]+)" y="(-?[\d.]+)" width="([\d.]+)" height="([\d.]+)"/g,
            ),
          ];
          for (const [, x, y, rw, rh] of xs) {
            expect(Number(x)).toBeGreaterThanOrEqual(0);
            expect(Number(y)).toBeGreaterThanOrEqual(0);
            expect(Number(x) + Number(rw)).toBeLessThanOrEqual(Math.max(w, 6) + 0.01);
            expect(Number(y) + Number(rh)).toBeLessThanOrEqual(Math.max(hgt, 6) + 0.01);
          }
        },
      ),
    );
  });
});
