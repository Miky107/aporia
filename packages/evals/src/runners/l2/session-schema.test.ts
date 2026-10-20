import { describe, expect, it } from "vitest";
import { GoldenSessionSchema, TurnSchema } from "./session-schema";

describe("TurnSchema", () => {
  it("defaults expect to an empty map and graders to field-match and range", () => {
    const turn = TurnSchema.parse({ user: "I think it goes up" });
    expect(turn.expect).toEqual({});
    expect(turn.graders).toEqual(["field-match", "range"]);
  });

  it("rejects the schema grader, which a turn cannot use", () => {
    expect(TurnSchema.safeParse({ user: "x", graders: ["schema"] }).success).toBe(false);
  });

  it("rejects an empty user message", () => {
    expect(TurnSchema.safeParse({ user: "" }).success).toBe(false);
  });
});

describe("GoldenSessionSchema", () => {
  const VALID = { id: "hedge-voice", turns: [{ user: "I think it goes up" }] };

  it("accepts a session and fills its defaults", () => {
    const session = GoldenSessionSchema.parse(VALID);
    expect(session.description).toBe("");
    expect(session.policies).toEqual([]);
  });

  it("rejects ids that are not lowercase words separated by dashes", () => {
    expect(GoldenSessionSchema.safeParse({ ...VALID, id: "Hedge_Voice" }).success).toBe(false);
  });

  it("requires at least one turn", () => {
    expect(GoldenSessionSchema.safeParse({ ...VALID, turns: [] }).success).toBe(false);
  });

  it("rejects unknown keys", () => {
    expect(GoldenSessionSchema.safeParse({ ...VALID, extra: true }).success).toBe(false);
  });
});
