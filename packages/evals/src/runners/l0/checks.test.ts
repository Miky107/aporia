import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CONTRACTS_DIR, FIXTURES_DIR } from "../../paths";
import { loadPrimitiveCatalog, toObjectSchema, type PrimitiveDef } from "./catalog";
import { checkPrimitiveExamples, checkSceneSpecExample } from "./checks";

const SCENE_SPEC = { type: "object", properties: { primitives: { type: "array" } }, required: ["primitives"] };

const counter: PrimitiveDef = {
  type: "counter",
  file: "counter.yaml",
  propsSchema: toObjectSchema({ n: { type: "integer" } }),
  examples: [{ type: "counter", id: "c1", n: 1 }],
  propFindings: [],
};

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

describe("checkSceneSpecExample", () => {
  const catalog = new Map([["counter", counter]]);
  const run = (spec: unknown) => checkSceneSpecExample(0, spec, catalog, { sceneSpec: SCENE_SPEC });

  it("passes an example whose spec and primitives are valid, and whose scene engines hold", async () => {
    const realCatalog = new Map((await loadPrimitiveCatalog(join(CONTRACTS_DIR, "schemas"))).map((def) => [def.type, def]));
    const fixture = JSON.parse(readFileSync(join(FIXTURES_DIR, "compose.scene", "red-leak-readout-001.json"), "utf8")) as { spec: unknown };
    const result = checkSceneSpecExample(0, fixture.spec, realCatalog, { sceneSpec: SCENE_SPEC });
    expect(result).toMatchObject({ id: "scene-spec#example-0", pass: true, score: 1, details: "ok" });
    expect(result.graders?.map((grader) => grader.id)).toEqual(["scene-valid", "scene-checks"]);
  });

  it("fails a structurally valid example whose scene has no model", () => {
    const result = run({ primitives: [{ type: "counter", id: "c1", n: 2 }] });
    expect(result.pass).toBe(false);
    expect(result.ruleIds).toEqual(["scene.missing"]);
  });

  it("fails when the example does not validate against SceneSpec", () => {
    const result = run({ title: "x" });
    expect(result.pass).toBe(false);
    expect(result.details).toContain("required");
  });

  it("fails a primitive instance with invalid props", () => {
    const result = run({ primitives: [{ type: "counter", id: "c1", n: "two" }] });
    expect(result.pass).toBe(false);
    expect(result.details).toContain("c1: ");
  });

  it("fails a primitive instance of an unknown type", () => {
    expect(run({ primitives: [{ type: "ghost", id: "g1" }] }).details).toBe("g1: unknown primitive type ghost");
  });

  it("fails when a primitive id is used twice", () => {
    const spec = {
      primitives: [
        { type: "counter", id: "c1", n: 1 },
        { type: "counter", id: "c1", n: 2 },
      ],
    };
    expect(run(spec).details).toContain("primitive id c1 is used more than once");
  });
});
