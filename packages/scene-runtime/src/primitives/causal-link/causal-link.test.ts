import type { SceneSpec } from "@aporia/core";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createContext } from "../../context.js";
import type { Props } from "../../props/read.js";
import { h, toSvgString } from "../../vdom/index.js";
import { tableFallback } from "./degrade.js";
import { causalLink } from "./index.js";

const data = {
  nodes: [
    { id: "e0", label: "Crown bankruptcy" },
    { id: "e1", label: "Estates General" },
    { id: "e2", label: "Storming of the Bastille" },
  ],
  links: [
    { from: "e0", to: "e1", kind: "causes", strength: 0.9 },
    { from: "e1", to: "e2", polarity: "-", strength: 0.4, delay: 2 },
  ],
};

const ctxOf = (props: Props, width = 480, height = 260, d: Record<string, unknown> = data) =>
  createContext({ model: { kind: "timeline", data: d } as unknown as SceneSpec["model"], props: [props], params: {}, width, height, reducedMotion: false });

const props: Props = { type: "causal-link", id: "ln", links: "model.links" };
const svgOf = (p: Props, ctx = ctxOf(p)): string => toSvgString(h("g", {}, causalLink.render(p, ctx)));

describe("causal-link", () => {
  it("matches the golden", async () => {
    await expect(`<svg xmlns="http://www.w3.org/2000/svg" width="480" height="260">${svgOf(props)}</svg>`).toMatchFileSnapshot("__golden__/causal-link.svg");
  });

  it("shows polarity, strength and delay as text and keys nodes and links", () => {
    const svg = svgOf(props);
    expect(svg).toContain("+ 90%");
    expect(svg).toContain("− 40% · delay 2");
    expect(svg).toContain('stroke-dasharray="6 4"');
    expect(svg).toContain('data-key="link:e0&gt;e1"');
    expect(svg).toContain('data-key="node:e2"');
  });

  it("derives counts and describes in English", () => {
    const ctx = ctxOf(props);
    expect(causalLink.derive(props, ctx)).toMatchObject({ nodes: 3, links: 2, negative: 1, broken: 0 });
    expect(causalLink.describe(props, {}, ctx)).toBe("Causal chain with 3 nodes and 2 links; 1 with a negative sign");
  });

  it("survives cycles and unknown nodes", () => {
    const d = { links: [{ from: "a", to: "b" }, { from: "b", to: "a" }] };
    const ctx = ctxOf(props, 300, 200, d);
    expect(causalLink.derive(props, ctx)).toMatchObject({ nodes: 2, links: 2, broken: 1 });
  });

  it("tableFallback lists links", () => {
    const rows = tableFallback(props, ctxOf(props))["rows"] as Record<string, unknown>[];
    expect(rows[1]).toEqual({ cause: "Estates General", effect: "Storming of the Bastille", polarity: "−", strength: 0.4, delay: "2" });
  });

  it("stays finite for arbitrary links and sizes", () => {
    const ids = ["a", "b", "c", "d"];
    fc.assert(
      fc.property(
        fc.array(fc.record({ from: fc.constantFrom(...ids), to: fc.constantFrom(...ids), strength: fc.double({ min: -5, max: 5, noNaN: true }) }), { maxLength: 16 }),
        fc.integer({ min: 20, max: 800 }),
        fc.integer({ min: 20, max: 600 }),
        (links, w, hgt) => {
          const svg = svgOf(props, ctxOf(props, w, hgt, { links }));
          expect(svg).not.toMatch(/NaN|Infinity/);
        },
      ),
    );
  });
});
