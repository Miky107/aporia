import { describe, expect, it } from "vitest";
import { gradeSlowCodeSafe } from "./code-safe";

const code =
  "aporia.register({ load(ctx) { ctx.sdk.svg(ctx.root, ctx.width, ctx.height); }, update() {} });";

describe("gradeSlowCodeSafe", () => {
  it("passes code that registers itself and stays inside the frame", () => {
    expect(gradeSlowCodeSafe(undefined, { kind: "svg", code }).pass).toBe(true);
  });

  it("fails code that reaches outside the sandbox or is not slow code at all", () => {
    expect(
      gradeSlowCodeSafe(undefined, { kind: "svg", code: `${code} fetch('/x');` }).ruleIds,
    ).toEqual(["slow.unsafe"]);
    expect(gradeSlowCodeSafe(undefined, { kind: "webgl", code }).ruleIds).toEqual(["slow.shape"]);
  });
});
