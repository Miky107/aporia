import { describe, expect, it } from "vitest";
import { LayoutSchema } from "../spec-extensions.js";
import { buildFrames } from "./frames.js";

describe("frames of a layout", () => {
  it("puts callouts no region lists in the region of the piece they name", () => {
    const layout = LayoutSchema.parse({
      arrange: "row",
      regions: [
        { id: "left", primitives: ["g1"] },
        { id: "right", primitives: ["g2"] },
      ],
    });
    const props = [
      { type: "graph-nodes", id: "g1" },
      { type: "graph-nodes", id: "g2" },
      { type: "callouts", id: "notes", items: [{ n: 1, target: "g2.a", label: "A" }] },
      { type: "callouts", id: "loose", items: [{ n: 1, target: "nowhere", label: "B" }] },
    ];
    const frames = buildFrames(layout, props, { width: 640, height: 400 });
    expect(frames.ownerOf(2)).toBe("right");
    expect(frames.ownerOf(3)).toBe("left");
  });
});
