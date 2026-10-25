import { describe, expect, it } from "vitest";
import { MAX_SPEC_BYTES, checkedSpec, problemsText, validateSpec } from "./validate.js";
import { SLIDER_SUM } from "./fixture.js";

describe("validateSpec", () => {
  it("accepts a verified scene", () => {
    expect(validateSpec(SLIDER_SUM)).toEqual([]);
  });

  it("refuses a value that is not an object", () => {
    expect(validateSpec("hello")).toEqual([
      { code: "invalid_spec", message: "the spec must be an object (a SceneSpec)", path: "$" },
    ]);
    expect(validateSpec([1, 2])[0]?.code).toBe("invalid_spec");
  });

  it("refuses specs above the size limit before rendering them", () => {
    const huge = { ...SLIDER_SUM, note: "x".repeat(MAX_SPEC_BYTES) };
    const [problem] = validateSpec(huge);
    expect(problem?.code).toBe("too_large");
    expect(problem?.path).toBe("$");
  });

  it("points at the path of an unknown primitive property", () => {
    const broken = {
      ...SLIDER_SUM,
      primitives: [
        ...SLIDER_SUM.primitives.slice(0, 2),
        { ...SLIDER_SUM.primitives[2], tone: "neon" },
        SLIDER_SUM.primitives[3],
      ],
    };
    const problems = validateSpec(broken);
    expect(problems.some((p) => p.path?.startsWith("primitives[2]") === true)).toBe(true);
  });
});

describe("checkedSpec", () => {
  it("normalizes before the gate, so a spec of only primitives passes", () => {
    const checked = checkedSpec({
      primitives: [{ type: "graph-nodes", id: "g", nodes: [{ id: "a", label: "A" }], edges: [] }],
    });
    expect(checked.problems).toEqual([]);
    expect(checked.spec).toMatchObject({ version: "2", model: { checks: [] } });
  });

  it("reports the primitives' problems with a broken top-level part, and drops the fallback's echo", () => {
    const { problems } = checkedSpec({
      primitives: [{ type: "table", id: "t", rows: 3 }],
      question: { text: "Which?" },
    });
    expect(problems.map((p) => p.path)).toEqual(["question.expects", "primitives[0].rows"]);
    expect(problems.some((p) => p.message.includes("cannot be sampled"))).toBe(false);
  });
});

describe("problemsText", () => {
  it("appends the minimal shape of the primitives involved when given the spec", () => {
    const spec = { primitives: [{ type: "table", id: "t" }] };
    const text = problemsText([{ code: "x", message: "bad", path: "primitives[0].rows" }], spec);
    expect(text).toContain("Minimal valid shape:\n- table: {");
    expect(problemsText([], spec)).toBe("");
  });

  it("writes one line per problem, path first, with its code", () => {
    const text = problemsText([
      {
        code: "unknown_param",
        message: 'parts[3].transform.rotate: unknown parameter "$flex"',
        path: "parts[3].transform.rotate",
      },
      { code: "bad_scene", message: "the scene has no axes" },
    ]);
    expect(text).toBe(
      '- parts[3].transform.rotate: unknown parameter "$flex" [unknown_param]\n- the scene has no axes [bad_scene]',
    );
  });
});
it("reports primary schema errors before stage expressions that lack a parsed native scope", () => {
  const spec = {
    model: {
      kind: "custom",
      params: { p: { init: 2, range: [1, 3] } },
      checks: [{ invariant: "1 == 1" }],
    },
    primitives: [
      { id: "s", type: "stage", composition: { nodes: [{ id: "mark", kind: "circle", x: "$p" }] } },
    ],
    interaction: [{ id: "InvalidId", kind: "slider", sets: "p", label: "Position" }],
  };
  const invalid = checkedSpec(spec).problems;
  expect(invalid.some((p) => p.path?.startsWith("interaction"))).toBe(true);
  expect(invalid.some((p) => p.code === "invalid_stage")).toBe(false);
  expect(
    checkedSpec({ ...spec, interaction: [{ ...spec.interaction[0], id: "valid_id" }] }).problems,
  ).toEqual([]);
});
it("bounds UTF-8 input bytes rather than counting string code units", () => {
  const spec = { ...SLIDER_SUM, note: "é".repeat(MAX_SPEC_BYTES / 2) };
  expect(validateSpec(spec)[0]?.code).toBe("too_large");
});
