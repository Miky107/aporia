import { describe, expect, it } from "vitest";
import { gradeSchema } from "./schema";

const OUTPUT_SCHEMA = {
  type: "object",
  required: ["intent", "confidence"],
  properties: {
    intent: { type: "string", enum: ["prediction", "question"] },
    confidence: { type: "number", minimum: 0, maximum: 1 },
  },
};

describe("gradeSchema", () => {
  it("passes when the output matches the schema", () => {
    expect(gradeSchema(OUTPUT_SCHEMA, { intent: "question", confidence: 0.4 })).toEqual({
      pass: true,
      score: 1,
      details: "output matches schema",
    });
  });

  it("fails with the validation messages when the output does not match", () => {
    const result = gradeSchema(OUTPUT_SCHEMA, { intent: "meta", confidence: 2 });
    expect(result.pass).toBe(false);
    expect(result.score).toBe(0);
    expect(result.details).toContain("/intent");
    expect(result.details).toContain("/confidence");
  });

  it("fails when a required field is missing", () => {
    expect(gradeSchema(OUTPUT_SCHEMA, { intent: "question" }).details).toContain("required");
  });

  it("ignores stray annotation keys in contract schemas instead of failing", () => {
    const schema = { type: "object", properties: { note: { type: "string", "j)": null } } };
    expect(gradeSchema(schema, { note: "ok" }).pass).toBe(true);
  });

  it("rejects an expectation that is not a schema object", () => {
    expect(gradeSchema(undefined, {})).toEqual({
      pass: false,
      score: 0,
      details: "schema expects a JSON Schema object",
    });
    expect(gradeSchema([], {}).pass).toBe(false);
  });
});
