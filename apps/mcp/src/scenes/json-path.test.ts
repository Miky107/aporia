import { describe, expect, it } from "vitest";
import { findPath, pathOf } from "./json-path.js";

const spec = {
  primitives: [
    { type: "axes", id: "ax" },
    { type: "area", id: "riemann", n: "$n" },
    { type: "label-readout", id: "sum", value: "$flex" },
  ],
};

describe("findPath", () => {
  it("returns the dotted and indexed path of the first match", () => {
    expect(findPath(spec, (v) => v === "$flex")).toBe("primitives[2].value");
  });

  it("returns undefined when nothing matches", () => {
    expect(findPath(spec, () => false)).toBeUndefined();
  });

  it("matches the root when asked", () => {
    expect(findPath(spec, (_v, path) => path === "")).toBe("");
  });
});

describe("pathOf", () => {
  it("uses the leading path of the message when there is one", () => {
    expect(pathOf(spec, "primitives[1].n: valor fuera de rango")).toBe("primitives[1].n");
    expect(pathOf(spec, "parts[3].transform.rotate: unknown parameter")).toBe(
      "parts[3].transform.rotate",
    );
  });

  it("finds the value a quoted token names when the message has no path", () => {
    expect(pathOf(spec, 'unknown parameter "$flex"')).toBe("primitives[2].value");
  });

  it("finds a primitive named by id", () => {
    expect(pathOf(spec, 'primitive "riemann" no tiene eje')).toBe("primitives[1]");
  });

  it("returns undefined when the message names nothing in the spec", () => {
    expect(pathOf(spec, "something went wrong")).toBeUndefined();
  });
});
