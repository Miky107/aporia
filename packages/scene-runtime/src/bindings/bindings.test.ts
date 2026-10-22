import { describe, expect, it } from "vitest";
import { riemannSpec, sineSpec } from "../test-fixtures.js";
import { splitSpec } from "../spec/index.js";
import { bindPrimitives, numericParams, resolveParams, substituteParams } from "./index.js";

describe("resolveParams", () => {
  it("defaults to the declared inits and lets finite numbers override", () => {
    const ext = splitSpec(riemannSpec()).ext;
    expect(resolveParams(ext)).toEqual({ n: 1 });
    expect(resolveParams(ext, { n: 8, junk: "x" })).toEqual({ n: 8 });
  });
  it("numericParams keeps only finite numbers", () => {
    expect(numericParams({ a: 1, b: Number.NaN, c: "2" })).toEqual({ a: 1 });
  });
});

describe("substituteParams", () => {
  it("replaces whole $name strings deeply and leaves expressions", () => {
    expect(
      substituteParams({ a: "$n", b: ["$n", "$n * 2", "$other"], c: { d: "$n" }, e: 1 }, { n: 4 }),
    ).toEqual({
      a: 4,
      b: [4, "$n * 2", "$other"],
      c: { d: 4 },
      e: 1,
    });
  });
});

describe("bindPrimitives", () => {
  it("a control change updates only the bound prop", () => {
    const spec = riemannSpec();
    const [a, b] = [bindPrimitives(spec, { n: 4 }), bindPrimitives(spec, { n: 5 })];
    const changed = a.flatMap((p, i) =>
      Object.keys(p)
        .filter((k) => JSON.stringify(p[k]) !== JSON.stringify(b[i]?.[k]))
        .map((k) => `${String(p["id"])}.${k}`),
    );
    expect(changed).toEqual(["r.n"]);
  });

  it("does not mutate the spec", () => {
    const spec = riemannSpec();
    const before = JSON.stringify(spec);
    bindPrimitives(spec, { n: 7 });
    expect(JSON.stringify(spec)).toBe(before);
  });

  it("keeps readouts that hold a derived ref or an expression", () => {
    const [, , , sum] = bindPrimitives(riemannSpec(), { n: 4 });
    expect(sum?.["value"]).toBe("r.value");
    const fx = bindPrimitives(sineSpec(), { x0: 2 }).find((p) => p["id"] === "fx");
    expect(fx?.["value"]).toBe("f($x0)");
  });

  it("ignores bindings whose param has no value", () => {
    expect(bindPrimitives(riemannSpec(), {})[2]?.["n"]).toBe("$n");
  });
});
