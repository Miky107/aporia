import { describe, expect, it, vi } from "vitest";
import type { Timers } from "../../shared/debounce.js";
import { holds, TourPlayer, type TourView } from "./player.js";
import { AUTOPLAY_MS, type TourState } from "./tour.js";

const SPEC = {
  tour: {
    steps: [
      { id: "a", caption: "first" },
      { id: "b", caption: "second" },
    ],
  },
};
const LEVER = {
  tour: {
    steps: [
      { id: "flat", caption: "flat", set: { angle: 0 } },
      { id: "half", caption: "half", set: { angle: 30 } },
      { id: "steep", caption: "steep", set: { angle: 60 } },
    ],
  },
};

const fakeTimers = (
  set = vi.fn(() => "handle"),
  clear = vi.fn(),
): Timers & { readonly spies: { set: typeof set; clear: typeof clear } } => ({
  set,
  clear,
  spies: { set, clear },
});

const recorder = (): TourView & { readonly states: (TourState | undefined)[] } => {
  const states: (TourState | undefined)[] = [];
  return {
    states,
    render: (_steps, state) => {
      states.push(state);
    },
  };
};

describe("tour player", () => {
  it("has no current step until the person acts on the tour", () => {
    const player = new TourPlayer(fakeTimers(), false, () => undefined);
    player.load(SPEC);
    const view = recorder();
    player.render([view], false);
    expect(player.current()).toBeUndefined();
    expect(view.states).toEqual([undefined]);
    expect(player.act({ go: 1 })?.id).toBe("b");
    player.render([view], false);
    expect(view.states.at(-1)).toEqual({ index: 1, playing: false });
    expect(player.current()?.caption).toBe("second");
  });

  it("schedules the calm autoplay only while playing", () => {
    const timers = fakeTimers();
    const player = new TourPlayer(timers, false, () => undefined);
    player.load(SPEC);
    player.act("play");
    expect(timers.spies.set).toHaveBeenCalledWith(expect.any(Function), AUTOPLAY_MS);
    player.act("pause");
    expect(timers.spies.set).toHaveBeenCalledTimes(1);
    expect(timers.spies.clear).toHaveBeenLastCalledWith("handle");
  });

  it("does nothing without a tour and forgets the step on reset", () => {
    const player = new TourPlayer(fakeTimers(), false, () => undefined);
    expect(player.act("next")).toBeUndefined();
    player.load(SPEC);
    player.act("next");
    player.reset();
    expect(player.current()).toBeUndefined();
  });

  it("keeps a step current only while the scope holds its values", () => {
    const timers = fakeTimers();
    const player = new TourPlayer(timers, false, () => undefined);
    player.load(LEVER);
    const view = recorder();
    player.act({ go: 1 });
    player.act("play");
    player.render([view], false);
    expect(player.follow({ angle: 30, prediction: 4 })).toBe(false);
    expect(view.states.at(-1)).toEqual({ index: 1, playing: true });
    expect(player.follow({ angle: 20 })).toBe(true);
    expect(player.current()).toBeUndefined();
    expect(view.states.at(-1)).toBeUndefined();
    expect(timers.spies.clear).toHaveBeenLastCalledWith("handle");
    expect(player.follow({ angle: 30 })).toBe(false);
    expect(player.act("next")?.id).toBe("steep");
  });

  it("compares a step's values with the scope, ignoring params the scope lacks", () => {
    const step = { id: "s", title: "", caption: "", set: { angle: 0.3, unit: "deg" }, focus: [] };
    expect(holds(step, { angle: 0.1 + 0.2 })).toBe(true);
    expect(holds(step, { angle: 0.35 })).toBe(false);
    expect(holds(step, {})).toBe(true);
  });
});
