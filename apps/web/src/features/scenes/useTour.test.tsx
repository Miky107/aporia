import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TourCaption } from "./TourCaption";
import { TOUR_MS, tourSteps, useStopOnInput, useTour } from "./useTour";

const SPEC = {
  primitives: [
    { type: "assembly", id: "pump", callouts: [{ target: "piston" }, { target: "valve" }] },
  ],
  tour: [
    {
      say: "The valve is closed.",
      title: "Closed",
      focus: "valve",
      set: { stage: 0, open: false },
    },
    { say: "The piston rises.", focus: "piston", set: { stage: 1, open: true } },
    { say: "Water leaves.", focus: "outlet", set: { stage: "2" } },
  ],
};

type OnChange = (param: string, value: number, playback?: boolean) => void;

function Harness({
  spec,
  onChange,
  reducedMotion = false,
}: {
  spec: unknown;
  onChange: OnChange;
  reducedMotion?: boolean;
}): ReactNode {
  const tour = useTour(spec, onChange, reducedMotion);
  const box = useRef<HTMLDivElement>(null);
  useStopOnInput(box, tour.stop, tour.playing);
  return (
    <div ref={box}>
      <button type="button">figure</button>
      <TourCaption tour={tour} spec={spec} reducedMotion={reducedMotion} />
    </div>
  );
}

describe("tourSteps", () => {
  it("keeps steps with a sentence and reads their set as numbers", () => {
    expect(tourSteps(SPEC).map((s) => s.set)).toEqual([
      { stage: 0, open: 0 },
      { stage: 1, open: 1 },
      { stage: 2 },
    ]);
    expect(tourSteps({ tour: [{ say: "", focus: "a" }, { focus: "b" }] })).toEqual([]);
    expect(tourSteps(undefined)).toEqual([]);
  });
});

describe("useTour", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("plays on its own, applying every step as playback, and stops at the last one", () => {
    const onChange = vi.fn();
    render(<Harness spec={SPEC} onChange={onChange} />);
    expect(screen.getByText("The valve is closed.")).toBeInTheDocument();
    expect(onChange).toHaveBeenCalledWith("open", 0, true);
    for (let i = 0; i < 3; i += 1)
      act(() => {
        vi.advanceTimersByTime(TOUR_MS);
      });
    expect(screen.getByText("Water leaves.")).toBeInTheDocument();
    expect(onChange).toHaveBeenCalledWith("stage", 2, true);
    expect(onChange.mock.calls.every((call) => call[2] === true)).toBe(true);
    expect(screen.getByRole("button", { name: "Play walkthrough" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("stops auto-play when the learner presses inside the figure and offers to resume it", () => {
    render(<Harness spec={SPEC} onChange={vi.fn()} />);
    fireEvent.pointerDown(screen.getByRole("button", { name: "figure" }));
    act(() => {
      vi.advanceTimersByTime(TOUR_MS * 4);
    });
    expect(screen.getByText("The valve is closed.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Resume walkthrough" }));
    act(() => {
      vi.advanceTimersByTime(TOUR_MS);
    });
    expect(screen.getByText("The piston rises.")).toBeInTheDocument();
  });

  it("shows a card per stage with its title, and the number of the callout the sentence is about", () => {
    render(<Harness spec={SPEC} onChange={vi.fn()} reducedMotion />);
    const cards = screen.getAllByRole("button", { current: "step" });
    expect(cards).toHaveLength(1);
    expect(cards[0]).toHaveTextContent("Closed");
    expect(document.querySelector(".fig-tour__badge")).toHaveTextContent("2");
    fireEvent.click(screen.getByText("3"));
    expect(screen.getByText("Water leaves.")).toBeInTheDocument();
    expect(document.querySelector(".fig-tour__badge")).toBeNull();
  });

  it("never plays on its own under reduced motion and moves one step when asked", () => {
    const onChange = vi.fn();
    render(<Harness spec={SPEC} onChange={onChange} reducedMotion />);
    act(() => {
      vi.advanceTimersByTime(TOUR_MS * 4);
    });
    expect(screen.getByText("The valve is closed.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Play walkthrough" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Next step" }));
    expect(screen.getByText("The piston rises.")).toBeInTheDocument();
    expect(onChange).toHaveBeenCalledWith("stage", 1, true);
  });
});

describe("TourCaption", () => {
  it("draws nothing for a figure without a tour", () => {
    const { container } = render(<Harness spec={{}} onChange={vi.fn()} />);
    expect(container.querySelector(".fig-tour")).toBeNull();
  });
});
