import { describe, expect, it } from "vitest";
import { checkPrimitiveExamples, checkTemplate } from "./checks";
import { toObjectSchema, type PrimitiveDef } from "./catalog";
import type { TemplateDef } from "./templates";

const SCENE_SPEC = { type: "object", properties: { primitives: { type: "array" } }, required: ["primitives"] };

const counter: PrimitiveDef = {
  type: "counter",
  file: "counter.yaml",
  propsSchema: toObjectSchema({ n: { type: "integer" } }),
  examples: [{ type: "counter", id: "c1", n: 1 }],
  propFindings: [],
};

function makeTemplate(spec: Record<string, unknown>, holes: Record<string, unknown> = {}): TemplateDef {
  return { id: "demo", file: "demo.yaml", spec, holes };
}

describe("checkPrimitiveExamples", () => {
  it("passes a valid example", () => {
    const [result] = checkPrimitiveExamples(counter);
    expect(result).toEqual({ id: "primitive:counter#example-0", pass: true, score: 1, details: "ok" });
  });

  it("fails an example with the wrong type and with invalid props", () => {
    const def: PrimitiveDef = {
      ...counter,
      examples: [{ type: "other", id: "c2", n: "one" }],
    };
    const [result] = checkPrimitiveExamples(def);
    expect(result?.pass).toBe(false);
    expect(result?.details).toContain('example type "other" does not match counter');
    expect(result?.details).toContain("/n");
  });

  it("fails a primitive that has no examples", () => {
    const [result] = checkPrimitiveExamples({ ...counter, examples: [] });
    expect(result).toEqual({
      id: "primitive:counter",
      pass: false,
      score: 0,
      details: "counter.yaml has no examples",
    });
  });
});

describe("checkTemplate", () => {
  const catalog = new Map([["counter", counter]]);

  it("passes a filled template whose spec and primitives are valid", () => {
    const template = makeTemplate(
      { title: "{{title}}", primitives: [{ type: "counter", id: "c1", n: 2 }] },
      { title: "Riemann" },
    );
    expect(checkTemplate(template, catalog, SCENE_SPEC)).toEqual({
      id: "template:demo",
      pass: true,
      score: 1,
      details: "ok",
    });
  });

  it("fails with a message per missing hole", () => {
    const result = checkTemplate(makeTemplate({ title: "{{title}}" }), catalog, SCENE_SPEC);
    expect(result.pass).toBe(false);
    expect(result.details).toBe("no value for hole {{title}}");
  });

  it("fails when the filled spec does not validate against SceneSpec", () => {
    const result = checkTemplate(makeTemplate({ title: "x" }), catalog, SCENE_SPEC);
    expect(result.pass).toBe(false);
    expect(result.details).toContain("required");
  });

  it("fails a primitive instance with invalid props", () => {
    const template = makeTemplate({ primitives: [{ type: "counter", id: "c1", n: "two" }] });
    const result = checkTemplate(template, catalog, SCENE_SPEC);
    expect(result.pass).toBe(false);
    expect(result.details).toContain("c1: ");
  });

  it("fails a primitive instance of an unknown type", () => {
    const template = makeTemplate({ primitives: [{ type: "ghost", id: "g1" }] });
    expect(checkTemplate(template, catalog, SCENE_SPEC).details).toBe("g1: unknown primitive type ghost");
  });

  it("fails when a primitive id is used twice", () => {
    const template = makeTemplate({
      primitives: [
        { type: "counter", id: "c1", n: 1 },
        { type: "counter", id: "c1", n: 2 },
      ],
    });
    expect(checkTemplate(template, catalog, SCENE_SPEC).details).toContain("primitive id c1 is used more than once");
  });
});
