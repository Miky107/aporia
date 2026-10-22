import { describe, expect, it } from "vitest";
import { MAX_SPEC_BYTES, problemsText, validateSpec } from "./validate.js";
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

describe("problemsText", () => {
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
