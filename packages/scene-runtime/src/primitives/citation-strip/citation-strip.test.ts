import type { SceneSpec } from "@aporia/core";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createContext } from "../../context.js";
import type { Props } from "../../props/read.js";
import { ExtensionsSchema, withDefaults } from "../../spec-extensions.js";
import { h, toSvgString } from "../../vdom/index.js";
import { tableFallback } from "./degrade.js";
import { citationStrip } from "./index.js";

const ext = withDefaults(ExtensionsSchema.parse({
  citations: [
    { id: "c1", sourceDocumentId: "doc:kant-fundamentacion-gm", spanId: "sp:2", quote: "Nothing can possibly be conceived in the world which could be called good without qualification, except a good will." },
    { id: "c2", sourceDocumentId: "doc:guia", spanId: "sp:12", page: 12, quote: "Power, riches, honor, health itself…" },
    { id: "c3", sourceDocumentId: "doc:otra", spanId: "sp:3", quote: "Unused quote" },
  ],
  claims: [
    { id: "k1", text: "Only a good will", kind: "quote", grounding: { mode: "cited", citations: ["c1"] } },
    { id: "k2", text: "Gifts breed arrogance", kind: "quote", grounding: { mode: "cited", citations: ["c2"] } },
  ],
}));

const ctxOf = (props: Props, width = 480, height = 200) =>
  createContext({
    model: { kind: "graph" } as unknown as SceneSpec["model"],
    props: [{ type: "argument-map", id: "am", claim: { id: "k1", text: "Only a good will" } }, props],
    params: {},
    width,
    height,
    reducedMotion: false,
    ext,
  });

const svgOf = (p: Props, ctx = ctxOf(p)): string => toSvgString(h("g", {}, citationStrip.render(p, ctx)));
const all: Props = { type: "citation-strip", id: "src" };

describe("citation-strip", () => {
  it("matches the golden", async () => {
    await expect(`<svg xmlns="http://www.w3.org/2000/svg" width="480" height="200">${svgOf(all)}</svg>`).toMatchFileSnapshot("__golden__/citation-strip.svg");
  });

  it("shows source id, page and a truncated quote, keyed by citation", () => {
    const svg = svgOf(all, ctxOf(all, 320, 200));
    expect(svg).toContain('data-key="cite:c1"');
    expect(svg).toContain("c2 · doc:guia · p. 12");
    expect(svg).toContain("…");
    expect(svg).toContain("claims: k2");
  });

  it("limits to the citations of the claims the `for` primitives reference", () => {
    const ids = (p: Props): string => String(citationStrip.derive(p, ctxOf(p))["count"]);
    expect(ids({ ...all, for: ["am"] })).toBe("1");
    expect(ids(all)).toBe("3");
    expect(citationStrip.describe(all, {}, ctxOf(all))).toBe("Cited sources: 3 (c1, c2, c3)");
  });

  it("announces citations that do not fit", () => {
    const p: Props = { ...all };
    const ctx = ctxOf(p, 160, 70);
    expect(citationStrip.derive(p, ctx)).toMatchObject({ count: 3, hidden: 2 });
    expect(svgOf(p, ctx)).toContain("+2 more sources");
  });

  it("tableFallback maps to rows of citations", () => {
    const table = tableFallback({ ...all, for: ["am"] }, ctxOf(all));
    expect(table).toMatchObject({ type: "table", id: "src" });
    expect(table["rows"]).toEqual([
      { id: "c1", source: "doc:kant-fundamentacion-gm", page: "", quote: ext.citations[0]?.quote, claims: "k1" },
    ]);
  });

  it("stays finite and inside the region for any size", () => {
    fc.assert(
      fc.property(fc.integer({ min: 10, max: 900 }), fc.integer({ min: 10, max: 600 }), (w, hgt) => {
        const svg = svgOf(all, ctxOf(all, w, hgt));
        expect(svg).not.toMatch(/NaN|Infinity/);
        for (const [, x, y, rw, rh] of svg.matchAll(/<rect x="(-?[\d.]+)" y="(-?[\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)) {
          expect(Number(x) + Number(rw)).toBeLessThanOrEqual(Math.max(w, 8) + 0.01);
          expect(Number(y) + Number(rh)).toBeLessThanOrEqual(Math.max(hgt, 8) + 0.01);
        }
      }),
    );
  });

  it("renders nothing harmful without citations", () => {
    const empty = createContext({ model: { kind: "graph" } as unknown as SceneSpec["model"], props: [all], params: {}, width: 200, height: 100, reducedMotion: false });
    expect(svgOf(all, empty)).not.toMatch(/NaN|Infinity/);
    expect(citationStrip.describe(all, {}, empty)).toBe("Cited sources: none");
  });
});
