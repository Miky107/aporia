import { describe, expect, it } from "vitest";
import type { MomentRef } from "./moment.js";
import { pinMoment, withPinnedNames } from "./pin.js";

const NOW = new Date("2026-10-19T10:00:00Z");
const moment: MomentRef = {
  id: "m1",
  threadId: "t1",
  sessionId: "s1",
  turnId: "e1",
  title: "La curva",
  figNumber: 1,
  pinnedName: null,
};

describe("pin projection", () => {
  it("names the pin after the title when the name is blank", () => {
    expect(pinMoment(moment, "  ", NOW)).toEqual({ momentId: "m1", threadId: "t1", name: "La curva", pinnedAt: NOW });
  });

  it("truncates long names", () => {
    expect(pinMoment(moment, "x".repeat(200), NOW).name).toHaveLength(60);
  });

  it("overlays pin names without mutating the moment", () => {
    const pin = pinMoment(moment, "Mi curva", NOW);
    const [pinned] = withPinnedNames([moment], [pin]);
    expect(pinned?.pinnedName).toBe("Mi curva");
    expect(moment.pinnedName).toBeNull();
    expect(withPinnedNames([moment], [])[0]?.pinnedName).toBeNull();
  });
});
