import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import type { JsonValue } from "../json.js";
import { DEFAULT_CURVE_HOLES } from "./function-curve.js";
import { fillTemplate, FUNCTION_CURVE_SPEC_TEMPLATE } from "./template.js";

const TEMPLATE_PATH = new URL("../../../../../contracts/templates/function-curve.yaml", import.meta.url);

describe("FUNCTION_CURVE_SPEC_TEMPLATE", () => {
  it("mirrors the spec section of contracts/templates/function-curve.yaml", () => {
    const document = parse(readFileSync(TEMPLATE_PATH, "utf8")) as { spec: JsonValue };
    expect(FUNCTION_CURVE_SPEC_TEMPLATE).toEqual(document.spec);
  });

  it("fills every hole with the default holes", () => {
    const filled = JSON.stringify(fillTemplate(FUNCTION_CURVE_SPEC_TEMPLATE, DEFAULT_CURVE_HOLES));
    expect(filled).not.toContain("{{");
    expect(filled).toContain('"expr":"x^2"');
  });
});

describe("fillTemplate", () => {
  it("replaces a whole-string hole with the typed value", () => {
    expect(fillTemplate("{{domain}}", { domain: [-3, 3] })).toEqual([-3, 3]);
  });

  it("interpolates partial holes as text", () => {
    expect(fillTemplate("f(x) = {{expr}}!", { expr: "x^2" })).toBe("f(x) = x^2!");
  });

  it("stringifies non-string values inside partial holes", () => {
    expect(fillTemplate("range {{r}}", { r: [0, 1] })).toBe("range [0,1]");
  });

  it("throws when a hole has no value", () => {
    expect(() => fillTemplate("{{missing}}", {})).toThrow(/Template hole "missing"/u);
  });

  it("leaves numbers, booleans and null untouched", () => {
    expect(fillTemplate({ n: 1, b: true, z: null }, {})).toEqual({ n: 1, b: true, z: null });
  });

  it("walks arrays and nested records", () => {
    expect(fillTemplate([{ a: "{{v}}" }], { v: 2 })).toEqual([{ a: 2 }]);
  });
});
