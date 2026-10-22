import { describe, expect, it } from "vitest";
import { cardLabel, numericSet, stepTour, TOUR_START, tourOf } from "./tour.js";

describe("tour steps", () => {
  it("reads steps through core with defaults", () => {
    const steps = tourOf({
      tour: {
        steps: [
          {
            id: "a",
            title: "Extension",
            set: { flexion: 0, side: "l" },
            focus: ["knee.acl"],
            caption: "c",
          },
          { id: "b", caption: "d" },
        ],
      },
    });
    expect(steps).toEqual([
      {
        id: "a",
        title: "Extension",
        caption: "c",
        set: { flexion: 0, side: "l" },
        focus: ["knee.acl"],
      },
      { id: "b", title: "", caption: "d", set: {}, focus: [] },
    ]);
    expect(numericSet(steps[0] ?? { id: "", title: "", caption: "", set: {}, focus: [] })).toEqual({
      flexion: 0,
    });
    expect(tourOf({ tour: { steps: [{ caption: "no id" }] } })).toEqual([]);
    expect(tourOf(null)).toEqual([]);
  });

  it("steps within bounds and jumps", () => {
    expect(stepTour(TOUR_START, "prev", 4, false).index).toBe(0);
    expect(stepTour({ index: 3, playing: false }, "next", 4, false).index).toBe(3);
    expect(stepTour(TOUR_START, { go: 9 }, 4, false)).toEqual({ index: 3, playing: false });
  });
});

describe("tour playback", () => {
  it("plays calmly to the end and restarts from the last step", () => {
    let s = stepTour(TOUR_START, "play", 3, false);
    expect(s.playing).toBe(true);
    s = stepTour(s, "tick", 3, false);
    expect(s).toEqual({ index: 1, playing: true });
    s = stepTour(s, "tick", 3, false);
    expect(s).toEqual({ index: 2, playing: false });
    expect(stepTour(s, "tick", 3, false)).toBe(s);
    expect(stepTour(s, "play", 3, false)).toEqual({ index: 0, playing: true });
    expect(stepTour({ index: 1, playing: true }, "pause", 3, false).playing).toBe(false);
  });

  it("never autoplays with reduced motion or a single step", () => {
    expect(stepTour(TOUR_START, "play", 3, true).playing).toBe(false);
    expect(stepTour(TOUR_START, "play", 1, false).playing).toBe(false);
  });

  it("labels cards by title, else by their single value", () => {
    expect(
      cardLabel({ id: "a", title: "30°", caption: "", set: { flexion: 30, x: 1 }, focus: [] }, 1),
    ).toBe("2 · 30°");
    expect(cardLabel({ id: "a", title: "", caption: "", set: { flexion: 30 }, focus: [] }, 1)).toBe(
      "2 · 30",
    );
    expect(cardLabel({ id: "a", title: "", caption: "", set: {}, focus: [] }, 0)).toBe("1");
  });
});
