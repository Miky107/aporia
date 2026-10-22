import { describe, expect, it } from "vitest";
import { calloutTargetsOf, firstRangedParam } from "./demo.js";
import { FIGURES } from "./fixtures.js";
import { actionOf, latestOf, liveOf, resetLive, updateLive } from "./live.js";

const lever = FIGURES.find((f) => f.figure === 2 && f.project === "calculus-intuition");

describe("dev host live figure", () => {
  it("reveals, sets, focuses and patches with a growing revision", () => {
    if (!lever) throw new Error("no lever fixture");
    resetLive(lever.project, lever.figure);
    updateLive(lever, "reveal");
    updateLive(lever, "set");
    updateLive(lever, "focus");
    expect(liveOf(lever.project, lever.figure)).toMatchObject({
      rev: 3,
      revealed: true,
      set: { angle: 30 },
    });
    expect(updateLive(lever, "patch")).toContain("rev 4");
    const live = liveOf(lever.project, lever.figure);
    expect(live.set).toBeUndefined();
    expect(latestOf(lever, live)).toMatchObject({ version: 2 });
    resetLive(lever.project, lever.figure);
    expect(liveOf(lever.project, lever.figure).rev).toBe(0);
  });

  it("reads actions, params and targets", () => {
    expect(actionOf({ action: "patch" })).toBe("patch");
    expect(actionOf({ action: "nope" })).toBeUndefined();
    expect(firstRangedParam({ model: { params: { a: {}, b: { range: [0, 4] } } } })).toEqual({
      name: "b",
      min: 0,
      max: 4,
    });
    expect(
      calloutTargetsOf({ primitives: [{ type: "callouts", items: [{ target: "g.a" }] }] }),
    ).toEqual(["g.a"]);
    expect(calloutTargetsOf({ primitives: [{ id: "x" }] })).toEqual(["x"]);
  });
});
