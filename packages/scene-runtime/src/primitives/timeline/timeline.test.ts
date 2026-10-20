import { describe, expect, it } from "vitest";
import { draw } from "../text-structure.harness.js";
import { tableFallback } from "./degrade.js";
import { placeLabels } from "./place.js";
import { timeline } from "./index.js";

const events = [
  { id: "e1", at: "1789-05-05", label: "Estates General" },
  { id: "e2", at: "1789-06-20", label: "Tennis Court Oath" },
  { id: "e3", at: "1789-07-14", label: "Bastille" },
  { id: "e0", at: "1788-08-08", label: "Bankruptcy" },
];
const tl = { type: "timeline", id: "tl", events, selected: "e3" };

describe("timeline", () => {
  it("matches the golden", async () => {
    await expect(draw(timeline, [tl], 0, { width: 480, height: 200 }).svg).toMatchFileSnapshot("__golden__/timeline.svg");
  });

  it("derives the gap to the previous event in days, in props order", () => {
    const { ctx } = draw(timeline, [tl], 0);
    expect(timeline.derive(tl, ctx)["gap"]).toEqual([270, 46, 24, 0]);
  });

  it("zooms: events outside the range are not drawn", () => {
    const zoomed = { ...tl, range: ["1789-06-01", "1789-12-31"] };
    const { svg } = draw(timeline, [zoomed], 0);
    expect(svg).toContain('data-key="e3"');
    expect(svg).not.toContain('data-key="e0"');
  });

  it("marks the selected event beyond colour", () => {
    const { svg } = draw(timeline, [tl], 0);
    expect(svg).toContain('data-selected="true"');
    expect(svg).toContain('font-weight="700"');
  });

  it("handles numeric positions and a single event", () => {
    const one = { type: "timeline", id: "t", events: [{ id: "a", at: 5, label: "A" }] };
    const { ctx, svg } = draw(timeline, [one], 0);
    expect(svg).not.toContain("NaN");
    expect(timeline.derive(one, ctx)["gap"]).toEqual([0]);
  });

  it("describes with the catalog template", () => {
    const { ctx } = draw(timeline, [tl], 0);
    expect(timeline.describe(tl, timeline.derive(tl, ctx), ctx)).toBe("Timeline with 4 events between 1788-08-08 and 1789-07-14; selected e3");
  });

  it("falls back to a chronological table", () => {
    const { ctx } = draw(timeline, [tl], 0);
    const table = tableFallback(tl, ctx);
    expect(table["type"]).toBe("table");
    expect((table["rows"] as { id: string }[]).map((r) => r.id)).toEqual(["e0", "e1", "e2", "e3"]);
    expect((table["rows"] as { gap: number }[])[1]?.gap).toBe(270);
  });

  it("rejects an unparsable date", () => {
    const bad = { type: "timeline", id: "t", events: [{ id: "a", at: "nunca", label: "A" }] };
    expect(() => draw(timeline, [bad], 0)).toThrow(/ISO date/);
  });

  it("staggers crowded labels without overlap", () => {
    const crowded = Array.from({ length: 6 }, (_, i) => ({ event: { id: `e${String(i)}`, label: "Long label", at: i }, x: 100 + i * 5 }));
    const placed = placeLabels(crowded, 480, 4);
    expect(new Set(placed.map((p) => p.row)).size).toBeGreaterThan(1);
  });
});
