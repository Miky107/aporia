import { describe, expect, it } from "vitest";
import { checkFromErrors } from "./check-result";

describe("checkFromErrors", () => {
  it("passes with score 1 when there are no errors", () => {
    expect(checkFromErrors("c", [])).toEqual({ id: "c", pass: true, score: 1, details: "ok" });
  });

  it("fails with score 0 and joins the errors", () => {
    expect(checkFromErrors("c", ["a", "b"])).toEqual({ id: "c", pass: false, score: 0, details: "a; b" });
  });
});
