import { describe, expect, it } from "vitest";
import { buildFunctionCurveMoment, DEFAULT_CONTROL_VALUE } from "./function-curve.js";

describe("buildFunctionCurveMoment", () => {
  const moment = buildFunctionCurveMoment({
    id: "m1",
    threadId: "t1",
    sessionId: "s1",
    turnId: "u1",
    parentMomentId: null,
    figNumber: 1,
    now: new Date("2026-10-19T10:00:00.000Z"),
  });

  it("copies identifiers and the figure number", () => {
    expect(moment).toMatchObject({ id: "m1", threadId: "t1", sessionId: "s1", turnId: "u1", figNumber: 1 });
  });

  it("titles the curve with the default expression", () => {
    expect(moment.title).toBe("f(x) = x^2");
  });

  it("starts the control at the default value and unpinned", () => {
    expect(moment.userParams).toEqual({ x0: DEFAULT_CONTROL_VALUE });
    expect(moment.pinnedName).toBeNull();
    expect(moment.activityId).toBeNull();
  });

  it("fills the spec model from the template", () => {
    expect(moment.spec).toMatchObject({ version: "1", model: { kind: "function", expr: "x^2", domain: [-3, 3] } });
  });
});
